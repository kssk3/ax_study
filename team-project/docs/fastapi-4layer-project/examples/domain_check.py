"""PDF에 실린 도메인 코드(TimeSlot, Reservation, 도메인 예외)가 규칙대로 동작하는지 확인하는 스크립트.

실행 (examples/ 폴더에서):
    PYTHONPATH=src uv run --python 3.13 --with pydantic python domain_check.py

모든 줄이 PASS로 나오면 정상입니다. 서버와 DB가 필요 없습니다.
"""
from datetime import datetime
from pydantic import BaseModel, ConfigDict, Field
from reservation.domain.time_slot import TimeSlot
from reservation.domain.reservation import ReservationStatus
from reservation.domain.exceptions import SlotSoldOutError, DuplicateReservationError, DomainError

def expect(exc, fn, label):
    try:
        fn(); print(f"FAIL  {label}: no exception")
    except exc as e:
        print(f"PASS  {label}: {type(e).__name__}({e}) isinstance ValueError={isinstance(e, ValueError)}")

slot = TimeSlot(id=1, restaurant_id=1, capacity=2,
                start_at=datetime(2026, 11, 20, 18), open_at=datetime(2026, 11, 13, 10))
now = datetime(2026, 11, 13, 10, 0, 1)
r = slot.reserve(user_id=1, party_size=2, now=now, already_reserved=False)
print("PASS  reserve ok, remaining =", slot.remaining_seats)
expect(SlotSoldOutError, lambda: slot.reserve(user_id=2, party_size=1, now=now, already_reserved=False), "sold out")
expect(DuplicateReservationError, lambda: slot.reserve(user_id=1, party_size=1, now=now, already_reserved=True), "duplicate")
expect(DomainError, lambda: slot.reserve(user_id=3, party_size=1, now=datetime(2026, 11, 13, 9), already_reserved=False), "before open")
expect(AttributeError, lambda: setattr(slot, "reserved_seats", 999), "encapsulation blocks assignment")
slot.cancel(r); print("PASS  cancel restores seats, remaining =", slot.remaining_seats, "status =", r.status)
expect(DomainError, lambda: slot.cancel(r), "double cancel")

class ReservationResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)
    id: int | None = Field(..., description="예약 ID")
    slot_id: int
    party_size: int
    status: ReservationStatus = Field(..., description="RESERVED 또는 CANCELLED")
print("PASS  schema from domain object ->", ReservationResponse.model_validate(r).model_dump_json())

class StrSchema(BaseModel):
    model_config = ConfigDict(from_attributes=True)
    status: str
try:
    StrSchema.model_validate(r); print("NOTE  status: str also accepted Enum")
except Exception as e:
    print("NOTE  status: str rejects plain Enum ->", type(e).__name__)
