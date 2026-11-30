# src/domain/archive.py
from dataclasses import dataclass, field
from datetime import UTC, datetime
from enum import StrEnum


class AssetStatus(StrEnum):
    """PENDING -> PROCESSING -> COMPLETED"""

    PENDING = "PENDING"
    PROCESSING = "PROCESSING"
    COMPLETED = "COMPLETED"


@dataclass(slots=True)
class MultimediaAsset:
    """
    저장소에 보관될 개별 미디어 파일의 정보를 담는 객체입니다.
    데이터에 오류가 없는지 스스로 검사하고 상태를 변경합니다.
    """

    id: int
    filename: str
    file_size: int
    content_type: str
    status: AssetStatus = AssetStatus.PENDING
    created_at: datetime = field(default_factory=lambda: datetime.now(UTC))

    def __post_init__(self) -> None:
        self.filename = self.filename.strip()
        if not self.filename:
            raise ValueError("파일 이름은 공백일 수 없습니다.")
        if self.file_size <= 0:
            raise ValueError("파일의 크기는 반드시 0 바이트보다 커야 합니다.")

    def mark_as_processing(self) -> None:
        """백그라운드 작업이 시작되었을 때 상태를 처리중으로 바꿉니다."""
        if self.status is not AssetStatus.PENDING:
            raise ValueError(
                "대기 상태(PENDING)일때 변환 처리 단계로 진입할 수 있습니다."
            )
        self.status = AssetStatus.PROCESSING

    def mark_as_completed(self) -> None:
        """작업이 모두 안전하게 끝났을 때 상태를 완료로 바꿉니다."""
        if self.status is not AssetStatus.PROCESSING:
            raise ValueError("현재 진행 상태(PROCESSING)일때 최종 완료할 수 있습니다.")
        self.status = AssetStatus.COMPLETED
