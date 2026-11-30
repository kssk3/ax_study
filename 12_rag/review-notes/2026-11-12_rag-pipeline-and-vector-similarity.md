> 주제: Python · LangChain (RAG 파이프라인, 임베딩 유사도) · AI 앱
>
> 버전: langchain 1.5.0 → langchain 1.x (2026-11 공식 docs, 세부 버전 미표기)

# RAG 기초 — LLM의 한계부터 검색·생성 파이프라인까지 (2026-11-12)

- 강의 자료: [rag-01.md](../chapter01/docs/rag-01.md) (1-1강 RAG 개념) · [rag-02.md](../chapter01/docs/rag-02.md) (1-2강 RAG 5단계)
- 내 수업 메모: [2026-11-12.md](../chapter01/docs/2026-11-12.md)
- 실습 노트북: [similarity.ipynb](../chapter01/src/chapter01/similarity.ipynb) (유사도) · [02.ipynb](../chapter01/src/chapter02/02.ipynb) (ETL → 검색 → 생성) · [test.ipynb](../chapter01/src/test.ipynb) (모델 호출 테스트)

---

## 1. LLM의 두 가지 한계

| 한계 | 뜻 | 예시 |
| --- | --- | --- |
| **지식 컷오프** (Knowledge Cutoff) | 모델 학습이 끝난 날짜 이후의 사건·데이터는 모른다 | 어제 바뀐 수강신청 정정 기간을 물으면 옛날 날짜를 말함 |
| **환각** (Hallucination) | 모르는 내용을 그럴듯하고 확신에 찬 말투로 지어낸다 | 존재하지 않는 축제 날짜·가수를 만들어 냄 |

LLM은 학습한 데이터 범위 안에서 "통계적으로 그럴듯한 다음 문장"을 이어 붙이는 모델입니다. 그래서 **최신 정보**, **특정 학교·회사 내부 문서**처럼 학습하지 않은 지식은 정확히 답할 수 없습니다.

수업 예시: "2026년 스파르타대학교 컴퓨터공학과 1학기 축제 개최일과 초청 가수"를 그냥 물으면 모델은 "정보가 없다"며 답하지 못합니다(또는 지어냅니다).

## 2. RAG(검색 증강 생성)란?

**RAG = Retrieval(검색) + Augmented(증강) + Generation(생성)**

답변을 만들기 **전에** 외부 저장소에서 질문과 관련된 문서를 먼저 찾아(검색), 그 내용을 프롬프트에 넣어(증강), 근거를 보며 답하게(생성) 하는 기법입니다. 암기 시험을 **오픈북 시험**으로 바꾸는 것과 같습니다.

| 비교 항목 | 단순 LLM 호출 | RAG 기반 생성 |
| --- | --- | --- |
| 정보의 최신성 | 학습 종료 시점에 머무름 | 새 문서를 검색해서 바로 반영 |
| 비공개·사내 데이터 | 학습 안 됐으니 답변 불가 | 사내 규정·보안 문서 직접 참조 |
| 답변 근거 | 출처 추적 불가 | 참고한 문서 출처 제시 가능 |
| 환각 | 모르는 질문에 환각 위험 높음 | 문서 사실에 기반하므로 억제 |

같은 축제 질문에 공지문을 `{context}`로 넣어 주면 "5월 14일(목)~15일(금), 뉴진스·악동뮤지션"처럼 정확히 답합니다.

![RAG는 답하기 전에 공지문을 검색해 넣으므로, 학습하지 않은 질문에도 문서 근거로 답한다](assets/2026-11-12_rag-pipeline-and-vector-similarity/2026-11-12_llm-vs-rag.png)

## 3. RAG vs 파인튜닝

- **파인튜닝(Fine-tuning)**: 질의-응답 데이터셋으로 모델의 가중치를 추가 학습시키는 방법입니다. 모델에 **말투·행동 양식**을 익히게 할 때 적합합니다.
- **RAG**: 모델은 그대로 두고 검색 시스템을 붙여 **지식**만 바꿔 끼웁니다.

| 비교 지표 | RAG | 파인튜닝 |
| --- | --- | --- |
| 지식 갱신 | 새 문서를 DB에 넣는 즉시 반영 | 주기적으로 재학습 필요 |
| 구축 비용 | 상대적으로 저렴 | GPU·데이터 구축 비용 큼 |
| 적합한 목표 | 최신 사실 전달, 사내 규정 조회, 환각 방지 | 특정 어조·화법, 고정된 출력 형식(JSON 등) 준수 |
| 출처 제공 | 가능 | 불가 (모델 내부 기억) |

- RAG를 고를 때: 가격표·사내 규칙이 자주 바뀐다, 답변 근거 링크가 필요하다
- 파인튜닝을 고를 때: 금융·의료 특유의 문체나 페르소나 이식, 복잡한 JSON 형식을 엄격히 지켜야 한다
- 실무(강사 경험치): GPT 같은 클라우드 모델은 파인튜닝 효과 대비 비용이 크므로 **주로 RAG**를 쓰고, 필요하면 파인튜닝한 모델 위에 RAG를 얹습니다.

## 4. RAG 5단계 파이프라인

RAG는 **인덱싱(시험 전 요약 노트 만들기)** 과 **질의(시험 당일 노트에서 답 찾기)** 두 단계로 나뉩니다. 인덱싱은 데이터 처리의 **ETL**(Extract → Transform → Load)과 같은 흐름입니다.

| 구분 | 시점 | 포함 단계 |
| --- | --- | --- |
| **인덱싱** (Indexing) | 질문이 오기 **전** (배치 작업) | ① 수집 → ② 분할 → ③ 임베딩·저장 |
| **질의** (Query) | 질문이 들어온 **즉시** (실시간) | ④ 검색 → ⑤ 생성 |

![인덱싱(①~③)은 질문 전에 미리, 질의(④~⑤)는 질문이 들어오면 실시간으로 실행된다](assets/2026-11-12_rag-pipeline-and-vector-similarity/2026-11-12_pipeline.png)

| 단계 | 하는 일 | ETL | 이번 실습 코드 |
| --- | --- | --- | --- |
| ① 수집 (Loading) | PDF·웹·DB 등에서 텍스트 추출 | Extract | `raw_text` 문자열로 대체 |
| ② 분할 (Chunking) | 긴 문서를 작은 조각(청크)으로 자름 | Transform | `RecursiveCharacterTextSplitter` |
| ③ 임베딩·저장 | 청크를 숫자 벡터로 바꿔 벡터 DB에 저장 | Transform → Load | `OpenAIEmbeddings` + `InMemoryVectorStore` |
| ④ 검색 (Retrieval) | 질문과 가장 유사한 청크를 찾음 | — | `vector_store.as_retriever(...)` |
| ⑤ 생성 (Generation) | 청크를 `{context}`에 넣어 답변 생성 | — | `prompt \| model \| StrOutputParser()` |

**왜 잘라야(청킹) 하나?** 문서 전체를 넣으면 컨텍스트 윈도우 크기를 넘거나, 너무 길어서 의미가 흐려지고 답변 품질이 떨어집니다(수업 설명). 그래서 적당한 크기로 자르고, 앞뒤 맥락이 끊기지 않도록 **overlap(겹침)** 을 둡니다. 최적의 크기는 정답이 없고 **품질 평가로 조정**합니다(강사 경험치: 보통 200~300자에서 시작).

### 단계별 병목 — 오답이 나오면 어디가 문제인지 추적

| 단계 | 주요 원인 | 결과 |
| --- | --- | --- |
| ① 수집 | 스캔본 인식 오류, 표 깨짐 | 잘못된 데이터가 전체로 전파 |
| ② 분할 | 청크가 너무 작거나 큼, 문맥 단절 | 주어·목적어가 빠져 핵심 정보 손실 |
| ③ 임베딩 | 도메인 용어 의미 반영 실패 | 질문과 청크의 의미 매칭 실패 |
| ④ 검색 | 엉뚱한 청크 검색, `k` 부족 | 잘못된 참고 자료 전달 |
| ⑤ 생성 | 프롬프트 지시 불이행, 환각 | 근거를 무시한 거짓 답변 |

---

## 5. 실습 ① 벡터 유사도 직접 구현 (`similarity.ipynb`)

검색 단계는 "질문 벡터와 가장 **비슷한** 청크 벡터"를 찾는 일입니다. 비슷함을 재는 방법은 크게 세 가지입니다.

### 5-1. 개념

- **내적 (dot product)**: 같은 위치의 값끼리 곱해서 모두 더한 값. 방향과 크기를 함께 반영합니다.
  - 예: `[0, 1, 2]·[1, 2, 3] = 0×1 + 1×2 + 2×3 = 8` → `np.dot()`
- **노름 (norm)**: 벡터의 **길이**. 각 요소를 제곱해 더한 뒤 제곱근을 씌웁니다(피타고라스 빗변 공식과 같음).
  - 예: `[3, 4]`의 길이 = `√(3² + 4²) = 5` → `np.linalg.norm()`
- **코사인 유사도** = 내적 ÷ (두 벡터 길이의 곱). 두 벡터의 **방향**이 얼마나 같은지 봅니다.
  - 범위 **-1 ~ 1**: 1에 가까울수록 유사, 0이면 무관, -1이면 정반대 방향
  - 가장 많이 쓰는 방식 (특별한 이유가 없으면 코사인, 강사 경험치)
- **유클리드 거리** = 두 벡터를 뺀 차이의 길이. 두 점 사이의 **직선 거리**입니다.
  - 범위 **0 ~ ∞**: **0에 가까울수록** 유사 (코사인과 방향이 반대인 점 주의). 길이 1로 정규화된 벡터끼리는 **0 ~ 2**

![코사인은 방향만 보고, 유클리드 거리는 길이 차이까지 반영한다](assets/2026-11-12_rag-pipeline-and-vector-similarity/2026-11-12_cosine-vs-euclidean.png)

### 5-2. 함수 구현 (로컬에서 바로 실행 가능)

```python
import numpy as np

def cosine_similarity(v1, v2):
    # 내적 ÷ (v1 길이 × v2 길이)
    return np.dot(v1, v2) / (np.linalg.norm(v1) * np.linalg.norm(v2))

def euclidean_distance(v1, v2):
    # 두 벡터의 차이를 구한 뒤 그 길이를 잼 (리스트는 np.array로 바꿔야 뺄셈 가능)
    return np.linalg.norm(np.array(v1) - np.array(v2))

print(np.dot([0, 1, 2], [1, 2, 3]))         # 8
print(np.linalg.norm([3, 4]))               # 5.0
print(cosine_similarity([1, 0], [1, 0]))    # 1.0  (같은 방향)
print(cosine_similarity([1, 0], [0, 1]))    # 0.0  (직각, 무관)
print(cosine_similarity([1, 0], [-1, 0]))   # -1.0 (정반대)
print(euclidean_distance([0, 0], [3, 4]))   # 5.0
```

### 5-3. 실제 임베딩으로 유사도 비교 (OpenAI API 키 필요)

```python
from dotenv import load_dotenv
from langchain_openai import OpenAIEmbeddings

load_dotenv()  # .env의 OPENAI_API_KEY를 환경 변수로 불러옴

embedding_model = OpenAIEmbeddings(model="text-embedding-3-small")

emb_puppy = embedding_model.embed_query("puppy")   # 단어/문장 하나 → 실수 벡터
emb_dog = embedding_model.embed_query("dog")
emb_apple = embedding_model.embed_query("Apple")

print(emb_puppy[:5], len(emb_puppy))               # 앞 5개 값, 1536
print(cosine_similarity(emb_puppy, emb_dog))       # 0.559
print(cosine_similarity(emb_puppy, emb_apple))     # 0.221
print(euclidean_distance(emb_puppy, emb_dog))      # 0.940
```

> 출력 값은 실습 노트북에 기록된 실행 결과입니다(이 노트를 쓸 때 API를 다시 호출하지는 않았습니다).

해석:

- `text-embedding-3-small`은 단어 하나를 **1536개**의 실수로 표현합니다. `text-embedding-3-large`는 **3072개**입니다. OpenAI 임베딩 가이드의 MTEB 평가에서 small은 62.3%, large는 64.6%이고, 같은 금액으로 처리할 수 있는 분량은 small이 약 6.5배 많습니다(쪽당 약 800토큰으로 가정한 달러당 약 62,500쪽 vs 9,615쪽). 그래서 유사도 차이가 크지 않으면 small로도 충분하다는 것이 강사 설명입니다.
- 이 숫자들은 학습으로 만들어진 "의미 있는 값"이라, 뜻이 비슷한 단어끼리 비슷한 벡터가 됩니다 → `puppy`↔`dog`(0.559)이 `puppy`↔`Apple`(0.221)보다 훨씬 높습니다.
- 유사도가 0.9처럼 높게 나오는 경우는 드뭅니다. 0.5 이상이면 꽤 비슷한 편입니다(강사 경험치).
- 한국어 단어로 해 보면 값이 전반적으로 낮게 나왔습니다(수업 시연, 노트북에는 기록 없음. 강의 녹취 기준 사과↔배 약 0.39였고 강사는 "다 떨어지는 것 같다"고 했습니다) → 아래 '확인 필요' 참고.

![뜻이 가까운 puppy↔dog가 puppy↔Apple보다 코사인 유사도가 높다](assets/2026-11-12_rag-pipeline-and-vector-similarity/2026-11-12_embedding-similarity.png)

환경 변수 팁: 새 API 키를 `~/.zshrc`에 `export`로 추가했다면 `source ~/.zshrc`로 반영하고, VS Code도 **재시작**해야 `os.getenv()`가 새 값을 읽습니다. 실습 노트북 `similarity.ipynb`·`02.ipynb`는 `load_dotenv()`를 호출하지 않고, 이렇게 `export`해 둔 환경 변수를 `api_key=os.getenv(...)`로 직접 읽어서 동작했습니다(수업 시연). 이 노트의 코드는 교안처럼 `.env` 파일과 `load_dotenv()`를 쓰는 방식으로 적었습니다.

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

print(len(split_docs))  # 4
for i, doc in enumerate(split_docs, 1):  # 1번부터 번호 매기기
    print(f"[청크 {i}] {doc.page_content}")
```

출력 (로컬 실행 확인):

```text
4
[청크 1] [스파르타대학교 수강신청 및 성적 장학 규정]
제1조(신청 학점): 학생은 학기당 최소 12학점에서 최대 19학점까지 수강 신청할 수 있습니다.
[청크 2] 제2조(초과 신청): 직전 학기 평점 평균이 4.0 이상인 학생은 다음 학기에 최대 21학점까지 신청 가능합니다.
[청크 3] 제3조(성적 장학금): 직전 학기 15학점 이상을 이수하고 평점 평균 3.5 이상을 취득한 학생 중 선발합니다.
[청크 4] 단, F 학점이 포함된 과목이 있는 경우 성적 장학금 지급 대상에서 제외됩니다.
```

**`RecursiveCharacterTextSplitter` vs `CharacterTextSplitter`**

| 분할기 | 자르는 기준 | 결과 |
| --- | --- | --- |
| `RecursiveCharacterTextSplitter` | `["\n\n", "\n", " ", ""]` 순서로 시도 → **단락 → 줄 → 단어 → 글자** | 의미 단위가 유지돼 **가장 많이 씀** |
| `CharacterTextSplitter(separator="")` | 오직 글자 수 | 문장 중간이 끊기지만 overlap이 눈에 잘 보임 |

수업에서 `CharacterTextSplitter(separator="", chunk_size=90, chunk_overlap=40)`로 바꿔 보면 청크가 정확히 90자에서 잘리고(마지막 청크 제외), 다음 청크 앞부분에 이전 청크의 마지막 약 40자가 다시 들어갑니다.

Recursive 분할기의 겹침은 **조각(줄·단어) 단위**로 생깁니다. 청크 하나를 내보낸 뒤, 그 청크의 **끝에서부터 이어진 조각들**을 다음 청크의 시작으로 남기는데, 아래 두 조건을 **모두** 만족할 때까지 앞쪽 조각부터 버립니다. ① 남은 조각들의 길이 합이 `chunk_overlap`(40자) 이하이고, ② 거기에 다음 조각을 붙여도 `chunk_size`(90자) 이내여야 합니다. 그래서 조각이 짧으면 **여러 개가 함께** 겹칩니다. 길이를 셀 때 주의할 점: 기본 설정(`keep_separator=True`)에서는 줄바꿈 문자가 **다음 줄 조각의 앞에 붙기 때문에**, 첫 줄이 아닌 줄은 "줄 길이 + 1"자짜리 조각이 됩니다. 예를 들어 줄 길이가 49/40/40자이면 끝 줄은 41자 조각이라 40자를 넘어 겹치지 않습니다.

- 수업 예시(줄 길이 25/54/63/62/44자): 청크 끝 줄이 모두 40자를 넘어 ①을 만족하지 못해 겹침이 없었습니다. 교안(rag-02)은 `chunk_overlap=20`, 노트북은 `40`을 썼지만 이 예시에서는 **결과가 똑같습니다**(청크 4개, 겹침 없음).
- 21자짜리 짧은 줄 6개: 조각 하나가 22자(줄바꿈 포함)라 한 줄은 남지만, 두 줄을 남기면 44자로 40자를 넘으므로 한 줄만 겹칩니다.
- 줄 길이 45/30/70/30/70자: 끝 줄(30자)은 ①을 만족하지만 다음 줄(70자)을 붙이면 90자를 넘어 ②를 만족하지 못하므로 겹치지 않습니다.
- 단어 단위로 잘리는 경우(`chunk_size=20, chunk_overlap=8`, 텍스트 `w00 w01 … w29`): `'w00 w01 w02 w03 w04'` 다음 청크가 `'w03 w04 w05 w06 w07'`이 되어, **단어 2개(7자)가 함께** 겹칩니다.

- 수업에서는 "겹치는 부분이 적으니 overlap을 늘리자"며 값을 올렸지만, 이 예시에서는 `chunk_overlap`을 20·24·40·60·89 중 어느 값으로 해도 겹침이 0입니다. 줄 하나가 54~63자라서, 끝 줄을 남겨 두면 다음 줄을 붙였을 때 항상 90자를 넘기 때문입니다(②에서 탈락).
- 반대로 `chunk_size=60`으로 줄이면 60자를 넘는 줄(제2조·제3조)이 단어 단위로 다시 쪼개지고, 그러면 짧은 단어 조각이 겹칩니다. `chunk_overlap=20`이면 19자, `40`이면 38~39자가 겹칩니다.

(모두 로컬 실행 확인, langchain-text-splitters 1.1.3)

![Recursive 분할기는 청크 끝 조각들 중 길이 합이 overlap 이하이고, 다음 조각을 붙여도 chunk_size 이내인 만큼만 겹친다](assets/2026-11-12_rag-pipeline-and-vector-similarity/2026-11-12_chunk-overlap.png)

### 6-2. ③ 임베딩 + 저장 (API 키 필요)

```python
from dotenv import load_dotenv
from langchain_openai import OpenAIEmbeddings
from langchain_core.vectorstores import InMemoryVectorStore

load_dotenv()  # .env의 OPENAI_API_KEY를 환경 변수로 불러옴 (없으면 키 오류)

embedding_model = OpenAIEmbeddings(model="text-embedding-3-small")

# from_documents: 청크마다 임베딩을 계산하고 → 벡터 저장소에 적재까지 한 번에 처리
vector_store = InMemoryVectorStore.from_documents(
    documents=split_docs,
    embedding=embedding_model,
)
```

- `InMemoryVectorStore`는 실제 벡터 DB 대신 **메모리**에 저장하는 연습용 저장소입니다. 간단한 챗봇에서는 이렇게 메모리에만 올려 쓰기도 합니다.
- 대부분의 LangChain 벡터 저장소는 이처럼 "임베딩 → 적재"를 한 번에 해 주는 메서드를 가지고 있습니다.
- 여기까지가 **인덱싱(ETL)** 입니다.

### 6-3. ④ 검색 (Retrieval)

```python
# k: 유사도가 높은 순서로 몇 개를 가져올지
retriever = vector_store.as_retriever(search_kwargs={"k": 1})

user_query = "직전 학기 학점이 4.1, 다음 학기에 최대 몇 학점까지 신청할 수 있나요"
retrieved_results = retriever.invoke(user_query)  # Document 리스트를 반환

for i, doc in enumerate(retrieved_results, 1):
    print(f"[{i}번]: {doc.page_content}")
# [1번]: 제2조(초과 신청): 직전 학기 평점 평균이 4.0 이상인 학생은 다음 학기에 최대 21학점까지 신청 가능합니다.
```

- `InMemoryVectorStore`는 **코사인 유사도**로 가장 비슷한 청크를 찾습니다.
- 수업에서 `k=2`로 했을 때는 제2조(정답)와 함께 제3조(성적 장학금)도 나왔습니다. 관련성이 낮은 청크는 **노이즈**가 되므로 `k=1`로 줄였습니다(수업 시연 내용이며, 노트북에는 `k=1` 실행 결과만 남아 있습니다). 강의 녹취를 보면 `k=2`의 두 번째 결과는 제3조("15학점 이상 이수")였습니다.
- 교안의 질문 문구는 "직전 학기 성적이 4.1점인데…"로 조금 다르지만, 교안에 기록된 검색 결과도 같은 제2조 청크입니다.
- 임계값(threshold)을 설정하지 않으면, 아무리 관련이 없어도 항상 `k`개를 가져옵니다.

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
# 직전 학기 평점 평균이 4.1로 4.0 이상이므로, 다음 학기에 최대 **21학점**까지 신청할 수 있습니다.
```

- "참고 문서에만 근거하라"만 쓰면, 문서에 답이 없을 때 모델이 **자기 지식으로 답할 수 있습니다**. 그래서 "없으면 모른다고 답하라"를 꼭 함께 넣습니다.
- `StrOutputParser()`는 모델 응답 객체에서 **텍스트만** 꺼내 줍니다.
- `init_chat_model()`은 벤더(openai 등)와 모델 이름만 바꾸면 되는 LangChain의 범용 모델 생성 함수입니다. API 키는 환경 변수 `OPENAI_API_KEY`에서 읽습니다. `.env` 파일은 `load_dotenv()`를 먼저 호출해야 반영됩니다(6-2 코드 참고).
- 교안은 "사실 기반 답변을 위해" `temperature=0`을 넣습니다. `temperature`는 답변의 무작위성을 정하는 값으로, 낮을수록 같은 질문에 비슷한 답을 냅니다. 다만 교안의 `gpt-5-mini`에서는 이 값이 **실제로 적용되지 않습니다**(아래 '바로잡은 내용' 참고). 그래서 위 코드에도 넣지 않았습니다.

> 5-3, 6-2 ~ 6-4의 코드는 API 키와 네트워크가 있어야 실행됩니다. 결과 주석은 노트북에 기록된 실행 결과입니다(이 노트를 쓸 때는 문법 검사만 했습니다). 단, 노트북과 교안 1-2강의 6-4 프롬프트에는 "참고 문서에서 찾을 수 없는 내용은 모른다고 답변하세요" 줄이 없습니다. 이 줄은 강의에서 강사가 추가하라고 한 내용이라(강의 녹취 01:36 부근 확인), 위 코드 그대로 실행한 결과는 아닙니다. 교안 1-1강 §3.2의 `rag_prompt`에도 비슷한 지시("문서에 나와 있지 않은 내용은 절대로 지어내지 말고 모른다고 답변하세요")가 있습니다.

---

## 7. 바로잡은 내용

- ❌ `np.linalg.norm()` = "유클리디언 정규화"(노트북 주석, 강의 설명 "놈이 노말라이제이션") → `norm`은 벡터의 **길이(L2 노름)** 를 구하는 함수입니다. 정규화(길이를 1로 맞추기)는 `v / np.linalg.norm(v)`처럼 노름으로 **나눈 결과**입니다 ([docs](https://numpy.org/doc/stable/reference/generated/numpy.linalg.norm.html))
- ❌ `chain.invoke(("user", "오늘 날짜는?"))` (`test.ipynb`) → 튜플 하나를 그대로 넘기면 "메시지 2개짜리 시퀀스"로 해석되어 `'user'`와 `'오늘 날짜는?'`가 **각각 별도의 사람 메시지**로 들어갑니다. 리스트로 감싸거나 문자열로 넘기세요 (로컬 실행 확인, langchain-core 1.8.0)

  ```python
  # 원래 코드: chain.invoke(("user", "오늘 날짜는?"))
  chain.invoke([("user", "오늘 날짜는?")])   # 또는 chain.invoke("오늘 날짜는?")
  ```

- ❌ 수업 메모의 "파인 튜닝 = LLM 파라미터 유지 + 새로운 파라미터(새로운 지식) 추가" → 이것은 파인튜닝 전체의 정의가 아니라 **LoRA 같은 경량 파인튜닝(PEFT)** 방식의 설명입니다. 교안의 정의처럼 파인튜닝은 기본적으로 모델의 **가중치 자체**를 추가 학습으로 바꿉니다. LoRA는 원래 가중치를 고정(frozen)하고 작은 행렬만 새로 학습해 더합니다. 또 파인튜닝은 주로 말투·형식을 익히는 데 쓰고, 새 지식을 넣는 데는 RAG가 적합합니다(3절) ([docs](https://huggingface.co/docs/peft/main/en/conceptual_guides/lora))
- ❌ 수업 메모의 "코사인 유사도 -1에 가까울수록 반대 의미에 가깝다" → -1은 기하학적으로 **정반대 방향**이라는 뜻일 뿐, 반의어라는 뜻이 아닙니다. 이 메모는 강의 설명("음수가 있으면 반대의 의미를 갖고 있기 때문에")에서 온 것으로 보입니다. 같은 강의에서 그보다 앞서(한국어 임베딩 이야기 중) 강사가 "여자와 남자는 반대일까요? 아니에요"라고 한 말과는 어긋나는 것처럼 들립니다(강의 녹취 확인. 공식 문서로는 확인하지 않음)
- ❌ 수업 중 "겹치는 부분이 적은 건 overlap이 부족해서" → 이 예시에서는 overlap 값과 상관이 없습니다. 줄 단위 조각이 길어 "다음 조각과 합쳐도 `chunk_size` 이내" 조건을 통과하지 못하기 때문이라, overlap을 89까지 올려도 겹침은 0입니다. 겹침을 보려면 `chunk_size`를 줄이거나 조각을 짧게 만들어야 합니다 (로컬 실행 확인, langchain-text-splitters 1.1.3)
- ❌ 교안 1-2강의 `init_chat_model(model_provider="openai", model="gpt-5-mini", temperature=0)` → langchain-openai는 `gpt-5`로 시작하는 모델(`gpt-5-chat` 제외, `reasoning_effort="none"`일 때 제외)에 1이 아닌 `temperature`를 주면 **경고 없이 지웁니다**. 그래서 교안의 `temperature=0`은 요청에 들어가지 않습니다. 노트북은 `gpt-6-luna`에 `temperature`를 넣지 않았습니다. 만약 넣는다면 `gpt-6-luna`는 이 규칙에 해당하지 않아 값이 API까지 전달되지만, 이 모델이 `temperature`를 받는지는 API를 호출하지 않아 확인하지 못했습니다 (로컬 실행 확인, langchain-openai 1.7.4)
- 💡 코사인·유클리드·내적 중 무엇을 쓸지 → OpenAI 임베딩은 **길이 1로 정규화**되어 있어(실제 반환값은 길이가 거의 1) 코사인 유사도 = 내적이고, 코사인 유사도와 유클리드 거리의 **순위 결과도 동일**합니다. 공식 권장은 코사인 유사도입니다 ([docs](https://developers.openai.com/api/docs/guides/embeddings))
- 💡 메모가 `Rewrite Query`와 `Reranking`을 '프롬프트 증강' 아래에 둔 것 → RAG 서베이 논문은 둘을 검색 앞뒤의 품질 개선 단계로 나눕니다. `Rewrite Query`(질의 재작성)는 검색 **전**(pre-retrieval), `Reranking`(재순위화)은 검색 **후**(post-retrieval)입니다. 분류 기준은 문헌마다 다를 수 있습니다 ([논문](https://arxiv.org/abs/2312.10997))

## 8. 복습 포인트

- 코사인은 **클수록**, 유클리드 거리는 **작을수록** 유사합니다. 노트북의 함수 이름 `euclidean_similarity`는 실제로는 **거리**를 반환하므로, 이 노트에서는 `euclidean_distance`로 바꿨습니다.
- 메모 점검: 코사인 -1과 파인튜닝 정의는 7절에서 바로잡았습니다. "Augumented"는 "Augmented"의 오타입니다(교안 표기 `Retrieval-Augmented Generation`). 메모가 '프롬프트 증강' 아래에 둔 `Rewrite Query`와 `Reranking`의 위치는 7절의 💡 항목을 참고하세요.
- overlap은 **조각(줄·단어·글자) 단위**로 생깁니다. 청크 끝에서부터 이어진 조각들 가운데, 길이 합이 `chunk_overlap` 이하이고 다음 조각과 합쳐도 `chunk_size` 안에 들어가는 만큼만 다음 청크에 다시 들어갑니다(짧은 조각이면 여러 개). 수업 예시는 끝 줄이 모두 40자를 넘어서 overlap이 20이든 40이든 겹침이 없었습니다.
- 검색 개수 `k`: 크게 하면 노이즈가 섞이고, 작게 하면 필요한 맥락이 빠질 수 있습니다.
- 패키지 이름: 교안은 `python-dotenv`를 설치하라고 하지만, 이 프로젝트의 `pyproject.toml`에는 `dotenv>=0.9.9`가 들어 있습니다. `dotenv`는 "Deprecated package"라고 표시된, `python-dotenv`를 대신 설치해 주는 껍데기 패키지라서 `from dotenv import load_dotenv`는 동작합니다. 새 프로젝트에서는 `python-dotenv`를 직접 추가하세요(로컬 실행 확인, dotenv 0.9.9 · python-dotenv 1.2.4).
- 쓰지 않는 import 주의(IDE 자동 import로 생긴 것으로 추정): `02.ipynb`의 `from openai import vector_stores`, `from openai import api_key`는 쓰지 않는 잘못된 import입니다. 특히 `vector_stores`는 바로 아래에서 같은 이름의 변수로 덮어써집니다. 이 노트의 코드에서는 지웠습니다.
- 확인 필요: "OpenAI 임베딩은 한국어 유사도 성능이 상대적으로 낮아, 영어로 번역 후 임베딩하거나 한국어 특화 임베딩(예: Upstage)을 쓰면 낫다", "실무 유사도 임계값은 0.35~0.45" — 강사 경험에 기반한 설명으로, 공식 문서로 확인하지 않았습니다.

## 9. 셀프 체크

1. LLM이 학습 이후의 최신 사건을 모르는 현상은? <details><summary>정답</summary>지식 컷오프 (Knowledge Cutoff)</details>
2. 파인튜닝 대비 RAG의 가장 큰 장점은? <details><summary>정답</summary>추가 학습 없이 자주 바뀌는 최신·비공개 문서를 바로 반영할 수 있다</details>
3. 문서를 수집·분할·임베딩해 미리 저장해 두는 단계의 이름은? <details><summary>정답</summary>인덱싱 단계 (질문이 들어오면 검색·생성하는 단계는 질의 단계)</details>
4. `chunk_overlap`을 두는 이유는? <details><summary>정답</summary>문장이 잘려 의미·문맥이 끊기는 것을 막기 위해</details>
5. 올바른 문서를 검색해 줬는데도 모델이 거짓을 말했다면 어느 단계 문제인가? <details><summary>정답</summary>⑤ 생성 단계 (프롬프트 지시 불이행 또는 환각)</details>
6. 코사인 유사도 0.8과 유클리드 거리 0.8 중 "유사하다"는 의미가 확실한 쪽은? <details><summary>정답</summary>코사인 0.8. 코사인은 -1~1로 범위가 고정돼 값만 보고 해석할 수 있다. 유클리드 거리는 벡터 크기에 따라 범위가 달라져 0.8만으로는 판단할 수 없다(길이 1 벡터라면 거리 0.8 ≈ 코사인 0.68)</details>

**더 물어볼 질문**

- 유사도 임계값으로 걸러서 검색하려면 `as_retriever(search_type="similarity_score_threshold", ...)`를 어떻게 쓰나? (주의: `InMemoryVectorStore`에서는 `NotImplementedError` → `similarity_search_with_score()`로 점수를 받아 직접 거르기)
- 키워드 검색 `BM25`는 임베딩 검색과 어떻게 합쳐(hybrid) 쓰나? `Rewrite Query`·`Reranking`은 LangChain 코드로 어떻게 붙이나?
- 기존 가중치는 고정하고 작은 파라미터만 추가하는 파인튜닝(LoRA 등)은 전체 파인튜닝과 무엇이 다른가?
