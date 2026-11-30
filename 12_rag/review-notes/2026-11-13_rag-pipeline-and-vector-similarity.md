Verification status: PASS — 교안·수업 메모·노트북·강의 녹취 전체를 읽고, 핵심 동작은 설치된 버전(langchain 1.5.0 계열)에서 직접 실행해 확인했습니다. 한계: OpenAI API는 다시 호출하지 않아(출력은 노트북 기록값), `gpt-6-luna`가 `temperature`를 받는지와 LangChain 공식 문서의 분할기 설명은 확인하지 못했습니다. 알려진 미해결 2건(독립 채점 F3·F4): `.env` 탐색 범위 설명이 과하고(상위 폴더의 `.env`도 찾음), 강사가 `separator=""`로 겹침을 시연한 부분을 인용하지 않았습니다.

> 주제: Python · LangChain (text-splitters · core · openai) · AI 앱 (RAG 파이프라인, 임베딩 유사도)
>
> 버전: 자료는 langchain 1.x 기준(교안 모델 `gpt-5-mini`, 노트북 모델 `gpt-6-luna`) → 학습 기준 langchain 1.5.0 (설치 환경에서 2026-11-13 확인)

# RAG 기초 — LLM의 한계부터 검색·생성 파이프라인까지 (2026-11-13)

- 강의 자료: [rag-01.md](../chapter01/docs/rag-01.md) (1-1강 RAG 개념) · [rag-02.md](../chapter01/docs/rag-02.md) (1-2강 RAG 5단계)
- 수업 메모: [2026-11-12.md](../chapter01/docs/2026-11-12.md)
- 강의 녹취: [qjv-bdss-rki_2026-11-12_1110.txt](../chapter01/docs/qjv-bdss-rki_2026-11-12_1110.txt) (음성 인식 결과라 오타가 많음)
- 실습 노트북: [similarity.ipynb](../chapter01/src/chapter01/similarity.ipynb) · [02.ipynb](../chapter01/src/chapter02/02.ipynb) · [test.ipynb](../chapter01/src/test.ipynb)
- 바탕이 된 이전 정리: 2026-11-12 노트(개선 전 원본은 [아카이브.zip](아카이브.zip)에 있음). 보조 해석일 뿐 원본 자료가 아니라서, 위 원본 자료를 기준으로 다시 확인해 정리했습니다.

## 읽는 법: 문장마다 붙은 출처 표시

이 노트는 "누가 그렇게 말했는가"를 문장 옆에 표시합니다. 같은 내용이라도 교안에 적힌 것과 직접 실행해 본 것은 믿을 수 있는 정도가 다르기 때문입니다.

| 표시 | 뜻 |
| --- | --- |
| `[교안]` | 강의 자료(rag-01·02)에 적힌 내용 |
| `[강의]` | 강의 녹취에서 강사가 말한 내용. 교안·노트북에는 기록이 없음 |
| `[수업 메모]` | 수업 메모(2026-11-12.md)에만 있는 내용. 교안·녹취에서는 찾지 못함 |
| `[노트북 기록]` | 노트북에 저장된 실행 결과. 교안에 기록된 결과는 `[노트북·교안 기록]`으로 표시. 이 노트를 쓰며 다시 실행하지 않음 |
| `[로컬 실행]` | 이 노트를 쓰며 설치된 버전으로 직접 실행해 확인 |
| `[문서]` | 공식 문서·논문에서 확인 (근거 기록에 링크) |
| `[해석]` | 위 근거로부터 계산하거나 추론한 설명 |
| `[미확인]` | 확인하지 못한 내용 |

---

## 1. LLM의 두 가지 한계

| 한계 | 뜻 | 예시 |
| --- | --- | --- |
| **지식 컷오프** (Knowledge Cutoff) | 모델 학습이 끝난 날짜 이후의 사건·데이터는 모른다 | 어제 바뀐 수강신청 정정 기간을 물으면 옛날 날짜를 말함 |
| **환각** (Hallucination) | 모르는 내용을 그럴듯하고 확신에 찬 말투로 지어낸다 | 존재하지 않는 축제 날짜·가수를 만들어 냄 |

`[교안]` LLM은 학습한 데이터 범위 안에서 통계적으로 그럴듯한 다음 문장을 이어 붙이는 모델입니다. 그래서 최신 정보나 특정 학교·회사의 내부 문서처럼 학습하지 않은 지식은 정확히 답할 수 없습니다.

수업 예시는 "2026년 스파르타대학교 컴퓨터공학과 1학기 축제 개최일과 초청 가수"를 그냥 묻는 것입니다. `[노트북·교안 기록]` 교안에 기록된 응답(`gpt-5-mini`)은 지어내지 않고 "2024년 6월까지의 정보만 알고 있어 알려드릴 수 없다"고 답하며 확인할 곳을 안내했습니다. `[해석]` 즉 한계의 실제 모습은 "항상 틀린다"가 아니라 "모르면 거절하거나, 때로는 지어낼 수 있다"입니다.

## 2. RAG(검색 증강 생성)란?

**RAG = Retrieval(검색) + Augmented(증강) + Generation(생성)**

`[교안]` 답변을 만들기 **전에** 외부 저장소에서 질문과 관련된 문서를 먼저 찾아(검색), 그 내용을 프롬프트에 넣어(증강), 근거를 보며 답하게(생성) 하는 기법입니다. 암기 시험을 **오픈북 시험**으로 바꾸는 것과 같습니다.

| 비교 항목 | 단순 LLM 호출 | RAG 기반 생성 |
| --- | --- | --- |
| 정보의 최신성 | 학습 종료 시점에 머무름 | 새 문서를 검색해서 바로 반영 |
| 비공개·사내 데이터 | 학습 안 됐으니 답변 불가 | 사내 규정·보안 문서 직접 참조 |
| 답변 근거 | 출처 추적 불가 | 참고한 문서 출처 제시 가능 |
| 환각 | 모르는 질문에 환각 위험 높음 | 문서 사실에 기반하므로 억제 |

`[노트북·교안 기록]` 같은 축제 질문에 공지문을 `{context}`로 넣어 주면 "5월 14일(목)~15일(금), 뉴진스·악동뮤지션"처럼 정확히 답합니다.

`[해석]` 표의 "환각 억제"는 "없애 준다"가 아닙니다. 교안의 병목 표(4절)에도 "정확한 문서를 주었는데 모델이 무시하고 지어내는" 경우가 생성 단계 결함으로 나옵니다. RAG는 환각이 생길 가능성을 줄이는 방법이지 막는 방법이 아닙니다.

![RAG는 답하기 전에 공지문을 검색해 넣으므로, 학습하지 않은 질문에도 문서 근거로 답한다](assets/2026-11-13_rag-pipeline-and-vector-similarity/2026-11-13_llm-vs-rag.png)

## 3. RAG vs 파인튜닝

- **파인튜닝(Fine-tuning)** `[교안]`: 질의-응답 데이터셋으로 모델의 **가중치(파라미터)를 추가 학습**시키는 방법입니다. 모델에 **말투·행동 양식**을 익히게 할 때 적합합니다.
- **RAG** `[교안]`: 모델은 그대로 두고 검색 시스템을 붙여 **지식**만 바꿔 끼웁니다.

| 비교 지표 | RAG | 파인튜닝 |
| --- | --- | --- |
| 지식 갱신 | 새 문서를 DB에 넣는 즉시 반영 | 주기적으로 재학습 필요 |
| 구축 비용 | 상대적으로 저렴 | GPU·데이터 구축 비용이 큼 |
| 적합한 목표 | 최신 사실 전달, 사내 규정 조회, 환각 방지 | 특정 어조·화법, 고정된 출력 형식(JSON 등) 준수 |
| 출처 제공 | 가능 | 불가 (모델 내부 기억) |

- RAG를 고를 때 `[교안]`: 가격표·사내 규칙이 자주 바뀐다, 답변 근거 링크가 필요하다
- 파인튜닝을 고를 때 `[교안]`: 금융·의료 특유의 문체나 페르소나를 입혀야 한다, 복잡한 JSON 형식을 엄격히 지켜야 한다
- 실무 `[강의]`: 파인튜닝은 GPU 같은 장비 투자가 필요하고 매번 업데이트하기 어렵다고 합니다. GPT 같은 클라우드 모델은 파인튜닝해도 효과가 크지 않아서 주로 RAG를 쓰고, 파인튜닝한 모델 위에 RAG를 얹는 경우도 있다고 설명했습니다. 이 "효과가 크지 않다"는 강사의 경험이며 공식 자료로 확인하지 않았습니다 `[미확인]`.
- 수업 메모의 "파인튜닝 = 파라미터 유지 + 새 파라미터 추가"는 7절에서 바로잡았습니다.

## 4. RAG 5단계 파이프라인

`[교안]` RAG는 **인덱싱(시험 전 요약 노트 만들기)** 과 **질의(시험 당일 노트에서 답 찾기)** 두 단계로 나뉩니다. 인덱싱은 데이터 처리의 **ETL**(Extract → Transform → Load)과 같은 흐름입니다.

| 구분 | 시점 | 포함 단계 |
| --- | --- | --- |
| **인덱싱** (Indexing) | 질문이 오기 **전** (배치 작업) | ① 수집 → ② 분할 → ③ 임베딩·저장 |
| **질의** (Query) | 질문이 들어온 **즉시** (실시간) | ④ 검색 → ⑤ 생성 |

![인덱싱(①~③)은 질문 전에 미리, 질의(④~⑤)는 질문이 들어오면 실시간으로 실행된다](assets/2026-11-13_rag-pipeline-and-vector-similarity/2026-11-13_pipeline.png)

| 단계 | 하는 일 | ETL | 이번 실습 코드 |
| --- | --- | --- | --- |
| ① 수집 (Loading) | PDF·웹·DB 등에서 텍스트 추출 | Extract | `raw_text` 문자열로 대체 |
| ② 분할 (Chunking) | 긴 문서를 작은 조각(청크)으로 자름 | Transform | `RecursiveCharacterTextSplitter` |
| ③ 임베딩·저장 | 청크를 숫자 벡터로 바꿔 벡터 DB에 저장 | Transform → Load | `OpenAIEmbeddings` + `InMemoryVectorStore` |
| ④ 검색 (Retrieval) | 질문과 가장 유사한 청크를 찾음 | — | `vector_store.as_retriever(...)` |
| ⑤ 생성 (Generation) | 청크를 `{context}`에 넣어 답변 생성 | — | `prompt \| model \| StrOutputParser()` |

`[강의]` 이번 실습에서 ①(추출)을 생략한 이유는 학교 규정 텍스트를 직접 붙여 넣었기 때문입니다. 강사도 이 정도 분량이면 사실 분할이 필요 없고 통째로 넣어도 되지만, 청킹 과정을 보여 주려고 일부러 나눈다고 말했습니다.

**왜 잘라야(청킹) 하나?** `[교안]` 긴 문서는 인공지능이 한 번에 이해하기 좋은 작은 단위(청크)로 자릅니다. `[수업 메모]` 메모에는 그 이유로 "컨텍스트 윈도우 크기의 한계"와 "너무 긴 컨텍스트는 의미적 유의성이 떨어지고 답변 품질이 낮아진다"가 적혀 있습니다. 하지만 교안과 녹취(11:10 이후)에는 이 설명이 없습니다(녹음 이전 강의에서 나왔을 수 있음 `[미확인]`). 그래서 적당한 크기로 자르고, 앞뒤 맥락이 끊기지 않도록 **overlap(겹침)** 을 둡니다 `[교안]`. 최적의 크기는 정답이 없고 **품질 평가로 조정**하며, 강사는 보통 200~300자에서 시작한다고 했습니다 `[강의]`.

### 단계별 병목 — 오답이 나오면 어디가 문제인지 추적 `[교안]`

| 단계 | 주요 원인 | 결과 |
| --- | --- | --- |
| ① 수집 | 스캔본 인식 오류, 표 깨짐 | 잘못된 데이터가 전체로 전파 |
| ② 분할 | 청크가 너무 작거나 큼, 문맥 단절 | 주어·목적어가 빠져 핵심 정보 손실 |
| ③ 임베딩 | 도메인 용어 의미 반영 실패 | 질문과 청크의 의미 매칭 실패 |
| ④ 검색 | 엉뚱한 청크 검색, `k` 부족 | 잘못된 참고 자료 전달 |
| ⑤ 생성 | 프롬프트 지시 불이행, 환각 | 근거를 무시한 거짓 답변 |

`[해석]` 오답을 만났을 때는 뒤에서부터 보면 빠릅니다. 검색된 청크가 맞는데 답이 틀리면 ⑤, 청크가 틀렸으면 ④, 청크 자체에 정답이 없으면 ②나 ①을 의심합니다.

---

## 5. 실습 ① 벡터 유사도 직접 구현 (`similarity.ipynb`)

검색 단계는 "질문 벡터와 가장 **비슷한** 청크 벡터"를 찾는 일입니다. 비슷함을 재는 방법은 크게 세 가지(코사인, 유클리드, 내적)이고, 강사는 특별한 이유가 없으면 가장 많이 쓰이는 코사인을 쓰라고 했습니다 `[강의]`.

### 5-1. 개념

- **내적 (dot product)**: 같은 위치의 값끼리 곱해서 모두 더한 값. 예: `[0, 1, 2]·[1, 2, 3] = 0×1 + 1×2 + 2×3 = 8` `[로컬 실행]`. `[해석]` 내적은 두 벡터의 길이와 방향이 모두 반영된 값입니다(`a·b = |a||b|cosθ`).
- **노름 (norm)**: 벡터의 **길이**. 각 요소를 제곱해 더한 뒤 제곱근을 씌웁니다. `np.linalg.norm()`은 `ord`를 정하지 않으면 벡터에 2-노름(길이)을 계산합니다 `[문서]`. 예: `[3, 4]`의 길이 = `√(3² + 4²)` = `5.0` `[로컬 실행]`.
- **정규화**: 벡터를 길이 1로 맞추는 것. 노름으로 **나눈 결과**입니다. `[3, 4] / 5 = [0.6, 0.8]` `[로컬 실행]`.
- **코사인 유사도** = 내적 ÷ (두 벡터 길이의 곱). 두 벡터의 **방향**이 얼마나 같은지 봅니다. 범위는 **-1 ~ 1**이고, 1은 같은 방향, 0은 직각(서로 무관), -1은 정반대 방향입니다 `[로컬 실행]`.
- **유클리드 거리** = 두 벡터를 뺀 차이의 길이, 즉 두 점 사이의 **직선 거리**. 범위는 **0 ~ ∞**이며 **0에 가까울수록** 유사합니다(코사인과 방향이 반대). `[해석]` 길이 1로 정규화된 벡터끼리는 `거리² = 2 − 2×코사인`이라 0 ~ 2 사이가 됩니다.

![코사인은 방향만 보고, 유클리드 거리는 길이 차이까지 반영한다](assets/2026-11-13_rag-pipeline-and-vector-similarity/2026-11-13_cosine-vs-euclidean.png)

### 5-2. 함수 구현 (로컬에서 바로 실행 가능)

```python
import numpy as np

def cosine_similarity(v1, v2):
    # 내적 ÷ (v1 길이 × v2 길이)
    return np.dot(v1, v2) / (np.linalg.norm(v1) * np.linalg.norm(v2))

def euclidean_distance(v1, v2):
    # 두 벡터의 차이를 구한 뒤 그 길이를 잼 (리스트는 np.array로 바꿔야 뺄셈 가능)
    return np.linalg.norm(np.array(v1) - np.array(v2))

print(np.dot([0, 1, 2], [1, 2, 3]))         # 내적
print(np.linalg.norm([3, 4]))               # 길이
print(np.array([3, 4]) / np.linalg.norm([3, 4]))  # 정규화
print(cosine_similarity([1, 0], [1, 0]))    # 같은 방향
print(cosine_similarity([1, 0], [0, 1]))    # 직각, 무관
print(cosine_similarity([1, 0], [-1, 0]))   # 정반대 방향
print(euclidean_distance([0, 0], [3, 4]))   # 직선 거리
```

`[로컬 실행]` numpy 2.5.4:

```text
8
5.0
[0.6 0.8]
1.0
0.0
-1.0
5.0
```

노트북의 함수 이름은 `euclidean_similarity`였지만 실제로는 **거리**를 돌려주므로 `euclidean_distance`로 바꿨습니다.

### 5-3. 실제 임베딩으로 유사도 비교 (OpenAI API 키 필요)

```python
from dotenv import load_dotenv
from langchain_openai import OpenAIEmbeddings

load_dotenv()  # .env의 OPENAI_API_KEY를 환경 변수로 불러옴

embedding_model = OpenAIEmbeddings(model="text-embedding-3-small")

emb_puppy = embedding_model.embed_query("puppy")   # 단어/문장 하나 → 실수 벡터
emb_dog = embedding_model.embed_query("dog")
emb_apple = embedding_model.embed_query("Apple")

print(emb_puppy[:5], len(emb_puppy))               # 앞 5개 값과 전체 길이
print(cosine_similarity(emb_puppy, emb_dog))
print(cosine_similarity(emb_puppy, emb_apple))
print(euclidean_distance(emb_puppy, emb_dog))
```

`[노트북 기록]` 노트북에 저장된 출력입니다(소수점 아래는 반올림해 표시). API를 다시 호출하지 않았습니다.

```text
([-0.0175, -0.0010, 0.0426, 0.0381, 0.0630], 1536)
0.5589   (puppy ↔ dog, 코사인)
0.2206   (puppy ↔ Apple, 코사인)
0.9395   (puppy ↔ dog, 유클리드 거리)
```

![뜻이 가까운 puppy↔dog가 puppy↔Apple보다 코사인 유사도가 높다](assets/2026-11-13_rag-pipeline-and-vector-similarity/2026-11-13_embedding-similarity.png)

무엇을 볼 것인가:

- `text-embedding-3-small`은 단어 하나를 **1536개**의 실수로, `text-embedding-3-large`는 **3072개**로 표현합니다 `[문서]`.
- 이 값들은 학습으로 만들어진 "의미 있는 값"이라 뜻이 비슷한 단어끼리 비슷한 벡터가 됩니다 `[강의]`. `puppy`↔`dog`(0.559)가 `puppy`↔`Apple`(0.221)보다 훨씬 높습니다.
- OpenAI 임베딩은 **길이 1로 정규화**되어 있어서 코사인 유사도를 내적만으로 계산할 수 있고, 코사인과 유클리드 거리는 **순위가 같습니다**. 공식 권장은 코사인 유사도입니다 `[문서]`. `[해석]` 기록값으로 확인해 보면 `√(2 − 2×0.5589) ≈ 0.9392`로 기록된 거리 0.9395와 거의 같습니다(길이가 "정확히" 1은 아니고 거의 1).
- 모델 크기: OpenAI 문서의 MTEB 평가에서 small은 62.3%, large는 64.6%이고, 같은 금액으로 처리할 수 있는 분량은 small이 약 6.5배 많습니다(쪽당 약 800토큰으로 가정한 달러당 약 62,500쪽 대 9,615쪽) `[문서]`. 강사는 유사도 차이가 크지 않으면 작은 모델도 괜찮다고 했습니다 `[강의]`.
- 값 해석 `[강의]`: 0.5 이상이면 꽤 잘 나온 편이고, 0.9 같은 값은 거의 나오지 않는다고 합니다.
- 한국어 `[강의]`: 수업에서 한국어 단어로 해 보면 값이 전반적으로 낮게 나왔습니다(사과↔배 약 0.39였고, 사과↔`Apple`은 그보다 더 낮았음. 노트북에는 기록 없음). 강사는 OpenAI 임베딩이 영어 데이터 위주라 한국어 성능이 상대적으로 낮으니 영어로 번역해서 임베딩하거나 한국어에 특화된 모델(예: Upstage)을 쓰라고 했습니다. 이 설명은 공식 자료로 확인하지 않았습니다 `[미확인]`.

환경 변수 `[강의]`: 새 API 키를 `~/.zshrc`에 `export`로 추가했다면 `source ~/.zshrc`로 반영하고, VS Code도 **재시작**해야 새 값을 읽습니다. `[노트북]` 이 실습의 `similarity.ipynb`·`02.ipynb`는 `load_dotenv()`를 호출하지 않고 `api_key=os.getenv(...)`로 이렇게 `export`해 둔 환경 변수를 직접 읽습니다(`test.ipynb`는 `load_dotenv()`를 호출함). 이 노트의 코드는 교안처럼 `.env` + `load_dotenv()` 방식으로 적었습니다.

---

## 6. 실습 ② 인덱싱 → 검색 → 생성 (`02.ipynb`)

필요 패키지 설치 (프로젝트 폴더에서):

```bash
uv add langchain-text-splitters numpy
# 프로젝트를 처음부터 만들면 함께 필요: uv add langchain langchain-openai python-dotenv
```

### 6-1. ① 수집 + ② 분할 (청킹)

```python
from langchain_text_splitters import RecursiveCharacterTextSplitter

# ① 수집: 원래는 PDF·웹에서 추출하지만, 여기서는 학교 규정 텍스트를 직접 넣음
raw_text = """[스파르타대학교 수강신청 및 성적 장학 규정]
제1조(신청 학점): 학생은 학기당 최소 12학점에서 최대 19학점까지 수강 신청할 수 있습니다.
제2조(초과 신청): 직전 학기 평점 평균이 4.0 이상인 학생은 다음 학기에 최대 21학점까지 신청 가능합니다.
제3조(성적 장학금): 직전 학기 15학점 이상을 이수하고 평점 평균 3.5 이상을 취득한 학생 중 선발합니다.
단, F 학점이 포함된 과목이 있는 경우 성적 장학금 지급 대상에서 제외됩니다."""

# ② 분할
text_splitter = RecursiveCharacterTextSplitter(
    chunk_size=90,     # 청크 하나의 최대 글자 수
    chunk_overlap=40,  # 앞 청크와 겹칠 수 있는 최대 글자 수 (문맥 유지용)
)
split_docs = text_splitter.create_documents([raw_text])  # 여러 문서를 받을 수 있어 리스트로 전달

print(len(split_docs))
for i, doc in enumerate(split_docs, 1):  # 1번부터 번호 매기기
    print(f"[청크 {i}] ({len(doc.page_content)}자) {doc.page_content}")
```

`[로컬 실행]` langchain-text-splitters 1.1.3:

```text
4
[청크 1] (80자) [스파르타대학교 수강신청 및 성적 장학 규정]
제1조(신청 학점): 학생은 학기당 최소 12학점에서 최대 19학점까지 수강 신청할 수 있습니다.
[청크 2] (63자) 제2조(초과 신청): 직전 학기 평점 평균이 4.0 이상인 학생은 다음 학기에 최대 21학점까지 신청 가능합니다.
[청크 3] (62자) 제3조(성적 장학금): 직전 학기 15학점 이상을 이수하고 평점 평균 3.5 이상을 취득한 학생 중 선발합니다.
[청크 4] (44자) 단, F 학점이 포함된 과목이 있는 경우 성적 장학금 지급 대상에서 제외됩니다.
```

**두 분할기의 차이**

| 분할기 | 자르는 기준 | 결과 |
| --- | --- | --- |
| `RecursiveCharacterTextSplitter` | 기본 구분자 `["\n\n", "\n", " ", ""]`를 순서대로 시도 → **단락 → 줄 → 단어 → 글자** `[로컬 실행]` | 의미 단위가 유지돼 **강사가 더 많이 쓴다고 함** `[강의]` |
| `CharacterTextSplitter(separator="")` | 오직 글자 수 | 문장 중간이 끊기지만 overlap이 눈에 잘 보임 |

#### 왜 이 예시에서는 겹침이 없을까 — 직접 실험

수업 중 강사는 "겹치는 부분이 적으니 overlap을 늘리겠다"고 말하며 값을 올렸습니다 `[강의]`. 실제로 그런지 값을 바꿔 가며 확인해 봅니다.

```python
def overlaps(chunks):
    """앞 청크의 끝과 뒤 청크의 시작이 겹친 글자 수를 구한다."""
    result = []
    for prev, nxt in zip(chunks, chunks[1:]):
        k = 0
        for n in range(min(len(prev), len(nxt)), 0, -1):
            if prev.endswith(nxt[:n]):
                k = n
                break
        result.append(k)
    return result

for size, overlap in [(90, 20), (90, 40), (90, 60), (90, 89), (130, 70), (60, 20), (60, 40)]:
    chunks = RecursiveCharacterTextSplitter(chunk_size=size, chunk_overlap=overlap).split_text(raw_text)
    print(f"chunk_size={size}, chunk_overlap={overlap} -> 청크 {len(chunks)}개, 겹친 글자 수 {overlaps(chunks)}")
```

`[로컬 실행]`:

```text
chunk_size=90, chunk_overlap=20 -> 청크 4개, 겹친 글자 수 [0, 0, 0]
chunk_size=90, chunk_overlap=40 -> 청크 4개, 겹친 글자 수 [0, 0, 0]
chunk_size=90, chunk_overlap=60 -> 청크 4개, 겹친 글자 수 [0, 0, 0]
chunk_size=90, chunk_overlap=89 -> 청크 4개, 겹친 글자 수 [0, 0, 0]
chunk_size=130, chunk_overlap=70 -> 청크 4개, 겹친 글자 수 [54, 63, 62]
chunk_size=60, chunk_overlap=20 -> 청크 7개, 겹친 글자 수 [0, 0, 19, 0, 19, 0]
chunk_size=60, chunk_overlap=40 -> 청크 7개, 겹친 글자 수 [0, 0, 38, 0, 39, 0]
```

무엇을 볼 것인가:

- `chunk_size=90`이면 `chunk_overlap`을 20에서 89까지 올려도 **겹침은 계속 0**입니다. 즉 `chunk_size=90`에서 겹침이 없는 원인은 overlap 값이 작아서가 아닙니다.
- 겹침이 생기게 하는 방법은 두 가지입니다. ⓐ `chunk_size`를 130으로 **키우고** `chunk_overlap`도 70으로 올리면 줄이 **통째로** 겹칩니다(54·63·62자). ⓑ `chunk_size`를 60으로 **줄이면** 60자를 넘는 줄이 단어 단위로 다시 쪼개지고, 그 짧은 조각들이 문장 **중간에서** 겹칩니다(38·39자).
- **겹침이 생기는 규칙** `[소스 확인 + 로컬 실행]`: 설치된 분할기는 청크 하나를 내보낸 뒤, 그 청크의 **끝에서 이어진 조각들**을 다음 청크의 시작으로 남깁니다. 앞쪽 조각부터 버리다가 다음 두 조건을 모두 만족하는 곳에서 멈춥니다.
  - ① 남은 조각들의 길이 합이 `chunk_overlap` 이하
  - ② 거기에 다음 조각을 붙여도 `chunk_size` 이내
  
  그래서 짧은 조각이면 **여러 개가 함께** 겹칩니다. `chunk_size=90`일 때 이 예시의 줄은 54~63자라서, 끝 줄을 남기면 다음 줄과 합쳐 90자를 넘어 ②를 못 지키므로 overlap이 아무리 커도 버려집니다. `chunk_size`를 130으로 키우면 ②를 지킬 수 있게 되고, 이때는 overlap이 줄바꿈까지 센 줄 길이(55~64자) 이상이어야 ①도 지켜져 줄이 겹칩니다. 130에서 overlap이 55~63이면 줄이 한 번만 겹치고, 64 이상이면 세 번 모두 겹칩니다. `chunk_size`가 100이면 overlap이 70이어도 겹치지 않습니다 `[로컬 실행]`.

규칙을 다른 입력으로도 확인해 봅니다(조각이 줄이 아니라 단어일 때, 그리고 조건 ①의 경계값).

```python
def run(lines, size=90, overlap=40):
    text = "\n".join(ch * n for ch, n in zip("가나다라마바", lines))
    chunks = RecursiveCharacterTextSplitter(chunk_size=size, chunk_overlap=overlap).split_text(text)
    return [len(c) for c in chunks], overlaps(chunks)

print(run((21, 21, 21, 21, 21, 21)))            # 짧은 줄 6개
print(run((50, 39, 50), size=100))              # 끝 줄 39자
print(run((50, 40, 50), size=100))              # 끝 줄 40자

words = " ".join(f"w{i:02d}" for i in range(30))  # 줄바꿈 없이 단어만 있는 글
w = RecursiveCharacterTextSplitter(chunk_size=20, chunk_overlap=8).split_text(words)
print(w[:2], overlaps(w)[:3])

from langchain_text_splitters import CharacterTextSplitter
chars = CharacterTextSplitter(separator="", chunk_size=90, chunk_overlap=40).split_text(raw_text)
print([len(c) for c in chars], overlaps(chars))
```

`[로컬 실행]`:

```text
([87, 65], [21])
([90, 90], [39])
([91, 50], [0])
['w00 w01 w02 w03 w04', 'w03 w04 w05 w06 w07'] [7, 7, 7]
[90, 90, 90, 90, 51] [40, 40, 40, 39]
```

- 21자 줄 6개: 한 줄(21자)이 겹칩니다. 두 줄을 남기면 합이 40자를 넘기 때문입니다.
- 끝 줄이 **39자**면 겹치고(39자), **40자**면 겹치지 않습니다. 줄 길이가 40자여도 줄바꿈 문자가 다음 줄 조각 앞에 붙어 41자 조각으로 계산되어 ①(40자 이하)을 넘기기 때문입니다 `[로컬 실행: 39 → 겹침, 40 → 없음]`.
- 단어 단위로 잘리는 글은 **단어 2개(7자)** 가 함께 겹칩니다. "끝 조각 하나만 겹친다"가 아닙니다.
- `CharacterTextSplitter(separator="")`는 90자마다 자르고(마지막 제외) 앞 청크의 마지막 약 40자를 다시 넣습니다.

![Recursive 분할기는 청크 끝 조각들 중 길이 합이 overlap 이하이고, 다음 조각을 붙여도 chunk_size 이내인 만큼만 겹친다](assets/2026-11-13_rag-pipeline-and-vector-similarity/2026-11-13_chunk-overlap.png)

#### 자료마다 달랐던 값 (직접 비교)

| 항목 | 교안 | 강의 | 노트북 | 결과에 영향이 있나 |
| --- | --- | --- | --- | --- |
| `chunk_overlap` | 20 ("20자씩 겹치도록") | 24로 시작해 "늘리겠다" | 40 | **없음**: 20·24·40 모두 겹침 0 `[로컬 실행]` |
| 모델과 `temperature` | `gpt-5-mini`, `temperature=0` | `gpt-6-luna` | `gpt-6-luna`, `temperature` 없음 | `gpt-5-mini`에서는 `temperature`가 요청에서 빠짐 (7절) |
| `.env` 불러오기 | `load_dotenv()` 호출 | `export`한 환경 변수를 직접 읽음 | `similarity`·`02`는 호출 안 함, `test`는 호출 | 키만 있으면 동작은 같음 |
| 프롬프트의 "모른다고 답하라" | 1-1강 예시에는 있고 1-2강 코드에는 없음 | 추가하라고 설명 `[강의]` (녹취가 불완전함) | 없음 | 6-4 참고 |
| 질문 문구 | "성적이 4.1점인데…" | — | "학점이 4.1, …" | 검색된 청크는 같음 `[교안·노트북 기록]` |

### 6-2. ③ 임베딩 + 저장 (API 키 필요)

```python
from dotenv import load_dotenv
from langchain_openai import OpenAIEmbeddings
from langchain_core.vectorstores import InMemoryVectorStore

load_dotenv()  # .env의 OPENAI_API_KEY를 환경 변수로 불러옴

embedding_model = OpenAIEmbeddings(model="text-embedding-3-small")

# from_documents: 청크마다 임베딩을 계산하고 → 벡터 저장소에 적재까지 한 번에 처리
vector_store = InMemoryVectorStore.from_documents(
    documents=split_docs,
    embedding=embedding_model,
)
```

- `InMemoryVectorStore`는 실제 벡터 DB 대신 **메모리**에 저장하는 저장소입니다. 강사는 간단한 챗봇이면 굳이 DB에 적재하지 않고 이렇게 메모리에 올려 쓰는 경우도 많다고 했습니다 `[강의]`.
- 벡터 저장소는 보통 "임베딩 → 적재"를 한 번에 해 주는 메서드를 갖고 있습니다 `[강의]`. 여기까지가 **인덱싱(ETL)** 입니다.
- `.env`는 `load_dotenv()`가 올려 줘야 읽힙니다. 가짜 키를 넣은 임시 `.env`로 확인했더니, `load_dotenv()` 전에는 `init_chat_model`이 `OpenAIError`로 실패했고 후에는 성공했습니다 `[로컬 실행]`. `load_dotenv()`는 `.env`가 스크립트와 같은 폴더에 있을 때는 `True`를 돌려줬지만, 다른 폴더에 있을 때는 `False`를 돌려주고 키를 올리지 못했습니다 `[로컬 실행]`.

### 6-3. ④ 검색 (Retrieval)

```python
# k: 유사도가 높은 순서로 몇 개를 가져올지
retriever = vector_store.as_retriever(search_kwargs={"k": 1})

user_query = "직전 학기 학점이 4.1, 다음 학기에 최대 몇 학점까지 신청할 수 있나요"
retrieved_results = retriever.invoke(user_query)  # Document 리스트를 반환

for i, doc in enumerate(retrieved_results, 1):
    print(f"[{i}번]: {doc.page_content}")
```

`[노트북 기록]`:

```text
[1번]: 제2조(초과 신청): 직전 학기 평점 평균이 4.0 이상인 학생은 다음 학기에 최대 21학점까지 신청 가능합니다.
```

- `InMemoryVectorStore`는 **코사인 유사도**를 씁니다 `[로컬 실행: 소스에서 cosine_similarity 사용 확인]`. 강사도 기본값이 코사인이라고 했습니다 `[강의]`.
- `k=2`로 했을 때는 제2조(정답)와 함께 제3조("15학점 이상 이수")도 나왔고, 관련이 낮은 청크가 **노이즈**가 되므로 `k=1`로 줄였습니다 `[강의 시연]`. 노트북에는 `k=1` 결과만 남아 있습니다. 강사는 문서가 많을 때는 3개 정도를 가져온다고 했습니다 `[강의]`.
- 임계값(threshold)이 없으면, 질문과 관련이 없어도 항상 `k`개를 가져옵니다. 관련 없는 질문으로 `k=2`를 요청해도 2개가 돌아왔습니다 `[로컬 실행]`.
- `as_retriever(search_type="similarity_score_threshold", ...)`는 `InMemoryVectorStore`에서 `NotImplementedError`가 납니다 `[로컬 실행]`.

### 6-4. ⑤ 생성 (Generation)

```python
from langchain.chat_models import init_chat_model
from langchain_core.prompts import ChatPromptTemplate
from langchain_core.output_parsers import StrOutputParser

model = init_chat_model(model_provider="openai", model="gpt-6-luna")

# 배경지식(context)은 보통 system 메시지에 넣음. {context}, {question}은 나중에 바꿔 끼우는 자리표시자
prompt = ChatPromptTemplate.from_messages([
    (
        "system",
        "제공된 [참고 문서]의 내용에만 근거하여 정확하게 답변하세요.\n"
        "참고 문서에서 찾을 수 없는 내용은 모른다고 답변하세요.\n\n"
        "[참고 문서]:\n{context}",
    ),
    ("user", "{question}"),
])

chain = prompt | model | StrOutputParser()  # 프롬프트 → 모델 → 문자열만 추출

response = chain.invoke({
    "context": retrieved_results[0].page_content,  # 검색된 청크 = 맥락 주입(증강)
    "question": user_query,
})
print(response)
```

`[노트북 기록]` 노트북에 저장된 출력입니다.

```text
직전 학기 평점 평균이 4.1로 4.0 이상이므로, 다음 학기에 최대 **21학점**까지 신청할 수 있습니다.
```

주의: 위 코드의 프롬프트에는 "찾을 수 없는 내용은 모른다고 답변하세요" 줄이 있지만, 이 출력을 만든 노트북의 프롬프트에는 그 줄이 없었습니다. 이 출력은 줄이 **없는** 프롬프트로 얻은 기록입니다. 이 노트의 코드로 다시 실행한 결과가 아닙니다.

- "참고 문서에만 근거하라"만 쓰면, 문서에 답이 없을 때 모델이 **자기 지식으로 답할 수 있다**고 강사가 설명했습니다 `[강의]`. 그래서 "없으면 모른다고 답하라"를 함께 넣는 것입니다.
- `StrOutputParser()`는 모델 응답 객체에서 **텍스트만** 꺼내 줍니다.
- `init_chat_model()`은 모델 제공자와 이름만 바꾸면 되는 LangChain의 범용 모델 생성 함수입니다. API 키는 환경 변수 `OPENAI_API_KEY`에서 읽으므로 `.env`를 쓰려면 `load_dotenv()`를 먼저 호출해야 합니다(6-2 참고).
- 교안은 "사실 기반 답변을 위해" `temperature=0`을 넣습니다. 그러나 설치된 `langchain-openai` 1.7.4는 `gpt-5-mini`에 준 `temperature=0`을 요청에서 **지웁니다**(7절). 그래서 위 코드에는 넣지 않았습니다. `gpt-6-luna`가 `temperature`를 받는지는 확인하지 못했습니다 `[미확인]`.

> 5-3, 6-2 ~ 6-4의 코드는 API 키와 네트워크가 있어야 실행됩니다. 이 노트에서는 문법만 검사했고(`ast.parse`), 출력은 노트북 기록값입니다.

---

## 7. 바로잡은 내용

각 항목은 "무엇이 틀렸는지 → 맞는 내용 → 근거" 순서입니다. 틀린 말이 어느 자료에서 나왔는지도 적었습니다.

- ❌ `[노트북 주석·강의]` `np.linalg.norm()` = "유클리디언 정규화"("놈이 노말라이제이션") → `norm`은 벡터의 **길이(L2 노름)** 를 구하는 함수입니다. 정규화(길이를 1로 맞추기)는 `v / np.linalg.norm(v)`처럼 노름으로 **나눈 결과**입니다 (`[문서]` numpy 문서, `[로컬 실행]` `[3, 4]` → 5.0, 정규화 → `[0.6, 0.8]`)
- ❌ `[노트북 test.ipynb]` `chain.invoke(("user", "오늘 날짜는?"))` → 튜플 하나를 그대로 넘기면 "메시지 2개짜리 시퀀스"로 해석되어 `'user'`와 `'오늘 날짜는?'`가 **각각 별도의 사람 메시지**가 됩니다. 리스트로 감싸거나 문자열로 넘기세요 (`[로컬 실행]` langchain-openai 1.7.4의 모델 입력 변환으로 확인)

  ```python
  # 원래 코드: chain.invoke(("user", "오늘 날짜는?"))
  chain.invoke([("user", "오늘 날짜는?")])   # 또는 chain.invoke("오늘 날짜는?")
  ```

- ❌ `[수업 메모]` "파인튜닝 = LLM 파라미터 유지 + 새로운 파라미터(새로운 지식) 추가" → 이것은 파인튜닝 전체가 아니라 **LoRA 같은 경량 파인튜닝(PEFT)** 의 설명입니다. 교안의 정의대로 파인튜닝은 기본적으로 모델의 **가중치 자체**를 추가 학습으로 바꿉니다. LoRA는 원래 가중치를 고정(frozen)하고 작은 행렬만 새로 학습해 더하는 방식입니다. 그리고 파인튜닝은 주로 말투·형식을 익히는 데 쓰고, 새 지식을 넣는 데는 RAG가 맞습니다(3절) (`[교안]` rag-01 4절, `[문서]` HuggingFace PEFT 문서)
- ❌ `[수업 메모·강의]` "코사인 유사도 -1에 가까울수록 반대 의미에 가깝다" → -1은 기하학적으로 **정반대 방향**이라는 뜻일 뿐, 반의어라는 뜻이 아닙니다 (`[로컬 실행]` `[1, 0]`과 `[-1, 0]` → -1.0). 같은 강의에서 "음수가 있으면 반대의 의미"라고 말한 부분과, 그보다 앞서 한국어 임베딩을 설명하며 "여자와 남자는 반대일까요? 아니에요"라고 한 말은 서로 어긋나는 것처럼 들립니다 `[해석]`
- ❌ `[강의]` "겹치는 부분이 적은 건 `chunk_overlap`이 부족해서" → 이 예시에서는 overlap 값과 상관이 없습니다. 줄 단위 조각이 길어 "다음 조각과 합쳐도 `chunk_size` 이내" 조건을 통과하지 못하기 때문이라, 89까지 올려도 겹침은 0입니다. `chunk_size=90`에서는 값을 올려도 겹침이 생기지 않습니다. 겹침을 보려면 ⓐ `chunk_size`를 키우고 `chunk_overlap`도 줄 길이 이상으로 올리거나(줄 단위로 겹침), ⓑ `chunk_size`를 줄여 줄을 단어 조각으로 쪼개야 합니다(문장 중간에서 겹침) (`[로컬 실행]` 6-1의 실험)
- ❌ `[교안 rag-02]` 코드 주석 "`chunk_overlap=20` → 앞뒤 조각이 20자씩 겹치도록 설정" → `chunk_overlap`은 겹칠 수 있는 **최대치**일 뿐 항상 그만큼 겹치는 것이 아닙니다. 교안의 같은 코드에서도 청크 4개가 겹침 없이 나옵니다 (`[로컬 실행]` 6-1의 실험, 교안에 기록된 출력도 겹침 없음)
- ❌ `[교안 rag-02]` `init_chat_model(..., model="gpt-5-mini", temperature=0)` → 설치된 `langchain-openai` 1.7.4는 `gpt-5`로 시작하는 모델(`gpt-5-chat` 제외, `reasoning_effort="none"`일 때 제외)에 1이 아닌 `temperature`를 주면 **경고 없이 지웁니다**. 그래서 교안의 `temperature=0`은 요청에 들어가지 않습니다. 같은 설정을 `gpt-6-luna`에 주면 요청에 들어가지만, 그 모델이 값을 받아들이는지는 API를 호출하지 않아 확인하지 못했습니다 (`[로컬 실행]` 요청 본문을 만들어 확인. 교안 작성 당시의 버전은 모름)
- 💡 `[문서]` 코사인·유클리드·내적 중 무엇을 쓸지 → OpenAI 임베딩은 길이 1로 정규화되어 있어 코사인 유사도 = 내적이고, 코사인과 유클리드 거리의 **순위 결과도 같습니다**. 공식 권장은 코사인 유사도입니다
- 💡 `[문서]` 수업 메모가 `Rewrite Query`와 `Reranking`을 "프롬프트 증강" 아래에 둔 것 → RAG 서베이 논문은 둘을 검색 앞뒤의 품질 개선 단계로 나눕니다. `Rewrite Query`(질의 재작성)는 검색 **전**(pre-retrieval), `Reranking`(재순위화)은 검색 **후**(post-retrieval)입니다. 분류 기준은 문헌마다 다를 수 있습니다

## 8. 수업 메모 점검표

수업 메모에서 사실을 말하는 줄마다 판정했습니다.

| 수업 메모 | 판정 | 근거 |
| --- | --- | --- |
| 지식 컷오프: 학습 시점에 고정, 이후 지식 없음 / 지식 부재로 환각 | 맞음 | `[교안]` |
| 임베딩 모델은 학습을 통해 만들어진 모델 | 맞음 | `[강의]` |
| Vector DB는 청크의 임베딩 벡터를 저장, ETL = Extract(text·pdf·html) → Transform(전처리·청킹·임베딩) → Load(DB 적재) | 맞음 | `[교안]` 5단계 표 |
| 청킹 이유: 컨텍스트 윈도우 크기의 한계 | 확인 필요 | `[수업 메모]`에만 있고 교안·녹취(11:10 이후)에서는 찾지 못함. 모델 입력 길이에 한도가 있다는 점은 일반적으로 알려진 사실이지만 이 노트에서 문서로 확인하지 않음 `[미확인]` |
| 너무 긴 컨텍스트는 의미적 유의성이 떨어지고 품질이 낮아짐 | 확인 필요 | `[수업 메모]`에만 있고 교안·녹취에서는 찾지 못함, 근거 자료도 없음 `[미확인]` |
| overlap은 전·후 맥락을 위한 것 | 맞음 | `[교안]` 1-2강 Q2 |
| 최적 청킹 크기는 품질 평가로 조정 | 맞음 | `[강의]` |
| 유클리드: 수치가 작을수록 유사 | 맞음 | 이름은 유사도지만 값은 **거리**임 `[로컬 실행]` |
| 코사인: 범위 -1~1, 1에 가까울수록 유사, 0에 가까울수록 유사하지 않음 | 맞음 | `[로컬 실행]` |
| 코사인: -1에 가까울수록 반대 의미 | **틀림** | 7절 |
| 내적은 방향과 크기를 반영 | 맞음 | `[해석]` `a·b = \|a\|\|b\|cosθ` |
| BM25(Best Matching 25)는 키워드 검색 알고리즘 | 확인 필요 | 강의 녹취에는 언급이 없고, 이 노트에서 따로 조회하지 않음 |
| "Augumented" | 오타 | 올바른 철자는 "Augmented" (교안의 `Retrieval-Augmented Generation`) |
| Rewrite Query, Reranking을 프롬프트 증강 아래에 둠 | 분류가 다름 | 7절 💡 |
| 파인튜닝 = 파라미터 유지 + 새 파라미터 추가 | **틀림** | 7절 |

## 9. 복습 포인트

- 코사인은 **클수록**, 유클리드 거리는 **작을수록** 유사합니다. 노트북의 `euclidean_similarity`는 거리를 돌려주므로 이 노트에서는 `euclidean_distance`로 바꿨습니다.
- overlap은 "항상 이만큼 겹침"이 아니라 "겹칠 수 있는 **최대**"입니다. 청크 끝에서 이어진 조각들의 길이 합이 `chunk_overlap` 이하이고 다음 조각과 합쳐도 `chunk_size` 이내일 때만 겹치며(줄바꿈 문자 포함해 길이를 셈), 조각이 짧으면 여러 개가 겹칩니다.
- 검색 개수 `k`: 크게 하면 노이즈가 섞이고, 작게 하면 필요한 맥락이 빠질 수 있습니다.
- 쓰지 않는 import: `02.ipynb`의 `from openai import vector_stores`는 바로 아래에서 같은 이름의 변수로 덮어써지고, `from openai import api_key`는 쓰이지 않습니다. 둘 다 지웠습니다(IDE 자동 import로 생긴 것으로 `[해석]`).
- 패키지 이름: 교안은 `python-dotenv`를 설치하라고 하지만 이 프로젝트의 `pyproject.toml`에는 `dotenv>=0.9.9`가 들어 있습니다. `dotenv` 패키지는 스스로 "Deprecated package"라고 표시하고 `python-dotenv`를 대신 설치해 주는 껍데기라서 `from dotenv import load_dotenv`는 동작합니다. 새 프로젝트에서는 `python-dotenv`를 직접 추가하세요 `[로컬 실행]`.
- `[미확인]` 강사 경험치로만 남은 것: "OpenAI 임베딩은 한국어 유사도 성능이 낮아 영어로 번역하거나 한국어 특화 모델이 낫다", "실무 유사도 임계값은 보통 0.35~0.45", "클라우드 모델은 파인튜닝 효과가 크지 않다". 그리고 `gpt-6-luna`가 `temperature`를 받는지.
- `[미확인]` 수업 메모에만 있는 것: 청킹 이유(컨텍스트 윈도우 크기의 한계, 너무 긴 컨텍스트는 품질이 낮아짐). 교안과 녹취(11:10 이후)에는 없고, 녹음 이전 강의에서 나왔을 수 있습니다.

## 10. 셀프 체크

1. LLM이 학습 이후의 최신 사건을 모르는 현상은? <details><summary>정답</summary>지식 컷오프 (Knowledge Cutoff)</details>
2. 파인튜닝 대비 RAG의 가장 큰 장점은? <details><summary>정답</summary>추가 학습 없이 자주 바뀌는 최신·비공개 문서를 바로 반영할 수 있다</details>
3. `chunk_overlap`을 두는 이유는? <details><summary>정답</summary>문장이 잘려 의미·문맥이 끊기는 것을 막기 위해. 다만 값은 "겹칠 수 있는 최대치"라서 항상 그만큼 겹치지는 않는다</details>
4. 올바른 문서를 검색해 줬는데도 모델이 거짓을 말했다면 어느 단계 문제인가? <details><summary>정답</summary>⑤ 생성 단계 (프롬프트 지시 불이행 또는 환각)</details>
5. 수업 예시(`chunk_size=90`)에서 `chunk_overlap`을 40에서 89로 올려도 겹침이 계속 0인 이유는? <details><summary>정답</summary>줄 단위 조각이 54~63자로 길어서, 끝 줄을 남기면 다음 줄과 합쳐 90자를 넘기 때문이다. overlap 값이 작아서가 아니라 "다음 조각과 합쳐도 chunk_size 이내"라는 조건을 못 지켜서이므로, `chunk_size=90`에서는 값을 올려도 소용없다. 겹침을 보려면 `chunk_size`를 키우고 overlap도 줄 길이 이상으로 올리거나(줄 단위로 겹침), `chunk_size`를 줄여 줄을 단어 조각으로 쪼개야 한다(문장 중간에서 겹침)</details>
6. 코사인 유사도 0.8과 유클리드 거리 0.8 중 "유사하다"는 의미가 확실한 쪽은? <details><summary>정답</summary>코사인 0.8. 코사인은 -1~1로 범위가 고정돼 값만 보고 해석할 수 있다. 유클리드 거리는 벡터 크기에 따라 범위가 달라져 0.8만으로는 판단할 수 없다(길이 1 벡터라면 거리 0.8 ≈ 코사인 0.68)</details>

**더 물어볼 질문**

- 유사도 임계값으로 걸러서 검색하려면 `InMemoryVectorStore`에서 어떻게 하나? (`similarity_score_threshold`는 `NotImplementedError`라서 `similarity_search_with_score()`로 점수를 받아 직접 거르는 방법)
- 키워드 검색 `BM25`는 임베딩 검색과 어떻게 합쳐(hybrid) 쓰나? `Rewrite Query`·`Reranking`은 LangChain 코드로 어떻게 붙이나?
- 기존 가중치는 고정하고 작은 파라미터만 추가하는 LoRA는 전체 파인튜닝과 무엇이 다른가?

## 11. 근거 기록

| 항목 | 내용 |
| --- | --- |
| 출처와 읽은 범위 | 교안 rag-01·rag-02, 수업 메모, 노트북 3개(코드와 저장된 출력), 강의 녹취(중복 문장을 제거한 1,058문장 전체) |
| 확인 일자 | 2026-11-13. 문서 접근은 같은 날 10:33 |
| 실행 환경 | Python 3.13.5, langchain 1.5.0, langchain-core 1.8.0, langchain-openai 1.7.4, langchain-text-splitters 1.1.3, numpy 2.5.4 (`12_rag/chapter01/.venv`). 그림은 다른 프로젝트 환경에 이미 설치된 matplotlib 3.11.1로 그렸고 새로 설치한 것은 없음 |
| `[로컬 실행]`이 뒷받침하는 것 | 분할기 겹침 실험과 `_merge_splits` 소스 확인, `temperature` 요청 본문, 튜플 입력 변환, `.env` 불러오기, `InMemoryVectorStore`(코사인 사용, `k`개 반환, `NotImplementedError`), numpy 계산, `dotenv` 패키지 정보 |
| `[문서]`가 뒷받침하는 것 | [OpenAI 임베딩 가이드](https://developers.openai.com/api/docs/guides/embeddings): 차원 1536/3072, 길이 1 정규화, 코사인 권장, MTEB 점수와 달러당 쪽수. [numpy.linalg.norm](https://numpy.org/doc/stable/reference/generated/numpy.linalg.norm.html): `ord=None`이면 벡터의 2-노름. [HuggingFace PEFT LoRA](https://huggingface.co/docs/peft/main/en/conceptual_guides/lora): 원래 가중치는 고정. [RAG 서베이 논문(arXiv 2312.10997)](https://arxiv.org/html/2312.10997): 질의 재작성은 검색 전, 재순위화는 검색 후 (논문이며 공식 문서는 아님) |
| 이전 정리와의 관계 | 2026-11-12 노트는 보조 해석으로만 사용했고, 주장은 위 원본으로 다시 확인함 |
| 한계 | LangChain 공식 문서의 분할기 페이지는 링크가 개요 페이지로 이동해 조회하지 못함(분할기 동작은 설치된 소스와 실행으로 확인). OpenAI API를 호출하지 않았고 5-3, 6-3, 6-4의 출력은 노트북 기록값임. `gpt-6-luna`의 `temperature` 수용 여부, BM25 설명, 강사 경험치(한국어 성능, 임계값, 파인튜닝 효과)는 확인하지 못함. 녹취는 음성 인식 오류가 있어 "모른다고 답하라"를 추가하라는 말은 불완전한 문장으로만 확인됨 |
