import datetime


class MultimediaAsset:
    def __init__(self, asset_id: int, filename: str, file_size: int,
                 content_type: str, status: str = "PENDING"):
        if not filename or not filename.strip():
            raise ValueError("파일 이름은 공백일 수 없습니다.")
        if file_size <= 0:
            raise ValueError("파일의 크기는 반드시 0 바이트보다 커야 합니다.")

        self.id = asset_id
        self.filename = filename.strip()
        self.file_size = file_size
        self.content_type = content_type
        self.status = status  # 진행 상태: PENDING -> PROCESSING -> COMPLETED
        self.created_at = datetime.datetime.now()

    def mark_as_processing(self) -> None:
        if self.status != "PENDING":
            raise ValueError("대기 상태(PENDING)일때 변환 처리 단계로 진입할 수 있습니다.")
        self.status = "PROCESSING"
    ...
    def to_dict(self) -> dict:
        return {
            "id": self.id,
            "filename": self.filename,
            "created_at": self.created_at.isoformat()
        }