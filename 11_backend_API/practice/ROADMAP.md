# FastAPI 복습 로드맵

> 기준 자료: `~/Documents/학습/fastapi-study/index.html` (FastAPI 학습 노트, 18강)
> 실습 장소: 이 `practice` 프로젝트 (Python 3.14 · FastAPI 0.162 · Pydantic 2.14 · Starlette 1.10 · SQLAlchemy 2.1.6)
> 작성일: 2026-10-27

## 이 로드맵을 쓰는 방법

학습 노트의 강의는 세 형식으로 나뉩니다. 형식마다 복습 방법을 다르게 가져가세요.

| 형식 | 강의 수 | 복습 방법 |
|---|---|---|
| **A 코드 진화형** | 9강 | 왼쪽 강의 코드만 보고 **고칠 점을 먼저 적어 본 뒤** 오른쪽 개선 코드와 맞춰 보기 |
| **B 요청 흐름 실험실형** | 8강 | **재생 버튼을 누르기 전에** 결과(응답 시간, 상태 코드, 로그 순서)를 예측하기 |
| **C 개념 카드형** | 1강 | 카드를 가리고 핵심 용어를 소리 내어 설명해 보기 |

각 단계는 다음 순서로 진행합니다.

1. **다시 보기**: 학습 노트에서 해당 강의 열기 (`lessons/<slug>.html`)
2. **핵심 정리**: 아래 "꼭 기억할 것"을 노트 없이 설명할 수 있는지 확인
3. **실습**: `practice`에서 직접 코드로 재현 (강의 코드를 복사하지 말고 빈 파일에서 시작)
4. **셀프 체크**: 질문에 먼저 답한 뒤 접힌 답 펼치기

진행 표시는 `- [ ]`를 `- [x]`로 바꾸면 됩니다.

---

## 전체 지도

| 단계 | 주제 | 강의 | 권장 분량 |
|---|---|---|---|
| 0 | 준비와 첫 실행 | welcome | 0.5일 |
| 1 | 요청과 응답 | requests, responses | 1.5일 |
| 2 | 데이터 검증과 화면 | pydantic, templates, bootstrap-template | 1.5일 |
| 3 | 비동기와 DB 기초 | async-thread, db-fundamentals | 1.5일 |
| 4 | 블로그 앱 ① 구조 잡기 | router, blog-db, blog-mvc | 2일 |
| 5 | 블로그 앱 ② 화면·업로드·비동기 DB | blog-bootstrap, asyncdb | 1.5일 |
| 6 | 운영 기능 | exception-handler, middleware, authentication | 2일 |
| 7 | 상태 관리 | signed-cookie, session-redis | 1.5일 |
| ★ | 종합 과제 | 전체 | 2일 |

---

## 강의 전체를 관통하는 6가지 주제

강의를 하나씩 따로 외우기보다, 아래 주제가 어디서 다시 나오는지 찾으며 복습하세요.

| # | 관통 주제 | 등장하는 강의 |
|---|---|---|
| 1 | **선언만으로 값을 받는다**: `Annotated[타입, Path/Query/Form/Depends]`, 파라미터를 모델 하나로 묶기 | requests, pydantic, blog-db, blog-mvc |
| 2 | **사용자 입력은 끝까지 데이터로 다룬다**: bind 파라미터, HTML escape, `\| safe` 금지, 파일 이름은 서버가 짓기 | responses, blog-db, blog-bootstrap, authentication |
| 3 | **이벤트 루프를 막지 않는다**: `async def` 안에서 동기 호출(`time.sleep`, 동기 DB 드라이버, 동기 redis)을 하면 서버 전체가 멈춤 | async-thread, asyncdb, session-redis |
| 4 | **빌린 자원은 반드시 돌려준다**: 커넥션 풀 고갈, `yield` 의존성의 정리 시점 | db-fundamentals, blog-mvc |
| 5 | **`None`과 "거짓 값"을 구분한다**: `if x:`가 아니라 `if x is not None:` | requests, pydantic, blog-bootstrap |
| 6 | **버전이 동작을 바꾼다**: Pydantic v2, FastAPI 0.113~0.150의 변화, Starlette 1.0, bcrypt 5.0 | 거의 전부 |

---

## 0단계. 준비와 첫 실행

- [ ] 다시 보기: **welcome** (C) FastAPI 소개와 첫 실행

**꼭 기억할 것**
- FastAPI의 강점은 **타입 힌트**와 **비동기(ASGI)** 두 가지에서 나온다.
- 요청 흐름: 클라이언트 → Uvicorn(ASGI 서버) → FastAPI 앱(Starlette 위) → 경로 매칭 → 경로 함수 → JSON 변환 → 응답
- 개발할 때는 `fastapi dev`(자동 재시작), 운영할 때는 `fastapi run`을 쓴다.
- `/docs`(Swagger UI), `/redoc`, `/openapi.json`은 앱을 띄우기만 하면 자동으로 생긴다.

**실습**
- [ ] 필요한 패키지 설치 (`fastapi[standard]`에 jinja2, python-multipart, httpx, fastapi-cli가 함께 들어 있음)

  ```bash
  uv add "fastapi[standard]"
  ```

  ```bash
  uv add --dev pytest
  ```

- [ ] `src/practice/main.py`에 `GET /` 하나를 만들고 `uv run fastapi dev src/practice/main.py`로 실행
- [ ] `/docs`, `/redoc`, `/openapi.json`을 열어 OpenAPI 버전(3.1.0) 확인
- [ ] `tests/test_main.py`에 `TestClient`로 `GET /` 테스트 하나 작성 → `uv run pytest`

<details><summary>셀프 체크: Uvicorn, Starlette, FastAPI는 각각 무엇을 맡나요?</summary>

Uvicorn은 HTTP 연결을 받아 ASGI 호출로 바꾸는 **서버**입니다. Starlette는 라우팅, 미들웨어, 요청·응답 객체를 제공하는 **ASGI 프레임워크**입니다. FastAPI는 Starlette 위에 **타입 힌트 기반 검증, 의존성 주입, 자동 문서**를 얹은 층입니다.
</details>

---

## 1단계. 요청과 응답

- [ ] 다시 보기: **requests** (A) Request 파라미터 다루기
- [ ] 다시 보기: **responses** (A) Response 다루기

**꼭 기억할 것**
- 경로는 **위에서부터** 매칭된다. 고정 경로(`/items/all`)를 path parameter 경로(`/items/{item_id}`)보다 먼저 선언한다.
- `Annotated[int, Path(ge=1)]`처럼 타입과 검증 규칙을 한곳에 둔다.
- **Query 파라미터 모델** (0.115+): 관련 Query를 `BaseModel` 하나로 묶고 `extra="forbid"`로 오타 파라미터를 422로 막는다.
- **Form 모델** (0.113+): classmethod 조합 없이 `Annotated[Model, Form()]`으로 바로 받는다.
- JSON 본문에는 **Content-Type 헤더가 필수**다 (0.132+). Pydantic v2에서는 `.dict()` 대신 `.model_dump()`를 쓴다.
- HTML을 직접 만들 때는 사용자 입력을 `html.escape()`로 처리한다 (XSS 방지).
- POST 처리 뒤 화면 이동은 **303** Redirect로 한다. query string은 직접 이어 붙이지 말고 인코딩한다.
- 응답 모양은 `response_model=` 대신 **반환 타입**(`-> ItemResp`)으로 선언하는 것이 권장 방식이다 (0.130+에서는 Rust 직렬화로 더 빠름).

**실습**: `src/practice/items.py`
- [ ] `/items/all`과 `/items/{item_id}`의 선언 순서를 바꿔 보고 `GET /items/all`의 응답(200 ↔ 422) 비교
- [ ] `Paging(skip, limit)` Query 모델 만들기: `limit=0`, `limt=2`(오타), `skip=-1`이 각각 어떻게 처리되는지 테스트로 고정
- [ ] `tax`가 `0`일 때와 없을 때를 구분하는 `POST /items_tax/` 만들기
- [ ] HTML 응답에 `?name=<b>hi</b>`를 넣어 escape 전후 비교
- [ ] 반환 타입으로 응답 모델을 선언하고 `/docs`에서 응답 스키마가 보이는지 확인

<details><summary>셀프 체크 1: <code>if limit:</code>이 왜 버그인가요?</summary>

`limit=0`도 거짓으로 평가돼 "값 없음"과 구분되지 않습니다. `if limit is None:`으로 비교해야 합니다. (관통 주제 5)
</details>

<details><summary>셀프 체크 2: <code>return {"limit is not provided"}</code>는 어떤 JSON이 되나요?</summary>

중괄호 안에 문자열만 있으므로 dict가 아니라 **set**입니다. 그래서 JSON **배열** `["limit is not provided"]`로 직렬화됩니다.
</details>

<details><summary>셀프 체크 3: POST 처리 후 왜 302가 아니라 303을 쓰나요?</summary>

303은 "다음 요청을 **GET으로** 보내라"는 뜻이 명확합니다. 그래서 새로고침해도 POST가 다시 전송되지 않습니다(PRG 패턴).
</details>

---

## 2단계. 데이터 검증과 화면

- [ ] 다시 보기: **pydantic** (A) Pydantic 모델
- [ ] 다시 보기: **templates** (A) Jinja2 템플릿
- [ ] 다시 보기: **bootstrap-template** (A) Bootstrap 레이아웃 구성

**꼭 기억할 것**
- `model_validator(mode="after")`는 Pydantic 2.12+에서 `self`를 받는 **인스턴스 메서드**로 쓴다. 선택 값은 **`None`인지 먼저** 확인한다.
- 선택 필드는 `str = None`이 아니라 `str | None = None`으로 선언한다. 그래야 JSON의 명시적 `null`도 받는다.
- `Field(examples=[...])`: 예시는 리스트로 넣는다 (JSON Schema 표준 키).
- `Model.model_validate_json(raw)`: JSON 파싱과 검증을 한 번에 하고, 오류도 `ValidationError` 하나로 통일된다.
- 템플릿·정적 파일 경로는 `Path(__file__).parent / "templates"`처럼 **파일 기준**으로 잡는다. 실행 위치에 기대지 않는다.
- 정적 파일 링크는 하드코딩하지 말고 `url_for('static', path=...)`로 만든다. mount 위치가 바뀌어도 링크가 따라간다.
- 템플릿을 돌려주는 경로에는 `response_class=HTMLResponse`를 붙여야 `/docs`에 text/html로 표시된다.
- 공통 레이아웃은 `include`보다 `extends` + `{% block %}`으로 한곳에 모은다.

**실습**: `src/practice/templates/`, `src/practice/models.py`
- [ ] `tax <= price` 검증기를 만들고 `tax`가 없을 때 오류가 나지 않는지 테스트
- [ ] 같은 모델을 Form 모델로 받아, 검증 실패가 자동으로 422가 되는지 확인
- [ ] `layout/base.html`(navbar, footer, `{% block content %}`)과 이를 `extends`하는 `index.html` 만들기
- [ ] 프로젝트 상위 폴더에서 서버를 실행해도 템플릿을 찾는지 확인

<details><summary>셀프 체크: Jinja2의 자동 escape를 끄는 <code>| safe</code>는 언제 써도 되나요?</summary>

서버가 직접 만든, 이미 안전하다고 확실한 HTML에만 씁니다. 사용자 입력이 섞인 값에 쓰면 XSS가 됩니다. 줄바꿈 표시처럼 일부만 HTML로 바꿔야 할 때는 먼저 escape한 뒤 `Markup`으로 감쌉니다. (관통 주제 2)
</details>

---

## 3단계. 비동기와 DB 기초

- [ ] 다시 보기: **async-thread** (B) 비동기와 스레드풀
- [ ] 다시 보기: **db-fundamentals** (B) DB 연결과 커넥션 풀

**꼭 기억할 것**

| 선언 | 안에서 호출 | 결과 |
|---|---|---|
| `async def` | `await asyncio.sleep()` | 이벤트 루프에서 동시 처리 ✅ |
| `async def` | `time.sleep()` (동기) | **이벤트 루프 전체가 멈춤** ❌ |
| `def` | `time.sleep()` (동기) | 스레드풀에서 실행 ✅ (단, 풀 크기에 한계가 있음) |

- 비동기 버전이 없는 동기 라이브러리를 써야 한다면 엔드포인트를 **`def`**로 선언하거나 `run_in_threadpool`을 쓴다.
- 스레드풀은 무한하지 않다. 동시 요청이 풀 크기를 넘으면 대기열이 생긴다.
- DB 작업 순서: **연결 얻기 → SQL 실행 → 결과 꺼내기 → 연결 반납**
- SQL과 값은 분리한다: `text("... WHERE id = :id")` + 파라미터
- 커넥션 풀 설정: `pool_size`(상시 연결 수), `max_overflow`(추가 허용 수), `pool_timeout`(기다리는 시간). **반납하지 않으면** `pool_size + max_overflow` 다음 요청부터 timeout으로 실패한다.
- 접속 정보(비밀번호)는 코드에 적지 않고 환경 변수로 받는다.

**실습**: `src/practice/async_lab.py`, `src/practice/db_lab.py`
- [ ] `/task`(1초 대기)와 `/quick`을 만들고, 대기 방식 세 가지(`async+time.sleep`, `async+await`, `def+time.sleep`)마다 `/quick` 응답 시간 재기
- [ ] 요청 50개를 동시에 보내 `def` 방식과 `async+await` 방식의 총 소요 시간 비교 (`httpx.AsyncClient` + `asyncio.gather`)
- [ ] SQLite 파일 DB로 엔진 만들기 (`pool_size=2, max_overflow=1, pool_timeout=2`). 연결을 닫지 않고 5번 빌려 몇 번째에서 실패하는지 확인

> 강의는 MySQL을 썼습니다. 복습할 때는 별도 설치가 필요 없는 **SQLite 파일 DB**로 충분합니다. SQLAlchemy 2.x에서는 파일 기반 SQLite도 `QueuePool`을 써서 풀 고갈 실험이 똑같이 됩니다. MySQL과 똑같이 맞추고 싶다면 Docker로 MySQL을 띄우세요.

<details><summary>셀프 체크: 스레드를 늘리면 CPU 계산이 빨라지나요?</summary>

아닙니다. 스레드풀은 **기다리는 작업**(I/O)을 겹쳐서 처리할 때 효과가 있습니다. CPU 계산은 GIL 때문에 스레드를 늘려도 빨라지지 않습니다.
</details>

---

## 4단계. 블로그 앱 ① 구조 잡기

- [ ] 다시 보기: **router** (A) APIRouter로 나누기
- [ ] 다시 보기: **blog-db** (A) 블로그 DB 처리
- [ ] 다시 보기: **blog-mvc** (B) MVC 구조와 의존성 주입

**꼭 기억할 것**
- 리팩터링의 기본은 **파일을 나눠도 API 주소(계약)는 그대로** 두는 것이다. prefix 이름과 끝 슬래시를 원본과 맞춘다.
- `@router.post("")`는 prefix 그대로가 주소가 되고, `"/"`는 끝 슬래시가 붙는다. 슬래시가 다르게 들어오면 307로 안내된다.
- 구조: `routes/`(Controller) · `services/`(비즈니스 로직 + SQL) · `schemas/`(Pydantic) · `templates/`(View)
- **글 저장도 bind 파라미터로** 처리한다. f-string INSERT는 작은따옴표 하나에도 깨진다.
- 없는 글을 조회하면 404가 나와야 한다. `try`로 감싸는 범위는 **실패할 수 있는 DB 호출만**으로 좁혀서, `HTTPException(404)`가 500으로 바뀌지 않게 한다.
- 쓰기 작업은 `commit()`해야 반영된다.
- `Depends`는 FastAPI가 대신 호출해 주는 함수다. `yield`로 연결을 넘겨주는 의존성은 정리 코드가 **언제** 실행되는지가 중요하다(`scope="function"` 옵션 비교).

**실습**: `src/practice/blog/` (SQLite)
- [ ] `routes/blog.py`, `services/blog_svc.py`, `schemas/blog.py`, `db.py`로 나누어 목록·조회·생성·수정·삭제 구현
- [ ] `get_conn()`을 `yield` 의존성으로 만들고, 연결을 빌리고 반납하는 시점에 로그를 찍어 응답 전송과의 순서 확인
- [ ] 제목에 `O'Brien's post`를 넣어 저장되는지 테스트
- [ ] 없는 글 `GET /blogs/999`가 404인지 테스트
- [ ] 본문 줄바꿈만 `<br>`로 바꾸고 나머지는 escape되는지 확인

<details><summary>셀프 체크: 서비스 계층을 나누면 무엇이 좋아지나요?</summary>

경로 함수는 요청·응답 처리만 맡고, SQL과 로직은 서비스에 모입니다. 그래서 서비스를 HTTP 없이 단위 테스트할 수 있고, 같은 로직을 여러 경로에서 재사용할 수 있습니다. 다만 blog-mvc 강의가 보여 주듯, 구조를 나눈다고 f-string SQL 같은 **기존 버그가 사라지지는 않고 서비스로 옮겨 갈 뿐**입니다.
</details>

---

## 5단계. 블로그 앱 ② 화면·업로드·비동기 DB

- [ ] 다시 보기: **blog-bootstrap** (A) 블로그 화면 꾸미기와 이미지 업로드
- [ ] 다시 보기: **asyncdb** (B) 비동기 DB 처리

**꼭 기억할 것**
- 파일 업로드 form에는 `enctype="multipart/form-data"`가 필요하다. `UploadFile`의 `filename`, `content_type`, `file`을 쓴다.
- FastAPI 0.150+: 파일을 고르지 않고 제출하면 `None`이 들어온다. **`is not None`을 먼저** 확인한다.
- 업로드 검사: 이미지 Content-Type만 허용하고, 저장 파일 이름은 **서버가 짓는다**(사용자 파일 이름을 경로에 쓰지 않는다). 폴더는 `mkdir(exist_ok=True)`로 만든다.
- HTML form은 GET과 POST만 보낼 수 있다 (→ 6단계 미들웨어로 연결).
- 비동기 DB: 드라이버를 비동기용으로 바꾸고(`mysql+aiomysql://`, 실습에서는 `sqlite+aiosqlite://`), `create_async_engine` + `await`를 쓴다.
- `async def` 안에서 동기 엔진을 쓰면 3단계의 `time.sleep`과 똑같이 이벤트 루프를 막는다. (관통 주제 3)
- 접속 URL을 print하면 비밀번호가 로그에 남는다.

**실습**
- [ ] 비동기 SQLite 드라이버 설치

  ```bash
  uv add aiosqlite
  ```

- [ ] 4단계 블로그에 이미지 업로드 추가: 이미지 없이 저장, `memo.txt` 업로드, 정상 이미지 업로드를 각각 테스트
- [ ] 서비스를 `AsyncEngine`으로 옮기고, 느린 쿼리가 도는 동안 `/quick` 응답 시간을 동기 엔진과 비교 (SQLite에는 `SLEEP()`이 없으므로 쿼리 사이에 `await asyncio.sleep(0.5)`로 대체)

<details><summary>셀프 체크: 경로 함수를 async로 바꿨는데도 빨라지지 않는다면 무엇을 의심해야 하나요?</summary>

안에서 호출하는 라이브러리(DB 드라이버, HTTP 클라이언트, redis 등)가 **동기**인지 확인합니다. `await`할 수 없는 호출이 하나라도 있으면 그동안 이벤트 루프가 멈춥니다.
</details>

---

## 6단계. 운영 기능

- [ ] 다시 보기: **exception-handler** (B) 예외 핸들러
- [ ] 다시 보기: **middleware** (B) 미들웨어와 CORS
- [ ] 다시 보기: **authentication** (A) 비밀번호 해싱과 회원가입

**꼭 기억할 것**
- `app.add_exception_handler(StarletteHTTPException, ...)`로 등록해야 라우터에 없는 경로의 404까지 잡힌다.
- `RequestValidationError`는 Pydantic 오류 목록이다. `type`과 `ctx`를 보고 필드별 한글 메시지를 만들 수 있다.
- **화면 요청과 API 요청을 구분**한다. 모든 오류를 HTML로 바꾸면 `fetch`로 부르는 API(삭제 버튼)가 `response.json()`에서 깨진다. API 요청에는 `fastapi.exception_handlers`의 기본 핸들러를 재사용한다.
- 422 상수의 새 이름은 `HTTP_422_UNPROCESSABLE_CONTENT`이다.
- 미들웨어: `dispatch(request, call_next)`로 요청 전후에 끼어든다. 더 낮은 수준에서는 `scope`, `receive`, `send`를 다룬다.
- HTML form에서 PUT을 보내려면 `?_method=PUT`을 미들웨어에서 변환한다. 이때 다른 query가 붙은 요청까지 건드리지 않게 조건을 정확히 건다.
- **CORS**: 출처는 프로토콜·도메인·포트가 모두 같아야 같은 출처다. 브라우저는 OPTIONS(preflight)로 먼저 물어본다. 같은 CORS 설정이 **Starlette 1.0(2026-02) 전후로 정반대 의미**가 된 사례가 있으니 실제 응답 헤더로 확인한다.
- 비밀번호는 암호화가 아니라 **해싱**한다. `passlib`는 관리가 멈췄고 bcrypt 5.0과 충돌한다. 공식 문서의 현재 방식은 **`pwdlib` + Argon2**다.
- bcrypt는 **앞 72바이트만** 쓴다(한글 26자면 78바이트). 최대 길이는 알고리즘 한계가 아니라 정책(예: 128자)으로 정한다.
- 로그인 실패 메시지는 "이메일이 없음"과 "비밀번호 틀림"을 **같게** 하고, 없는 이메일도 `DUMMY_HASH`로 같은 시간만큼 검증한다.

**실습**
- [ ] 해싱 라이브러리 설치

  ```bash
  uv add "pwdlib[argon2]"
  ```

- [ ] 블로그에 HTML/JSON을 구분하는 예외 핸들러 추가 (`Accept` 헤더 또는 경로 prefix로 구분)
- [ ] `?_method=PUT` 미들웨어를 만들고, `?from=list`처럼 다른 query가 붙은 POST는 그대로 두는지 테스트
- [ ] `CORSMiddleware`를 `allow_origins=["http://localhost:3000"]`, `allow_credentials=True`로 설정하고 다른 출처에서 보낸 요청의 응답 헤더 확인
- [ ] 회원가입/로그인 구현: `O'Brien` 이름 가입, 두 가지 로그인 실패의 메시지가 같은지 테스트

<details><summary>셀프 체크: CORS는 서버를 공격으로부터 보호하나요?</summary>

아닙니다. CORS는 **브라우저**가 다른 출처의 JavaScript에게 응답을 **보여 줄지** 정하는 규칙입니다. curl 같은 도구에는 적용되지 않으므로, 서버 측 인증·인가는 따로 해야 합니다.
</details>

---

## 7단계. 상태 관리

- [ ] 다시 보기: **signed-cookie** (B) 쿠키와 Signed Cookie
- [ ] 다시 보기: **session-redis** (B) Redis로 세션 관리하기

**꼭 기억할 것**
- HTTP는 상태가 없다. 쿠키는 서버가 내려 주고 브라우저가 매 요청에 다시 보내는 작은 값이다.
- 세션 쿠키(브라우저 종료 시 삭제)와 영구 쿠키(`max_age`/`expires`)를 구분한다.
- 서명 쿠키(`SessionMiddleware`)는 **변조는 막지만 내용은 보인다**. 민감한 정보를 넣지 않는다.
- 서명 쿠키의 한계: 로그아웃 전에 저장해 둔 쿠키를 다시 보내면 통한다. 그래서 **쿠키에는 세션 ID만** 두고 정보는 서버(Redis)에 둔다.
- `secret_key`가 비어 있으면 키가 문자열 `'None'`이 될 수 있다. 키가 없으면 **시작하지 않게** 한다(fail fast). 운영에서는 `https_only=True`로 설정한다.
- Starlette 1.0+에서 세션 만료 동작이 바뀌었다. 활동 중 만료를 연장하려면 따로 처리한다.
- 미들웨어 `dispatch`는 `async def`이므로 Redis도 **`redis.asyncio`**를 쓴다. (관통 주제 3)
- **세션 고정 공격**: 처음 보는 세션 ID는 받아들이지 말고, 로그인할 때 새 세션 ID를 발급한다.

**실습**
- [ ] 세션 관련 패키지 설치 (Redis 서버는 `brew install redis` 또는 Docker)

  ```bash
  uv add itsdangerous redis
  ```

- [ ] `SessionMiddleware`로 로그인 상태 유지 → 쿠키 값을 디코딩해 내용이 보이는지 확인
- [ ] Redis 세션 미들웨어 직접 구현: 로그인 시 새 ID 발급, 로그아웃 시 Redis에서 삭제, 모르는 ID는 무시
- [ ] 로그아웃 전에 저장한 쿠키로 요청하면 거부되는지 테스트

<details><summary>셀프 체크: 서명 쿠키와 Redis 세션 중 "강제 로그아웃"이 가능한 쪽은?</summary>

Redis 세션입니다. 서버가 Redis에서 세션을 지우면 그 ID는 바로 무효가 됩니다. 서명 쿠키는 정보가 클라이언트에 있으므로, 서명 키를 바꾸지 않는 한 만료 전까지 유효합니다.
</details>

---

## ★ 종합 과제: 미니 블로그 완성

1~7단계 실습을 하나의 앱으로 합칩니다. 강의 노트가 모든 강의에서 "같은 pytest를 강의 코드와 개선 코드에 똑같이 돌린" 것처럼, **테스트를 계약으로** 삼아 진행합니다.

- [ ] 회원가입·로그인(pwdlib) → Redis 세션 → 글 CRUD(비동기 DB, bind 파라미터) → 이미지 업로드 → HTML/JSON 예외 처리 → CORS
- [ ] 관통 주제 6가지마다 이를 확인하는 테스트를 최소 1개씩 작성
- [ ] `/docs`에서 모든 경로의 요청·응답 스키마가 맞게 보이는지 확인
- [ ] 마지막 점검: `async def` 안의 동기 호출, f-string SQL, `| safe`, `if x:`로 쓴 None 검사가 남아 있는지 검색

  ```bash
  grep -rnE "time\.sleep|f\"(INSERT|UPDATE|DELETE|SELECT)|\| ?safe|if [a-z_.]+:$" src/
  ```

---

## 진행 기록

| 날짜 | 단계 | 한 일 | 헷갈린 점 |
|---|---|---|---|
|  |  |  |  |
