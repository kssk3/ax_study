import logging

from typing import Optional, List
from fastapi import FastAPI, Body, HTTPException, status
from pydantic import ValidationError
from book.presentation.schemas import BookCreate, BookResponse, APIResponse

logging.basicConfig(level=logging.INFO)
logger = logging.getLogger("book-service")

app = FastAPI(title="도서 관리 API")

books = []


# @app.post("/books", status_code=status.HTTP_201_CREATED)
# def create_book(
#     title: str = Body(...), author: Optional[str] = Body(...), price: int = Body(...)
# ):
#     try:
#         book = BookCreate(title=title, author=author, price=price)
#         books.append(book)
#         logger.info(f"book = {book}")
#     except ValidationError as e:
#         logger.error(f"검증 실패: {str(e)}")


@app.post("/books", status_code=status.HTTP_201_CREATED)
async def create_book(payload: BookCreate):
    logger.info(f"BookCreate: {payload}")
    book = payload.model_dump(exclude_unset=True)

    logger.info(f"book= {book}, type = {type(book)}, 제목 = {book['title']}")

    books.append(book)


@app.get("/books", response_model=APIResponse[List[BookResponse]])
async def get_book_all():

    return APIResponse(success=True, data=books)


def test_fun(a, b, c, *, d, e, f):
    # a, b, c -> 위치 매개변수
    # d, e, f -> 반드시 키워드 매개변수
    pass
