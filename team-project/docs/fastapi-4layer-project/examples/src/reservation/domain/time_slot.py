from datetime import datetime
from reservation.domain.exceptions import (
    DomainError, DuplicateReservationError, SlotSoldOutError)
from reservation.domain.reservation import Reservation

class TimeSlot:
    def __init__(self, id: int | None, restaurant_id: int, start_at: datetime,
                 open_at: datetime, capacity: int, reserved_seats: int = 0,
                 max_party_size: int = 4):
        if capacity < 1:
            raise DomainError("좌석 정원은 1석 이상이어야 합니다.")
        if not 0 <= reserved_seats <= capacity:
            raise DomainError("예약 좌석 수가 정원 범위를 벗어났습니다.")
        if open_at >= start_at:
            raise DomainError("예약 오픈 시각은 이용 시각보다 빨라야 합니다.")
        self.id, self.restaurant_id = id, restaurant_id
        self.start_at, self.open_at = start_at, open_at
        self.capacity, self.max_party_size = capacity, max_party_size
        self._reserved_seats = reserved_seats

    @property
    def reserved_seats(self) -> int:
        return self._reserved_seats

    @property
    def remaining_seats(self) -> int:
        return self.capacity - self._reserved_seats

    def reserve(self, user_id: int, party_size: int, now: datetime,
                already_reserved: bool) -> Reservation:
        if already_reserved:
            raise DuplicateReservationError("이미 예약한 시간대입니다.")
        if now < self.open_at:
            raise DomainError("아직 예약 오픈 전입니다.")
        if now >= self.start_at:
            raise DomainError("이미 지난 시간대입니다.")
        if not 1 <= party_size <= self.max_party_size:
            raise DomainError(f"1회 예약 인원은 1~{self.max_party_size}명입니다.")
        if party_size > self.remaining_seats:
            raise SlotSoldOutError("잔여석이 부족합니다.")
        self._reserved_seats += party_size
        return Reservation(id=None, slot_id=self.id, user_id=user_id, party_size=party_size)

    def cancel(self, reservation: Reservation) -> None:
        reservation.cancel()
        self._reserved_seats -= reservation.party_size
