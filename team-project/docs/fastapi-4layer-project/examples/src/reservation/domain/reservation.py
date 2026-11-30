from enum import Enum
from reservation.domain.exceptions import DomainError

class ReservationStatus(Enum):
    RESERVED = "RESERVED"
    CANCELLED = "CANCELLED"

class Reservation:
    def __init__(self, id: int | None, slot_id: int, user_id: int, party_size: int,
                 status: ReservationStatus = ReservationStatus.RESERVED):
        if party_size < 1:
            raise DomainError("예약 인원은 1명 이상이어야 합니다.")
        self.id, self.slot_id, self.user_id = id, slot_id, user_id
        self.party_size = party_size
        self._status = status

    @property
    def status(self) -> ReservationStatus:
        return self._status

    def cancel(self) -> None:
        if self._status is ReservationStatus.CANCELLED:
            raise DomainError("이미 취소된 예약입니다.")
        self._status = ReservationStatus.CANCELLED
