# 데이터 정제와 Matplotlib 시각화 복습

## 1. 전체 흐름

두 실습은 타이타닉과 음악 데이터셋을 대상으로 같은 분석 흐름을 반복한다.

1. `info()`, `describe()`, `isna().sum()`으로 데이터 상태를 진단한다.
2. 열의 성격에 맞춰 결측치를 처리하고, 중복 행과 이상치를 점검한다.
3. 분석 목적에 맞는 히스토그램·박스 플롯·산점도를 `Figure`의 각 `Axes`에 그린다.

> ⭐️ 결측치·이상치 처리 방법은 코드를 먼저 정하는 것이 아니라, 값이 빠진 이유와 데이터의 의미를 확인한 뒤 정한다.

## 2. 분석 전 데이터 진단

```python
df.info()        # 행 수, 열 이름, 자료형, Non-Null Count
df.describe()    # 수치형 열의 기초 통계량
df.isna().sum()  # 열별 결측치 개수
df.duplicated().sum()  # 완전히 같은 행의 개수
```

- `info()`는 숫자처럼 보여야 할 열이 문자형으로 읽히지 않았는지와 결측치 규모를 확인한다.
- `describe()`는 평균·중앙값·사분위수·최솟값·최댓값으로 분포와 극단값 후보를 찾는다.
- `isna().sum()`은 어떤 열에 어떤 방식의 결측치 처리가 필요한지 결정하는 출발점이다.

## 3. 자료형에 따른 결측치 처리

수치형 열은 대표값, 범주형 열은 최빈값으로 채울 수 있다.

```python
# 수치형: 평균으로 age 결측치 채우기
df["age"] = df["age"].fillna(df["age"].mean())

# 범주형: 가장 자주 나온 값으로 embark_town 결측치 채우기
df["embark_town"] = df["embark_town"].fillna(
    df["embark_town"].mode()[0]
)
```

### 비교: 평균과 최빈값

| 대상 열 | 적합한 대표값 | 이유 |
| --- | --- | --- |
| `age`, `fare`, `duration_ms` 같은 수치형 | 평균 또는 중앙값 | 크기와 거리의 의미가 있음 |
| `artists`, `album_name`, `embark_town` 같은 범주형 | 최빈값 | 평균을 정의할 수 없음 |

> ⭐️ 분포가 한쪽으로 크게 치우치거나 이상치가 많으면 평균보다 중앙값이 더 안정적일 수 있다. 또한 이름·앨범명처럼 사실상 식별자인 값은 최빈값으로 채워도 원래 정보를 복원하는 것은 아니다.

`ffill()`은 이전 행의 값으로, `bfill()`은 다음 행의 값으로 결측치를 채운다.

```python
df["deck"] = df["deck"].ffill()
df["deck"] = df["deck"].bfill()
```

이 방식은 행 순서가 시간·공간·그룹 순서처럼 의미 있을 때만 타당하다. 단순히 누락을 없애기 위해 범주형 열 전체에 적용하면 서로 관련 없는 행의 값을 복사할 수 있다.

## 4. 새 범주 코드 만들기: `map()`

```python
df["embarked"] = df["embark_town"].map(lambda x: x[0].upper())
```

이 코드는 도시 이름의 첫 글자를 대문자로 변환해 새 열에 넣는다. 변환 전에 결측치를 처리했으므로 `x[0]`에서 결측치 접근 오류를 피할 수 있다.

> ⭐️ 첫 글자로 만든 코드는 우연히 중복될 수 있다. 분석용 코드가 필요하면 명시적인 매핑 딕셔너리를 두는 편이 안전하다.

## 5. 이상치와 중복 행 처리

히스토그램과 기초 통계량을 확인한 뒤, 분석 기준에 따라 이상치를 제외한다.

```python
print(df["fare"].mean())
print(df["fare"].median())

plt.hist(df["fare"], bins=10)
plt.show()

df = df[df["fare"] <= 300]
```

음악 데이터에서도 같은 방식으로 지나치게 긴 곡을 조건 필터링했다.

```python
df = df[df["duration_ms"] <= 300000]
```

조건식이 `True`인 행만 남기는 **불리언 인덱싱**이다. 기준값은 시각화·도메인 지식·분석 목적을 근거로 정해야 한다.

중복 행은 다음처럼 확인하고 제거한다.

```python
print(df.duplicated().sum())
df = df.drop_duplicates().reset_index(drop=True)
```

`drop_duplicates()`가 올바른 메서드 이름이다. 제거 뒤 `reset_index(drop=True)`를 사용하면 남은 행에 0부터 연속된 인덱스를 다시 부여한다.

> ⭐️ 이상치를 먼저 제거한 뒤 `df[df["fare"] > 300]`을 확인하면 이미 해당 행이 없어 결과가 0이다. 제거 전 개수를 저장하거나 원본 DataFrame을 별도로 보관해 비교한다.

## 6. Figure와 Axes: 한 화면에 여러 그래프 배치

`Figure`는 전체 도화지이고, `Axes`는 실제 그래프가 그려지는 개별 영역이다.

```python
fig, axes = plt.subplots(1, 3, figsize=(18, 5))
fig.suptitle("데이터 분석")
```

이때 `axes[0]`, `axes[1]`, `axes[2]`가 각각 첫째·둘째·셋째 서브플롯이다. 각 그래프 메서드에 해당 `Axes`를 사용해야 빈 패널이 생기지 않는다.

한글 제목·레이블을 쓸 때는 운영체제에 설치된 한글 폰트를 지정한다.

```python
import platform
from matplotlib import rc

if platform.system() == "Windows":
    rc("font", family="Malgun Gothic")
else:
    rc("font", family="AppleGothic")
```

> ⭐️ 이 폰트 이름은 각 컴퓨터의 설치 상태에 따라 달라질 수 있다. 글자가 깨지면 현재 환경에 있는 한글 폰트를 확인해 바꾼다.

```python
axes[0].hist(df["popularity"], bins=20,
             color="skyblue", edgecolor="black")
axes[0].set_title("인기도 분포")
axes[0].set_xlabel("popularity")
```

## 7. 장르별 댄스 가능성: pandas 내장 박스 플롯

```python
df.boxplot(
    column="danceability",
    by="track_genre",
    ax=axes[1],
    rot=90,
)
axes[1].set_title("장르별 danceability 분포")
axes[1].set_xlabel("track_genre")
axes[1].set_ylabel("danceability")
```

- `column`은 분포를 볼 수치형 열이다.
- `by`는 그룹을 나눌 범주형 열이다.
- 따라서 위 코드는 **장르별 댄스 가능성 분포**라는 조건에 맞다.
- `ax=axes[1]`은 그래프를 두 번째 서브플롯에 배치한다.

박스는 1사분위수(Q1)~3사분위수(Q3), 내부 선은 중앙값, 점은 일반 범위를 벗어난 이상치 후보를 뜻한다. 장르가 매우 많으면 그래프가 빽빽해지는 것은 데이터·코드 오류라기보다 모든 그룹을 한 화면에 표시한 결과다. `figsize`를 넓히고 `rot=90`으로 레이블을 세로로 돌려 가독성을 높일 수 있다.

> ⭐️ `column_stack`은 이 boxplot에 필요 없다. 열 이름을 전달할 때는 `column="danceability"`, `by="track_genre"`처럼 pandas의 인자를 직접 사용한다.

## 8. 템포와 인기도: 색상으로 Boolean 범주 표현하기

```python
scatter = axes[2].scatter(
    df["tempo"],
    df["popularity"],
    c=df["explicit"],
    cmap="coolwarm",
    alpha=0.7,
)

axes[2].set_title("Tempo vs Popularity")
axes[2].set_xlabel("tempo")
axes[2].set_ylabel("popularity")

colorbar = fig.colorbar(scatter, ax=axes[2], ticks=[0, 1])
colorbar.ax.set_yticklabels(["False", "True"])
colorbar.set_label("Explicit lyrics")
```

`explicit`이 Boolean이라면 `False`와 `True`를 그대로 `c`에 전달해도 된다. Matplotlib은 이를 색상 매핑을 위한 두 값으로 처리한다. `scatter`의 반환값을 변수에 저장하고 그 객체를 `fig.colorbar()`에 전달해야 컬러바가 산점도의 색상과 연결된다.

| 요소 | 의미 |
| --- | --- |
| x축 `tempo` | 곡의 템포 |
| y축 `popularity` | 곡의 인기도 |
| 색상 `explicit` | 명시적 가사 포함 여부 (`False` / `True`) |
| `alpha=0.7` | 점이 겹칠 때 밀집도를 보이게 하는 투명도 |

> ⭐️ 세 번째 패널에 그리려면 반드시 `plt.subplots(1, 3, ...)`처럼 3개의 `Axes`를 만들고 `axes[2]`를 사용한다. `plt.subplots(1, 2)`에서는 `axes[2]`가 존재하지 않는다.

타이타닉 산점도에서는 `survived`를 색상에, `fare / 2`를 점 크기에 연결했다.

```python
scatter = axes[2].scatter(
    df["age"], df["fare"],
    c=df["survived"], cmap="coolwarm",
    s=df["fare"] / 2, alpha=0.7,
)
fig.colorbar(scatter, ax=axes[2], label="생존 여부")
```

`c`는 색상으로 범주나 수치를 표현하고, `s`는 점의 크기로 추가 수치를 표현한다. 한 그래프에 변수를 너무 많이 인코딩하면 읽기 어려워질 수 있으므로, 제목·축·컬러바를 빠짐없이 붙인다.

## 9. 시각화 마무리

```python
plt.tight_layout()
plt.show()
```

`tight_layout()`은 제목·축 레이블·서브플롯 사이의 겹침을 줄인다. `by`를 사용하는 pandas 박스 플롯은 자동 제목을 만들 수 있으므로, 필요하면 `plt.suptitle("")` 또는 `fig.suptitle(...)`로 전체 제목을 의도에 맞게 조정한다.
