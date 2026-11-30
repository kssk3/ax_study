# LLM 파이프라인과 데이터베이스 트랜잭션 복습

## 1. 전체 흐름

이번 학습은 서로 다른 두 시스템에서 **입력부터 결과 확정까지의 흐름을 설계하는 법**을 다룬다.

```text
LLM 애플리케이션
시스템 지침 + 사용자 변수 → ChatPromptTemplate → gpt-5-mini → StrOutputParser → 순수 텍스트

데이터베이스
BEGIN → 여러 INSERT/UPDATE/DELETE → COMMIT(확정) 또는 ROLLBACK(취소) → 일관된 데이터
```

LLM 파이프라인에서는 원하는 답변을 얻도록 입력과 출력을 정리한다. 데이터베이스 트랜잭션에서는 여러 변경이 모두 성공하거나 모두 취소되도록 결과를 안전하게 확정한다.

## 2. LLM 입력: 역할과 변수로 프롬프트 만들기

`ChatPromptTemplate`은 시스템 메시지와 사용자 메시지를 한 덩어리의 대화 구조로 조립한다. 시스템 메시지에는 모델의 역할과 응답 기준을, 사용자 메시지에는 매번 달라지는 질문을 둔다.

```python
from langchain_core.prompts import ChatPromptTemplate

prompt = ChatPromptTemplate.from_messages([
    (
        "system",
        "당신은 친절한 프리랜서 영어 강사입니다. "
        "가장 자연스러운 영어 표현 1개와 그 이유를 설명해 주세요.",
    ),
    ("human", "{question}"),
])

messages = prompt.invoke({
    "question": "식당에서 남은 음식을 포장해 달라고 할 때 어떻게 말하나요?"
})

print(messages)
```

- `system`: 모델이 일관되게 따를 역할과 규칙
- `human`: 사용자의 실제 입력
- `{question}`: `invoke()` 시 값으로 대체되는 변수 자리

> ⭐️ 변수 이름은 템플릿과 `invoke()` 딕셔너리에서 정확히 같아야 한다. 예를 들어 `{question}`을 만들었다면 `{"question": "..."}`으로 전달해야 한다.

### 비교: 구조화된 템플릿과 문자열 직접 조합

**권장: 역할과 질문을 분리한 템플릿**

```python
messages = prompt.invoke({"question": "Can I get this to go?"})
```

**비교: 문자열 직접 조합**

```python
question = "Can I get this to go?"
text = "당신은 친절한 영어 강사입니다. 질문: " + question
```

| 기준 | `ChatPromptTemplate` | 문자열 직접 조합 |
| --- | --- | --- |
| 메시지 역할 | `system`, `human` 역할이 분명함 | 모두 하나의 문자열이 됨 |
| 재사용 | 변수만 바꿔 반복 호출 가능 | 형식이 복잡해질수록 관리가 어려움 |
| 적합한 경우 | 대화형 LLM 호출 | 아주 짧은 일회성 텍스트 |

두 비교 코드는 외부 API를 호출하지 않으며, Python 문법으로 확인할 수 있다. 단, 첫 번째 코드는 `langchain-core` 패키지가 설치된 환경에서 실행한다.

## 3. LLM 출력: 프롬프트·모델·파서를 체인으로 연결하기

모델은 보통 본문 외에도 사용량·메타데이터 등을 포함한 응답 객체를 돌려준다. `StrOutputParser`를 마지막에 연결하면 필요한 본문 텍스트만 얻을 수 있다.

```python
from dotenv import load_dotenv
from langchain_core.output_parsers import StrOutputParser
from langchain_openai import ChatOpenAI

load_dotenv()  # .env의 OPENAI_API_KEY를 환경 변수로 읽음

model = ChatOpenAI(model="gpt-5-mini")
parser = StrOutputParser()

chain = prompt | model | parser

result = chain.invoke({
    "question": "4인 가족의 필리핀 다바오 5일 휴가 일정을 짜줘."
})
print(result)
```

파이프 기호 `|`는 왼쪽 결과를 오른쪽 입력으로 전달한다.

1. `prompt`가 질문을 메시지 구조로 바꾼다.
2. `model`이 메시지를 받아 AI 응답을 생성한다.
3. `parser`가 응답 객체에서 문자열 본문만 추출한다.

> ⭐️ API 키는 `.env`에 보관하고 코드·노트·깃 저장소에 직접 쓰지 않는다. `load_dotenv()`는 키를 읽는 단계일 뿐, 키 값 자체를 출력하면 안 된다.

### 비교: 모델 응답 객체와 정제된 텍스트

**파서 없이 모델만 사용**

```python
raw_chain = prompt | model
raw_response = raw_chain.invoke({"question": "다바오 여행 일정을 알려줘."})
```

**파서를 연결해 텍스트만 사용**

```python
text_chain = prompt | model | StrOutputParser()
text_response = text_chain.invoke({"question": "다바오 여행 일정을 알려줘."})
```

| 기준 | 파서 없음 | `StrOutputParser()` 연결 |
| --- | --- | --- |
| 결과 형태 | AI 메시지 응답 객체 | 문자열(`str`) |
| 후속 처리 | `content` 등 속성을 처리해야 할 수 있음 | 바로 출력·저장·전달하기 쉬움 |
| 적합한 경우 | 메타데이터까지 살펴볼 때 | 사용자에게 본문만 보여 줄 때 |

위 체인 예시는 인증 키와 네트워크가 필요한 실행 예시다. Python 문법만 정적으로 확인했으며, 실제 결과는 유효한 `OPENAI_API_KEY`가 설정된 환경에서 확인한다.

## 4. 응용: 어려운 개념을 쉬운 비유로 설명하는 체인

프롬프트의 시스템 역할만 바꾸면 같은 파이프라인을 다른 서비스에 재사용할 수 있다.

```python
explain_prompt = ChatPromptTemplate.from_messages([
    (
        "system",
        "당신은 컴퓨터 기초 개념을 일상적인 사물에 빗대어 "
        "쉽게 설명하는 교육 전문가입니다.",
    ),
    ("human", "{question}"),
])

explain_chain = explain_prompt | model | StrOutputParser()
answer = explain_chain.invoke({
    "question": "데이터베이스가 무엇인지 냉장고에 빗대어 설명해줘."
})
print(answer)
```

핵심은 모델이나 파서를 매번 새로 만드는 것이 아니라, **역할에 맞는 프롬프트만 교체해 동일한 체인 구조를 재사용**하는 것이다.

## 5. TCL과 트랜잭션: 여러 변경을 하나의 작업으로 묶기

TCL(Transaction Control Language)은 데이터 변경 작업을 묶고 제어한다. 트랜잭션은 여러 SQL이 **모두 성공하거나 모두 실패해야 하는 하나의 작업 단위**다.

| 명령어 | 역할 |
| --- | --- |
| `BEGIN` | 트랜잭션 시작 |
| `COMMIT` | 지금까지의 변경을 영구 확정 |
| `ROLLBACK` | `BEGIN` 이후 변경을 취소하고 이전 상태로 복구 |

```sql
BEGIN;

INSERT INTO users (email, name)
VALUES ('tester@example.com', '테스터');

INSERT INTO documents (user_id, title, content)
VALUES (
    (SELECT id FROM users WHERE email = 'tester@example.com'),
    '기본 문서',
    '자동 생성된 문서입니다.'
);

COMMIT;
```

위 예시에서 사용자 생성과 기본 문서 생성은 서로 의존한다. 둘을 트랜잭션으로 묶으면 둘 다 저장되거나, 오류가 났을 때 둘 다 취소된다.

> ⭐️ `COMMIT` 전 변경은 영구 확정이 아니다. 같은 연결에서는 조회될 수 있어도, 연결이 끊기거나 `ROLLBACK`하면 사라질 수 있다.

## 6. ACID와 ROLLBACK

ACID는 신뢰할 수 있는 트랜잭션이 지켜야 할 네 가지 성질이다.

| 원칙 | 뜻 | 이 강의에서의 예 |
| --- | --- | --- |
| Atomicity(원자성) | 모두 성공하거나 모두 실패 | 사용자·문서 삽입을 함께 취소 |
| Consistency(일관성) | 제약 조건과 규칙을 지킴 | 존재하지 않는 `user_id`를 막음 |
| Isolation(격리성) | 동시에 실행되는 작업이 서로 부당하게 간섭하지 않음 | 다른 트랜잭션의 미확정 변경과 분리 |
| Durability(지속성) | `COMMIT`된 변경은 장애 뒤에도 남음 | 확정된 사용자·문서가 보존됨 |

`ROLLBACK`은 오류가 나거나 검증에 실패했을 때 `BEGIN` 이후의 모든 변경을 되돌린다.

```sql
BEGIN;

INSERT INTO users (email, name)
VALUES ('rollback@example.com', '롤백유저');

-- 존재하지 않는 사용자이므로 외래 키 제약 조건 오류가 발생한다고 가정
INSERT INTO documents (user_id, title)
VALUES (99999, '오류 유도 문서');

ROLLBACK;

SELECT * FROM users WHERE email = 'rollback@example.com';
```

`ROLLBACK` 뒤 마지막 조회에서는 `rollback@example.com` 사용자가 없어야 한다. PostgreSQL에서는 트랜잭션 안의 명령 하나가 오류를 내면 해당 트랜잭션은 실패 상태가 되며, 다음 작업을 하려면 먼저 `ROLLBACK`으로 상태를 정리해야 한다.

## 7. 비교: 트랜잭션이 있을 때와 없을 때

**위험: 트랜잭션 없이 각각 실행**

```sql
INSERT INTO users (email, name)
VALUES ('half@example.com', '반쪽유저');

-- 외래 키 오류로 실패
INSERT INTO documents (user_id, title)
VALUES (99999, '없는 사용자 문서');
```

**안전: 하나의 트랜잭션으로 묶기**

```sql
BEGIN;

INSERT INTO users (email, name)
VALUES ('safe@example.com', '안전유저');

INSERT INTO documents (user_id, title)
VALUES (99999, '오류 문서');

ROLLBACK;
```

| 기준 | 트랜잭션 없음 | `BEGIN` + `ROLLBACK` |
| --- | --- | --- |
| 두 번째 `INSERT` 실패 | 첫 번째 사용자가 남음 | 첫 번째 사용자도 함께 취소 |
| 데이터 상태 | 문서 없는 반쪽 데이터가 남을 수 있음 | 시작 전 상태로 복구 |
| 보장하는 성질 | 원자성 보장 없음 | 원자성을 지켜 정합성 유지 |

연결된 작업은 트랜잭션으로 묶어야 한다. 예를 들어 계좌이체의 출금·입금, 회원 생성·기본 문서 생성처럼 둘 중 하나만 성공하면 안 되는 작업이 대표적이다.

## 8. 프로젝트에서 트랜잭션을 쓰는 판단법

트랜잭션은 "SQL이 여러 줄이라서" 사용하는 것이 아니다. **변경 중 하나만 반영되었을 때 서비스의 약속이 깨지는가**를 기준으로 판단한다.

| 프로젝트 상황 | 명시적 트랜잭션 | 이유 |
| --- | --- | --- |
| 주문 생성 + 재고 차감 | 필요 | 주문만 생기거나 재고만 줄면 안 됨 |
| 회원 생성 + 조직 멤버십 + 기본 문서 생성 | 필요 | 가입이 반쪽 상태로 끝나면 안 됨 |
| 계좌 출금 + 입금 | 필요 | 돈이 한쪽에서만 이동하면 안 됨 |
| 단일 행의 프로필 이름 수정 | 보통 불필요 | 하나의 `UPDATE` 문 자체가 원자적으로 처리됨 |
| 분석 로그 1건 기록 | 보통 불필요 | 실패해도 핵심 비즈니스 상태를 깨지 않는 경우가 많음 |
| DB 변경 + 결제 API/이메일 발송 | DB 트랜잭션만으로는 부족 | 외부 시스템은 `ROLLBACK`으로 취소되지 않음 |

다음 질문에 모두 "예"라면 트랜잭션 후보이다.

1. 이 변경들 중 하나가 실패하면 나머지도 남으면 안 되는가?
2. 모두 같은 데이터베이스에서 처리되는가?
3. 동시에 요청이 들어오면 재고, 잔액, 좌석 수 같은 값이 잘못될 수 있는가?

> ⭐️ 트랜잭션은 데이터베이스 안의 변경을 묶는다. 결제 승인, 이메일, Slack 메시지, 파일 업로드처럼 DB 밖에서 일어난 결과까지 되돌려 주지는 않는다.

## 9. 실무에서 자주 하는 실수와 안전한 패턴

아래 SQL은 PostgreSQL 예시이며, `products(id, stock)`, `orders(product_id, status)`, `outbox_events(...)` 같은 테이블이 있다고 가정한다.

### 실수 1: 재고를 먼저 읽고 나중에 차감하기

재고가 1개일 때 두 요청이 거의 동시에 `SELECT stock`을 하면, 둘 다 재고가 있다고 판단한 뒤 주문을 만들 수 있다. 애플리케이션의 `if stock > 0` 조건만으로는 동시 요청을 막지 못한다.

**위험한 방식: 조회와 변경이 분리됨**

```sql
-- 요청 A와 요청 B가 모두 stock = 1을 읽을 수 있음
SELECT stock FROM products WHERE id = 42;

-- 애플리케이션에서 stock > 0이라고 판단한 뒤 실행
UPDATE products SET stock = stock - 1 WHERE id = 42;
INSERT INTO orders (product_id, status) VALUES (42, 'PENDING');
```

**안전한 방식: 조건을 포함한 차감을 먼저 수행**

```sql
BEGIN;

WITH reserved_product AS (
    UPDATE products
    SET stock = stock - 1
    WHERE id = 42
      AND stock > 0
    RETURNING id
)
INSERT INTO orders (product_id, status)
SELECT id, 'PENDING'
FROM reserved_product
RETURNING id;

COMMIT;
```

| 기준 | 조회 후 차감 | 조건부 `UPDATE` + 트랜잭션 |
| --- | --- | --- |
| 재고 확인 | 앱 메모리의 과거 값 | DB가 변경 시점에 다시 확인 |
| 동시 요청 | 초과 판매 위험 | 한 요청만 재고를 차감 가능 |
| 주문 생성 실패 | 재고가 먼저 줄 수 있음 | `ROLLBACK`으로 재고 차감도 취소 |

마지막 `RETURNING`이 0행이면 재고 부족이다. 이 SQL은 재고 예약에 성공한 행만 주문으로 옮기므로, 분기 코드를 빼먹어도 품절 상품의 주문이 생성되지 않는다. 응답을 만들기 전에 0행 여부를 DB 드라이버 또는 ORM에서 확인한다. `COMMIT` 전에 네트워크 요청이나 오래 걸리는 작업을 넣지 않는다.

### 실수 2: 애플리케이션의 중복 검사만 믿기

회원 가입에서 "이 이메일이 없으면 INSERT"라고 먼저 검사하면, 두 요청이 동시에 검사한 순간에는 둘 다 없다고 나올 수 있다. 트랜잭션을 사용해도 DB 제약 조건이 없으면 중복을 완전히 막지 못한다.

**위험한 방식: 검사와 삽입을 분리**

```sql
SELECT id FROM users WHERE email = 'new@example.com';
-- 결과가 없으면 애플리케이션이 INSERT를 실행
INSERT INTO users (email, name) VALUES ('new@example.com', '신규회원');
```

**안전한 방식: DB 규칙과 삽입을 함께 사용**

```sql
-- 스키마를 만들 때 한 번만 설정
ALTER TABLE users
ADD CONSTRAINT users_email_unique UNIQUE (email);

-- 가입 요청마다 실행
INSERT INTO users (email, name)
VALUES ('new@example.com', '신규회원')
ON CONFLICT (email) DO NOTHING
RETURNING id;
```

반환 행이 없으면 이미 가입된 이메일로 처리한다. `UNIQUE`, 외래 키, `CHECK` 제약 조건은 애플리케이션 실수나 동시 요청에도 최후의 방어선이 된다.

> ⭐️ 트랜잭션은 여러 변경의 묶음이고, 제약 조건은 데이터 자체의 규칙이다. 실무에서는 둘 중 하나를 고르는 것이 아니라 함께 사용한다.

### 실수 3: DB 트랜잭션 안에서 결제·메일을 호출하기

다음 흐름은 위험하다. 결제는 성공했는데 뒤의 DB `COMMIT`이 실패하면, 고객은 결제됐지만 주문이 없는 상태가 된다. 반대로 트랜잭션이 열려 있는 동안 외부 API를 기다리면 DB 잠금도 오래 잡는다.

```text
BEGIN
  주문 INSERT
  결제 API 호출  ← 외부 시스템, 느리거나 재시도될 수 있음
  재고 UPDATE
COMMIT 실패      ← 결제 결과는 ROLLBACK되지 않음
```

**안전한 방식: Outbox 패턴으로 DB 변경과 "발송할 일"을 함께 저장**

```sql
BEGIN;

WITH reserved_product AS (
    UPDATE products
    SET stock = stock - 1
    WHERE id = 42
      AND stock > 0
    RETURNING id
),
created_order AS (
    INSERT INTO orders (product_id, status)
    SELECT id, 'CONFIRMED'
    FROM reserved_product
    RETURNING id, product_id
)
INSERT INTO outbox_events (event_type, payload, status)
SELECT
    'order_confirmed',
    jsonb_build_object('order_id', id, 'product_id', product_id),
    'PENDING'
FROM created_order
RETURNING id;

COMMIT;
```

마지막 `RETURNING`이 0행이면 재고가 없어 주문과 이벤트 모두 생성되지 않는다. `COMMIT` 뒤의 별도 워커가 `outbox_events`를 읽어 이메일·메시지 전송을 시도하고, 성공한 이벤트만 `SENT`로 바꾼다. 실패하면 재시도한다. 같은 이벤트가 두 번 전송될 수 있으므로 이벤트 ID를 멱등 키로 사용해 수신 측에서도 중복을 안전하게 처리해야 한다.

결제처럼 외부 결과를 먼저 받아야 하는 업무는 보통 다음처럼 상태를 나눠 처리한다.

```text
1. 짧은 DB 트랜잭션: 주문을 PENDING 상태로 만들고 COMMIT
2. 트랜잭션 밖에서: 결제 API 호출 (멱등 키 사용)
3. 짧은 DB 트랜잭션: 성공이면 PAID, 실패면 FAILED로 상태 갱신
```

### 실수 4: 오류를 잡은 뒤 ROLLBACK하지 않고 계속 사용하기

PostgreSQL은 트랜잭션 중 SQL 오류가 나면 해당 트랜잭션을 실패 상태로 표시한다. 오류를 로그만 남기고 다음 SQL을 실행하면 계속 실패한다.

```sql
BEGIN;

INSERT INTO documents (user_id, title)
VALUES (99999, '없는 사용자 문서');  -- 외래 키 오류라고 가정

-- 여기서 다음 SQL도 실행할 수 없음: 현재 트랜잭션은 실패 상태
INSERT INTO audit_logs (message) VALUES ('오류 기록');

ROLLBACK;
```

안전한 흐름은 **오류를 감지하면 즉시 `ROLLBACK`하고**, 오류 기록이 꼭 필요하면 새 트랜잭션 또는 별도 연결에서 저장하는 것이다. 예외를 삼킨 뒤 같은 트랜잭션으로 계속 진행하지 않는다.

## 10. 프로젝트 구현 전 확인 목록

- [ ] 함께 성공·실패해야 하는 DB 변경을 하나의 트랜잭션으로 묶었는가?
- [ ] 재고·잔액·중복 가입처럼 경쟁이 있는 값은 조건부 `UPDATE`와 `UNIQUE`·외래 키 같은 DB 제약 조건으로 보호했는가?
- [ ] 트랜잭션 안에서 HTTP 요청, 이메일 전송, 파일 업로드, 긴 계산을 하지 않았는가?
- [ ] 오류가 나면 `ROLLBACK`하고, 실패 상태의 트랜잭션을 재사용하지 않는가?
- [ ] 결제·메시지 같은 외부 연동에는 상태 전이, 재시도, 멱등 키 또는 Outbox 패턴을 설계했는가?
- [ ] 주문 생성·재고 차감·결제 실패처럼 실제 실패 상황을 테스트로 재현했는가?

## 11. 핵심 정리

1. LLM 애플리케이션은 `프롬프트 → 모델 → 출력 파서` 체인으로 입력·출력을 예측 가능하게 만들 수 있다.
2. `ChatPromptTemplate`은 역할과 사용자 변수를 분리하며, `StrOutputParser`는 모델 결과를 순수 텍스트로 정제한다.
3. TCL은 `BEGIN`, `COMMIT`, `ROLLBACK`으로 여러 데이터 변경을 하나의 작업 단위로 제어한다.
4. ACID 중 원자성은 연결된 작업이 일부만 저장되는 문제를 막는다.
5. 오류가 발생한 트랜잭션은 `ROLLBACK`으로 정리하고, 영구 저장할 때만 `COMMIT`한다.
6. 실무에서는 트랜잭션만으로 충분하지 않다. DB 제약 조건으로 데이터 규칙을 지키고, 외부 연동에는 상태 전이·재시도·멱등성 설계를 더한다.
