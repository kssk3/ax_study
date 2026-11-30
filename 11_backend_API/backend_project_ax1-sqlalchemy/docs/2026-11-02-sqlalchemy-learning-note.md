# SQLAlchemy 2.0 비동기 ORM 학습 노트 — 구현 코드 기준

> 강의 가이드(「SQLAlchemy 2.0 Async ORM FastAPI Guide」 1~10장)를 참고해서, **이 프로젝트(`backend_project_ax1-sqlalchemy`)에 실제로 구현된 코드**를 기준으로 정리한 학습 노트입니다.
>
> - 환경: Python 3.13 / FastAPI ≥ 0.162 / SQLAlchemy ≥ 2.1.6 / asyncpg / PostgreSQL 17 (docker-compose)
> - 이 노트는 프로젝트 코드를 **수정하지 않았습니다.** 10장의 "검증됨" 표시는 실제로 실행해서 확인한 항목입니다.

---

## 0. 한눈에 보기 — 가이드 ↔ 구현 코드 매핑

가이드는 `models_step1~4.py`처럼 **단계별 단일 파일**로 설명하지만, 이 프로젝트는 **도메인별 계층 구조(DDD 스타일)** 로 나뉘어 있습니다. 그래서 같은 개념이 다른 파일에 흩어져 있습니다.

| 가이드 장 | 주제 | 구현 위치 | 상태 |
|---|---|---|---|
| 1 | 엔진·세션·`get_db` | `src/shared/core/database.py`, `src/shared/core/models.py` | 구현 (일부 다르게) |
| 2 | 단일 테이블 CRUD | `src/board/presentation/test_router.py` (`/test/1~3`), `src/user/infrastructure/repositories.py` | 구현 |
| 3 | FK 단방향 N:1 | `Post.board_id` + `Post.board_config` | 양방향으로 구현 |
| 4 | 양방향 1:N + `selectin` | `Board.posts` ↔ `Post.board_config` | 구현 (+ `passive_deletes`) |
| 5 | `main.py` + lifespan | `src/main.py` | 구현 (pgcrypto 없음) |
| 6 | N:M Association Table | — | 미구현 |
| 7 | 조건 연산자·동적 쿼리 | `where(...)` 단일 조건만 사용 | 대부분 미구현 |
| 8 | 정렬·페이징 | — | 미구현 |
| 10 | Raw SQL | — (Core `delete()`만 사용) | 미구현 |
| (가이드 밖) | Repository 패턴, 도메인/ORM 모델 분리, DI 컨테이너, 전역 예외 처리, JWT 블랙리스트 | `user/`, `auth/`, `container.py`, `shared/core/` | 구현 |

---

## 1. 프로젝트 구조 — 왜 파일이 이렇게 나뉘어 있나

```
src/
├── main.py                 # 앱 조립 (lifespan, 예외 핸들러, DI, 라우터)
├── container.py            # 의존성 조립(구현체 연결) 한 곳에 모음
├── shared/core/            # 모든 도메인이 공유
│   ├── database.py         # 엔진, 세션 팩토리, get_db, close_db
│   ├── models.py           # Base(DeclarativeBase), init_models()
│   ├── exceptions.py       # SharedException 계층
│   ├── exception_handlers.py
│   ├── schemas.py          # APIResponse[T] 공통 응답 봉투
│   └── logger.py
├── user/                   # 회원 도메인
│   ├── domain/             # 순수 파이썬: User(dataclass), 인터페이스(ABC)
│   ├── application/        # 유스케이스: UserService
│   ├── infrastructure/     # SQLAlchemy·bcrypt 구현체
│   └── presentation/       # FastAPI 라우터, Pydantic 스키마
├── auth/                   # 인증 도메인 (같은 4계층)
└── board/                  # 게시판 — 아직 ORM 학습용 모델 + test_router만 있음
```

**계층별 책임**

| 계층 | 아는 것 | 모르는 것 | 예시 |
|---|---|---|---|
| `domain` | 비즈니스 규칙 | SQLAlchemy, FastAPI | `User.change_password()`, `UserRepository(ABC)` |
| `application` | 유스케이스 순서 | DB 종류, HTTP | `UserService.register_user()` |
| `infrastructure` | SQLAlchemy, bcrypt, JWT | HTTP | `SqlAlchemyUserRepository`, `UserModel` |
| `presentation` | HTTP, Pydantic | SQL | `router.py`, `schemas.py` |

**회원가입 요청 흐름**

```
POST /v1/users
  → router.sign_up (SignUpUserRequest 검증)
  → Depends(provide_user_service)  ── container가 create_user_service로 바꿔치기
  → UserService.register_user
      ├ repository.find_by_email  (SELECT)
      ├ User.create(...)          (도메인 규칙 검증 + 해싱)
      └ repository.save(user)     (INSERT → commit → refresh)
  → UserResponse.model_validate(user) → APIResponse.ok(...)
```

> **핵심:** 가이드는 라우터 안에서 `db.add()`/`db.commit()`을 직접 호출하지만, 이 프로젝트는 **SQLAlchemy 코드를 `infrastructure` 계층에 가둬두었습니다.** 서비스와 도메인은 `AsyncSession`을 전혀 모릅니다.

---

## 2. 기반 공통 설정 (가이드 1장 / 5장)

### 2.1 `database.py` — 가이드와 달라진 점

```python
# src/shared/core/database.py
DATABASE_URL = os.getenv("DATABASE_URL")
if not DATABASE_URL:
    raise RuntimeError("DATABASE_URL 환경 변수가 설정되지 않았습니다.")

engine = create_async_engine(
    DATABASE_URL,
    pool_size=POOL_SIZE, max_overflow=MAX_OVERFLOW,
    pool_timeout=30.0, pool_recycle=1800, pool_pre_ping=True,
    echo=os.getenv("SQL_ECHO", "False").lower() == "true",
)

AsyncSessionLocal = async_sessionmaker(
    bind=engine, class_=AsyncSession,
    autoflush=False, expire_on_commit=False,
)
```

| 항목 | 가이드 | 구현 | 의미 |
|---|---|---|---|
| `DATABASE_URL` | 없으면 기본값 사용 | 없으면 **서버 기동 실패** | 설정 누락을 조용히 넘기지 않음 (fail-fast) |
| `Base` 위치 | `database.py` 안 | `shared/core/models.py`로 분리 | 엔진 설정과 모델 정의의 관심사 분리 |
| `init_db()` | `database.py`에 정의 + pgcrypto 활성화 | `main.py` lifespan에서 직접 `create_all` | UUID를 파이썬에서 만들기 때문에 pgcrypto 불필요 (3.1 참고) |

**커넥션 풀 옵션 정리**

| 옵션 | 값 | 설명 |
|---|---|---|
| `pool_size` | 10 | 평소 유지하는 커넥션 수 |
| `max_overflow` | 20 | 바쁠 때 추가로 만들 수 있는 커넥션 수 (최대 30개) |
| `pool_timeout` | 30초 | 빈 커넥션을 기다리는 최대 시간 |
| `pool_recycle` | 1800초 | 30분 넘은 커넥션은 재생성 (DB가 끊은 연결 재사용 방지) |
| `pool_pre_ping` | True | 커넥션을 꺼낼 때 살아있는지 먼저 확인 |

### 2.2 `expire_on_commit=False`가 비동기에서 중요한 이유

동기 SQLAlchemy의 기본값은 `expire_on_commit=True`입니다. 커밋하면 객체의 모든 속성이 "만료"되고, 다음에 `user.name`에 접근하면 **그 순간 자동으로 SELECT**를 다시 날립니다.

비동기에서는 속성 접근(`user.name`)이 `await`가 아니기 때문에 이 자동 SELECT를 실행할 수 없고, `MissingGreenlet` 에러가 납니다. 그래서 `False`로 꺼두고, DB 값이 필요하면 `await session.refresh(obj)`로 **명시적으로** 다시 읽습니다. 이 프로젝트의 모든 `commit()` 뒤에 `refresh()`가 붙어 있는 이유입니다.

### 2.3 `get_db()` — 요청당 세션 하나

```python
async def get_db() -> AsyncGenerator[AsyncSession, None]:
    async with AsyncSessionLocal() as session:
        try:
            yield session
        except Exception:
            await session.rollback()
            raise
```

- `yield` 앞: 요청이 시작될 때 세션 생성
- `yield` 뒤(`async with` 종료): 응답 후 세션 닫기 → 커넥션이 풀로 반환
- 엔드포인트에서 예외 발생 → 롤백 후 다시 던짐 → 전역 예외 핸들러가 응답 생성

### 2.4 `init_models()`와 `create_all`의 관계

```python
# src/shared/core/models.py
def init_models():
    import user.infrastructure.models
    import board.infrastructure.models
```

`Base.metadata.create_all`은 **import된 모델 클래스만** 알고 있습니다. 클래스가 정의(=import)되는 순간 `Base.metadata`에 테이블이 등록되기 때문입니다. `init_models()`는 "테이블을 만들기 전에 모델 모듈을 확실히 import해두는" 함수입니다.

> ⚠️ `auth.infrastructure.models`(token_blacklist)는 `init_models()`에 없습니다. 그래도 테이블이 생성되는 이유는 `main.py → container.py → auth.infrastructure.repositories → auth.infrastructure.models` 순서로 **우연히 먼저 import되기 때문**입니다. (10장 #3)

### 2.5 lifespan

```python
@asynccontextmanager
async def lifespan(app: FastAPI):
    init_models()
    async with engine.begin() as conn:            # 트랜잭션 시작 + 끝나면 자동 커밋
        await conn.run_sync(Base.metadata.create_all)
    yield                                         # ← 이 동안 서버가 요청 처리
    await close_db()                              # engine.dispose(): 풀의 커넥션 정리
```

`create_all`은 동기 함수라서 비동기 커넥션에서는 `run_sync()`로 감싸 실행합니다. `create_all`은 **없는 테이블만** 만들고, 이미 있는 테이블의 컬럼 변경은 반영하지 않습니다(그런 용도는 Alembic 같은 마이그레이션 도구).

---

## 3. 모델 매핑 (가이드 2.1 / 3.1 / 4.2)

### 3.1 `UserModel` — UUID 기본키를 파이썬에서 생성

```python
# src/user/infrastructure/models.py
class UserModel(Base):
    __tablename__ = "users"

    id: Mapped[uuid.UUID] = mapped_column(
        Uuid(as_uuid=True), primary_key=True, default=uuid.uuid4
    )
    email: Mapped[str] = mapped_column(String(255), unique=True, nullable=False, index=True)
    role: Mapped[str] = mapped_column(String(20), default="USER", nullable=False)
    resign: Mapped[bool] = mapped_column(Boolean, default=False, nullable=False)
    deleted_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), default=None, nullable=True)
```

**`default` vs `server_default`**

| | `default=uuid.uuid4` (구현) | `server_default=text("gen_random_uuid()")` (가이드) |
|---|---|---|
| 누가 값을 만드나 | 파이썬(SQLAlchemy)이 INSERT 직전에 | PostgreSQL이 INSERT할 때 |
| 필요한 것 | 없음 | pgcrypto 확장 (PG 13+는 내장) |
| raw SQL로 INSERT하면 | 값 없음 → 에러 | DB가 알아서 채움 |
| 테이블 DDL에 남나 | 안 남음 | `DEFAULT gen_random_uuid()`로 남음 |

> `default=uuid.uuid4`처럼 **함수 자체**(괄호 없음)를 넘겨야 행마다 새로 호출됩니다. 이 규칙을 어긴 곳이 `created_at`입니다 → 3.3.

**`Mapped[...]` 타입과 `nullable`**: `Mapped[datetime | None]`처럼 `None`을 포함하면 SQLAlchemy가 nullable로 추론합니다. `user` 모델은 이렇게 맞춰져 있지만, `board` 모델의 `modified_at`/`deleted_at`은 `Mapped[datetime]`인데 `nullable=True`라서 타입 힌트와 실제가 어긋납니다. (10장 #6)

### 3.2 `Board` / `Post` — 자연키(문자열) 기본키

```python
# src/board/infrastructure/models.py
class Board(Base):
    __tablename__ = "boards"
    id: Mapped[str] = mapped_column(String(40), primary_key=True)   # "qna", "notice" 같은 값
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), default=lambda: datetime.now(UTC), nullable=False
    )
    modified_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), nullable=True, onupdate=lambda: datetime.now(UTC)
    )

class Post(Base):
    __tablename__ = "posts"
    id: Mapped[int] = mapped_column(BigInteger, primary_key=True, autoincrement=True)
    board_id: Mapped[str] = mapped_column(
        ForeignKey("boards.id", ondelete="CASCADE"), nullable=False, index=True
    )
```

- `Board.id`는 사람이 정하는 문자열(**자연키**)이라 `/boards/qna`처럼 URL에 그대로 쓰기 좋습니다. 대신 자동 생성이 없으니 생성 시 반드시 넣어야 합니다.
- `Post.id`는 `BigInteger + autoincrement` → PostgreSQL에서 `BIGSERIAL`/IDENTITY로 생성됩니다.
- `onupdate`: ORM이 **UPDATE 문을 만들 때** 파이썬에서 값을 채웁니다. raw SQL UPDATE에는 적용되지 않습니다.
- FK 컬럼(`board_id`)에 `index=True`: PostgreSQL은 FK에 인덱스를 자동으로 만들지 않으므로, `WHERE board_id = ?` 조회와 CASCADE 삭제를 빠르게 하려면 직접 지정해야 합니다.

### 3.3 함정: `default=datetime.now(...)` vs `default=lambda: datetime.now(...)`

```python
# user 모델 — 괄호가 있음: import 시점에 "한 번" 실행된 값이 고정됨
created_at = mapped_column(..., default=datetime.now(timezone.utc))

# board 모델 — lambda: INSERT 할 때마다 호출됨
created_at = mapped_column(..., default=lambda: datetime.now(UTC))
```

실제로 확인한 결과입니다.

```
UserModel.created_at default: ScalarElementColumnDefault(datetime(2026, 11, 2, 5, 9, 25, ...))  ← 고정 값
Board.created_at default:     CallableColumnDefault(<function Board.<lambda>>)                    ← 함수
```

즉 `users.created_at`은 **모든 회원이 "서버가 켜진 시각"으로 저장**됩니다. 파이썬의 "기본 인자는 정의 시점에 평가된다"는 규칙과 같은 원리입니다. (10장 #1)

### 3.4 `TokenBlacklistModel`

```python
class TokenBlacklistModel(Base):
    __tablename__ = "token_blacklist"
    jti: Mapped[str] = mapped_column(String(36), primary_key=True, index=True)
    expired_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False, index=True)
```

- `jti`(JWT ID, UUID 문자열 36자)를 기본키로 사용 → "이미 블랙리스트에 있나?"가 PK 조회 한 번.
- `expired_at`에 인덱스 → `DELETE ... WHERE expired_at <= now` 정리 쿼리를 빠르게.
- 참고: PK는 자동으로 인덱스가 생기므로 `jti`의 `index=True`는 중복입니다.

---

## 4. CRUD 라이프사이클 (가이드 2장) — `board/presentation/test_router.py`

`/test/1~5`는 ORM 동작을 눈으로 확인하는 학습용 엔드포인트입니다. (GET으로 데이터를 바꾸는 것은 학습용이라서 허용된 것이고, 실제 API라면 POST/PATCH/DELETE를 써야 합니다.)

### 4.1 Create — `/test/1`

```python
board = Board(id="qna", name="제목1")
session.add(board)
for i in range(1, 6):
    item = Post(title=f"제목{i}", content=f"내용{i}", board_config=board)
    session.add(item)
await session.commit()
await session.refresh(board)
```

- `Post(board_config=board)`: FK 값(`board_id`)을 직접 넣지 않고 **객체를 연결**하면, flush 시점에 SQLAlchemy가 `board_id = "qna"`를 채워 넣습니다.
- 실제로는 `session.add(item)`이 없어도 됩니다. `Board.posts`의 cascade에 포함된 `save-update` 덕분에, `board`를 add하면 연결된 post도 함께 저장됩니다. (SQLite로 확인: post를 add하지 않아도 저장됨)
- `commit()` 순서: `boards` INSERT → `posts` INSERT (FK 의존성 순서는 SQLAlchemy의 Unit of Work가 자동 정렬)

### 4.2 Read + Update — `/test/2`

```python
board = await session.get(Board, "qna")        # PK 조회
board.name = "(수정)" + board.name              # 속성만 바꿈
await session.commit()                          # → UPDATE boards SET name=..., modified_at=...
await session.refresh(board)
```

- `session.get()`: **Identity Map(1차 캐시)** 을 먼저 확인하고, 같은 세션에 이미 같은 PK의 객체가 있으면 SQL 없이 반환합니다. 단, 세션은 요청마다 새로 만들어지므로 캐시도 요청 범위에서만 유효합니다.
- **Dirty Checking(변경 감지)**: `board.name = ...` 대입만으로 세션이 변경을 기록하고, commit 시 UPDATE를 생성합니다. `UPDATE` 문을 직접 쓰지 않습니다.
- 이때 `modified_at`의 `onupdate` lambda가 실행되어 수정 시각이 기록됩니다.
- `session.get()`이 실행될 때 `Board.posts`가 `lazy="selectin"`이라 **posts 조회 쿼리도 같이 실행**됩니다 (5.3에서 확인).

### 4.3 Delete — `/test/3`

```python
board = await session.get(Board, "qna")
await session.delete(board)    # await 필요 (cascade 대상 로딩이 일어날 수 있으므로)
await session.commit()
```

없는 PK면 `board`가 `None`이라 `session.delete(None)`에서 500 에러가 납니다. 실제 코드에서는 `user` 서비스처럼 `NotFoundException`을 먼저 던져야 합니다.

---

## 5. 관계 매핑과 로딩 전략 (가이드 3장 / 4장)

### 5.1 양방향 1:N

```python
class Board(Base):
    posts: Mapped[list["Post"]] = relationship(
        back_populates="board_config",
        lazy="selectin",
        cascade="all, delete-orphan",
        passive_deletes=True,
    )

class Post(Base):
    board_config: Mapped["Board"] = relationship(back_populates="posts", lazy="joined")
```

| 설정 | 의미 |
|---|---|
| `back_populates` | 양쪽 속성을 짝지음. `post.board_config = board`를 하면 메모리상의 `board.posts`에도 자동 반영 |
| `lazy="selectin"` (1쪽 컬렉션) | 부모 조회 후 `SELECT ... WHERE board_id IN (...)` 2번째 쿼리로 자식 일괄 로딩 |
| `lazy="joined"` (N쪽 단건) | `LEFT OUTER JOIN boards`로 한 번에 가져옴 |
| `cascade="all, delete-orphan"` | 부모의 add/delete 등을 자식에 전파 + 컬렉션에서 빠진 자식은 삭제 |
| `passive_deletes=True` | **로딩되지 않은** 자식은 굳이 불러와서 지우지 말고 DB의 `ON DELETE CASCADE`에 맡김 |

### 5.2 왜 비동기에서는 lazy 기본값(`select`)을 피하나

기본값 `lazy="select"`는 `board.posts`에 **접근하는 순간** SELECT를 실행합니다. 비동기에서는 속성 접근에 `await`를 붙일 수 없으므로 `MissingGreenlet` 에러가 납니다. 그래서:

- 모델에 `lazy="selectin"` / `"joined"`를 지정해 **항상 미리** 로드하거나,
- 쿼리마다 `.options(selectinload(...))` / `.options(joinedload(...))`로 지정합니다.

### 5.3 실제 쿼리 확인 (SQLite로 재현)

```
session.get(Board, "qna") 실행 시:
  SELECT boards.id, boards.name, ...                ← 1번째: 부모
  SELECT posts.board_id, posts.id, ...  (IN 조건)    ← 2번째: selectin 자동 실행

session.delete(board) + commit 시:
  DELETE FROM posts                                 ← ORM이 직접 자식 삭제
  DELETE FROM boards
```

> **여기서 배울 점:** `passive_deletes=True`를 설정했지만, `lazy="selectin"` 때문에 posts가 **이미 메모리에 로드**되어 있어서 ORM이 자식을 직접 DELETE합니다. `passive_deletes`는 "로드되지 않은 자식"에만 효과가 있습니다. 게시글이 수만 건인 게시판을 지운다면, 컬렉션을 매번 자동 로드하는 `selectin`보다 `lazy="raise"`(접근 시 에러) + 필요할 때만 `selectinload`가 더 안전합니다. (10장 #8)

### 5.4 쿼리 옵션으로 로딩 지정 — `/test/4`, `/test/5`

```python
# /test/4 — N:1, JOIN 한 번
stmt = select(Post).options(joinedload(Post.board_config)).where(Post.board_id == "qna")
items = await session.scalars(stmt)

# /test/5 — 1:N, IN 쿼리 2번
stmt = select(Board).options(selectinload(Board.posts)).where(Board.id == "qna")
board = await session.scalar(stmt)
```

두 관계 모두 모델에 이미 `lazy`가 지정되어 있으므로 options는 결과상 중복입니다. 하지만 **"이 쿼리는 이 관계가 필요하다"를 코드에 드러낸다**는 의미가 있고, 나중에 모델의 `lazy`를 `raise`로 바꿔도 이 쿼리들은 그대로 동작합니다.

| 관계 방향 | 권장 로딩 | 이유 |
|---|---|---|
| N:1 / 1:1 (`post.board_config`) | `joinedload` | 행 수가 늘지 않으니 JOIN 한 번이 효율적 |
| 1:N / N:M (`board.posts`) | `selectinload` | JOIN하면 부모 행이 자식 수만큼 복제되므로 IN 쿼리로 분리 |

---

## 6. 결과 추출 메서드 — 코드에서 쓰인 것 (가이드 2.3~2.5)

| 코드 위치 | 사용 메서드 | 반환 | 가이드 표에서의 분류 |
|---|---|---|---|
| `test_router /test/2,3` | `await session.get(Board, "qna")` | 객체 or `None` | PK 단건 (Identity Map 우선) |
| `test_router /test/4` | `await session.scalars(stmt)` | `ScalarResult` (반복 가능) | 다건 |
| `test_router /test/5`, `SqlAlchemyUserRepository.find_by_*` | `await session.scalar(stmt)` | 첫 행 or `None` | 첫 번째 1건 (`first()`) |
| `SqlAlchemyTokenBlacklistRepository.is_blacklisted` | `session.scalar(select(Model.jti)...)` | 값 or `None` | 컬럼 하나만 조회 → 존재 여부 |
| `SqlAlchemyTokenBlacklistRepository.cleanup_expired` | `await session.execute(delete(...))` → `result.rowcount` | 삭제된 행 수 | Core DML (bulk) |

**코드와 가이드를 연결해서 보면**

1. `find_by_email`은 `session.scalar()`(= `first()` 의미)를 씁니다. 가이드 2.5.1은 UNIQUE 컬럼에 `one_or_none()`을 권장합니다 — 무결성이 깨져 2건이 나오면 조용히 첫 번째를 쓰지 않고 예외를 내기 때문입니다. `email`에 `unique=True`가 있어 실제로 2건이 나올 일은 없지만, 의도를 드러내려면 `(await session.scalars(stmt)).one_or_none()`이 더 정확합니다.
2. `find_by_id`는 `select().where(id == ...)`로 조회합니다. PK 조회는 `await session.get(UserModel, user_id)`가 표준입니다 — 같은 세션에서 이미 로드한 객체면 SQL을 생략합니다. (`select()`는 항상 SQL을 실행하고, 결과를 Identity Map의 기존 객체와 합칠 뿐입니다.)
3. `cleanup_expired`의 `delete(Model).where(...)`는 객체를 하나씩 불러오지 않고 **DELETE 문 하나**로 처리합니다. 대량 삭제에 적합하지만 세션의 Identity Map은 갱신되지 않습니다(가이드 10.6-2와 같은 주의사항).

---

## 7. Repository 패턴 & 도메인/ORM 모델 분리 (가이드 밖, 이 프로젝트의 핵심)

### 7.1 모델이 두 개인 이유

| | `User` (domain/user.py) | `UserModel` (infrastructure/models.py) |
|---|---|---|
| 정체 | `@dataclass` 순수 파이썬 객체 | SQLAlchemy ORM 매핑 클래스 |
| 담당 | 규칙: 이메일·이름·비밀번호 검증, 비밀번호 변경, 탈퇴 권한 | 테이블 구조: 컬럼 타입, 인덱스, 기본값 |
| 의존성 | 없음 (DB 없이 단위 테스트 가능) | SQLAlchemy |

```python
# ORM → 도메인 변환 (UserModel.to_user)
def to_user(self) -> User:
    return User(id=self.id, email=self.email, name=self.name, ...)
```

`User.__post_init__`에서 이메일·이름 검증이 돌기 때문에, **DB에서 읽어온 값도 매번 검증**됩니다. 규칙이 강화되면 기존 데이터가 로드 시점에 예외를 낼 수 있다는 점도 알아둘 만합니다.

### 7.2 `save()` — INSERT/UPDATE를 하나의 메서드로

```python
async def save(self, user: User) -> User:
    if user.id is None:                                  # 신규 → INSERT
        user_model = UserModel(email=user.email, ...)
        self.session.add(user_model)
        await self.session.commit()
        await self.session.refresh(user_model)           # default로 채워진 id 등 반영
        return user_model.to_user()

    stmt = select(UserModel).where(UserModel.id == user.id)   # 기존 → 다시 조회 후
    user_model = await self.session.scalar(stmt)
    if user_model:
        user_model.password_hash = user.password_hash         # 값 복사 → Dirty Checking
        ...
        await self.session.commit()
```

- `id is None`으로 신규/기존을 구분 → `default=uuid.uuid4`는 INSERT 때 채워지므로, 도메인 객체는 저장 전까지 `id=None`입니다.
- 도메인 객체는 세션이 추적하지 않으므로 **UPDATE는 ORM 객체를 다시 찾아 값을 옮겨 담는** 방식입니다. 가이드의 "객체 속성 변경 → commit"이 여기서는 한 단계 감싸져 있는 것입니다.
- `email`, `role`은 복사하지 않으므로 이 메서드로는 바뀌지 않습니다(현재 규칙상 의도된 것으로 보임).

### 7.3 트랜잭션 경계 — commit을 어디서 하나

가이드는 **라우터**에서 commit하고, 이 프로젝트는 **Repository 메서드 안**에서 commit합니다.

- 장점: 서비스 코드가 단순 (`await repository.save(user)`로 끝)
- 단점: 한 유스케이스가 여러 저장을 할 때 **하나의 트랜잭션으로 묶을 수 없음**

실제 예: `AuthService.logout()`은 `blacklist.add()`(commit) → `cleanup_expired()`(commit) 순서로 **커밋이 두 번** 일어납니다. 지금은 둘이 독립적이라 문제없지만, "주문 생성 + 재고 차감"처럼 함께 성공/실패해야 하는 작업이 생기면 commit을 서비스 계층(Unit of Work)으로 올려야 합니다. (10장 #4)

### 7.4 `from_attributes=True`는 ORM 전용이 아니다

```python
class UserResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)
    id: uuid.UUID | None
    email: str
    name: str
    role: str

response_data = UserResponse.model_validate(user)   # user는 dataclass(도메인 객체)
```

가이드는 "ORM 객체를 바로 변환하려고" `from_attributes`를 쓴다고 설명하는데, 실제로는 **`getattr`로 읽을 수 있는 모든 객체**에 동작합니다. 여기서는 dataclass `User`를 변환하고 있고, `password_hash`는 스키마에 없으니 응답에서 자연스럽게 빠집니다.

---

## 8. 의존성 주입 — placeholder + `dependency_overrides`

```python
# presentation/dependencies.py — 라우터는 "이름표"만 안다
def provide_user_service() -> UserService:
    raise NotImplementedError("UserService 의존성이 주입되지 않았습니다.")

# container.py — 실제 구현체 조립
def create_user_repository(session: AsyncSession = Depends(get_db)) -> UserRepository:
    return SqlAlchemyUserRepository(session)

def create_user_service(repository: UserRepository = Depends(create_user_repository)) -> UserService:
    return UserService(repository=repository, hasher=_password_hasher)

def wire_dependencies(app: FastAPI) -> None:
    app.dependency_overrides.update({
        provide_user_repository: create_user_repository,
        provide_user_service: create_user_service,
        provide_auth_service: create_auth_service,
    })
```

- `dependency_overrides`는 원래 테스트에서 의존성을 갈아끼우는 기능인데, 여기서는 **"인터페이스 ↔ 구현체" 연결표**로 사용합니다. 라우터 파일은 SQLAlchemy를 import하지 않습니다.
- `wire_dependencies()`를 빼먹으면 placeholder가 실행되어 `NotImplementedError` → 원인이 명확한 500 에러.
- **요청당 세션 공유:** `create_auth_service`는 `Depends(get_db)`와 `Depends(create_user_repository)`(내부에서 또 `Depends(get_db)`)를 둘 다 받습니다. FastAPI는 한 요청 안에서 같은 의존성 결과를 **캐시**하므로 `get_db`는 한 번만 실행되고, 블랙리스트 repo와 user repo는 **같은 세션**을 씁니다.
- `_password_hasher`, `_token_provider`는 상태가 없으므로 모듈 레벨 싱글턴, 세션을 가진 repository는 요청마다 새로 생성 — **수명(lifetime)에 맞춘 구분**입니다.

---

## 9. 공통 예외 처리와 응답 형식

### 9.1 예외 계층

```
SharedException(message, status_code, error_code, errors)
├── BadRequestException   400
├── UnauthorizedException 401
├── ForbiddenException    403
├── NotFoundException     404
├── ConflictException     409   ← 이메일 중복 (EMAIL_ALREADY_EXISTS)
└── ValidationException   422   ← 도메인 규칙 위반, errors={"field": ["msg"]}
```

도메인·서비스는 `HTTPException` 대신 이 예외들을 던지고, `register_exception_handlers()`가 HTTP 응답으로 바꿉니다. 그래서 도메인 계층이 FastAPI의 `HTTPException`에 의존하지 않습니다.

### 9.2 핸들러 3단계

| 핸들러 | 잡는 것 | 상태 코드 |
|---|---|---|
| `SharedException` | 비즈니스 예외 | 예외에 지정된 코드 (500 이상이면 error 로그, 미만이면 warning) |
| `RequestValidationError` | Pydantic 요청 검증 실패 | 422, `loc`를 `"email"` 같은 필드명으로 바꿔 `errors`에 담음 |
| `Exception` | 그 외 전부 | 500, 내부 정보는 숨기고 로그에만 스택 기록 |

### 9.3 `APIResponse[T]` 응답 봉투

```json
{
  "success": true,
  "code": "OK",
  "message": "회원가입이 완료되었습니다.",
  "errors": null,
  "data": { "id": "...", "email": "...", "name": "...", "role": "USER" },
  "responded_at": "2026-11-02T05:09:25Z"
}
```

`response_model=APIResponse[UserResponse]`처럼 제네릭으로 지정하면 Swagger 문서에도 `data` 내부 구조가 정확히 표시됩니다. (`/v1/auth/login`만 봉투 없이 `TokenResponse`를 그대로 반환합니다 — OAuth2 토큰 응답 형식에 맞춘 것으로 보입니다.)

### 9.4 검증 2중 구조

| 위치 | 검증 | 예시 |
|---|---|---|
| Pydantic 스키마 | 형식·길이 (빠른 1차 거름망) | `EmailStr`, `min_length=8` |
| 도메인 엔티티 | 비즈니스 규칙 (최종 책임) | `PASSWORD_REGEX` (영문+숫자+특수문자), 이름 2~20자 |

스키마만 믿으면 다른 경로(배치, 관리자 기능)로 들어온 데이터가 규칙을 우회할 수 있습니다. 그래서 규칙의 "진짜 주인"은 도메인입니다.

---

## 10. 코드에서 발견한 문제점과 개선 포인트

| # | 구분 | 위치 | 내용 | 확인 방법 |
|---|---|---|---|---|
| 1 | 버그 | `user/infrastructure/models.py:22, 25` | `default=datetime.now(timezone.utc)`가 import 시점 값으로 고정 → 모든 회원의 `created_at`이 서버 기동 시각. `onupdate`도 같은 문제 | **검증됨** (`ScalarElementColumnDefault` 확인) |
| 2 | 버그 | `auth/presentation/dependencies.py:25` | `user_repo.get_by_id(...)` 호출, 하지만 `UserRepository`에는 `find_by_id`만 있음 → `get_current_user`를 쓰는 순간 `AttributeError`(500). 아직 이 의존성을 쓰는 라우터가 없어서 드러나지 않음 | **검증됨** (`hasattr` → False) |
| 3 | 취약 | `shared/core/models.py:10-13` | `init_models()`에 `auth.infrastructure.models`가 없음. 지금은 container의 import 순서 덕분에 테이블이 생기지만, import 구조가 바뀌면 `token_blacklist` 테이블이 사라짐 | **검증됨** (현재 등록 테이블 4개 확인) |
| 4 | 설계 | `*/infrastructure/repositories.py` | Repository 안에서 commit → 유스케이스 단위 트랜잭션 불가 (`logout`은 commit 2회) | 코드 확인 |
| 5 | 개선 | `user/infrastructure/repositories.py:13, 38` | PK 조회를 `select()`로 수행 → `session.get()`이 표준 (가이드 2.3) | 코드 확인 |
| 6 | 타입 | `board/infrastructure/models.py:21-26, 64-69` | `Mapped[datetime]`인데 `nullable=True` → `Mapped[datetime \| None]`이 정확 | 코드 확인 |
| 7 | 개선 | `board/presentation/test_router.py:56-58` | 없는 board 삭제 시 `None` 처리 없음 → 500 | 코드 확인 |
| 8 | 성능 | `board/infrastructure/models.py:34-39` | `selectin` 자동 로드 때문에 `passive_deletes`가 사실상 무효, 게시판 조회마다 전체 글 로드 | **검증됨** (SQLite: `DELETE FROM posts` 발생) |
| 9 | 정리 | `user/domain/user.py:10-13, 22-25` | `EMAIL_REGEX`, `PASSWORD_REGEX`가 두 번 정의됨 | 코드 확인 |
| 10 | 정리 | `auth/infrastructure/security.py:4`, `auth/presentation/routers/v1/router.py:10` | 사용하지 않는 `import bcrypt`, `HTTPBearer`가 `dependencies.py`와 중복 생성 | 코드 확인 |
| 11 | 규칙 | `auth/application/service.py:24-31` | 탈퇴(`resign=True`) 회원도 로그인해서 토큰을 받을 수 있음 (요청 시 `get_current_user`에서만 차단) | 코드 확인 |

**#1 수정 예시** (적용 안 함)

```python
created_at: Mapped[datetime] = mapped_column(
    DateTime(timezone=True), default=lambda: datetime.now(timezone.utc), nullable=False
)
# 또는 DB에 맡기기: server_default=func.now()
```

---

## 11. 가이드에는 있지만 아직 구현하지 않은 것 — 이 구조에 넣는다면

> 아래는 가이드 내용을 **이 프로젝트의 모델(Board/Post)과 Repository 구조에 맞게 옮긴 예시**입니다. 실행하지 않은 코드입니다.

### 11.1 동적 검색 + 정렬 + 페이징 (가이드 7.4 / 8.3)

게시판 기능을 만들 때 `board/infrastructure/repositories.py`에 들어갈 모양입니다.

```python
from sqlalchemy import func, or_, select

SORT_COLUMNS = {"created_at": Post.created_at, "title": Post.title}   # 화이트리스트

async def search(self, board_id: str, keyword: str | None, category: str | None,
                 sort_by: str, order: str, page: int, size: int) -> tuple[list[Post], int]:
    conditions = [Post.board_id == board_id, Post.deleted_at.is_(None)]   # 소프트 삭제 제외
    if keyword:
        conditions.append(or_(Post.title.icontains(keyword), Post.content.icontains(keyword)))
    if category:
        conditions.append(Post.category == category)

    total = await self.session.scalar(select(func.count()).select_from(Post).where(*conditions)) or 0

    column = SORT_COLUMNS[sort_by]
    stmt = (
        select(Post).where(*conditions)
        .order_by(column.asc() if order == "asc" else column.desc(), Post.id.desc())  # 2차 정렬로 순서 고정
        .offset((page - 1) * size).limit(size)
    )
    return list((await self.session.scalars(stmt)).all()), total
```

- `Post`에는 이미 `category`(인덱스), `deleted_at`(소프트 삭제용) 컬럼이 있어서 그대로 활용할 수 있습니다.
- 카운트 쿼리에도 **같은 `conditions`** 를 넣어야 총 개수가 맞습니다 (가이드 8.3 예시는 조건 없이 전체 count).
- 정렬 컬럼을 문자열로 받아 `text()`에 넣지 않고 딕셔너리 화이트리스트로 매핑 → SQL Injection 방어.

### 11.2 N:M (가이드 6장)

게시글 태그를 붙인다면 `post_tags` 연결 테이블(`post_id` + `tag_id` 복합 PK, 둘 다 `ondelete="CASCADE"`)을 `Table`로 선언하고, `Post.tags = relationship(secondary=post_tags, lazy="selectin")`로 연결합니다. 가이드 6.3의 **Get-or-Create**(이미 있는 태그는 재사용, 없는 것만 생성)를 Repository 메서드로 옮기면 됩니다. 동시에 같은 새 태그를 만드는 요청이 들어오면 `UNIQUE` 위반이 날 수 있다는 점은 가이드에 없는 추가 고려사항입니다.

### 11.3 Raw SQL (가이드 10장)

현재 코드는 Core의 `delete()` 구문까지만 씁니다. 통계·윈도우 함수처럼 ORM으로 쓰기 어려운 쿼리가 필요해지면 `text()` + `:param` 바인딩을 Repository 안에서만 사용하고, 결과는 `result.mappings()`로 받아 도메인 객체나 응답 스키마로 변환하는 것이 이 구조와 잘 맞습니다.

---

## 12. 복습 체크리스트

- [ ] `expire_on_commit=False`를 끄지 않으면 비동기에서 어떤 에러가 나는지 설명할 수 있다
- [ ] `default=uuid.uuid4`와 `default=uuid.uuid4()`의 차이를 안다 (3.3의 `created_at` 버그)
- [ ] `default`와 `server_default`의 차이, 각각 언제 쓰는지 안다
- [ ] `session.get()`이 `select()`와 다른 점(Identity Map)을 안다
- [ ] Dirty Checking으로 UPDATE가 생성되는 흐름을 `/test/2`로 설명할 수 있다
- [ ] `selectin`과 `joined`를 관계 방향(1:N vs N:1)에 따라 고를 수 있다
- [ ] `passive_deletes=True`가 효과 없는 경우를 안다 (자식이 이미 로드된 경우)
- [ ] `create_all`이 모델 import에 의존한다는 것과 `init_models()`의 역할을 안다
- [ ] 도메인 엔티티(`User`)와 ORM 모델(`UserModel`)을 분리한 이유를 말할 수 있다
- [ ] Repository에서 commit할 때의 장단점(트랜잭션 경계)을 안다
- [ ] `dependency_overrides`로 구현체를 연결하는 방식과, 요청 안에서 세션이 공유되는 이유를 안다

---

## 부록. 이 노트에서 실제로 실행해 확인한 것

| 확인 항목 | 방법 | 결과 |
|---|---|---|
| 등록된 테이블 목록 | `import main` 후 `Base.metadata.tables` | `boards, posts, token_blacklist, users` |
| `created_at` 기본값 종류 | `UserModel.__table__.c.created_at.default` | user: 고정 값 / board: 함수 |
| `get_by_id` 존재 여부 | `hasattr(SqlAlchemyUserRepository, "get_by_id")` | `False` |
| cascade 저장·삭제 쿼리 | SQLite 메모리 DB + 동기 Session으로 Board/Post 모델 재현 | posts는 add 없이 저장됨, 삭제 시 `DELETE FROM posts` → `DELETE FROM boards` |

- PostgreSQL 실제 DB와 API 엔드포인트는 실행하지 않았습니다 (데이터를 바꾸는 `/test/*`가 있어서).
- SQLite 재현은 `BIGINT` PK 자동 증가를 위해 SQLite에서만 `INTEGER`로 컴파일하도록 우회했습니다. 관계·cascade 동작은 DB 종류와 무관한 ORM 동작이지만, PostgreSQL의 `ON DELETE CASCADE` 자체는 확인하지 않았습니다.
