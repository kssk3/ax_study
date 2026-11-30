"""ORM이 실제로 SQL을 실행하는 시점을 보여주는 데모 (PDF의 도메인 코드 + 비동기 SQLAlchemy, SQLite 메모리 DB).

실행 (examples/ 폴더에서):
    PYTHONPATH=src uv run --python 3.13 --with "sqlalchemy[asyncio]" --with aiosqlite python orm_demo.py

PostgreSQL 없이 메모리 DB로 돌아가며, 실행할 때마다 새로 만들어집니다.
"""
import asyncio
from datetime import datetime

from sqlalchemy import ForeignKey, String, event, select
from sqlalchemy.ext.asyncio import AsyncSession, async_sessionmaker, create_async_engine
from sqlalchemy.orm import DeclarativeBase, Mapped, mapped_column

from reservation.domain.reservation import Reservation, ReservationStatus
from reservation.domain.time_slot import TimeSlot


# ---------- database.py ----------
engine = create_async_engine("sqlite+aiosqlite:///:memory:")
SessionLocal = async_sessionmaker(engine, class_=AsyncSession, expire_on_commit=False)


@event.listens_for(engine.sync_engine, "before_cursor_execute")
def _log_sql(conn, cursor, statement, params, context, executemany):
    print(f"      SQL> {' '.join(statement.split())[:90]}  {params}")


@event.listens_for(engine.sync_engine, "commit")
def _log_commit(conn):
    print("      SQL> COMMIT")


@event.listens_for(engine.sync_engine, "rollback")
def _log_rollback(conn):
    print("      SQL> ROLLBACK")


class Base(DeclarativeBase):
    pass


# ---------- infrastructure/models.py ----------
class TimeSlotModel(Base):
    __tablename__ = "time_slots"
    id: Mapped[int] = mapped_column(primary_key=True)
    restaurant_id: Mapped[int]
    start_at: Mapped[datetime]
    open_at: Mapped[datetime]
    capacity: Mapped[int]
    reserved_seats: Mapped[int] = mapped_column(default=0)
    max_party_size: Mapped[int] = mapped_column(default=4)


class ReservationModel(Base):
    __tablename__ = "reservations"
    id: Mapped[int] = mapped_column(primary_key=True)
    slot_id: Mapped[int] = mapped_column(ForeignKey("time_slots.id"))
    user_id: Mapped[int]
    party_size: Mapped[int]
    status: Mapped[str] = mapped_column(String(20))


# ---------- infrastructure/repositories.py ----------
class TimeSlotRepository:
    def __init__(self, db: AsyncSession):
        self.db = db

    async def find_by_id(self, slot_id: int) -> TimeSlot | None:
        print("  [infra] find_by_id: ORM 모델 조회 → 도메인 객체로 변환")
        model = await self.db.get(TimeSlotModel, slot_id)
        return self._to_domain(model) if model else None

    async def save(self, slot: TimeSlot) -> None:
        print("  [infra] slot save: 도메인 값 → ORM 모델 속성에 옮겨 적기")
        # find_by_id 때 불러온 모델을 아무도 붙잡고 있지 않으면 세션의 identity map에서 사라져
        # 여기서 SELECT가 한 번 더 나간다. (실행 결과로 확인한 동작)
        model = await self.db.get(TimeSlotModel, slot.id)
        model.reserved_seats = slot.reserved_seats

    @staticmethod
    def _to_domain(m: TimeSlotModel) -> TimeSlot:
        return TimeSlot(id=m.id, restaurant_id=m.restaurant_id, start_at=m.start_at,
                        open_at=m.open_at, capacity=m.capacity,
                        reserved_seats=m.reserved_seats, max_party_size=m.max_party_size)


class ReservationRepository:
    def __init__(self, db: AsyncSession):
        self.db = db

    async def exists(self, user_id: int, slot_id: int) -> bool:
        print("  [infra] exists: 중복 여부 '사실' 조회")
        stmt = select(ReservationModel.id).where(
            ReservationModel.user_id == user_id, ReservationModel.slot_id == slot_id,
            ReservationModel.status == ReservationStatus.RESERVED.value).limit(1)
        return (await self.db.execute(stmt)).scalar_one_or_none() is not None

    async def save(self, reservation: Reservation) -> None:
        print("  [infra] reservation save: 도메인 객체 → 새 ORM 모델 생성 후 session.add")
        model = ReservationModel(slot_id=reservation.slot_id, user_id=reservation.user_id,
                                 party_size=reservation.party_size,
                                 status=reservation.status.value)
        self.db.add(model)
        print("  [infra] flush: id를 받기 위해 INSERT를 미리 보냄 (아직 확정 아님)")
        await self.db.flush()
        reservation.id = model.id


# ---------- application/service.py ----------
class ReservationService:
    def __init__(self, db: AsyncSession):
        self.db = db
        self.slot_repo = TimeSlotRepository(db)
        self.reservation_repo = ReservationRepository(db)

    async def reserve(self, user_id: int, slot_id: int, party_size: int, now: datetime) -> Reservation:
        slot = await self.slot_repo.find_by_id(slot_id)
        if slot is None:
            raise LookupError("존재하지 않는 시간대입니다.")
        already = await self.reservation_repo.exists(user_id, slot_id)
        print("  [domain] slot.reserve(): 규칙 검사 + 좌석 차감 (DB와 무관)")
        reservation = slot.reserve(user_id, party_size, now, already_reserved=already)
        await self.slot_repo.save(slot)
        await self.reservation_repo.save(reservation)
        print("  [application] commit: 여기서 트랜잭션 확정")
        await self.db.commit()
        return reservation


# ---------- what Depends(get_db) does per request ----------
async def handle_request(label: str, user_id: int, party_size: int) -> None:
    print(f"\n=== {label} ===")
    async with SessionLocal() as db:  # get_db(): one session per request
        try:
            r = await ReservationService(db).reserve(user_id, 1, party_size, datetime(2026, 11, 13, 10, 0, 1))
            print(f"  [presentation] 200 OK → reservation id={r.id}, status={r.status.value}")
        except ValueError as err:
            print(f"  [presentation] 400 Bad Request → {err}")
    print("  (get_db 종료: 세션 close)")


async def main() -> None:
    async with engine.begin() as conn:
        await conn.run_sync(Base.metadata.create_all)
    async with SessionLocal() as db:
        db.add(TimeSlotModel(id=1, restaurant_id=1, start_at=datetime(2026, 11, 20, 18),
                             open_at=datetime(2026, 11, 13, 10), capacity=2))
        await db.commit()
    print("\n(seed 완료: 슬롯 1번, 정원 2석)")

    await handle_request("요청 A: user 1, 2명 예약 (성공 기대)", user_id=1, party_size=2)
    await handle_request("요청 B: user 2, 1명 예약 (잔여석 0 → 실패 기대)", user_id=2, party_size=1)

    async with SessionLocal() as db:
        rows = (await db.execute(select(ReservationModel.user_id, ReservationModel.party_size))).all()
        seats = (await db.get(TimeSlotModel, 1)).reserved_seats
    print(f"\n최종 DB 상태: reservations={rows}, time_slots.reserved_seats={seats}")


asyncio.run(main())
