# 파일 업로드 · 백그라운드 · 스트리밍: 기존 코드 vs 개선 코드

> 강의 자료(Sparta, 파일 업로드 / BackgroundTasks / StreamingResponse)와 현재 프로젝트 코드(`src/main.py`, `src/domain/archive.py`, `src/schemas/archive.py`)를 비교하고, 개선점을 **기존 → 개선 → 이유** 묶음으로 정리했습니다.
>
> - 환경: Python 3.14.6 / FastAPI 0.162.0 / Starlette 1.10.0 / Pydantic 2.14.2
> - 이 문서는 프로젝트 코드를 **수정하지 않았습니다.** 개선 코드는 임시 폴더에서 따로 실행해 검증했습니다.

---

## 0. 한눈에 보기

| # | 구분 | 항목 | 동작 변화 | 우선순위 |
|---|------|------|-----------|----------|
| 1-1 | 버그 | 동시 업로드 시 ID와 저장 파일명 불일치 | 있음 (버그 수정) | 높음 |
| 1-2 | 버그 | 빈 파일 업로드가 500으로 응답됨 | 있음 (500 → 422) | 높음 |
| 1-3 | 버그 | `ONE_MEGABYTE = 1024` 이름과 값 불일치 | 없음 (가독성) | 중간 |
| 1-4 | 정리 | 저장 경로 계산 코드 중복 | 없음 | 낮음 |
| 2-1 | 보안 | 업로드 크기 제한 없음 | 있음 (413) | 높음 |
| 2-2 | 보안 | 파일 형식 제한 없음 | 있음 (415) | 높음 |
| 3-1 | 기능 | 도메인 상태 전이가 실제로 호출되지 않음 | 있음 | 중간 |
| 3-2 | 기능 | 자산 조회 엔드포인트(`GET /assets/{id}`) 없음 | 있음 | 중간 |
| 3-3 | 설계 | `GET /signup` + 하드코딩 이메일 | 있음 (POST) | 중간 |
| 4-x | 최신 문법 | import, 타입, Annotated, walrus, lifespan, dataclass, StrEnum, Pydantic v2 등 | 거의 없음 | 낮음~중간 |

**읽는 순서 추천:** 1번과 2번은 동작이 달라지는 변경이라 먼저 보세요. 4번은 동작은 같고 표현만 현대화한 것이라 나중에 적용해도 됩니다.

---

## 1. 버그 · 정확성

### 1-1. 동시 업로드 시 ID와 저장 파일명이 어긋남 (직접 재현함)

**기존 코드**

```python
asset_id_sequence = 1

@app.post("/assets", ...)
async def upload_asset(file: UploadFile = File(description="업로드 파일")):
    global asset_id_sequence

    raw_filename = os.path.basename(file.filename)
    physical_target_path = MEDIA_STORAGE_DIR / f"seq_{asset_id_sequence}_{raw_filename}"  # ① 여기서 ID를 읽음
    try:
        async with aiofiles.open(physical_target_path, "wb") as local_disk_file:           # ② await: 다른 요청이 끼어들 수 있음
            ...
        new_asset = MultimediaAsset(asset_id=asset_id_sequence, ...)                       # ③ 이때 ID를 다시 읽음
        asset_repository[asset_id_sequence] = new_asset
        asset_id_sequence += 1                                                             # ④ 증가
```

**개선 코드**

```python
from itertools import count

asset_ids = count(1)  # next()는 await 없이 끝나므로 이벤트 루프에서 원자적

async def upload_asset(...):
    asset_id = next(asset_ids)                       # 첫 await 전에 ID를 확보하고
    target_path = storage_path(asset_id, raw_filename)  # 이후엔 지역변수만 사용
    ...
    asset = MultimediaAsset(id=asset_id, ...)
    asset_repository[asset_id] = asset
```

**왜 바꾸나**

`global` 변수를 ①에서 읽고 ③에서 다시 읽는데, 그 사이(②)에 `await`가 있어서 다른 요청이 끼어들 수 있습니다. 같은 변수를 두 시점에 읽으면 값이 달라질 수 있습니다.

- 재현: `a.jpg`와 `b.jpg`를 `asyncio.gather`로 동시에 업로드했습니다.

  | 구분 | 응답 ID | 디스크에 저장된 이름 | 다운로드 |
  |------|---------|----------------------|----------|
  | a.jpg | 1 | `seq_1_a.jpg` | 200 |
  | b.jpg | **2** | `seq_1_b.jpg` (**`seq_2_`가 아님**) | **404** |

- 다운로드 엔드포인트가 `seq_{asset_id}_{filename}`로 경로를 다시 계산하기 때문에 `seq_2_b.jpg`를 찾다가 실패합니다.
- 강의 코드도 같은 구조라서 같은 문제가 있습니다.
- 락(`asyncio.Lock`)을 쓸 수도 있지만, "`await` 전에 ID를 한 번에 확보"하는 방식이 더 간단하고 락 대기도 없습니다.

---

### 1-2. 빈 파일이 500 응답으로 나감 (직접 재현함)

**기존 코드**

```python
    except Exception as err:
        # 파일 업로드 실패
        if physical_target_path.exists():
            os.remove(physical_target_path)

        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail=f"파일 업로드 실패: {str(err)}",
        )
```

**개선 코드**

```python
    try:
        async with aiofiles.open(target_path, "wb") as dst:
            ...
        try:
            asset = MultimediaAsset(id=asset_id, filename=raw_filename,
                                    file_size=written, content_type=file.content_type)
        except ValueError as err:  # 도메인 검증 실패는 클라이언트 잘못 (4xx)
            raise HTTPException(
                status.HTTP_422_UNPROCESSABLE_CONTENT, detail=str(err)
            ) from err
    except BaseException:
        target_path.unlink(missing_ok=True)  # 실패하면 반쯤 쓴 파일 정리
        raise
    finally:
        await file.close()
```

**왜 바꾸나**

- **상태 코드:** 0바이트 파일을 올리면 도메인의 `ValueError("파일의 크기는 ...")`가 발생하는데, 기존 코드는 모든 예외를 500으로 바꿉니다. 재현 결과는 `500 {'detail': '파일 업로드 실패: 파일의 크기는 반드시 0 바이트보다 커야 합니다.'}`였습니다. 사용자 입력 문제이므로 4xx가 맞습니다.
- **정보 노출:** `detail=str(err)`로 내부 예외 메시지를 그대로 응답에 담으면 파일 경로 같은 서버 내부 정보가 새어 나갈 수 있습니다. 예상 못 한 예외는 그냥 올려 보내면 서버 로그에 기록되고 클라이언트에는 일반 500이 나갑니다.
- **`raise ... from err`:** 원래 예외를 `__cause__`로 연결해 디버깅 때 원인 추적이 됩니다.
- **정리 로직:** `exists()` 확인 후 `os.remove()`는 두 단계라 그 사이에 파일이 사라지면 또 예외가 납니다. `unlink(missing_ok=True)` 한 줄이면 됩니다.
- **`finally`:** 기존 코드의 `await file.close()`는 예외가 나면 실행되지 않습니다.
- `except BaseException` + `raise`는 취소(`CancelledError`) 때도 정리하고 그대로 다시 던지는 패턴이라 예외를 삼키지 않습니다.

---

### 1-3. `ONE_MEGABYTE = 1024` — 이름과 값이 다름

**기존 코드**

```python
ONE_MEGABYTE = 1024
...
binary_chunk = await file.read(ONE_MEGABYTE * ONE_MEGABYTE)
...
file_path: Path, chunk_size: int = ONE_MEGABYTE * ONE_MEGABYTE
```

**개선 코드**

```python
KB = 1024
MB = 1024 * KB
CHUNK_SIZE = 1 * MB        # 한 번에 읽고 쓰는 단위
MAX_UPLOAD_SIZE = 50 * MB  # 업로드 허용 최대 크기 (예시 값)
...
chunk = await file.read(CHUNK_SIZE)
```

**왜 바꾸나**

- 결과값(1MiB)은 맞습니다. 그래도 `ONE_MEGABYTE`가 실제로는 1KB라서, 나중에 `ONE_MEGABYTE`만 단독으로 쓰면 1,000배 작은 값이 들어갑니다.
- 단위 상수(`KB`, `MB`)와 용도 상수(`CHUNK_SIZE`, `MAX_UPLOAD_SIZE`)를 분리하면 본문에 `* ONE_MEGABYTE * ONE_MEGABYTE` 같은 곱셈이 사라집니다.

---

### 1-4. 저장 경로 계산 중복

**기존 코드** (업로드와 다운로드에 각각 같은 규칙이 있음)

```python
# upload_asset
physical_target_path = MEDIA_STORAGE_DIR / f"seq_{asset_id_sequence}_{raw_filename}"

# file_download
physical_target_path = MEDIA_STORAGE_DIR / f"seq_{asset_id}_{asset.filename}"
```

**개선 코드**

```python
def storage_path(asset_id: int, filename: str) -> Path:
    return MEDIA_STORAGE_DIR / f"seq_{asset_id}_{filename}"

# upload
target_path = storage_path(asset_id, raw_filename)
# download
file_path = storage_path(asset.id, asset.filename)
```

**왜 바꾸나**

규칙이 두 곳에 흩어져 있으면 한쪽만 고쳤을 때 다운로드가 깨집니다. 1-1의 버그도 "경로 규칙을 두 군데에서 따로 만든 것"이 원인이었습니다. 함수 하나로 모으면 규칙이 바뀌어도 한 곳만 고치면 됩니다.

---

## 2. 보안 · 안정성

### 2-1. 업로드 크기 제한 (413)

**기존 코드**

```python
# 크기 검사 없음: 몇 GB를 올려도 디스크에 그대로 씀
while True:
    binary_chunk = await file.read(ONE_MEGABYTE * ONE_MEGABYTE)
    if not binary_chunk:
        break
    await local_disk_file.write(binary_chunk)
```

**개선 코드**

```python
MAX_UPLOAD_SIZE = 50 * MB

# 1차: 시작 전에 선언된 크기 확인 (file.size는 None일 수 있음)
if file.size is not None and file.size > MAX_UPLOAD_SIZE:
    raise HTTPException(
        status.HTTP_413_CONTENT_TOO_LARGE,
        detail=f"파일은 {MAX_UPLOAD_SIZE // MB}MB 이하여야 합니다.",
    )

# 2차: 쓰는 동안 누적 바이트 확인 (size를 믿지 않는 방어선)
written = 0
async with aiofiles.open(target_path, "wb") as dst:
    while chunk := await file.read(CHUNK_SIZE):
        written += len(chunk)
        if written > MAX_UPLOAD_SIZE:
            raise HTTPException(status.HTTP_413_CONTENT_TOO_LARGE, detail=...)
        await dst.write(chunk)
```

**왜 바꾸나**

- 강의 학습 목표는 "크기와 종류를 사전에 검증"인데, 강의 본문 코드에는 검증이 없고 퀴즈 Q1에서만 개념으로 다룹니다. 그 내용을 코드로 옮긴 것입니다.
- Q1은 `seek`/`tell`로 크기를 구하라고 설명하지만, Starlette `UploadFile`에는 `size` 속성이 있어 더 간단합니다. (`UploadFile.seek()`는 `offset`만 받기 때문에 `SEEK_END`를 쓰려면 `file.file.seek(0, 2)`처럼 내부 파일 객체를 직접 다뤄야 합니다.)
- `file.size`의 타입은 `int | None`입니다 (Starlette 소스 확인). 그래서 `is not None` 확인이 필요하고, 2차 방어선도 같이 둡니다.
- 413 후에는 1-2의 `except BaseException` 블록이 반쯤 쓴 파일을 지웁니다. (검증함: 413 전후 `storage/` 내용 동일)

> ⚠️ **한계 (구조적 설명이며 이번에 직접 측정하지는 않음):** FastAPI는 엔드포인트가 실행되기 전에 multipart 본문 파싱을 끝내고 임시 파일로 받아 둡니다. 따라서 위 검사는 "우리 `storage/`에 쓰는 것"과 "명확한 에러 응답"을 보장할 뿐, 임시 디스크 사용 자체를 막지는 못합니다. 진짜 차단은 리버스 프록시(예: nginx `client_max_body_size`)나 `Content-Length`를 보는 미들웨어에서 해야 합니다.

---

### 2-2. 파일 형식 제한 (415)

**기존 코드**

```python
# content_type 검사 없음. content_type이 None이면 MultimediaAsset에 None이 그대로 들어감
new_asset = MultimediaAsset(..., content_type=file.content_type)
```

**개선 코드**

```python
ALLOWED_CONTENT_TYPES = frozenset(
    {"image/jpeg", "image/png", "image/webp", "video/mp4"}
)

if file.content_type not in ALLOWED_CONTENT_TYPES:
    raise HTTPException(
        status.HTTP_415_UNSUPPORTED_MEDIA_TYPE,
        detail=f"허용되지 않는 파일 형식입니다: {file.content_type}",
    )

raw_filename = Path(file.filename or "").name  # 경로 성분 제거 + None 방어
if not raw_filename:
    raise HTTPException(status.HTTP_400_BAD_REQUEST, detail="파일 이름이 없습니다.")
```

**왜 바꾸나**

- `None in frozenset(...)`은 `False`라서 content_type이 없는 요청도 같이 걸러집니다.
- `Content-Type`은 클라이언트가 보내는 값이라 속일 수 있습니다. 이 검사는 1차 필터이고, 엄격하게 하려면 파일 앞부분(매직 바이트)을 읽어 확인해야 합니다.
- `os.path.basename(file.filename)`은 `filename`이 `None`이면 `TypeError`가 납니다. `Path(file.filename or "").name`은 `None`도 처리하고 `../../evil.jpg`를 `evil.jpg`로 정리합니다. (검증함)
- `frozenset`은 수정할 수 없고 `in` 검사가 O(1)입니다.

---

## 3. 기능 정합성 (강의 코드 대비)

### 3-1. 도메인 상태 전이 연결 (`mark_as_processing` / `mark_as_completed`)

**기존 코드**

```python
# domain/archive.py 에는 PENDING -> PROCESSING -> COMPLETED 전이가 정의돼 있지만
# main.py 어디에서도 호출하지 않음. 대신 이메일 데모만 있음:
async def send_email(email: str):
    await asyncio.sleep(3)
    logger.info("회원가입 안내 메일 전송 완료")
```

**개선 코드**

```python
# 업로드 성공 후 백그라운드로 변환 작업 예약
asset_repository[asset_id] = asset
background_tasks.add_task(transcode_asset, asset_id)
return asset


async def transcode_asset(asset_id: int) -> None:
    asset = asset_repository.get(asset_id)
    if asset is None:
        logger.error("자산 ID %s 가 없어 변환을 중단합니다.", asset_id)
        return

    try:
        asset.mark_as_processing()
        logger.info("자산 ID %s -> PROCESSING", asset_id)
        await asyncio.sleep(5)  # 무거운 인코딩 작업 시뮬레이션
        asset.mark_as_completed()
        logger.info("자산 ID %s -> COMPLETED", asset_id)
    except ValueError:
        logger.exception("자산 ID %s 변환 실패", asset_id)
```

**왜 바꾸나**

도메인에 만들어 둔 상태 머신이 쓰이지 않으면 `status`는 영원히 `PENDING`입니다. 강의의 핵심(업로드 응답은 즉시, 변환은 뒤에서)을 직접 확인하려면 이 연결이 필요합니다. `logger.exception`은 스택 트레이스까지 같이 기록합니다. (검증함: 업로드 직후 `PENDING`, 완료 후 `GET /assets/1`이 `COMPLETED`)

---

### 3-2. 자산 조회 엔드포인트 추가

**기존 코드**

```python
# 상태를 확인할 방법이 없음 (업로드와 다운로드만 존재)
```

**개선 코드**

```python
@app.get("/assets/{asset_id}", response_model=AssetResponseSchema)
async def get_asset(asset_id: int):
    asset = asset_repository.get(asset_id)
    if asset is None:
        raise HTTPException(status.HTTP_404_NOT_FOUND, detail="파일을 찾을 수 없습니다.")
    return asset
```

**왜 바꾸나**

3-1의 백그라운드 작업 결과(`PROCESSING` → `COMPLETED`)를 클라이언트가 확인하려면 조회 API가 필요합니다. 강의 코드는 이 자리에서 `410 GONE`을 쓰는데, 410은 "예전엔 있었지만 영구 삭제됨"이라는 뜻입니다. 이 코드에서 "없는 ID"는 `404`가 맞고, 현재 프로젝트의 다운로드 엔드포인트는 이미 404를 쓰고 있어 그 선택이 더 정확합니다.

---

### 3-3. `GET /signup` → `POST /signup`

**기존 코드**

```python
@app.get("/signup")
async def signup_done(background_tasks: BackgroundTasks):

    background_tasks.add_task(send_email, "test@test.org")

    return {"message": "회원가입 완료 되었습니다."}
```

**개선 코드**

```python
class SignupRequest(BaseModel):
    email: str


@app.post("/signup", status_code=status.HTTP_202_ACCEPTED)
async def signup(body: SignupRequest, background_tasks: BackgroundTasks):
    background_tasks.add_task(send_email, body.email)
    return {"message": "회원가입이 접수되었습니다. 안내 메일은 곧 발송됩니다."}
```

**왜 바꾸나**

- **메서드:** GET은 "읽기"이고 안전해야 합니다. 상태를 바꾸는(메일 발송) 요청은 POST입니다. GET이면 브라우저 미리 읽기나 크롤러가 호출만 해도 메일이 나갑니다.
- **하드코딩 제거:** `"test@test.org"`로 고정되면 어떤 요청이 와도 같은 주소로 갑니다. 이메일을 URL 쿼리에 넣으면 서버 로그에 개인정보가 남으므로 본문(body)으로 받습니다.
- **202:** "메일 발송은 아직 안 끝났고 접수만 됐다"는 의미라서, 백그라운드 처리 응답에는 `202 Accepted`가 의미상 맞습니다. (강의 퀴즈 Q2의 설명도 202를 언급합니다.)
- 이메일 형식 검증이 필요하면 `pydantic[email]`을 추가해 `EmailStr`을 쓸 수 있습니다. 의존성이 늘어나서 이번 개선에는 넣지 않았습니다.

---

## 4. 최신 문법 개선

> 이 섹션은 동작이 거의 달라지지 않는 "표현 현대화"입니다. 프로젝트가 Python 3.14 (`requires-python = ">=3.14"`)이므로 모두 사용 가능합니다.

### 4-1. import 정리와 `typing` 별칭 제거

**기존 코드**

```python
import os, logging, aiofiles, asyncio

from urllib.parse import quote
from pathlib import Path
from typing import Dict, AsyncGenerator
from fastapi import FastAPI, UploadFile, File, HTTPException, status, BackgroundTasks
...
asset_repository: Dict[int, MultimediaAsset] = {}
...
) -> AsyncGenerator[bytes, None]:
```

**개선 코드**

```python
import asyncio
import logging
from collections.abc import AsyncIterator
from contextlib import asynccontextmanager
from itertools import count
from pathlib import Path
from typing import Annotated
from urllib.parse import quote

import aiofiles
from fastapi import BackgroundTasks, FastAPI, File, HTTPException, UploadFile, status
from fastapi.responses import StreamingResponse
from pydantic import BaseModel

from domain.archive import MultimediaAsset
from schemas.archive import AssetResponseSchema
...
asset_repository: dict[int, MultimediaAsset] = {}
...
) -> AsyncIterator[bytes]:
```

**왜 바꾸나**

- 한 줄에 여러 모듈을 import하는 것은 PEP 8 권장 사항이 아닙니다. 표준 라이브러리 → 서드파티 → 내 모듈 순으로 그룹을 나누고, 그룹 안에서는 알파벳 순으로 정렬하면 읽기도 쉽고 `ruff`의 `I`(isort) 규칙과도 맞습니다.
- `typing.Dict`는 PEP 585 이후 `dict[...]`로 대체되었습니다 (3.9+).
- 이 제너레이터는 `send()`/`return` 값을 쓰지 않으므로 `AsyncGenerator[bytes, None]`보다 `AsyncIterator[bytes]`가 의도에 정확합니다.

---

### 4-2. `Annotated`로 파라미터 선언

**기존 코드**

```python
async def upload_asset(file: UploadFile = File(description="업로드 파일")):
```

**개선 코드**

```python
async def upload_asset(
    file: Annotated[UploadFile, File(description="업로드 파일")],
    background_tasks: BackgroundTasks,
):
```

**왜 바꾸나**

`= File(...)` 방식은 "기본값 자리"를 FastAPI 메타데이터에 쓰고 있어서, 다른 기본값이 있는 파라미터와 순서 충돌이 납니다. `Annotated`는 타입과 메타데이터를 분리해 주므로 기본값 없는 파라미터(`background_tasks`)를 뒤에 둘 수 있고, 현재 FastAPI 문서가 권장하는 형태입니다.

---

### 4-3. 바다코끼리 연산자(`:=`)로 읽기 루프 단순화

**기존 코드**

```python
while True:
    chunk = await out_file.read(chunk_size)
    if not chunk:
        break

    yield chunk
```

**개선 코드**

```python
while chunk := await src.read(chunk_size):
    yield chunk
```

**왜 바꾸나**

"읽고, 비었는지 확인하고, 빠져나가기"가 `while` 조건 한 줄로 합쳐집니다. 업로드 쪽의 읽기 루프도 같은 방식으로 바꿀 수 있습니다. (Python 3.8+)

---

### 4-4. 모듈 import 시점의 부수효과 → `lifespan`

**기존 코드**

```python
MEDIA_STORAGE_DIR = Path("storage")
MEDIA_STORAGE_DIR.mkdir(exist_ok=True)   # import만 해도 폴더가 생성됨

app = FastAPI()
```

**개선 코드**

```python
MEDIA_STORAGE_DIR = Path("storage")


@asynccontextmanager
async def lifespan(_: FastAPI):
    MEDIA_STORAGE_DIR.mkdir(parents=True, exist_ok=True)
    yield


app = FastAPI(lifespan=lifespan)
```

**왜 바꾸나**

- 기존 코드는 `import main`만 해도 현재 작업 디렉터리에 `storage/`가 만들어집니다. 테스트에서 import할 때도 폴더가 생깁니다. `lifespan`은 앱 시작 시점에 한 번만 실행됩니다.
- `parents=True`는 `storage/image`처럼 중첩 경로로 바꿀 때 부모 폴더를 같이 만들어 줍니다. 기존 코드의 주석에서 말한 그 옵션이며, 기본값으로 켜 두면 경로를 바꿔도 안전합니다.
- `on_event("startup")`은 deprecated이고, `lifespan`이 현재 권장 방식입니다.

---

### 4-5. 도메인 모델: `dataclass(slots=True)` + `StrEnum` + 시간대 있는 `datetime`

**기존 코드** (`domain/archive.py`)

```python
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
            ...
            "created_at": self.created_at.isoformat(),
        }
```

**개선 코드**

```python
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
        if self.status is not AssetStatus.PENDING:
            raise ValueError("대기 상태(PENDING)일때 변환 처리 단계로 진입할 수 있습니다.")
        self.status = AssetStatus.PROCESSING

    def mark_as_completed(self) -> None:
        if self.status is not AssetStatus.PROCESSING:
            raise ValueError("현재 진행 상태(PROCESSING)일때 최종 완료할 수 있습니다.")
        self.status = AssetStatus.COMPLETED
    # to_dict() 는 필요 없음 (아래 4-6 참고)
```

**왜 바꾸나**

- **`@dataclass(slots=True)`:** `__init__`의 인자를 일일이 `self.x = x`로 옮기는 반복 코드가 사라집니다. `slots=True`는 인스턴스 `__dict__`를 없애 메모리를 줄이고, 오타로 만든 속성(`self.statu = ...`)이 조용히 생기는 것을 막습니다. 검증 로직은 `__post_init__`에 남습니다.
- **`StrEnum` (3.11+):** `"PENDING"` 같은 문자열 리터럴이 흩어지면 오타를 컴파일 시점에 못 잡습니다. `StrEnum`은 문자열처럼 비교, 직렬화되면서 오타는 `AttributeError`로 바로 드러납니다. JSON 응답에도 `"PENDING"` 문자열 그대로 나갑니다.
- **`datetime.now(UTC)` (`UTC`는 3.11+):** 기존 `datetime.datetime.now()`는 시간대 정보가 없는(naive) 시각입니다. 서버 위치에 따라 값이 달라지고, 응답 JSON에도 시간대 표시가 없습니다. 개선 코드는 `...Z`로 끝나는 UTC 시각을 응답합니다. (검증함: `"created_at":"2026-10-30T02:54:41.976932Z"`)
- **`default_factory`:** 생성 시점마다 새 값을 만들려면 `field(default_factory=...)`를 써야 합니다. `created_at: datetime = datetime.now(UTC)`로 쓰면 클래스 정의 시점에 한 번만 평가됩니다.
- **`is not`:** 열거형 멤버는 싱글턴이라 `is`/`is not`으로 비교하는 것이 관례입니다.

---

### 4-6. Pydantic v2 스키마: `ConfigDict(from_attributes=True)` + 실제 타입 사용

**기존 코드** (`schemas/archive.py`)

```python
from pydantic import BaseModel, Field


class AssetResponseSchema(BaseModel):
    id: int = Field(..., description="디지털 미디어 자산의 고유 데이터베이스 번호")
    filename: str = Field(..., description="디렉토리에 수록 완료된 안전한 물리 파일명")
    file_size: int = Field(..., description="바이트 단위 기준의 미디어 총 용량 크기")
    content_type: str = Field(..., description="브라우저 해석용 MIME 식별자")
    status: str = Field(
        ..., description="비동기 연산 가공 상태값 (PENDING, PROCESSING, COMPLETED)"
    )
    created_at: str = Field(..., description="시스템 인덱싱 아카이브 등록 개시 시각")
```

```python
# main.py 쪽: 도메인 객체를 dict로 바꿔서 반환
return new_asset.to_dict()
```

**개선 코드**

```python
from datetime import datetime

from pydantic import BaseModel, ConfigDict, Field

from domain.archive import AssetStatus


class AssetResponseSchema(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int = Field(description="디지털 미디어 자산의 고유 데이터베이스 번호")
    filename: str = Field(description="디렉토리에 수록 완료된 안전한 물리 파일명")
    file_size: int = Field(description="바이트 단위 기준의 미디어 총 용량 크기")
    content_type: str = Field(description="브라우저 해석용 MIME 식별자")
    status: AssetStatus = Field(description="비동기 연산 가공 상태값")
    created_at: datetime = Field(description="시스템 인덱싱 아카이브 등록 개시 시각")
```

```python
# main.py 쪽: 도메인 객체를 그대로 반환 (response_model이 변환)
return asset
```

**왜 바꾸나**

- **`Field(...)` → `Field(description=...)`:** Pydantic v2에서는 기본값이 없으면 자동으로 필수 필드입니다. `...`(Ellipsis)는 v1 시절 관례라 생략해도 같은 의미입니다.
- **`status: str` → `AssetStatus`, `created_at: str` → `datetime`:** 문자열로 받으면 "아무 문자열이나" 통과합니다. 실제 타입으로 선언하면 OpenAPI(`/docs`) 스키마에 허용 값 목록(enum)이 나타나고, 직렬화는 Pydantic이 알아서 합니다. `to_dict()`에서 `isoformat()`을 손으로 호출할 필요가 없습니다.
- **`from_attributes=True`:** 객체의 속성에서 읽어 스키마를 만들 수 있게 합니다 (v1의 `orm_mode`). 이번 검증에서는 데이터클래스를 그대로 반환해도 정상 응답이 나왔습니다. 그래서 `to_dict()`를 없앨 수 있었습니다.
- 스키마가 `domain.archive.AssetStatus`를 import합니다. 바깥층(스키마)이 안쪽(도메인)을 아는 방향이라 의존 방향은 자연스럽습니다.

---

### 4-7. 로깅: f-string → 지연 포맷(`%s`)

**기존 코드**

```python
logging.basicConfig(level=logging.INFO)
logger = logging.getLogger("app")

logger.info(f"업로드 파일 정보: {file}")
```

**개선 코드**

```python
logging.basicConfig(
    level=logging.INFO,
    format="%(asctime)s [%(levelname)s] (%(name)s) - %(message)s",
)
logger = logging.getLogger("app")

logger.info("업로드 요청: %s (%s)", file.filename, file.content_type)
```

**왜 바꾸나**

- f-string은 로그 레벨과 상관없이 **항상 먼저 문자열을 만듭니다.** `%s` 방식은 해당 레벨이 활성일 때만 포맷합니다. 로그 도구가 메시지 템플릿 단위로 묶어 주는 이점도 있습니다.
- 기존 코드는 `{file}` 전체를 찍어 `UploadFile(filename=..., size=..., headers=Headers(...))`가 통째로 나옵니다. 필요한 값(파일명, 타입)만 남기는 편이 읽기 좋습니다.
- 시각과 레벨을 `format`으로 붙이면 백그라운드 작업의 로그 순서를 눈으로 따라가기 쉽습니다.

---

### 4-8. 상태 코드 상수 이름 최신화

**기존 코드**

```python
status.HTTP_413_REQUEST_ENTITY_TOO_LARGE      # 강의/예전 자료에서 자주 보임
status.HTTP_422_UNPROCESSABLE_ENTITY
```

**개선 코드**

```python
status.HTTP_413_CONTENT_TOO_LARGE
status.HTTP_422_UNPROCESSABLE_CONTENT
```

**왜 바꾸나**

RFC 9110에서 두 상태 코드의 공식 이름이 바뀌었습니다. 이 프로젝트의 Starlette(1.10.0)에서 예전 이름을 쓰면 `StarletteDeprecationWarning`이 실제로 출력됩니다 (직접 확인함). 숫자는 같아서 동작은 같습니다. 현재 프로젝트의 `HTTP_201_CREATED`, `HTTP_404_NOT_FOUND`, `HTTP_500_...`는 이름이 바뀌지 않았습니다.

---

## 5. 강의 자료에서 주의할 점

| 위치 | 강의 설명 | 실제 동작 / 보정 |
|------|-----------|------------------|
| 6.2 요약 키워드 (BackgroundTasks) | "백그라운드 **워커 스레드**로 이관" | `async def` 작업은 **같은 이벤트 루프**에서 실행되고, 일반 `def` 작업만 스레드 풀에서 실행됩니다. 그래서 `async def` 작업 안에서 CPU를 오래 쓰거나 블로킹 호출(`time.sleep` 등)을 하면 서버 전체가 멈춥니다. `await asyncio.sleep`은 양보하므로 안전합니다. |
| 6.2 요약 키워드 (BackgroundTasks) | "메인 이벤트 루프가 차단되지 않도록" | 위와 같은 이유로 무조건 맞지는 않습니다. 무거운 CPU 작업이나 서버 재시작에도 살아남아야 하는 작업은 Celery/RQ/ARQ 같은 별도 작업 큐가 필요합니다. `BackgroundTasks`는 프로세스가 죽으면 작업도 사라집니다. |
| 5.3 조회 API | 없는 자산에 `410 GONE` | 410은 "영구 삭제됨"입니다. "존재하지 않음"은 `404`입니다. (3-2 참고) |
| 5.3 코드 | `execute_media_transcoding_pipeline(asset_id, target_filepath)` | `target_filepath`는 로그에서만 쓰이고 로직에는 쓰이지 않습니다. 개선 코드에서는 제거했습니다. |
| 5.3 코드 | `asset_id_sequence` 전역 변수 | 1-1과 같은 경쟁 상태가 있습니다. |
| 6.1 Q2 (3)번 | "이미 클라이언트에는 202 Accepted 응답이 완료" | 코드의 실제 응답은 `201 Created`입니다. 개념(응답 후 실행)은 맞지만 상태 코드는 예시 표현입니다. |

---

## 6. 개선 코드 전체 (검증 완료본)

> 아래 세 파일이 그대로 임시 폴더에서 아래 14개 시나리오를 통과했습니다.
> 동시 업로드 ID 중복 없음 / 두 파일 모두 다운로드 200+내용 일치 / 초기 `PENDING` / 완료 후 `COMPLETED` / 없는 ID 404 / 빈 파일 422 / 잘못된 타입 415 / 경로 조작 파일명 정리 / `file.size` 사전검사 413 / `size=None`에서도 누적 검사 413 / 413 후 임시 파일 정리 / `POST /signup` 202 / `GET /signup` 405

<details>
<summary><code>src/domain/archive.py</code></summary>

```python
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
            raise ValueError("대기 상태(PENDING)일때 변환 처리 단계로 진입할 수 있습니다.")
        self.status = AssetStatus.PROCESSING

    def mark_as_completed(self) -> None:
        """작업이 모두 안전하게 끝났을 때 상태를 완료로 바꿉니다."""
        if self.status is not AssetStatus.PROCESSING:
            raise ValueError("현재 진행 상태(PROCESSING)일때 최종 완료할 수 있습니다.")
        self.status = AssetStatus.COMPLETED
```

</details>

<details>
<summary><code>src/schemas/archive.py</code></summary>

```python
from datetime import datetime

from pydantic import BaseModel, ConfigDict, Field

from domain.archive import AssetStatus


class AssetResponseSchema(BaseModel):
    """사용자에게 결과를 돌려줄 때 사용하는 데이터 응답 양식입니다."""

    model_config = ConfigDict(from_attributes=True)

    id: int = Field(description="디지털 미디어 자산의 고유 데이터베이스 번호")
    filename: str = Field(description="디렉토리에 수록 완료된 안전한 물리 파일명")
    file_size: int = Field(description="바이트 단위 기준의 미디어 총 용량 크기")
    content_type: str = Field(description="브라우저 해석용 MIME 식별자")
    status: AssetStatus = Field(description="비동기 연산 가공 상태값")
    created_at: datetime = Field(description="시스템 인덱싱 아카이브 등록 개시 시각")
```

</details>

<details>
<summary><code>src/main.py</code></summary>

```python
import asyncio
import logging
from collections.abc import AsyncIterator
from contextlib import asynccontextmanager
from itertools import count
from pathlib import Path
from typing import Annotated
from urllib.parse import quote

import aiofiles
from fastapi import BackgroundTasks, FastAPI, File, HTTPException, UploadFile, status
from fastapi.responses import StreamingResponse
from pydantic import BaseModel

from domain.archive import MultimediaAsset
from schemas.archive import AssetResponseSchema

logging.basicConfig(
    level=logging.INFO,
    format="%(asctime)s [%(levelname)s] (%(name)s) - %(message)s",
)
logger = logging.getLogger("app")

KB = 1024
MB = 1024 * KB
CHUNK_SIZE = 1 * MB  # 한 번에 읽고 쓰는 단위
MAX_UPLOAD_SIZE = 50 * MB  # 업로드 허용 최대 크기 (예시 값)
ALLOWED_CONTENT_TYPES = frozenset(
    {"image/jpeg", "image/png", "image/webp", "video/mp4"}
)

MEDIA_STORAGE_DIR = Path("storage")


@asynccontextmanager
async def lifespan(_: FastAPI):
    MEDIA_STORAGE_DIR.mkdir(parents=True, exist_ok=True)
    yield


app = FastAPI(lifespan=lifespan)

asset_repository: dict[int, MultimediaAsset] = {}
asset_ids = count(1)  # next()는 await 없이 끝나므로 이벤트 루프에서 원자적


def storage_path(asset_id: int, filename: str) -> Path:
    return MEDIA_STORAGE_DIR / f"seq_{asset_id}_{filename}"


@app.post(
    "/assets",
    response_model=AssetResponseSchema,
    status_code=status.HTTP_201_CREATED,
)
async def upload_asset(
    file: Annotated[UploadFile, File(description="업로드 파일")],
    background_tasks: BackgroundTasks,
):
    logger.info("업로드 요청: %s (%s)", file.filename, file.content_type)

    if file.content_type not in ALLOWED_CONTENT_TYPES:
        raise HTTPException(
            status.HTTP_415_UNSUPPORTED_MEDIA_TYPE,
            detail=f"허용되지 않는 파일 형식입니다: {file.content_type}",
        )
    if file.size is not None and file.size > MAX_UPLOAD_SIZE:
        raise HTTPException(
            status.HTTP_413_CONTENT_TOO_LARGE,
            detail=f"파일은 {MAX_UPLOAD_SIZE // MB}MB 이하여야 합니다.",
        )

    raw_filename = Path(file.filename or "").name  # 경로 성분 제거
    if not raw_filename:
        raise HTTPException(status.HTTP_400_BAD_REQUEST, detail="파일 이름이 없습니다.")

    asset_id = next(asset_ids)  # 첫 await 전에 ID 확보
    target_path = storage_path(asset_id, raw_filename)
    written = 0

    try:
        async with aiofiles.open(target_path, "wb") as dst:
            while chunk := await file.read(CHUNK_SIZE):
                written += len(chunk)
                if written > MAX_UPLOAD_SIZE:  # file.size를 믿지 않는 2차 방어선
                    raise HTTPException(
                        status.HTTP_413_CONTENT_TOO_LARGE,
                        detail=f"파일은 {MAX_UPLOAD_SIZE // MB}MB 이하여야 합니다.",
                    )
                await dst.write(chunk)

        try:
            asset = MultimediaAsset(
                id=asset_id,
                filename=raw_filename,
                file_size=written,
                content_type=file.content_type,
            )
        except ValueError as err:  # 도메인 검증 실패는 클라이언트 잘못 (4xx)
            raise HTTPException(
                status.HTTP_422_UNPROCESSABLE_CONTENT, detail=str(err)
            ) from err
    except BaseException:
        target_path.unlink(missing_ok=True)  # 실패하면 반쯤 쓴 파일 정리
        raise
    finally:
        await file.close()

    asset_repository[asset_id] = asset
    background_tasks.add_task(transcode_asset, asset_id)
    return asset


@app.get("/assets/{asset_id}", response_model=AssetResponseSchema)
async def get_asset(asset_id: int):
    asset = asset_repository.get(asset_id)
    if asset is None:
        raise HTTPException(status.HTTP_404_NOT_FOUND, detail="파일을 찾을 수 없습니다.")
    return asset


async def transcode_asset(asset_id: int) -> None:
    asset = asset_repository.get(asset_id)
    if asset is None:
        logger.error("자산 ID %s 가 없어 변환을 중단합니다.", asset_id)
        return

    try:
        asset.mark_as_processing()
        logger.info("자산 ID %s -> PROCESSING", asset_id)
        await asyncio.sleep(5)  # 무거운 인코딩 작업 시뮬레이션
        asset.mark_as_completed()
        logger.info("자산 ID %s -> COMPLETED", asset_id)
    except ValueError:
        logger.exception("자산 ID %s 변환 실패", asset_id)


async def stream_file(
    file_path: Path, chunk_size: int = CHUNK_SIZE
) -> AsyncIterator[bytes]:
    async with aiofiles.open(file_path, "rb") as src:
        while chunk := await src.read(chunk_size):
            yield chunk


@app.get("/assets/{asset_id}/download")
async def download_asset(asset_id: int):
    asset = asset_repository.get(asset_id)
    if asset is None:
        raise HTTPException(status.HTTP_404_NOT_FOUND, detail="파일을 찾을 수 없습니다.")

    file_path = storage_path(asset.id, asset.filename)
    if not file_path.exists():
        raise HTTPException(status.HTTP_404_NOT_FOUND, detail="파일을 찾을 수 없습니다.")

    headers = {
        "Content-Disposition": f"attachment; filename*=UTF-8''{quote(asset.filename)}",
        "Content-Length": str(asset.file_size),
        "Cache-Control": "no-cache",
    }
    return StreamingResponse(
        stream_file(file_path),
        media_type=asset.content_type,
        headers=headers,
    )


class SignupRequest(BaseModel):
    email: str


async def send_email(email: str) -> None:
    await asyncio.sleep(3)
    logger.info("회원가입 안내 메일 전송 완료: %s", email)


@app.post("/signup", status_code=status.HTTP_202_ACCEPTED)
async def signup(body: SignupRequest, background_tasks: BackgroundTasks):
    background_tasks.add_task(send_email, body.email)
    return {"message": "회원가입이 접수되었습니다. 안내 메일은 곧 발송됩니다."}
```

</details>

---

## 7. 적용 순서 제안

1. **1-1, 1-2, 1-4** (경쟁 상태 / 에러 응답 / 경로 함수): 동작 버그라서 가장 먼저 적용하세요.
2. **2-1, 2-2** (크기 / 형식 제한): 강의 학습 목표와 직접 연결됩니다. `MAX_UPLOAD_SIZE`와 허용 형식 목록은 서비스에 맞게 조정하세요.
3. **3-1 ~ 3-3** (상태 전이 / 조회 API / signup): 강의 5.3, 5.4 실습(`PENDING` → `COMPLETED` 확인)을 따라 하려면 필요합니다.
4. **4-x** (최신 문법): 동작은 같으니 한 항목씩 적용하며 `/docs`에서 응답 스키마가 어떻게 바뀌는지 같이 보면 좋습니다. 적용 후에는 `uv run ruff check`(별도 설치 필요)로 import 정렬 등을 점검할 수 있습니다.

## 8. 검증 범위 (정직한 기록)

| 구분 | 내용 |
|------|------|
| **직접 실행해서 확인함** | 기존 코드의 동시 업로드 ID/파일명 불일치(다운로드 404), 기존 코드의 빈 파일 500 / 개선 코드의 위 14개 시나리오 / Starlette deprecation 경고 / `UploadFile.size`의 `int \| None` 타입 (소스 확인) |
| **임시 환경에서 실행** | 프로젝트 `.venv`에 `httpx`가 없어서, `uv run --no-project`로 같은 버전의 FastAPI(0.162.0)를 가진 임시 환경에서 `httpx.ASGITransport`로 실행했습니다. `pyproject.toml`, `uv.lock`, 프로젝트의 `storage/`는 건드리지 않았습니다. |
| **실제 서버(`uvicorn`)로는 실행하지 않음** | ASGI 레벨 테스트이며 실제 네트워크 소켓과 브라우저 다운로드는 확인하지 않았습니다. |
| **측정하지 않은 설명** | 2-1의 "multipart는 핸들러 진입 전에 파싱이 끝난다"는 구조적 설명, 4-5의 `slots=True` 메모리 이점, 4-7의 f-string 비용은 일반 지식이며 이번에 벤치마크하지 않았습니다. |
| **적용되지 않음** | 위 개선 코드는 프로젝트 파일에 **적용하지 않았습니다.** 이 문서에만 있습니다. |
