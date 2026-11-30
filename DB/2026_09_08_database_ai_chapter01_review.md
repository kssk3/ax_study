# 데이터베이스 & AI 활용 1장 복습 노트

> 범위: 1강 데이터베이스와 AI 애플리케이션 연동 구조 ~ 6강 외래키와 테이블 관계 설계
>
> 목표: AI 문서 관리 서비스를 예시로 PostgreSQL/Supabase의 기본 구조를 만들고, 데이터 규칙과 테이블 관계까지 한 번에 복습한다.

## 0. 한눈에 보는 전체 흐름

```text
사용자(Client)
    │ 문서 업로드 / 질문 요청
    ▼
애플리케이션(서버 또는 SDK)
    │ Project URL + Publishable Key
    ▼
Supabase ── 인증·권한(RLS) 확인 ──► PostgreSQL
                                      │
                                      ├── users
                                      ├── documents
                                      └── query_logs
```

AI 모델은 요청에 답을 생성하지만, 대화나 문서를 스스로 영구 저장하지 않는다. 사용자 정보, 문서, 질문과 답변 기록은 데이터베이스에 저장하고 필요할 때 다시 읽어 AI 요청에 포함한다.

---

## 1. 데이터베이스, PostgreSQL, Supabase

### 핵심 개념

| 용어 | 의미 | 이 프로젝트에서의 예 |
| --- | --- | --- |
| 데이터베이스 | 데이터를 구조적으로 저장·조회·관리하는 저장소 | 사용자, 문서, AI 답변 기록 |
| RDBMS | 테이블과 테이블의 관계로 데이터를 관리하는 시스템 | PostgreSQL |
| PostgreSQL | 오픈소스 관계형 데이터베이스 | Supabase가 사용하는 DB 엔진 |
| Supabase | PostgreSQL에 인증, API, 파일 저장 등을 결합한 백엔드 플랫폼 | 앱에서 DB를 쓰는 창구 |
| SDK | API를 코드에서 쉽게 호출하도록 만든 도구 모음 | `supabase-py` |

### 3단 구조

| 구성 요소 | 역할 | 예시 |
| --- | --- | --- |
| 클라이언트 | 사용자의 입력을 받고 결과를 보여 줌 | 웹 브라우저, 모바일 앱 |
| 서버/백엔드 | 요청을 검증하고 비즈니스 로직을 수행 | Python, FastAPI 등 |
| 데이터베이스 | 데이터를 저장하고 조건에 따라 조회 | PostgreSQL |

### 연결 정보와 보안

- `SUPABASE_URL`: 어느 Supabase 프로젝트에 요청할지 알려 주는 주소
- `SUPABASE_PUBLISHABLE_KEY`: 클라이언트에서 사용할 수 있는 공개 키. 단, RLS 정책이 반드시 함께 설정되어야 한다.
- `service_role` 키: 모든 권한을 가질 수 있으므로 브라우저·노트북·공개 저장소에 절대 넣지 않는다.
- 비밀값은 코드에 직접 쓰지 않고 `.env` 파일로 관리한다. `.env`는 Git에 커밋하지 않는다.

### Python에서 Supabase 연결하기

먼저 프로젝트에서 패키지를 설치한다.

```bash
uv init --python 3.13
uv add supabase python-dotenv ipykernel
```

`.env` 파일 예시:

```env
SUPABASE_URL="https://your-project.supabase.co"
SUPABASE_PUBLISHABLE_KEY="your-publishable-key"
```

Python 예시:

```python
import os

from dotenv import load_dotenv
from supabase import create_client

load_dotenv()

url = os.environ["SUPABASE_URL"]
key = os.environ["SUPABASE_PUBLISHABLE_KEY"]
supabase = create_client(url, key)

response = supabase.table("documents").select("*").execute()
print(response.data)
```

`os.environ[...]`은 필요한 환경 변수가 없을 때 즉시 오류를 내므로, 연결 정보 누락을 빠르게 발견하기 좋다.

---

## 2. DDL과 `CREATE TABLE`

### DDL과 DML 구분

| 분류 | 대표 명령 | 역할 |
| --- | --- | --- |
| DDL (Data Definition Language) | `CREATE`, `ALTER`, `DROP` | 테이블처럼 데이터를 담는 구조를 정의·변경·삭제 |
| DML (Data Manipulation Language) | `INSERT`, `SELECT`, `UPDATE`, `DELETE` | 테이블 안의 데이터를 추가·조회·수정·삭제 |

`CREATE TABLE`은 데이터가 아니라 **데이터를 담을 틀**을 만든다. 컬럼은 `컬럼명 + 자료형 + 제약조건`으로 정의한다.

### 자주 쓰는 PostgreSQL 자료형

| 자료형 | 용도 | 예시 |
| --- | --- | --- |
| `text` | 길이 제한 없는 문자열 | 제목, 본문, 이메일 |
| `integer` | 정수 | 조회 수, 개수 |
| `boolean` | 참/거짓 | 공개 여부 |
| `timestamp` | 날짜와 시각 | 생성 시각 |
| `uuid` | 고유 식별자 | 사용자 ID, 문서 ID |

### 처음부터 만드는 AI 문서 관리 스키마

Supabase SQL Editor에서 실행할 수 있는 예시다. `gen_random_uuid()`를 쓰기 위해 `pgcrypto` 확장을 먼저 켠다.

```sql
CREATE EXTENSION IF NOT EXISTS pgcrypto;

CREATE TABLE users (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    email text NOT NULL UNIQUE,
    created_at timestamp NOT NULL DEFAULT now()
);

CREATE TABLE documents (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    title text NOT NULL,
    content text NOT NULL,
    status text NOT NULL DEFAULT 'draft',
    category text,
    user_id uuid NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
    created_at timestamp NOT NULL DEFAULT now(),
    CONSTRAINT documents_status_check
        CHECK (status IN ('draft', 'published', 'archived'))
);

CREATE TABLE query_logs (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    question text NOT NULL,
    answer text,
    document_id uuid NOT NULL REFERENCES documents(id) ON DELETE CASCADE,
    created_at timestamp NOT NULL DEFAULT now()
);
```

`id`, `created_at`은 대부분의 테이블에 유용한 공통 컬럼이다. 수정 시간을 별도로 추적하려면 `updated_at` 컬럼과 이를 갱신하는 트리거를 추가할 수 있다.

---

## 3. `ALTER TABLE`로 구조 변경하기

이미 데이터가 있는 테이블에 새 요구사항이 생기면 테이블을 다시 만들지 않고 `ALTER TABLE`로 구조를 바꾼다. 기존 행은 유지되며, 새 컬럼은 기본값이 있으면 기본값으로, 없으면 `NULL`로 채워진다.

```sql
-- 컬럼 추가
ALTER TABLE documents
ADD COLUMN category text;

-- 기본값 추가 또는 변경
ALTER TABLE documents
ALTER COLUMN status SET DEFAULT 'draft';

-- 컬럼 이름 변경
ALTER TABLE documents
RENAME COLUMN content TO body;

-- 변경 뒤 다시 content라는 이름을 사용하고 싶을 때
ALTER TABLE documents
RENAME COLUMN body TO content;

-- 컬럼 하나만 삭제: 실제 데이터도 함께 사라지므로 주의
ALTER TABLE documents
DROP COLUMN category;
```

### 변경 전후 확인

```sql
SELECT
    column_name,
    data_type,
    is_nullable,
    column_default
FROM information_schema.columns
WHERE table_schema = 'public'
  AND table_name = 'documents'
ORDER BY ordinal_position;
```

### `DROP`은 대상과 영향 범위를 먼저 확인한다

```sql
-- 테이블과 그 안의 모든 데이터를 영구 삭제한다.
-- 운영 데이터에는 실행하지 않는다.
DROP TABLE test_table;
```

`DROP TABLE`은 테이블 전체와 모든 행을 지운다. 컬럼 하나만 제거하려는 경우에는 `ALTER TABLE ... DROP COLUMN`을 사용한다. 실제 스키마 변경 SQL은 날짜가 포함된 파일로 남겨 재현과 협업에 활용한다.

---

## 4. 제약조건으로 데이터 무결성 지키기

데이터 무결성은 데이터가 정확하고 일관되며 신뢰할 수 있는 상태다. 애플리케이션 코드에서도 검증해야 하지만, DB 제약조건은 어떤 경로로 데이터가 들어와도 지켜지는 마지막 방어선이다.

| 제약조건 | 역할 | 예시 |
| --- | --- | --- |
| `PRIMARY KEY` | 행을 유일하게 식별하며 `NULL`과 중복을 허용하지 않음 | `users.id` |
| `NOT NULL` | 값 누락을 허용하지 않음 | `documents.title` |
| `UNIQUE` | 같은 값의 중복을 금지 | `users.email` |
| `CHECK` | 지정한 조건을 만족하는 값만 허용 | 문서 상태값 |
| `DEFAULT` | 값이 없을 때 기본값을 넣음 | `created_at DEFAULT now()` |
| `FOREIGN KEY` | 다른 테이블의 실제 행을 참조하도록 강제 | `documents.user_id` |

### 제약조건을 나중에 추가하는 예시

기존 데이터가 제약조건을 만족하는지 먼저 확인한 뒤 실행한다. 예를 들어 중복 이메일이 있으면 `UNIQUE` 추가가 실패한다.

```sql
ALTER TABLE users
ADD CONSTRAINT users_email_unique UNIQUE (email);

ALTER TABLE documents
ALTER COLUMN title SET NOT NULL;

ALTER TABLE documents
ALTER COLUMN content SET NOT NULL;

ALTER TABLE documents
ADD CONSTRAINT documents_status_check
CHECK (status IN ('draft', 'published', 'archived'));
```

### 제약조건 위반을 확인하는 안전한 방법

아래 예시는 오류를 확인한 뒤 `ROLLBACK`으로 실습 데이터를 남기지 않는다. 각각 별도 실행하면 오류 메시지를 더 쉽게 읽을 수 있다.

```sql
BEGIN;

-- title이 없어 NOT NULL 위반
INSERT INTO documents (content, status, user_id)
VALUES ('본문만 있음', 'draft', '00000000-0000-0000-0000-000000000001');

ROLLBACK;
```

위 쿼리는 실제 사용자가 존재하지 않으면 외래키 오류가 먼저 날 수 있다. `NOT NULL`만 확인하려면 실제 `users.id` 값을 넣거나, 테스트 전용 테이블에서 실행한다.

---

## 5. 외래키와 테이블 관계

### 외래키(Foreign Key)

외래키는 자식 테이블의 컬럼이 부모 테이블의 기본키를 가리키도록 하는 제약조건이다.

```sql
user_id uuid REFERENCES users(id)
```

- 부모 테이블: 참조되는 테이블 (`users`)
- 자식 테이블: 참조하는 테이블 (`documents`)
- 외래키 컬럼: 부모의 키 값을 보관하는 컬럼 (`documents.user_id`)

### 이 프로젝트의 ERD

```text
users (1) ─────< (N) documents (1) ─────< (N) query_logs
 id PK                    id PK                    id PK
 email UNIQUE             user_id FK               document_id FK
                          title                    question
                          content                  answer
```

의미는 다음과 같다.

1. 한 사용자는 여러 문서를 가질 수 있다. (`users 1 : N documents`)
2. 한 문서는 여러 질문/답변 기록을 가질 수 있다. (`documents 1 : N query_logs`)
3. 반대로 각 문서의 작성자는 한 명이고, 각 질문 로그는 한 문서에 속한다.

### 참조 무결성

`documents.user_id`에는 `users`에 실제로 존재하는 `id`만 저장할 수 있다. 그래서 “주인 없는 문서”가 생기지 않는다.

```sql
-- 존재하지 않는 사용자 ID이므로 외래키 위반 오류가 발생한다.
INSERT INTO documents (title, content, user_id)
VALUES (
    '테스트 문서',
    '본문',
    '00000000-0000-0000-0000-000000000000'
);
```

### `ON DELETE` 옵션

부모 행을 삭제할 때 연결된 자식 행을 어떻게 처리할지 정한다.

| 옵션 | 부모 삭제 시 동작 | 적합한 상황 |
| --- | --- | --- |
| `RESTRICT` | 자식이 남아 있으면 부모 삭제를 거부 | 사용자를 지우기 전 문서를 먼저 처리해야 할 때 |
| `CASCADE` | 자식도 함께 삭제 | 문서가 사라지면 그 문서의 질문 로그도 의미가 없을 때 |
| `SET NULL` | 자식 외래키 값을 `NULL`로 변경 | 기록은 남기되 부모와의 연결만 끊을 때; 외래키 컬럼이 `NULL` 허용이어야 함 |

이 예시에서는 사용자 삭제를 막기 위해 `documents.user_id`에 `RESTRICT`, 문서 삭제와 함께 질문 로그를 지우기 위해 `query_logs.document_id`에 `CASCADE`를 사용했다. `CASCADE`는 많은 데이터를 연쇄 삭제할 수 있으므로 관계와 삭제 범위를 충분히 확인해야 한다.

---

## 6. 데이터 입력부터 조회까지: 통합 예제

아래는 실제 사용자·문서·질문 로그를 만든 뒤 관계를 조인하여 조회하는 예시다. UUID를 직접 복사하지 않아도 되도록 CTE를 사용한다.

```sql
WITH new_user AS (
    INSERT INTO users (email)
    VALUES ('hong@example.com')
    RETURNING id
),
new_document AS (
    INSERT INTO documents (title, content, status, category, user_id)
    SELECT
        'PostgreSQL 외래키 복습',
        '외래키는 테이블 간 참조 무결성을 보장합니다.',
        'published',
        'database',
        id
    FROM new_user
    RETURNING id
)
INSERT INTO query_logs (question, answer, document_id)
SELECT
    '외래키가 무엇인가요?',
    '다른 테이블의 실제 행을 가리키도록 강제하는 제약조건입니다.',
    id
FROM new_document;
```

```sql
-- 문서, 작성자, 그 문서에 달린 질문/답변을 함께 조회한다.
SELECT
    u.email AS author_email,
    d.title AS document_title,
    d.status,
    q.question,
    q.answer,
    q.created_at AS asked_at
FROM users AS u
JOIN documents AS d ON d.user_id = u.id
LEFT JOIN query_logs AS q ON q.document_id = d.id
ORDER BY d.created_at DESC, q.created_at ASC;
```

`JOIN`은 외래키로 연결된 테이블의 데이터를 하나의 결과로 조회할 때 사용한다. `LEFT JOIN`을 사용했으므로 아직 질문 로그가 없는 문서도 결과에 포함된다.

---

## 7. 실습 체크리스트

- [ ] Supabase 프로젝트를 만들고 SQL Editor에서 `SELECT now();`를 실행했다.
- [ ] `.env`에 URL과 Publishable Key를 저장하고, `.env`를 Git에 제외했다.
- [ ] `users`, `documents`, `query_logs` 테이블을 만들었다.
- [ ] `id`, `created_at`, `NOT NULL`, `UNIQUE`, `CHECK`, `DEFAULT`의 목적을 설명할 수 있다.
- [ ] `documents.user_id`, `query_logs.document_id`에 외래키를 적용했다.
- [ ] 존재하지 않는 사용자 ID로 문서를 추가했을 때 오류가 나는 이유를 설명할 수 있다.
- [ ] `RESTRICT`, `CASCADE`, `SET NULL`의 차이와 삭제 영향을 설명할 수 있다.
- [ ] `information_schema.columns`로 변경 전후 스키마를 검증했다.

## 8. 최종 요약

1. 데이터베이스는 AI 서비스의 사용자·문서·대화 기록을 안전하게 보관하는 기억 장치다.
2. Supabase는 PostgreSQL을 기반으로 인증과 API 등 백엔드 기능을 제공한다.
3. DDL의 `CREATE`, `ALTER`, `DROP`은 테이블 구조를 다루며, `DROP`은 되돌리기 어려워 특히 주의해야 한다.
4. `PRIMARY KEY`, `NOT NULL`, `UNIQUE`, `CHECK`, `DEFAULT`는 잘못된 데이터가 저장되는 것을 막는다.
5. 외래키는 테이블을 연결하고 참조 무결성을 보장한다.
6. 삭제 규칙은 데이터 성격에 맞춰 설계한다. 무심코 `CASCADE`를 쓰면 연쇄 삭제가 발생할 수 있다.
