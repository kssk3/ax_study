from datetime import datetime, timedelta, UTC, timezone
from sqlalchemy import (
    BIGINT,
    String,
    Text,
    BigInteger,
    DateTime,
    Boolean,
    ForeignKey,
    Table,
    Column,
)
from sqlalchemy.orm import Mapped, mapped_column, relationship
from shared.core.models import Base


class Board(Base):
    """게시판 설정"""

    __tablename__ = "boards"

    id: Mapped[str] = mapped_column(String(40), primary_key=True)
    name: Mapped[str] = mapped_column(String(65), nullable=False)
    write_role: Mapped[str] = mapped_column(String(30), default="ALL", nullable=False)
    is_active: Mapped[bool] = mapped_column(Boolean, default=False, nullable=False)

    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), default=lambda: datetime.now(UTC), nullable=False
    )

    modified_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), nullable=True, onupdate=lambda: datetime.now(UTC)
    )
    deleted_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), nullable=True, default=None
    )

    # 1:N 관계 - passive_deletes는 DB의 ON DELETE CASCADE에 삭제를 위임 ("1"쪽에 설정)
    """
    lazy: raise 기본값, 가져오지 않음 
            selectin: N -> 1차 쿼리 -> in 조건으로 2차 쿼리 수행
            joined: N:1 -> 처음부터 LEFT JOIN으로 가져옴
    """
    posts: Mapped[list["Post"]] = relationship(
        back_populates="board_config",
        lazy="selectin",
        cascade="all, delete-orphan",  # 부모 객체 삭제 시 자식 객체도 삭제
        passive_deletes=True,
    )

    def to_dict(self):
        return {
            "id": self.id,
            "name": self.name,
            "write_role": self.write_role,
            "is_active": self.is_active,
            "created_at": self.created_at.isoformat() if self.created_at else None,
            "modified_at": self.modified_at.isoformat() if self.modified_at else None,
            "deleted_at": self.deleted_at.isoformat() if self.deleted_at else None,
        }


# 다대다 관계를 위한 중간 테이블
post_tag_association = Table(
    "posts_tags",
    Base.metadata,
    Column(
        "post_id",
        BigInteger,
        ForeignKey("posts.id", ondelete="CASCADE"),
        primary_key=True,
    ),
    Column(
        "tag_id",
        BigInteger,
        ForeignKey("tags.id", ondelete="CASCADE"),
        primary_key=True,
    ),
)


class Post(Base):
    __tablename__ = "posts"

    id: Mapped[int] = mapped_column(BigInteger, primary_key=True, autoincrement=True)
    category: Mapped[str] = mapped_column(String(60), nullable=True, index=True)
    title: Mapped[str] = mapped_column(String(255), nullable=False)
    content: Mapped[str] = mapped_column(Text, nullable=False)

    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), default=lambda: datetime.now(UTC), nullable=False
    )
    modified_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), nullable=True, onupdate=lambda: datetime.now(UTC)
    )
    deleted_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), nullable=True, default=None
    )

    # 외래키 설정: 게시판 ID를 참조
    board_id: Mapped[str] = mapped_column(
        ForeignKey("boards.id", ondelete="CASCADE"), nullable=False, index=True
    )

    # 게시판 설정
    board_config: Mapped["Board"] = relationship(back_populates="posts", lazy="joined")

    tags: Mapped[list["Tag"]] = relationship(
        secondary=post_tag_association, back_populates="posts", lazy="selectin"
    )

    def to_dict(self):
        return {
            "id": self.id,
            "category": self.category,
            "title": self.title,
            "content": self.content,
            "created_at": self.created_at.isoformat() if self.created_at else None,
            "modified_at": self.modified_at.isoformat() if self.modified_at else None,
            "deleted_at": self.deleted_at.isoformat() if self.deleted_at else None,
            "board_id": self.board_id,
        }


class Tag(Base):
    __tablename__ = "tags"

    id: Mapped[int] = mapped_column(BigInteger, primary_key=True, autoincrement=True)
    name: Mapped[str] = mapped_column(
        String(60), unique=True, nullable=True, index=True
    )
    posts: Mapped[list["Post"]] = relationship(
        secondary=post_tag_association, back_populates="tags", lazy="selectin"
    )
