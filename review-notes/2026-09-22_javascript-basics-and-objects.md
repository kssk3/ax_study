# JavaScript 기초 문법과 객체·배열 입문 복습

## 1. 전체 흐름

이번 범위는 **값을 안전하게 저장하고(변수·타입)**, **조건에 따라 흐름을 바꾸고(조건문·반복문)**, **여러 데이터를 구조화해 다루는(객체·배열)** 순서로 이어진다.

1. `const`를 기본으로 사용하고, 값이 바뀌어야 할 때만 `let`을 쓴다.
2. 비교할 때는 값과 타입을 함께 확인하는 `===`를 우선한다.
3. 조건문·반복문에는 종료 조건과 `break`/`continue`의 범위를 분명히 둔다.
4. 관련된 이름-값 묶음은 객체로, 순서 있는 목록은 배열로 표현한다.

> ⭐️ 아래의 실행 결과는 Node.js `v20.20.2`에서 확인했다. 브라우저 전역 객체인 `window`는 Node.js에 없으므로, 전역 객체가 필요할 때는 두 환경에서 공통으로 사용할 수 있는 `globalThis`를 고려한다.

## 2. 변수와 스코프

### 2.1 `var` 대신 `let`·`const`

| 선언 | 재할당 | 스코프 | 선언 전 접근 |
| --- | --- | --- | --- |
| `var` | 가능 | 함수 레벨 | `undefined`가 나올 수 있음 |
| `let` | 가능 | 블록 레벨 | `ReferenceError` |
| `const` | 불가 | 블록 레벨 | `ReferenceError` |

`var`는 블록(`if`, `for`)을 벗어나도 같은 함수 안에서 살아남는다. 반복문의 카운터가 바깥 변수까지 덮어쓰는 이유가 된다.

```js
var index = 100;

for (var index = 0; index < 3; index++) {
  // 반복 작업
}

console.log(index); // 3
```

`let`은 블록 안의 `index`를 별도로 만들므로 바깥 값이 보존된다.

```js
let index = 100;

for (let index = 0; index < 3; index++) {
  // 반복 작업
}

console.log(index); // 100
```

> ⭐️ `let`과 `const`도 스코프에 등록(호이스팅)되지만, 초기화 전 구간인 **TDZ**에서는 읽을 수 없다. 따라서 `console.log(age); let age = 20;`은 `undefined`가 아니라 `ReferenceError`다.

`const`는 **변수 자체의 재할당**만 막는다. 객체나 배열의 내부 항목을 바꾸는 것은 별개의 동작이다.

```js
const user = { name: "민수" };
user.name = "지수"; // 가능: 객체 내부 변경
// user = {};        // 불가: 변수 재할당
```

선언 키워드 없이 대입하는 코드는 피한다. 오래된 비엄격 스크립트에서는 암묵적 전역 변수가 될 수 있지만, 모듈과 strict mode에서는 `ReferenceError`가 난다.

## 3. 타입·문자열·기본 연산자

### 3.1 `typeof`와 값의 종류

```js
const count = 42;
const title = "JavaScript";
const done = false;
const empty = null;
let unknown;

console.log(typeof count);   // "number"
console.log(typeof title);   // "string"
console.log(typeof done);    // "boolean"
console.log(typeof unknown); // "undefined"
console.log(typeof empty);   // "object" (역사적인 JavaScript 설계 특성)
console.log(empty === null); // true: null 판별은 이렇게 한다
```

문자열에는 더하기 연산자도 쓸 수 있지만, 변수·식을 섞을 때는 템플릿 리터럴이 읽기 쉽다.

```js
const left = 10;
const right = 20;

console.log(left + " + " + right + " = " + (left + right));
console.log(`${left} + ${right} = ${left + right}`);
// 두 줄 모두: 10 + 20 = 30
```

### 3.2 비교와 논리 연산

`==`는 비교 전에 타입을 바꿀 수 있으므로 예측하기 어렵다. 학습·실무 모두 `===`, `!==`를 기본으로 한다.

```js
console.log(19 == "19");  // true: 문자열을 숫자로 변환해 비교
console.log(19 === "19"); // false: 값은 같아 보여도 타입이 다름
```

증감 연산자는 값이 사용되는 시점이 다르다.

```js
let after = 10;
const beforeIncrement = after++; // 10을 먼저 대입, 이후 after는 11

let before = 10;
const afterIncrement = ++before; // 먼저 11로 증가, 11을 대입

console.log(beforeIncrement, afterIncrement); // 10 11
```

조건식에서 `false`, `0`, `""`, `null`, `undefined`, `NaN`은 Falsy다. 단, 빈 배열 `[]`과 빈 객체 `{}`는 Truthy다.

```js
console.log(Boolean(0), Boolean(""), Boolean([])); // false false true
```

### 비교: `||`와 `??`로 기본값 넣기

```js
const cartCount = 0;
console.log(cartCount || 10); // 10: 0을 Falsy로 취급
console.log(cartCount ?? 10); // 0: null·undefined가 아니므로 보존
```

| 목적 | `||` | `??` |
| --- | --- | --- |
| 기본값 적용 기준 | 모든 Falsy 값 | `null`, `undefined`만 |
| `0`, `""` 유지 | 유지하지 않음 | 유지함 |
| 권장 상황 | Falsy 전체를 비어 있음으로 볼 때 | 숫자 0·빈 문자열도 유효 입력일 때 |

`&&`는 왼쪽이 Truthy일 때만 오른쪽을 평가한다. 간단한 조건부 실행에 쓸 수 있지만, 분기가 복잡해지면 `if`가 더 명확하다.

```js
const message = "안녕하세요!";
message && console.log(message); // 안녕하세요!
```

## 4. 조건문과 `switch`

### 4.1 `if`, 삼항 연산자

`if`는 여러 문장을 실행해야 할 때, 삼항 연산자는 한 값만 선택할 때 적합하다.

```js
const score = 85;
const result = score >= 80 ? "통과" : "재도전";
console.log(result); // 통과
```

### 4.2 `switch`의 `case`, `break`, `default`

같은 값을 여러 후보와 비교할 때 `switch`를 사용한다. 일치한 `case`부터 `break`를 만날 때까지 실행되므로, 의도한 폴스루가 아니라면 `break`를 작성한다.

```js
const grade = 4;

switch (grade) {
  case 1:
  case 2:
  case 3:
  case 4:
  case 5:
  case 6:
    console.log(`${grade}학년입니다.`);
    break;
  default:
    console.log("1~6 사이의 학년을 입력하세요.");
}
// 4학년입니다.
```

> ⭐️ `case 1 || 2 || 3`은 여러 case를 합치는 문법이 아니다. `1 || 2 || 3`의 결과인 `1`과만 비교하게 되므로, 위처럼 case를 나열한다.

## 5. 반복문과 흐름 제어

| 문법 | 먼저 하는 일 | 최소 실행 횟수 | 알맞은 상황 |
| --- | --- | --- | --- |
| `for` | 초기화·조건 검사 | 0회 | 반복 횟수나 인덱스가 명확할 때 |
| `while` | 조건 검사 | 0회 | 종료 시점을 조건으로 표현할 때 |
| `do...while` | 본문 실행 | 1회 | 본문을 반드시 한 번 실행해야 할 때 |

```js
let total = 0;
for (let i = 1; i <= 100; i++) {
  total += i;
}
console.log(total); // 5050

let stamina = 3;
while (stamina > 0) {
  stamina--;
}

let start = 101;
do {
  console.log(start); // 101: 조건이 거짓이어도 1회 실행
  start++;
} while (start <= 100);
```

`break`는 반복문 전체를 끝내고, `continue`는 현재 회차의 남은 코드만 건너뛴다.

```js
const oddNumbers = [];

for (let i = 1; i <= 6; i++) {
  if (i === 5) break;        // 5를 만나면 루프 종료
  if (i % 2 === 0) continue; // 짝수 회차만 건너뜀
  oddNumbers.push(i);
}

console.log(oddNumbers); // [1, 3]
```

> ⭐️ `while`에는 조건을 거짓으로 만들 증감·변경 코드가 반드시 필요하다. 누락하면 무한 루프가 된다.

## 6. 예외 처리: `try` · `catch` · `finally`

예외가 날 수 있는 코드를 `try`에 두고, 실패했을 때의 대응을 `catch`에 둔다. `finally`는 성공·실패와 관계없이 마지막에 실행하는 정리 구간이다.

```js
function parseAge(value) {
  try {
    const age = Number(value);
    if (Number.isNaN(age)) {
      throw new TypeError("나이는 숫자여야 합니다.");
    }
    return age;
  } catch (error) {
    console.log(error.name, error.message);
    return null;
  } finally {
    console.log("입력 검증을 마쳤습니다.");
  }
}

console.log(parseAge("열아홉"));
// TypeError 나이는 숫자여야 합니다.
// 입력 검증을 마쳤습니다.
// null
```

| 속성 | 의미 |
| --- | --- |
| `error.name` | 오류 종류 (`TypeError`, `ReferenceError` 등) |
| `error.message` | 오류를 설명하는 메시지 |
| `error.stack` | 발생 위치를 추적하는 호출 이력 |

> ⭐️ JavaScript에는 일반적인 `Exception` 생성자가 없다. 직접 오류를 만들 때는 `throw new Error(...)`, `throw new TypeError(...)`처럼 내장 Error 계열을 사용한다.

## 7. 객체 리터럴: 이름이 있는 데이터 묶음

객체는 키(key)와 값(value)의 쌍인 프로퍼티를 묶는다. 식별자 규칙을 따르는 키는 점 표기법으로, `"student-no"`처럼 하이픈이 있는 키는 대괄호 표기법으로 접근한다.

```js
const person = {
  name: "김철수",
  age: 30,
  "student-no": 100,
  introduce() {
    return `${this.name} / ${this.age}`;
  },
};

console.log(person.name);          // 김철수
console.log(person["student-no"]); // 100
person.address = "서울";            // 추가
person.age = 31;                    // 수정
delete person.address;              // 삭제
console.log("age" in person);      // true
console.log(person.introduce());    // 김철수 / 31
```

객체는 참조 타입이다. 같은 객체를 다른 변수에 대입하면 복사본이 아니라 같은 대상을 함께 가리킨다.

```js
const original = { count: 1 };
const alias = original;
alias.count = 2;

console.log(original.count); // 2
```

## 8. 배열과 ES6+ 도구

배열은 순서와 인덱스(0부터 시작)를 가진 목록이다. `length`는 마지막 인덱스가 아니라 요소 개수다.

```js
const fruits = ["apple", "banana"];
fruits.push("orange");

console.log(fruits.length); // 3
console.log(fruits[0]);     // apple
```

| 분류 | 대표 메서드 | 원본 배열 변경 |
| --- | --- | --- |
| 수정 | `push`, `pop`, `splice`, `sort` | 예 |
| 접근·가공 | `slice`, `concat`, `join` | 아니오 |
| 순회 | `forEach`, `map`, `filter`, `find` | 메서드 자체는 아니오 |

`delete fruits[1]`은 배열 길이를 줄이지 않고 빈 칸을 남기므로, 요소를 제거할 때는 보통 `splice`를 쓴다.

```js
const values = [10, 20, 30];
values.splice(1, 1);
console.log(values); // [10, 30]
```

구조 분해 할당은 필요한 항목을 꺼내고, 전개 연산자(`...`)는 복사·병합할 때 유용하다.

```js
const [first, , third] = ["a", "b", "c"];
const profile = { name: "민수", level: 1 };
const upgraded = { ...profile, level: 2 };

console.log(first, third); // a c
console.log(upgraded);     // { name: '민수', level: 2 }
```

> ⭐️ `{ ...profile }`와 `[...values]`는 얕은 복사다. 내부에 중첩된 객체·배열이 있으면 그 내부 참조는 공유될 수 있다.

### 8.1 배열 생성·다차원 배열·유사 배열

배열 리터럴은 의도가 가장 분명하다. 특히 `new Array(3)`은 길이가 3인 **빈 슬롯 배열**이고, `[3]`은 숫자 `3` 하나를 담은 배열이다.

```js
console.log(new Array(3).length); // 3
console.log([3].length);          // 1

const seats = [["A1", "A2"], ["B1", "B2"]];
console.log(seats[1][0]); // B1
```

문자열처럼 인덱스와 `length`가 있지만 배열 메서드가 없는 값은 유사 배열(Array-like)이다. 필요하면 `Array.from()`으로 실제 배열로 바꾼다.

```js
const letters = { 0: "a", 1: "b", length: 2 };
console.log(Array.from(letters)); // ["a", "b"]
```

### 8.2 객체 구조 분해와 계산된 키

```js
const member = { name: "서준", score: 95 };
const { name: memberName, score = 0 } = member;

const key = "score";
const { [key]: selectedScore } = member;

console.log(memberName, score, selectedScore); // 서준 95 95
```

구조 분해의 기본값은 대상 값이 `undefined`일 때만 적용된다. `null`은 명시적인 값이므로 기본값으로 바뀌지 않는다.

### 8.3 `Map`과 `Set`

| 구조 | 핵심 목적 | 키·값 특성 |
| --- | --- | --- |
| 객체 | 이름이 있는 속성 묶기 | 주로 문자열·Symbol 키 |
| `Map` | 키-값 쌍 관리 | 객체를 포함한 모든 타입을 키로 사용 가능 |
| `Set` | 중복 없는 값 모으기 | 같은 값은 한 번만 보관 |

```js
const keyObject = { id: 1 };
const roles = new Map([[keyObject, "admin"]]);
const uniqueTags = new Set(["js", "js", "web"]);

console.log(roles.get(keyObject)); // admin
console.log([...uniqueTags]);      // ["js", "web"]
```

## 9. 내장 객체와 실행 환경

### 9.1 객체의 출처와 전역 객체

- **네이티브 객체**: 언어가 제공하는 `Array`, `Date`, `Map`, `Error` 같은 표준 객체
- **호스트 객체**: 실행 환경이 제공하는 객체. 브라우저의 `document`, Node.js의 `process` 등이 해당한다.
- **사용자 정의 객체**: 개발자가 객체 리터럴·클래스 등으로 직접 만든 객체

브라우저의 전역 객체는 `window`, Node.js의 전역 객체는 `global`이지만, 두 환경을 아우르는 표준 접근점은 `globalThis`다.

```js
console.log(typeof globalThis); // object
```

### 9.2 자주 쓰는 내장 객체

`Math`는 수학 기능을, `JSON`은 문자열과 JavaScript 값의 변환을 제공한다. `JSON.stringify` 결과는 문자열이며, 다시 객체로 쓰려면 `JSON.parse`를 사용한다.

```js
const rounded = Math.floor(3.8);
const json = JSON.stringify({ level: 2 });
const parsed = JSON.parse(json);

console.log(rounded, json, parsed.level); // 3 {"level":2} 2
```

`Function` 생성자에 문자열 코드를 넣어 만드는 방식은 코드가 문자열로 분리되어 읽기·디버깅이 어렵고, 외부 입력을 섞으면 코드 주입 위험도 있다. 일반 함수 선언, 함수 표현식, 화살표 함수를 사용한다.

### 9.3 원시 값과 래퍼 객체

문자열 같은 원시 값에도 `.toUpperCase()`처럼 메서드를 호출할 수 있는 이유는 JavaScript가 호출 순간에 임시 래퍼 객체를 만들기 때문이다(자동 박싱). 하지만 `new String("hi")`처럼 래퍼 객체를 직접 만들면 원시 문자열과 엄격 비교가 달라져 혼란을 준다.

```js
const text = "hi";
const wrapped = new String("hi");

console.log(text.toUpperCase()); // HI
console.log(text === wrapped);   // false
```

> ⭐️ 특별한 이유가 없다면 `new String`, `new Number`, `new Boolean`은 사용하지 않고, 문자열·숫자·불리언 리터럴을 그대로 사용한다.

## 10. 빠른 점검

1. `typeof null`의 결과는? → `"object"`; null 여부는 `value === null`로 확인한다.
2. 문자열 `"19"`와 숫자 `19`를 타입까지 비교하려면? → `"19" === 19`이며 결과는 `false`다.
3. `while`과 `do...while`의 핵심 차이는? → `do...while`은 조건과 무관하게 본문을 최소 1회 실행한다.
4. `switch`에서 다음 case로 이어지는 것을 막는 키워드는? → `break`.
5. 빈 배열 `[]`은 Truthy인가? → 그렇다.
6. `const` 객체의 프로퍼티를 바꿀 수 있는가? → 가능하다. 단, 변수 자체를 다른 객체로 재할당할 수는 없다.

## 11. 다음 실습 제안

1. 사용자 입력값을 받아 `Number.isNaN`으로 검증하고, 실패 시 `try`/`catch`로 메시지를 출력해 본다.
2. 학생 객체 3개를 배열에 넣고 `filter`로 특정 점수 이상만 추린다.
3. `||`와 `??`에 각각 `0`, `""`, `null`을 넣어 어떤 값이 유지되는지 콘솔에서 비교한다.
