from dataclasses import dataclass


@dataclass
class Author:  # VO
    author_id: str
    author_name: str

@dataclass(frozen=True)
class Post:
    post_id: int  # 게시글 번호
    author: Author
