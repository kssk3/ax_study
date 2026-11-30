# 데이터베이스 구조·관계·테이블 생성 복습

> 학습일: 2026-09-04  
> 범위: SQL & 데이터베이스 1장 2~4강

## 1. 전체 흐름

데이터베이스 설계와 사용은 다음 순서로 연결된다.

1. **스키마**로 테이블, 열, 타입, 제약 조건을 설계한다.
2. **PK와 FK**로 각 행을 식별하고 테이블 사이를 연결한다.
3. 관계가 1:1, 1:N, N:M 중 무엇인지 판단하고 필요하면 중간 테이블을 둔다.
4. `CREATE TABLE`로 구조를 만들고 `INSERT INTO`로 데이터를 넣는다.
5. `\d 테이블명`과 `SELECT`로 구조와 입력 결과를 확인한다.

## 2. 데이터 타입과 스키마

**데이터 타입**은 열에 저장할 수 있는 값의 종류를 정한다. 잘못된 형식의 입력을 막고 값의 의미를 분명히 한다. **스키마**는 테이블, 열, 타입, 키, 제약 조건을 포함한 데이터베이스의 설계도다.

| 타입 | 용도 | 예시 |
| --- | --- | --- |
| `INT` | 정수 | 나이 `25`, 수량 `100` |
| `VARCHAR(n)` | 최대 길이가 정해진 문자열 | 이름, 이메일 |
| `TEXT` | 길이가 불규칙한 긴 문자열 | 게시글 본문 |
| `DATE` | 날짜 | `2024-01-01` |
| `DECIMAL(p, s)` | 정확한 소수. 전체 유효 숫자 `p`, 소수점 아래 `s`자리 | 가격 `29900.50` |
| `BOOLEAN` | 참·거짓 | `true`, `false` |

`VARCHAR(n)`은 이름처럼 최대 길이가 업무 규칙인 값에, `TEXT`는 본문처럼 길이가 예측되지 않는 값에 적합하다. PostgreSQL에서는 두 타입의 일반적인 성능 차이보다 **길이를 제한해야 하는 업무 규칙이 있는지**를 기준으로 고르는 편이 안전하다.

## 3. 키·제약 조건·참조 무결성

### PK와 FK

- **PK(기본키)**: 테이블의 각 행을 유일하게 식별한다. 중복과 `NULL`이 불가능하다.
- **FK(외래키)**: 다른 테이블의 PK(또는 `UNIQUE` 키)를 참조해 두 테이블을 연결한다. 한 테이블에는 여러 FK가 있을 수 있다.
- PK 제약은 테이블당 하나지만, 여러 열을 묶은 **복합키**를 지정할 수 있다. 예: 수강 신청의 `(student_id, course_id)`.

```text
users                         orders
user_id (PK)  <-----------    user_id (FK)
                              order_id (PK)
```

`orders.user_id = 1`은 `users.user_id = 1`을 참조하므로 주문이 누구의 것인지 알 수 있다.

### 자주 쓰는 제약 조건

| 제약 조건 | 의미 |
| --- | --- |
| `PRIMARY KEY` | 유일 식별자. 중복·`NULL` 불가 |
| `NOT NULL` | 반드시 값이 있어야 함 |
| `UNIQUE` | 중복 값 불가. PostgreSQL에서는 여러 `NULL`을 허용할 수 있음 |
| `DEFAULT 값` | 값을 생략하면 기본값 적용 |
| `REFERENCES` | 다른 테이블의 키를 참조하는 FK 지정 |

**참조 무결성**은 FK 값이 부모 테이블에 실제로 존재해야 한다는 규칙이다. 따라서 회원이 없는 `user_id`로 주문을 입력할 수 없다.

> ⭐️ 기본적으로 자식 행이 있으면 부모 행 삭제가 거부된다. `ON DELETE CASCADE`는 자식 행까지 함께 삭제하고, `ON DELETE SET NULL`은 자식 FK를 `NULL`로 바꾼다. 후자는 해당 FK 열이 `NULL`을 허용해야 한다.

## 4. 정규화: 중복과 이상 현상 줄이기

정규화는 중복 데이터를 줄이고 갱신 누락 같은 이상 현상을 막기 위해 테이블을 단계적으로 분리하는 과정이다.

| 단계 | 핵심 질문 | 분리 예시 |
| --- | --- | --- |
| 1NF | 한 칸에 값이 하나인가? | `course_names = 'SQL, Python'`을 과목별 행으로 분리 |
| 2NF | 복합키의 일부에만 의존하는 열이 있는가? | `student_name`, `course_name`을 학생·과목 테이블로 분리 |
| 3NF | PK가 아닌 열끼리 의존하는가? | `grade_id → grade_name`을 등급 테이블로 분리 |

정규화하면 수정할 곳이 줄어 일관성이 좋아진다. 반면 지나치게 분리하면 조회 때 `JOIN`이 많아질 수 있으므로, 실무에서는 무결성과 조회 성능을 함께 고려한다.

## 5. 테이블 간 관계와 ERD

| 관계 | 뜻 | 예시 |
| --- | --- | --- |
| 1:1 | 한 행이 다른 테이블의 한 행과 대응 | 회원 : 회원 상세정보 |
| 1:N | 한 행이 반대편의 여러 행과 연결 | 회원 : 주문, 게시글 : 댓글 |
| N:M | 양쪽 모두 여러 행과 연결 | 학생 : 강의, 상품 : 태그 |

N:M 관계는 두 테이블만으로 직접 표현하지 않고 **중간 테이블(Junction Table)** 로 나눈다.

```text
students  1 ── N  enrollments  N ── 1  courses
                  (student_id, course_id)
```

수강(`enrollments`) 테이블을 두면 학생 : 수강, 강의 : 수강이라는 두 개의 1:N 관계가 된다.

### ERD 읽는 법

ERD(Entity Relationship Diagram)는 테이블과 관계를 시각적으로 나타낸 그림이다.

- 엔티티(Entity): 테이블
- 속성(Attribute): 열과 데이터 타입
- 관계(Relationship): 테이블을 잇는 선과 수량 기호

까마귀발 표기법에서 `|`는 필수(최소 1), `O`는 선택(0), `<`는 여러 개를 뜻한다.

| 표기 | 의미 |
| --- | --- |
| `||` | 정확히 1개, 필수 |
| `O<` | 0개 이상 |
| `|<` | 1개 이상 |

```text
회원 || ──── O< 주문
```

이 표기는 “회원 한 명은 주문을 0개 이상 가질 수 있고, 주문 하나는 정확히 한 명의 회원에 속한다”는 1:N 관계다. 복잡한 ERD는 가장 많은 선이 연결된 중심 테이블에서 시작해, 선 양 끝을 보며 “A 하나는 B를 몇 개 가질 수 있는가?”라고 질문하면서 읽는다.

## 6. DDL과 DML

| 분류 | 역할 | 대표 명령 |
| --- | --- | --- |
| DDL | 데이터베이스 구조를 정의·변경·삭제 | `CREATE`, `ALTER`, `DROP` |
| DML | 테이블의 데이터를 조회·삽입·수정·삭제 | `SELECT`, `INSERT`, `UPDATE`, `DELETE` |
| DCL | 권한 제어 | `GRANT`, `REVOKE` |
| TCL | 트랜잭션 확정·취소 | `COMMIT`, `ROLLBACK` |

쉽게 말해 DDL은 **그릇(테이블)의 모양을 바꾸는 일**, DML은 **그릇 안의 데이터를 다루는 일**이다.

> ⭐️ `CREATE`, `ALTER`, `DROP`, `TRUNCATE`가 항상 `ROLLBACK` 불가능한 것은 아니다. PostgreSQL은 보통 트랜잭션 안의 DDL을 롤백할 수 있지만, DBMS·명령에 따라 동작이 다르다. 특히 `DROP`과 `TRUNCATE`는 데이터 손실 위험이 크므로 운영 환경에서는 백업과 트랜잭션 지원 여부를 먼저 확인한다.

## 7. DDL: 테이블 구조 생성·변경·삭제

```sql
CREATE TABLE users (
    user_id    INT PRIMARY KEY,
    username   VARCHAR(50)  NOT NULL,
    email      VARCHAR(100) NOT NULL,
    created_at DATE         NOT NULL
);
```

`CREATE TABLE`에서는 테이블 이름뿐 아니라 열 이름, 데이터 타입, 제약 조건을 한 번에 정의한다. 인덱스·타입 등 다른 데이터베이스 객체도 `CREATE`, `ALTER`, `DROP`으로 관리한다.

### `ALTER TABLE`: 열과 제약 조건 바꾸기

`ALTER TABLE` 뒤에 수행할 변경을 적는다. 열 삭제는 `DROP COLUMN`만 단독으로 쓰지 않고 반드시 `ALTER TABLE`과 함께 사용한다.

```sql
-- 열 추가
ALTER TABLE users
ADD COLUMN phone VARCHAR(20);

-- 열 이름 변경
ALTER TABLE members
RENAME COLUMN nickname TO display_name;

-- 빈 열 또는 안전하게 변환 가능한 데이터의 타입 변경
ALTER TABLE users
ALTER COLUMN phone TYPE VARCHAR(30);

-- 기존 문자열 값을 정수로 변환해야 할 때 (PostgreSQL)
ALTER TABLE members
ALTER COLUMN age TYPE INT USING age::INT;

-- 제약 조건 추가 및 삭제
ALTER TABLE users
ADD CONSTRAINT users_email_key UNIQUE (email);

ALTER TABLE users
DROP CONSTRAINT users_email_key;

-- 이미 NOT NULL인 열에 PK 또는 값 규칙 추가
ALTER TABLE products
ADD CONSTRAINT products_pkey PRIMARY KEY (product_id);

ALTER TABLE products
ADD CONSTRAINT products_price_nonnegative CHECK (price >= 0);
```

`USING`은 기존 값을 새 타입으로 **어떻게 변환할지** 지정한다. 예를 들어 `'20'`은 `INT`로 바꿀 수 있지만, `'스무 살'`은 변환할 수 없어 실패한다.

`PRIMARY KEY`를 추가하려면 기존 값이 중복되거나 `NULL`이면 안 되고, `CHECK`를 추가하려면 이미 저장된 모든 행도 조건을 만족해야 한다.

```sql
-- 기본값과 NOT NULL 설정·해제
ALTER TABLE users
ALTER COLUMN created_at SET DEFAULT CURRENT_DATE;

ALTER TABLE users
ALTER COLUMN phone DROP NOT NULL;

-- 열과 테이블 삭제
ALTER TABLE users
DROP COLUMN phone;

DROP TABLE users;
```

PostgreSQL의 `psql`에서는 `\d users`로 현재 테이블 구조를 확인할 수 있다. 구조를 삭제하는 명령을 실행하기 전, 이처럼 대상과 제약 조건을 확인한다.

외래키는 현재 테이블의 열이 참조 대상 테이블의 PK 또는 `UNIQUE` 열을 가리키도록 만든다.

```sql
ALTER TABLE orders
ADD CONSTRAINT orders_user_id_fkey
FOREIGN KEY (user_id)
REFERENCES users (user_id)
ON DELETE CASCADE;
```

| `ON DELETE` 옵션 | 부모 행 삭제 시 자식 행의 처리 | 적합한 경우 |
| --- | --- | --- |
| 기본값 (`NO ACTION`) | 자식 행이 있으면 삭제를 거부 | 자식 데이터가 반드시 부모를 가져야 함 |
| `CASCADE` | 관련 자식 행도 함께 삭제 | 부모에 완전히 종속된 상세·목록 데이터 |
| `SET NULL` | 자식 FK 값을 `NULL`로 변경 | 관계는 끊어져도 자식 기록은 보존해야 함 |

> ⭐️ `SET NULL`을 쓰려면 FK 열이 `NOT NULL`이면 안 된다. `CASCADE`는 연쇄 삭제 범위를 이해한 뒤에만 사용한다.

### `TRUNCATE`와 `DROP`의 차이

```sql
-- 테이블 구조는 남기고, 모든 행만 빠르게 비우기
TRUNCATE TABLE products;

-- 구조와 데이터를 함께 제거하기
DROP TABLE products;
```

| 명령 | 테이블 구조 | 행 데이터 | 주된 용도 |
| --- | --- | --- | --- |
| `DELETE FROM products` | 유지 | 조건을 만족하는 행만 삭제 가능 | 선택 삭제 |
| `TRUNCATE TABLE products` | 유지 | 모든 행 삭제 | 테이블 초기화 |
| `DROP TABLE products` | 삭제 | 함께 삭제 | 테이블 자체 폐기 |

`TRUNCATE`는 `WHERE` 절을 사용할 수 없다. FK로 참조되는 테이블을 비우거나 삭제할 때는 제약 조건과 `CASCADE` 옵션을 신중히 확인한다.

## 8. DML: 데이터 입력·수정·삭제

### `INSERT INTO`: 한 행과 여러 행 입력

열 이름을 명시하면 값의 목적이 명확하고, 열 순서 변경이나 일부 열만 입력하는 상황에 더 안전하다.

```sql
-- 권장: 열 이름을 명시
INSERT INTO users (user_id, username, email, created_at)
VALUES (1, '홍길동', 'hong@example.com', '2024-01-01');

-- 모든 열을 정의된 순서대로 넣는 방식
INSERT INTO users
VALUES (2, '김영희', 'kim@example.com', '2024-01-15');
```

| 기준 | 열 이름 명시 | 열 목록 생략 |
| --- | --- | --- |
| 값의 대상 파악 | 명확함 | 테이블 열 순서를 알아야 함 |
| 일부 열만 입력 | 가능 | 불가 |
| 스키마 변경 대응 | 비교적 안전 | 취약함 |

여러 행은 `VALUES` 뒤의 값 묶음을 쉼표로 나열한다.

```sql
INSERT INTO users (user_id, username, email, created_at)
VALUES
    (1, '홍길동', 'hong@example.com', '2024-01-01'),
    (2, '김영희', 'kim@example.com', '2024-01-15'),
    (3, '이철수', 'lee@example.com', '2024-02-01');
```

> ⭐️ `INT`에 문자열을 넣거나, 잘못된 날짜·`VARCHAR(n)` 길이 초과·중복 PK·존재하지 않는 FK를 넣으면 데이터베이스가 해당 `INSERT`를 거부한다.

### `UPDATE`와 `DELETE`: 반드시 `WHERE` 확인

```sql
-- 특정 상품의 가격만 변경
UPDATE products
SET price = 30000.00,
    category = '사무용품'
WHERE product_id = 1;

-- 특정 상품만 삭제
DELETE FROM products
WHERE product_id = 3;
```

`WHERE`를 생략하면 대상 테이블의 **모든 행**이 수정되거나 삭제된다. 실행 전에는 같은 조건으로 `SELECT`를 먼저 해 보면 안전하다.

```sql
SELECT *
FROM products
WHERE product_id = 1;
```

> ⭐️ `UPDATE`와 `DELETE`는 각각 `SET`과 `WHERE`의 대상이 정확한지 확인한다. `DELETE FROM products;`는 구조를 남긴 채 모든 행을 지운다는 점에서 `DROP TABLE products;`와 다르다.

## 9. 실습: 상품 테이블 생성 → 입력 → 변경 → 확인

```sql
CREATE TABLE products (
    product_id   INT PRIMARY KEY,
    product_name VARCHAR(100)   NOT NULL,
    price        DECIMAL(10, 2) NOT NULL,
    category     VARCHAR(50),
    created_at   DATE           NOT NULL
);

INSERT INTO products (product_id, product_name, price, category, created_at)
VALUES
    (1, '노트북 파우치', 25000.00, '가방', '2024-01-10'),
    (2, '무선 마우스', 35000.00, '전자기기', '2024-01-15'),
    (3, '볼펜 세트', 8000.00, '문구', '2024-01-20');

SELECT * FROM products;
```

`DECIMAL(10, 2)`는 가격처럼 소수점 자릿수를 정확히 관리해야 하는 값에 적합하다.

### 비교: `DELETE`와 `TRUNCATE`의 선택

**조건을 지정해 일부 행 삭제**

```sql
DELETE FROM products
WHERE category = '문구';
```

**테이블 전체 초기화**

```sql
TRUNCATE TABLE products;
```

| 기준 | `DELETE` | `TRUNCATE` |
| --- | --- | --- |
| `WHERE` 사용 | 가능 | 불가 |
| 대상 | 조건에 맞는 행 또는 전체 행 | 항상 전체 행 |
| 의도 | 선택 삭제 | 빠른 초기화 |

## 10. 스스로 점검하기

1. 각 열의 값에 알맞은 데이터 타입을 골랐는가?
2. 각 테이블에 행을 유일하게 식별하는 PK가 있는가?
3. 테이블 간 관계에 맞게 FK 또는 중간 테이블을 설계했는가?
4. `NOT NULL`, `UNIQUE`, `DEFAULT` 같은 업무 규칙을 제약 조건으로 표현했는가?
5. `CREATE TABLE` 뒤 `\d 테이블명`, `INSERT` 뒤 `SELECT`로 결과를 확인했는가?
