# 풍부한 도메인 모델 (Rich Domain Model)

> 출처: 7장 1강 · 처음 정리한 날: Day 01 (Day 04 코드로 보강) · 관련 계층: domain

## 한 줄 정의
**데이터와 그 데이터를 지키는 규칙을 같은 클래스 안에 두어, 객체가 스스로 잘못된 상태가 되지 않게 막는 설계.**

## 왜 필요한가
빈약한 도메인 모델(Anemic Domain Model)에서는 클래스가 컬럼 목록일 뿐이고, 규칙은 서비스나 라우터의 if-else로 흩어집니다.

```python
# ❌ 빈약한 모델: 규칙이 서비스에 있음
class CourseService:
    async def apply(self, course_id: int):
        course = await self.repo.find_by_id(course_id)
        if course.current_students >= course.capacity:   # 규칙이 여기에…
            raise ValueError("정원 마감")
        course.current_students += 1                     # 누구든 직접 값을 바꿀 수 있음
```

문제: 같은 규칙이 웹 화면용 라우터, 관리자 API, 배치 작업 등 **여러 곳에 복붙**되고, 한 곳만 빠뜨려도 정원이 초과됩니다.

## 핵심 원리
1. **생성 시점 검증**: `__init__` 에서 불가능한 상태(정원 0명 등)로는 아예 만들어지지 않게 한다.
2. **상태 변경은 메서드로만**: `current_students += 1` 을 밖에서 하지 않고 `apply_registration()` 을 호출한다.
3. **외부 기술 0**: fastapi, sqlalchemy, pydantic을 import하지 않는다 → DB나 프레임워크가 바뀌어도 규칙은 그대로.

## 우리 프로젝트에서는

```python
# src/registration/domain/course.py  — import 문이 하나도 없다는 점이 핵심
class Course:
    def __init__(self, id: int | None, title: str, capacity: int, current_students: int = 0):
        if capacity < 1:
            raise ValueError("정원은 최소 1명 이상이어야 합니다.")
        if not 0 <= current_students <= capacity:
            raise ValueError("신청 인원이 정원 범위를 벗어났습니다.")
        self.id = id
        self.title = title
        self.capacity = capacity
        self.current_students = current_students

    @property
    def is_full(self) -> bool:
        return self.current_students >= self.capacity

    def apply_registration(self) -> None:
        if self.is_full:
            raise ValueError("정원이 마감되었습니다.")
        self.current_students += 1

    def cancel_registration(self) -> None:
        if self.current_students == 0:
            raise ValueError("취소할 신청 내역이 없습니다.")
        self.current_students -= 1
```

서비스는 이제 규칙을 모르고 **흐름만 조율**합니다.

```python
# src/registration/application/service.py
async def apply(self, course_id: int) -> Course:
    course = await self.repository.find_by_id(course_id)  # 도메인 객체로 받음
    course.apply_registration()                           # 규칙은 도메인이 판단
    await self.repository.save(course)
    await self.db.commit()
    return course
```

## 셀프 검증 명령어 (평가표 No.2 증빙)
```bash
grep -rnE "^(from|import) (fastapi|sqlalchemy|pydantic)" src/*/domain/
```
→ **출력이 0줄이면 통과.** 결과 캡처를 `assets/` 에 저장.

## 흔한 실수 / 헷갈린 점
- 도메인 클래스가 SQLAlchemy `Base` 를 상속 → 도메인이 DB에 묶임. `CourseModel`(infrastructure)과 `Course`(domain)는 **별개 클래스**이고, 레포지토리가 둘 사이를 변환합니다.
- "Pydantic으로 이미 검증하니까 도메인 검증은 중복 아닌가?" → 아래 Q1.

## 셀프 체크 (발표 Q&A 대비)
<details>
<summary>Q1. schemas.py에서 Pydantic으로 검증하는데 도메인에서 또 검증하는 이유는?</summary>

A. 검증하는 대상이 다릅니다. Pydantic은 **요청 형식**(타입, 필수값, `capacity >= 1` 같은 고정 범위)을 네트워크 경계에서 막고, 도메인은 **현재 상태에 따라 달라지는 비즈니스 규칙**(지금 정원이 찼는가)을 지킵니다. "정원 마감"은 DB에서 불러온 현재 값을 알아야 판단할 수 있으므로 요청 스키마로는 검증할 수 없습니다.
</details>

<details>
<summary>Q2. 레포지토리가 Model을 그대로 반환하면 왜 안 되나?</summary>

A. 서비스·라우터가 SQLAlchemy 객체를 직접 다루게 되어 DB 기술이 상위 계층으로 새어 나갑니다. 또 Model에는 `apply_registration()` 같은 규칙 메서드가 없으므로 규칙이 다시 서비스로 흩어집니다.
</details>

## 관련 노트
- 데일리: [Day 01](../daily/day01_2026-10-26.md)
- 트러블슈팅: _(Day 04 이후 추가)_
