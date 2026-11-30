# APIRouter · 미들웨어 · 로깅: 기존 코드 vs 개선 코드 (chapter04-1)

> 강의 자료(Sparta, APIRouter로 코드 나누기 / 미들웨어 / 로깅 모듈화)와 현재 프로젝트 코드(`chapter04-1/src/main.py`, `order/presentation/router.py`, `board/presentation/router.py`)를 비교하고, 개선점을 **기존 → 개선 → 이유** 묶음으로 정리했습니다.
>
> - 환경: Python 3.14.6 / FastAPI 0.162.0 / Starlette 1.10.0 / Pydantic 2.14.1 / uvicorn 0.54.0
> - 형식은 `2026-10-30-code-comparison.md`(chapter04-2, 파일 업로드 편)를 따랐습니다.
> - 이 문서는 프로젝트 코드를 **수정하지 않았습니다.** 개선 코드는 스크래치 폴더에 복사본을 만들어 실제 `uvicorn`으로 띄워 검증했습니다.

---

## 0. 한눈에 보기

| # | 구분 | 항목 | 동작 변화 | 우선순위 |
|---|------|------|-----------|----------|
| 1-1 | 버그 | `PATCH /v1/order/{id}/change`가 `{"status": ...}` JSON을 받지 못함 (422) | 있음 (버그 수정) | 높음 |
| 1-2 | 정리 | 경로 변수 `id`가 내장 함수 `id`를 가림 / 미사용 import / 디버그 코드 | 거의 없음 | 낮음 |
| 2-1 | 라우터 | 공통 접두사 `/v1`이 라우터마다 반복됨 | 없음 (URL 동일) | 중간 |
| 2-2 | 의존성 | 토큰 검증: 비교 방식, 하드코딩, 누락 시 응답 코드 | 약간 있음 | 중간 |
| 3-1 | 미들웨어 | 실행 순서 주석에 `TrustedHost`가 빠져 있음 | 없음 (설명 정확도) | 중간 |
| 3-2 | 미들웨어 | 강의 4.3의 처리 시간 측정(`X-Process-Time`)이 없음 | 있음 (헤더 추가) | 중간 |
| 3-3 | 로깅 | 로그 서식 없음 + 로거 이름이 임의 문자열 | 있음 (로그 모양) | 중간 |
| 4-x | 최신 문법 | `Annotated`, 지연 포맷 로깅, import 정렬 | 거의 없음 | 낮음 |

**읽는 순서 추천:** 1-1은 지금 API가 실제로 못 쓰는 상태라 가장 먼저 보세요. 3번(미들웨어)은 강의 2장의 핵심 내용과 직접 연결됩니다. 4번은 동작은 같고 표현만 현대화한 것이라 나중에 적용해도 됩니다.

---

## 대응표: 강의 코드 ↔ 현재 코드

현재 프로젝트는 강의의 "배송 시스템(users/deliveries)"을 그대로 따라 하지 않고, **주문/게시판 뼈대**로 같은 개념을 연습한 구조입니다. 개념별로 어디까지 구현했는지 먼저 정리했습니다.

| 강의 개념 | 강의 코드 | 현재 코드 | 상태 |
|-----------|-----------|-----------|------|
| `APIRouter(prefix, tags)` (1.1) | `/users`, `/deliveries` | `/v1/order`(주문), `/v1/board`(게시판) | ✅ 구현 |
| `include_router` 통합 (1.2) | `main.py`에서 2개 통합 | `main.py`에서 2개 통합 | ✅ 구현 |
| 라우터 전체 `dependencies=[Depends()]` (1.3) | `/admin` 라우터 예시 | `order` 라우터에 `verify_secret_token` | ✅ 구현 |
| 사용자 정의 미들웨어 (2.2) | 처리 시간 측정 1개 | `middleware1`, `middleware2` (순서 확인용 데모) | ✅ 구현 (목적이 다름) |
| `TrustedHostMiddleware` (2.2) | `allowed_hosts=["127.0.0.1","localhost"]` | 동일 | ✅ 구현 |
| 미들웨어 실행 순서 (2.3) | 나중에 등록 = 바깥쪽 | 주석으로 순서를 직접 기록 | ✅ 구현 (실측으로 맞음 확인) |
| `logging.basicConfig` 한 번 + `getLogger` (4장) | 서식 지정 + `delivery_system.*` 로거 | `basicConfig(level=INFO)`만, 로거 이름 `MIDDLEWARE`, `TEST` | ⚠️ 부분 구현 |
| Pydantic 스키마 (4.1) | `schemas/delivery.py` | 없음 | ❌ 아직 |
| 실제 비즈니스 로직 / 인메모리 DB (4.2) | `user_db`, `delivery_db` | 모든 엔드포인트가 `pass` | ❌ 아직 (뼈대 단계) |
| `X-Process-Time` 헤더 (4.3) | 있음 | 없음 | ❌ 아직 |
| 폴더 구조 (3.2) | `routers/users.py` (기능 파일) | `order/presentation/router.py` (도메인 폴더 + 계층) | 다름 (아래 참고) |

**폴더 구조는 다르지만 틀린 것이 아닙니다.** 강의는 `routers/` 아래에 기능별 파일을 두는 단순한 구조이고, 현재 코드는 `order/`, `board/` 같은 **도메인 단위 폴더** 안에 `presentation/`(API 계층)을 두는 구조입니다. 앞으로 `domain/`, `application/` 등을 추가할 계획이라면 현재 구조가 더 확장하기 쉽습니다. 다만 `uvicorn main:app --app-dir src`로 실행해야 `from order.presentation.router import ...`가 동작한다는 점은 같습니다.

**이미 잘 된 부분:**

- 라우터 수준 `dependencies=[Depends(verify_secret_token)]`로 보안 검증을 한 번만 선언했습니다. (강의 1.3과 같은 방식)
- 가장 안쪽에서 바깥쪽으로 등록하는 순서를 이해하고 `TrustedHostMiddleware`를 **마지막에** 등록했습니다.
- `x_token: str | None`처럼 `Optional` 대신 최신 유니온 문법을 이미 쓰고 있습니다.
- `Path(description=...)`, `description=` 인자로 `/docs` 설명을 채웠습니다.

---

## 1. 버그 · 정확성

### 1-1. `PATCH .../change`가 `{"status": "SHIPPED"}`를 받지 못함 (직접 재현함)

**기존 코드**

```python
"""
PATCH /v1/order/{id}/change -> 주문상태 변경, Body {status:....}
"""

@router.patch("/{id}/change")
async def change_order(
    id: int = Path(description="주문번호"),
    status: str = Body(description="변경할 주문상태")
):
    pass
```

**개선 코드**

```python
class OrderStatusChangeRequest(BaseModel):
    status: str = Field(description="변경할 주문상태")


@router.patch("/{order_id}/change", description="주문상태 변경")
async def change_order(
    order_id: Annotated[int, Path(description="주문번호")],
    body: OrderStatusChangeRequest,
):
    pass
```

**왜 바꾸나**

주석은 Body를 `{status: ...}` 형태로 의도하지만, 실제로는 다음과 같이 동작합니다. (확인함: 실제 서버에 `curl`)

| 요청 본문 | 기존 코드 | 개선 코드 |
|-----------|-----------|-----------|
| `{"status":"SHIPPED"}` | **422** `Input should be a valid string` | **200** |
| `"SHIPPED"` (따옴표 붙은 문자열 하나) | 200 | 422 |

- FastAPI는 **본문(Body) 파라미터가 하나뿐이면** 그 값 자체를 본문으로 기대합니다. `{"status": ...}`처럼 키로 감싸려면 `Body(embed=True)`가 필요합니다.
- `/openapi.json`의 요청 스키마도 기존 코드는 `{'type': 'string'}`이었고, 개선 코드는 `OrderStatusChangeRequest` 객체입니다. `/docs`에서도 입력 예시가 `"string"` 대신 `{"status": "string"}`로 보입니다.
- 방법은 두 가지입니다. `Body(embed=True)`로 최소 수정하거나(확인함: `{"status":"SHIPPED"}` 200, 문자열 본문 422), **Pydantic 모델**로 바꾸는 것입니다. 모델을 쓰면 나중에 필드를 추가하거나 `Field(min_length=...)` 같은 검증을 붙이기 쉬워서 개선 코드는 모델로 했습니다. 강의 4.1에서 스키마를 먼저 정의하는 이유와 같습니다.
- 파라미터 이름이 `status`면 나중에 `from fastapi import status`를 하는 순간 이름이 겹칩니다. 요청 모델의 필드로 옮기면 이 문제도 사라집니다.

---

### 1-2. 자잘한 정리

**기존 코드**

```python
import logging
import logging.config                      # 사용하지 않음
from fastapi import APIRouter, Path, Body, Header, HTTPException, Depends

@router.get("/{id}")
async def get_order_view(id: int = Path(description="주문번호")):pass
```

**개선 코드**

```python
import logging
import secrets
from typing import Annotated

from fastapi import APIRouter, Depends, Header, HTTPException, Path, status
from pydantic import BaseModel, Field

@router.get("/{order_id}", description="주문 상세보기")
async def get_order_view(
    order_id: Annotated[int, Path(description="주문번호")],
):
    pass
```

**왜 바꾸나**

- `import logging.config`는 코드 어디에서도 쓰이지 않습니다. (`logging.config.dictConfig`를 쓸 계획이 아니라면 지워도 됩니다.)
- 경로 변수 `id`는 파이썬 내장 함수 `id()`를 가립니다. 지금은 문제가 없지만 `id(obj)`를 쓰려는 순간 헷갈립니다. `order_id`, `post_id`처럼 도메인 이름을 붙이면 `/docs`의 파라미터 이름도 더 명확해집니다. URL 모양(`/v1/order/1`)은 그대로입니다. (확인함: 경로/태그 목록이 원본과 동일, 파라미터 이름만 변경)
- `test_fun`과 `Depends(test_fun)`은 "라우터 의존성이 엔드포인트 의존성보다 먼저 실행되는지" 보려는 실험으로 보입니다. 결과적으로 확인이 됩니다. (아래 2-2의 확인 참고) 개선 코드에는 학습 기록으로 남겨 두었습니다. 학습이 끝나면 지워도 됩니다.
- `async def ...(...):pass`처럼 정의와 `pass`를 한 줄에 쓰는 것은 PEP 8 스타일에 맞지 않아 줄을 나눴습니다. 본문이 비어 있는 뼈대 단계라는 점은 그대로입니다.

---

## 2. 라우터 · 의존성 (강의 1장 대비)

### 2-1. 공통 접두사 `/v1`을 `include_router`에서 한 번만 붙이기

**기존 코드**

```python
# order/presentation/router.py
router = APIRouter(prefix="/v1/order", tags=["주문"], dependencies=[...])

# board/presentation/router.py
router = APIRouter(prefix="/v1/board", tags=['게시판'])

# main.py
app.include_router(order_router)
app.include_router(board_router)
```

**개선 코드**

```python
# order/presentation/router.py
router = APIRouter(prefix="/order", tags=["주문"], dependencies=[...])

# board/presentation/router.py
router = APIRouter(prefix="/board", tags=["게시판"])

# main.py
app.include_router(order_router, prefix="/v1")
app.include_router(board_router, prefix="/v1")
```

**왜 바꾸나**

- 강의 1.2의 표처럼, `include_router`의 `prefix`는 하위 라우터 접두사 **앞에** 합쳐집니다. 버전(`/v1`)처럼 모든 도메인에 공통인 값은 통합 지점에서 한 번만 쓰면 `/v2`로 올릴 때 한 줄만 바꾸면 됩니다.
- 결과 URL은 동일합니다. (확인함: 개선본 OpenAPI 경로가 `/v1/board`, `/v1/order`, `/v1/order/{order_id}`, ... 로 기존과 같은 모양)
- 이건 **선택**입니다. 도메인마다 버전이 달라질 수 있다면 기존처럼 라우터 안에 두는 것이 맞습니다.

---

### 2-2. 토큰 검증 함수

**기존 코드**

```python
# 요청 헤더명 X-TOKEN
def verify_secret_token(x_token: str | None= Header(None)):
    if x_token != "secret":
        raise HTTPException(status_code=403, detail="토큰이 잘못되었습니다.")
```

**개선 코드**

```python
SECRET_TOKEN = "secret"  # 실습용 고정값. 실제 서비스에서는 환경변수/설정으로 분리


def verify_secret_token(x_token: Annotated[str | None, Header()] = None) -> None:
    if x_token is None or not secrets.compare_digest(
        x_token.encode(), SECRET_TOKEN.encode()
    ):
        raise HTTPException(
            status.HTTP_403_FORBIDDEN, detail="토큰이 잘못되었습니다."
        )
```

**왜 바꾸나**

- **동작 확인 (기존 코드는 이미 잘 동작함):** 토큰이 없거나 틀리면 403, 맞으면 통과하고, 그 경우에만 `test_fun`이 호출됩니다. 403 요청에서는 `test_fun()` 로그가 **한 줄도 없었습니다.** 즉 라우터 수준 의존성이 엔드포인트 의존성보다 먼저 실행된다는 강의 1.2의 설명이 맞습니다. (확인함)
- **누락 시 응답 코드가 강의와 다름:** 강의의 `Header(...)`(필수)는 헤더가 없으면 FastAPI가 **422**를 돌려줍니다. (확인함) 현재 코드의 `Header(None)`은 헤더가 없어도 함수까지 들어와서 **403**이 나옵니다. 보안 검증에서는 "헤더 없음"과 "토큰 틀림"을 같은 403으로 묶는 현재 방식이 오히려 자연스럽습니다. 그래서 개선 코드도 `= None`을 유지하고 `x_token is None` 검사를 명시했습니다. (엄밀히는 인증 정보가 아예 없는 경우 `401`이 더 정확하다는 관례도 있지만, 강의 코드도 403을 쓰므로 맞췄습니다.)
- **`secrets.compare_digest`:** `!=`는 앞에서부터 비교해 다르면 바로 끝나서, 이론적으로 응답 시간 차이로 토큰을 추측하는 공격(타이밍 공격)에 취약합니다. `compare_digest`는 비교 시간이 일정합니다. (이 설명은 일반 지식이며 이번에 측정하지는 않았습니다.)
- **`.encode()`가 필요한 이유 (직접 확인함):** `compare_digest`에 `str`을 그대로 넣었을 때, 헤더에 `sécret`처럼 ASCII가 아닌 문자가 있으면 `TypeError: comparing strings with non-ASCII characters is not supported`가 발생해 **500**이 됩니다. `bytes`로 바꿔 비교하면 403으로 정상 거부됩니다. (개선 코드 시나리오 J에서 403 확인)
- **하드코딩:** `"secret"`이 코드에 박혀 있으면 저장소에 그대로 올라갑니다. 실습에서는 괜찮지만 상수로 빼 두면 나중에 환경변수로 바꾸기 쉽습니다.
- 변경 지점이 작아서 **우선순위는 중간**으로 두었습니다. 1-1 같은 버그가 아니라 습관의 문제입니다.

---

## 3. 미들웨어 (강의 2장 대비)

### 3-1. 실행 순서는 정확하지만, 주석에 `TrustedHost`가 없음 (직접 확인함)

**기존 코드**

```python
# 요청 -> middleware2() -> middleware1() -> 호출 -> 요청처리
# -> middleware1() -> middleware2() -> 응답처리 -> 응답
@app.middleware("http")
async def middleware1(...): ...

@app.middleware("http")
async def middleware2(...): ...

app.add_middleware(TrustedHostMiddleware, allowed_hosts=["localhost", "127.0.0.1"])
```

**개선 코드**

```python
# 실제 실행 순서 (나중에 등록한 것이 바깥쪽):
# 요청 -> TrustedHost -> measure_time -> middleware2 -> middleware1 -> 라우터
#      -> middleware1 -> middleware2 -> measure_time -> TrustedHost -> 응답
```

**왜 바꾸나**

- 서버 로그로 확인한 순서입니다. (확인함)

  ```
  middleware2()의 요청 처리전
  middleware1()의 요청 처리전
  middleware1()의 응답 처리 전
  middleware2()의 응답 처리 전
  ```

  나중에 등록한 `middleware2`가 먼저 실행되므로 주석 순서는 맞습니다. 강의 Q2의 설명과도 일치합니다.
- 다만 `TrustedHostMiddleware`는 **가장 마지막에 등록**했으므로 이 둘보다 더 바깥쪽입니다. 그래서 허용되지 않은 Host로 요청하면 (`Host: evil.com`) **400 `Invalid host header`**가 나오고, 그때는 **middleware1/2의 로그가 한 줄도 찍히지 않습니다.** (확인함: 로그 줄 수 변화는 uvicorn 접근 로그 1줄뿐)
- 같은 이유로, 안쪽 미들웨어에서 응답에 붙이는 헤더는 **TrustedHost가 거부한 응답에는 붙지 않습니다.** 개선본에서 `X-Process-Time`은 정상 응답과 403/422 응답에는 있고, 400(잘못된 Host) 응답에는 없었습니다. (확인함)
- 강의 2.4의 표에서 "글로벌 미들웨어는 문서 페이지 포함 모든 경로"라는 설명도 확인했습니다. `/docs`를 요청했을 때 `middleware1/2` 로그가 찍혔습니다. (확인함)

---

### 3-2. 처리 시간 측정 미들웨어 추가 (강의 4.3)

**기존 코드**

```python
# main.py에는 순서 확인용 middleware1/2만 있고, 응답 헤더에 처리 시간이 없음
```

**개선 코드**

```python
@app.middleware("http")
async def measure_time(request: Request, call_next):
    start = time.perf_counter()
    response = await call_next(request)
    elapsed = time.perf_counter() - start
    response.headers["X-Process-Time"] = f"{elapsed:.6f}s"
    logger.info(
        "%s %s -> %s (%.6fs)",
        request.method,
        request.url.path,
        response.status_code,
        elapsed,
    )
    return response
```

**왜 바꾸나**

- 강의 4.3의 핵심 예제입니다. 현재 코드의 `middleware1/2`는 순서 실험용이라 요청/응답을 가로채서 **무언가를 하는** 코드는 아직 없습니다. 전처리(시간 기록), 후처리(헤더 추가)를 모두 쓰는 예제가 있어야 "미들웨어가 양방향에 개입한다"는 2.1의 설명을 직접 볼 수 있습니다.
- 강의는 `time.time()`을 쓰지만 소요 시간 측정에는 `time.perf_counter()`가 더 적합합니다. `time.time()`은 시스템 시계가 조정되면 값이 뒤로 갈 수 있습니다. (일반 지식이며 이번에 측정하지 않음)
- 로그에 `response.status_code`를 같이 남기면 403, 422도 한눈에 보입니다. 실제 로그: `GET /v1/order -> 403 (0.001089s)`, `PATCH /v1/order/1/change -> 422 (0.001656s)` (확인함)
- 이 미들웨어를 `middleware2` **뒤에** 등록한 이유: 나중에 등록할수록 바깥쪽이라 `middleware1/2`의 처리 시간까지 포함해서 잽니다. 위치를 바꾸면 측정 범위가 달라집니다.

---

### 3-3. 로그 서식 정의 + 로거 이름 체계

**기존 코드**

```python
# main.py
logging.basicConfig(level=logging.INFO)
logger = logging.getLogger("MIDDLEWARE")

# order/presentation/router.py
logger = logging.getLogger("TEST")
```

**개선 코드**

```python
# main.py: 서식은 여기서 단 한 번
logging.basicConfig(
    level=logging.INFO,
    format="%(asctime)s [%(levelname)s] (%(name)s) - %(message)s",
    datefmt="%Y-%m-%d %H:%M:%S",
)
logger = logging.getLogger(__name__)

# order/presentation/router.py: 서식 설정 없이 이름만
logger = logging.getLogger(__name__)
```

**왜 바꾸나**

- 강의 4장의 핵심은 "서식은 `main.py`에서 한 번, 하위 파일은 `getLogger`만"입니다. 현재 코드는 이 구조 자체는 지켰습니다. (`router.py`에는 `basicConfig`가 없음) 다만 `format=`이 없어서 `INFO:MIDDLEWARE:...`처럼 시각이 안 나옵니다. 개선 후에는 `2026-10-30 12:13:05 [INFO] (main) - ...`로 나옵니다. (확인함)
- 하위 로거에서 `getLogger(__name__)`을 쓰면 **어느 파일에서 찍힌 로그인지** 이름이 자동으로 따라옵니다. 개선 후 로그: `(order.presentation.router) - test_fun() 호출`. (확인함) `"TEST"`, `"MIDDLEWARE"` 같은 임의 문자열은 파일이 늘어나면 어디서 나온 로그인지 알기 어렵습니다.
- 강의 코드는 `delivery_system.users`처럼 점(`.`)으로 계층을 만듭니다. `__name__`을 쓰면 `order.presentation.router`처럼 폴더 구조가 곧 계층이 되므로 따로 이름을 관리하지 않아도 됩니다.
- 하위 파일에서 따로 `basicConfig`를 호출하지 않아도 같은 서식이 적용되는 이유는, 모든 로거의 로그가 루트 로거로 전달(propagate)되어 `main.py`에서 만든 핸들러가 처리하기 때문입니다. 실제로 `order` 라우터의 로그도 같은 서식으로 찍혔습니다. (확인함)

---

### 3-4. (참고) 미들웨어 안에서는 `HTTPException`을 `raise`하면 안 됨 (직접 확인함)

강의 2.4 표의 "예외 처리" 행에는 이렇게 쓰여 있습니다.

| | 글로벌 미들웨어 | 라우터 전용 의존성 |
|---|---|---|
| 예외 처리 | 전역 핸들러 도달 전에 직접 응답 객체를 반환해야 함 | 표준 `HTTPException` 사용 가능 |

현재 프로젝트 코드에는 해당 사례가 없지만, 이 설명을 **실제로 재현**해 보았습니다.

```python
@app.middleware("http")
async def raise_in_middleware(request: Request, call_next):
    if request.url.path == "/mw-raise":
        raise HTTPException(status_code=403, detail="from middleware")   # ← 미들웨어 안에서 raise
    return await call_next(request)
```

결과는 **500 Internal Server Error**였고 서버 로그에는 `Exception in ASGI application`이 찍혔습니다. (확인함) 라우터 의존성(`verify_secret_token`)에서 같은 `HTTPException`을 던지면 403이 정상적으로 나옵니다. 그래서 "토큰 인가" 같은 규칙을 라우터 의존성에 둔 현재 선택이 맞습니다. 미들웨어에서 거절해야 한다면 `return JSONResponse(status_code=403, content={...})`처럼 **응답 객체를 직접 반환**해야 합니다.

---

## 4. 최신 문법 개선

> 이 섹션은 동작이 달라지지 않는 "표현 현대화"입니다. 프로젝트가 Python 3.14(`requires-python = ">=3.14"`)이므로 모두 사용 가능합니다.

### 4-1. `Annotated`로 파라미터 선언

**기존 코드**

```python
async def get_orders(test: str = Depends(test_fun)):
async def get_order_view(id: int = Path(description="주문번호")):pass
def verify_secret_token(x_token: str | None= Header(None)):
```

**개선 코드**

```python
async def get_orders(test: Annotated[str, Depends(test_fun)]):
async def get_order_view(order_id: Annotated[int, Path(description="주문번호")]):
def verify_secret_token(x_token: Annotated[str | None, Header()] = None) -> None:
```

**왜 바꾸나**

`= Path(...)`, `= Depends(...)`처럼 "기본값 자리"에 FastAPI 메타데이터를 넣으면 기본값이 있는 파라미터와 순서 충돌이 납니다. `Annotated`는 타입과 메타데이터를 분리하므로 기본값 없는 파라미터를 뒤에 둘 수 있고, 현재 FastAPI 문서가 권장하는 형태입니다. `Header(None)`의 `None`도 진짜 기본값 자리(`= None`)로 돌려놓을 수 있습니다. (확인함: 개선본에서 `Annotated` 형태로 모두 정상 동작)

---

### 4-2. 로깅: f-string → 지연 포맷(`%s`)

**기존 코드**

```python
logger.warning(f"Test: {test}")
```

**개선 코드**

```python
logger.warning("Test: %s", test)
```

**왜 바꾸나**

f-string은 로그 레벨과 상관없이 **항상 먼저 문자열을 만듭니다.** `%s` 방식은 해당 레벨이 활성일 때만 포맷합니다. 값이 작을 때는 차이가 거의 없으니 성능보다는 "로그 메시지는 템플릿 + 인자"라는 관례를 익히는 목적이 큽니다. (벤치마크하지 않은 일반 지식)

---

### 4-3. import 정렬

**기존 코드**

```python
import logging
from fastapi import FastAPI, Request
from fastapi.middleware.trustedhost import TrustedHostMiddleware
from order.presentation.router import router as order_router
from board.presentation.router import router as board_router
```

**개선 코드**

```python
import logging
import time

from fastapi import FastAPI, Request
from fastapi.middleware.trustedhost import TrustedHostMiddleware

from board.presentation.router import router as board_router
from order.presentation.router import router as order_router
```

**왜 바꾸나**

표준 라이브러리 → 서드파티 → 내 모듈 순으로 빈 줄을 두고 그룹을 나누며, 그룹 안에서는 알파벳 순으로 정렬하는 것이 PEP 8과 `ruff`의 `I`(isort) 규칙에 맞습니다. 내 모듈과 서드파티가 섞여 있으면 어느 것이 외부 패키지인지 눈에 안 들어옵니다.

---

## 5. 강의 자료에서 주의할 점

| 위치 | 강의 설명 | 실제 동작 / 보정 |
|------|-----------|------------------|
| 4.2 `check_delivery_access_auth` | `Header(...)` + 토큰 틀림 → 403 | 헤더가 **아예 없으면** 403이 아니라 **422**가 나옵니다. (확인함, 2-2 참고) |
| 2.4 표 "예외 처리" | 미들웨어는 응답 객체를 직접 반환해야 함 | 맞습니다. 미들웨어에서 `HTTPException`을 `raise`하면 **500**이 됩니다. (확인함, 3-4 참고) |
| 4.3 미들웨어 | `time.time()`으로 시간 측정 | 동작은 하지만 소요 시간 측정에는 `perf_counter()`가 더 적합합니다. (일반 지식) |
| 4.3 설명 | "TrustedHost가 가장 바깥쪽 필터" | 맞습니다. 다만 그 때문에 거부된 요청(400)에는 `X-Process-Time`이 붙지 않고 시간 측정 로그도 남지 않습니다. (확인함) |

---

## 6. 개선 코드 전체 (검증 완료본)

> 아래 세 파일이 그대로 스크래치 폴더에서 실제 `uvicorn`으로 아래 10개 시나리오(A~J)를 통과했고, OpenAPI 경로·태그 비교도 했습니다.
> A 게시판 토큰 없이 200 / B 주문 토큰 없음 403 / C 주문 토큰 틀림 403 / D 주문 올바른 토큰 200 / E `{"status":...}` 본문 200 / F 문자열 본문 422 / G 잘못된 id 422 / H 허용되지 않은 Host 400 / I `/docs` 200 / J 비ASCII 토큰 403 / 위 응답(H 제외)에 `X-Process-Time` 헤더 포함 / OpenAPI 경로·태그가 원본과 같은 모양(파라미터 이름만 `order_id`, `post_id`로 변경)

<details>
<summary><code>src/main.py</code></summary>

```python
import logging
import time

from fastapi import FastAPI, Request
from fastapi.middleware.trustedhost import TrustedHostMiddleware

from board.presentation.router import router as board_router
from order.presentation.router import router as order_router

# 프로젝트 전체에 적용될 로그 서식을 여기서 한 번만 정의합니다.
logging.basicConfig(
    level=logging.INFO,
    format="%(asctime)s [%(levelname)s] (%(name)s) - %(message)s",
    datefmt="%Y-%m-%d %H:%M:%S",
)
logger = logging.getLogger(__name__)

app = FastAPI(title="chapter04-1 주문/게시판 API")


# 실제 실행 순서 (나중에 등록한 것이 바깥쪽):
# 요청 -> TrustedHost -> measure_time -> middleware2 -> middleware1 -> 라우터
#      -> middleware1 -> middleware2 -> measure_time -> TrustedHost -> 응답
@app.middleware("http")
async def middleware1(request: Request, call_next):
    logger.info("middleware1()의 요청 처리전")
    response = await call_next(request)
    logger.info("middleware1()의 응답 처리 전")
    return response


@app.middleware("http")
async def middleware2(request: Request, call_next):
    logger.info("middleware2()의 요청 처리전")
    response = await call_next(request)
    logger.info("middleware2()의 응답 처리 전")
    return response


@app.middleware("http")
async def measure_time(request: Request, call_next):
    start = time.perf_counter()
    response = await call_next(request)
    elapsed = time.perf_counter() - start
    response.headers["X-Process-Time"] = f"{elapsed:.6f}s"
    logger.info(
        "%s %s -> %s (%.6fs)",
        request.method,
        request.url.path,
        response.status_code,
        elapsed,
    )
    return response


# 가장 마지막에 등록 = 가장 바깥쪽 = 요청이 가장 먼저 닿는 곳
app.add_middleware(
    TrustedHostMiddleware,
    allowed_hosts=["localhost", "127.0.0.1"],
)

# 공통 접두사 /v1은 통합 시점에 한 번만 붙입니다.
app.include_router(order_router, prefix="/v1")
app.include_router(board_router, prefix="/v1")
```

</details>

<details>
<summary><code>src/order/presentation/router.py</code></summary>

```python
import logging
import secrets
from typing import Annotated

from fastapi import APIRouter, Depends, Header, HTTPException, Path, status
from pydantic import BaseModel, Field

logger = logging.getLogger(__name__)

SECRET_TOKEN = "secret"  # 실습용 고정값. 실제 서비스에서는 환경변수/설정으로 분리


class OrderStatusChangeRequest(BaseModel):
    status: str = Field(description="변경할 주문상태")


"""
GET /v1/order -> 주문 목록
GET /v1/order/{order_id} -> 주문 상세보기
PATCH /v1/order/{order_id}/change -> 주문상태 변경, Body {"status": "..."}
"""


# 요청 헤더명 X-Token
def verify_secret_token(x_token: Annotated[str | None, Header()] = None) -> None:
    if x_token is None or not secrets.compare_digest(
        x_token.encode(), SECRET_TOKEN.encode()
    ):
        raise HTTPException(
            status.HTTP_403_FORBIDDEN, detail="토큰이 잘못되었습니다."
        )


router = APIRouter(
    prefix="/order",
    tags=["주문"],
    dependencies=[Depends(verify_secret_token)],
)


def test_fun() -> str:
    logger.warning("test_fun() 호출")
    return "test_fun"


@router.get("", description="주문목록")
async def get_orders(test: Annotated[str, Depends(test_fun)]):
    logger.warning("Test: %s", test)


@router.get("/{order_id}", description="주문 상세보기")
async def get_order_view(
    order_id: Annotated[int, Path(description="주문번호")],
):
    pass


@router.patch("/{order_id}/change", description="주문상태 변경")
async def change_order(
    order_id: Annotated[int, Path(description="주문번호")],
    body: OrderStatusChangeRequest,
):
    pass
```

</details>

<details>
<summary><code>src/board/presentation/router.py</code></summary>

```python
from typing import Annotated

from fastapi import APIRouter, Path

router = APIRouter(prefix="/board", tags=["게시판"])


# GET /v1/board
@router.get("", description="게시판 설정 조회")
async def get_board_config():
    pass


@router.put("/{post_id}/edit", description="게시글 수정")
async def board_edit(
    post_id: Annotated[int, Path(description="게시글 번호")],
):
    pass
```

</details>

---

## 7. 적용 순서 제안

1. **1-1** (`PATCH` Body): 지금 API가 실제로 요청을 못 받는 버그라 가장 먼저 적용하세요. `Body(embed=True)` 한 줄 수정만으로도 해결됩니다.
2. **3-2, 3-3** (처리 시간 미들웨어 / 로그 서식): 강의 2, 4장 실습과 직접 연결됩니다. `/docs`에서 응답 헤더 `x-process-time`이 보이는지 확인해 보세요.
3. **3-1** (순서 주석): 주석만 고치면 되고, `Host: evil.com`으로 요청해서 로그가 안 찍히는 것을 직접 보면 이해가 빠릅니다.
4. **2-1, 2-2** (`/v1` 통합 / 토큰 검증): 선택 사항입니다. 도메인이 늘어나거나 실제 토큰을 쓰게 될 때 적용해도 됩니다.
5. **1-2, 4-x** (정리 / 최신 문법): 동작은 같으니 한 항목씩 적용하며 `/docs`가 어떻게 바뀌는지 같이 보면 좋습니다. 적용 후에는 `uv run ruff check`(별도 설치 필요)로 import 정렬 등을 점검할 수 있습니다.
6. **다음 단계(강의 4.1~4.2 대응):** 엔드포인트 본문이 모두 `pass`이므로, 스키마(`schemas/`)와 인메모리 저장소를 붙이는 것이 강의의 남은 부분입니다. 그때 `response_model`도 같이 선언하면 `/docs`에 응답 형태가 표시됩니다.

## 8. 검증 범위 (정직한 기록)

| 구분 | 내용 |
|------|------|
| **직접 실행해서 확인함** | 원본 코드(복사본)와 개선 코드를 각각 실제 `uvicorn 0.54.0`(`127.0.0.1`)으로 띄우고 `curl`로 시나리오 10개(A~J)를 실행 / 원본의 PATCH 본문 422 / 미들웨어 실행 순서 로그 / 허용되지 않은 Host의 400 + 미들웨어 로그 없음 / `/docs`가 미들웨어를 통과함 / 403 요청에서 `test_fun` 미호출 / 개선본의 `X-Process-Time`, 로그 서식, `__name__` 로거 이름 / OpenAPI 경로·태그·요청 스키마 비교 |
| **별도 미니 앱으로 확인함** | `Header(...)` 헤더 누락 시 422 / 미들웨어에서 `HTTPException` raise 시 500 / `compare_digest(str)`에 비ASCII 입력 시 `TypeError`(500) / `Body(embed=True)`로 `{"status":...}` 200 |
| **일반 지식 (측정하지 않음)** | 타이밍 공격 설명, `time.time()` vs `perf_counter()` 차이, f-string 로깅 비용, `Annotated` 권장 이유, 401 vs 403 관례 |
| **실행하지 않은 것** | `pytest` 등 자동 테스트(프로젝트에 테스트 없음) / 브라우저 `/docs` UI 화면 / `--reload` 모드 / 동시 요청 부하 |
| **적용되지 않음** | 위 개선 코드는 프로젝트 파일에 **적용하지 않았습니다.** (`chapter04-1/` 아래 파일 변경 없음을 `find -mmin`으로 확인) 이 문서에만 있습니다. 시험용 복사본은 세션 스크래치 폴더에만 있습니다. |
