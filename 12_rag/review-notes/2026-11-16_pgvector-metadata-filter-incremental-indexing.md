# pgvector 벡터 저장소 · 메타데이터 필터 · 증분 인덱싱 (RAG 2-5 ~ 2-7)

검증 상태: PASS — 2-5~2-7 교안·노트북 3개·강의 자막 정리본을 대조했고, 핵심 API 동작은 설치된 라이브러리 소스로, 증분 갱신 결과는 로컬 실행(가짜 임베딩·인메모리 저장소)으로 확인했습니다; 실제 PostgreSQL·OpenAI 호출은 재실행하지 않았고 노트북 출력은 기록된 결과를 인용합니다.

- **독립 평가:** [평가 보고서](2026-11-16_pgvector-metadata-filter-incremental-indexing_eval.md) — 첫 판(`8db70565…`) PASS 3.9 → 지적 10건 반영·그림 4개 추가본(`3efe0d17…`) PASS 4.6. 이 판은 2차 지적 minor 5건(N1–N5)을 반영한 수정본이며, 다시 채점하지는 않았습니다.
- **주제:** Python · LangChain RAG · `langchain-postgres`(PGVector) · `langchain-core` indexing API · PostgreSQL + pgvector
- **자료 버전:** 교안에는 라이브러리 버전 표기 없음(알 수 없음)
- **학습 기준 버전(설치본 확인):** `langchain-postgres 0.0.19`, `langchain-core 1.8.0`, `langchain-classic 1.0.8` — 2026-11-16 `chapter02/.venv`에서 확인

---

## 0. 오늘의 큰 그림

2-4강까지는 문서를 청크로 나누고 임베딩하는 법을 배웠습니다. 오늘은 그 결과를 **어디에 두고, 어떻게 꺼내고, 어떻게 최신 상태로 유지하는지**를 배웁니다.

```text
문서 → (분할) → 임베딩 → PostgreSQL(pgvector)에 저장 → 질문 임베딩과 거리 계산 → 상위 K개 → LLM 답변
                                  ↑                                   ↑
                    2-7 증분 갱신(바뀐 것만 반영)           2-6 메타데이터 필터(조건으로 범위 제한)
```

| 강 | 핵심 질문 | 핵심 도구 |
|---|---|---|
| 2-5 | 벡터를 어디에 영구 보관하나? | Docker `pgvector/pgvector:pg17`, `PGVector`, `add_texts` |
| 2-6 | 비슷한 문서 중 "조건에 맞는 것"만 찾으려면? | `Document.metadata`, JSONB, `filter=` |
| 2-7 | 문서가 바뀔 때 전부 다시 넣지 않으려면? | `SQLRecordManager`, `index(cleanup="incremental")` |

강의 자막 정리본은 이 구간의 핵심을 제품 이름보다 **"문서 → 임베딩 → 저장 → 유사 문서 검색"이라는 공통 구조**로 정리합니다. OpenSearch, Chroma, Pinecone, FAISS도 같은 구조의 대안으로 언급되었습니다.

---

## 1. 강의 도입부 복습 개념 (자막 약 00:00~06:28)

강의는 앞 강 개념을 퀴즈로 점검하며 시작합니다. 오늘 실습을 이해하는 데 바로 쓰이는 것만 정리합니다.

| 개념 | 한 줄 정의 | 왜 필요한가 |
|---|---|---|
| 임베딩 | 텍스트를 의미를 담은 숫자 벡터로 바꾸는 것 | 질문과 문서의 "의미적 가까움"을 계산하려고 |
| 코사인 유사도 | 두 벡터의 **방향**이 얼마나 비슷한지(−1~1) | 길이보다 의미 방향을 비교하려고 |
| 청크 오버랩 | 이웃 청크끼리 일부 내용을 겹치게 자르는 설정 | 청크 경계에서 문맥이 끊기는 것을 줄이려고(중복이 목적이 아님) |
| Document | 본문(`page_content`) + 메타데이터(`metadata`)를 묶은 객체 | 내용과 출처·분류를 함께 관리하려고 |
| ANN | 정확도를 조금 양보하고 가까운 벡터를 빠르게 찾는 근사 검색 | 데이터가 많을 때 전수 비교가 느려서 |

> ANN은 강의에서 "미리 군집을 나눠 두는 방식"으로 설명되었는데, pgvector에는 군집 기반 IVFFlat 외에 그래프 기반 HNSW 인덱스도 있습니다(자막 정리본의 pgvector README 확인 결과). 공통 목적은 "전부 비교하지 않고 빨리 찾기"입니다.

---

## 2. PostgreSQL + pgvector 벡터 저장소 (2-5)

### 2.1 왜 PostgreSQL에 벡터를 넣나

pgvector는 PostgreSQL에 `vector` 자료형과 거리 연산자를 추가하는 확장입니다. 회원·결제 같은 일반 테이블과 임베딩을 **한 DB 안에서** 다룰 수 있다는 것이 교안이 강조하는 장점입니다(통합 관리, 트랜잭션 보장).

예를 들어 "2026년 도서관 규정" 행과 그 규정의 임베딩을 같은 DB에 두면, 별도 벡터 DB와 동기화할 필요 없이 SQL 조건과 벡터 거리 계산을 한 번에 쓸 수 있습니다.

### 2.2 실습 환경 — Docker 컨테이너와 확장 활성화

교안은 pgvector가 미리 들어 있는 공식 이미지를 한 줄로 띄웁니다. 아래는 DB 이름을 DBeaver·`.env`와 맞추고 비밀번호를 가린 형태입니다(교안 원문과 다름, 아래 ⚠️ 참고).

```bash
docker run -d --name postgres \
  -e POSTGRES_USER=postgres \
  -e POSTGRES_PASSWORD=<비밀번호> \
  -e POSTGRES_DB=postgres \
  -p 5432:5432 \
  pgvector/pgvector:pg17
```

```sql
CREATE EXTENSION IF NOT EXISTS vector;
SELECT * FROM pg_extension WHERE extname = 'vector';
```

- 실행 수준: Level 3(서술용) — Docker·DB를 이 노트 작성 중 실행하지 않았습니다.
- `.env`에는 `DATABASE_URL=postgresql+psycopg://<사용자>:<비밀번호>@localhost:5432/<DB이름>` 형식으로 적습니다. `+psycopg`는 SQLAlchemy가 psycopg3 드라이버를 쓰라는 뜻입니다.
- ⚠️ 교안 2-5의 Docker 명령, DBeaver 접속 정보, `.env` 예시는 **비밀번호와 DB 이름이 서로 다르게** 적혀 있습니다(Docker 쪽 DB 이름은 `postgress`, DBeaver·`.env`는 `postgres`). 세 곳의 사용자·비밀번호·DB 이름은 **컨테이너를 띄울 때 지정한 값과 같아야** 접속됩니다.

> 알아두면 좋은 암묵적 동작: `PGVector`는 기본값 `create_extension=True`라서 초기화할 때 `CREATE EXTENSION IF NOT EXISTS vector;`를 스스로 실행합니다(설치본 `langchain_postgres/vectorstores.py` 확인). DBeaver에서 직접 실행하는 단계는 "확장이 무엇인지 눈으로 확인하는" 학습 목적이라고 보면 됩니다. 단, DB 사용자에게 확장 생성 권한이 있어야 합니다.

### 2.3 LangChain이 만드는 두 테이블

| 테이블 | 담는 것 | 설치본 소스에서 확인한 주요 컬럼 |
|---|---|---|
| `langchain_pg_collection` | 컬렉션(논리적 묶음) 목록 | `name`, `uuid`, `cmetadata` |
| `langchain_pg_embedding` | 실제 청크 | `id`(기본키), `collection_id`, `embedding`, `document`, `cmetadata`(JSONB) |

`collection_name="library_rules"`는 테이블 이름이 아니라 **`langchain_pg_collection`의 한 행**입니다. 그래서 2-5(`library_rules`), 2-6(`university_rules`), 2-7(`integrated_university_rules`)의 데이터는 모두 같은 `langchain_pg_embedding` 테이블에 들어가고 `collection_id`로 구분됩니다.

### 2.4 실습 — `add_texts`로 저장(Upsert)

[02_05.ipynb](../chapter02/src/02_05.ipynb) 기준 코드입니다. 교안과 로직은 같지만 변수 이름(`embedding_model`)과 출력 문구가 다르고, 2.5절의 `similarity_search_with_score` 셀은 노트북에만 있습니다.

```python
vector_store = PGVector(
    embeddings=embedding_model,          # text-embedding-3-small
    connection=connection_url,           # .env의 DATABASE_URL
    collection_name="library_rules",
    use_jsonb=True,
)

saved_ids = vector_store.add_texts(
    texts=library_rule_chunks,           # 제1조~제3조 3개 청크
    ids=["rule_chunk_001", "rule_chunk_002", "rule_chunk_003"],
)
```

기록된 출력(노트북 저장 결과, 재실행 아님):

```text
저장 갯수: 3
청크 ID: ['rule_chunk_001', 'rule_chunk_002', 'rule_chunk_003']
```

- 실행 수준: Level 2/기록 출력 — OpenAI·PostgreSQL이 필요해 재실행하지 않았고, 노트북에 저장된 출력을 인용합니다.

**눈여겨볼 점**

1. `add_texts`는 내부에서 임베딩 모델을 호출하고, 결과를 DB에 넣습니다. 개발자가 임베딩을 직접 계산하지 않습니다.
2. **ID를 지정하는 것이 Upsert의 핵심입니다.** 설치본 소스에서 저장 SQL은 `INSERT ... ON CONFLICT (id) DO UPDATE`로, 같은 `id`가 있으면 `embedding`·`document`·`cmetadata`를 새 값으로 덮어씁니다. ID를 주지 않으면 매번 새 UUID가 만들어져 같은 셀을 두 번 실행할 때 **중복 행이 쌓입니다**.
3. 그래서 교안 Q3의 정답(중복 방지 + 최신 내용 갱신)은 설치본 동작과 일치합니다.

### 2.5 실습 — 검색과 점수

```python
search_results = vector_store.similarity_search(query=question, k=1)
search_results2 = vector_store.similarity_search_with_score(query=question, k=3)
```

질문: "특수 도서는 며칠 동안 대출할 수 있나요?" — 기록된 출력:

```text
score= 0.4439 / 제2조(대출 권수 및 기간) ... 특수 도서는 7일간 대출 가능 ...
score= 0.5774 / [2026학년도 ...] 제1조(대출자격) ...
score= 0.7499 / 제3조(연체 및 제재) ...
```

정답 청크(제2조)의 점수가 **가장 작습니다.** 이것이 다음 절의 핵심입니다.

---

## 3. 검색 점수 해석 — 유사도인가, 거리인가 (자막 약 21:33~26:59)

`PGVector`의 기본 거리 전략은 `DistanceStrategy.COSINE`이고, 이때 점수는 pgvector의 **코사인 거리**(`cosine_distance`)입니다(설치본 소스 확인). 즉 위 0.4439는 "유사도"가 아니라 "거리"이고, **작을수록 가깝습니다**.

$$
\text{코사인 거리} = 1 - \text{코사인 유사도}
$$

| 지표 | 범위 | 더 비슷한 쪽 |
|---|---|---|
| 코사인 유사도 | −1 ~ 1 | 클수록 (1에 가까움) |
| 코사인 거리 | 0 ~ 2 | 작을수록 (0에 가까움) |
| 유클리드(L2) 거리 | 0 이상 | 작을수록 |

로컬 계산(Level 1, numpy, 기준 벡터 `[1, 0]`):

| 비교 벡터 | 유사도 | 거리 |
|---|---|---|
| 같은 방향 `[2, 0]` | +1.0000 | 0.0000 |
| 45도 `[1, 1]` | +0.7071 | 0.2929 |
| 직각 `[0, 1]` | 0.0000 | 1.0000 |
| 반대 `[-1, 0]` | −1.0000 | 2.0000 |

`[2, 0]`은 `[1, 0]`보다 두 배 길지만 거리가 0입니다. 코사인 계열은 **길이가 아니라 방향**만 본다는 뜻입니다.

![기준 벡터와 같은 방향이면 길이와 상관없이 거리 0, 직각이면 1, 반대면 2가 된다](assets/2026-11-16_pgvector-metadata-filter-incremental-indexing/2026-11-16_cosine-angles.png)
*그림 1. 위 표의 예시 벡터를 그대로 그린 것(예시 입력, 스크립트로 계산).*

**"관련도 점수"가 필요하면** `similarity_search_with_relevance_scores`를 씁니다. 코사인 전략에서 LangChain은 `1 − 거리`로 바꿔 줍니다(`langchain_core` 소스 `_cosine_relevance_score_fn` 확인). 위 기록값에 적용하면 0.5561 / 0.4226 / 0.2501이 되어 이번엔 **클수록 좋은** 점수가 됩니다(재계산, 실제 호출 결과 아님).

![같은 검색 결과에서 정답 제2조는 거리로는 가장 짧고 관련도로는 가장 높다](assets/2026-11-16_pgvector-metadata-filter-incremental-indexing/2026-11-16_score-direction.png)
*그림 2. 왼쪽은 02_05 노트북에 기록된 거리, 오른쪽은 1 − 거리로 재계산한 관련도.*

> 자막 정리본에 따르면 강의 중 "코사인 거리는 0~1", "점수는 낮을수록 좋다"는 표현이 있었습니다(발화 자체의 오류인지 음성 인식 오류인지는 구분할 수 없음). 앞의 것은 일반 정의상 0~2로 바로잡고, 뒤의 것은 **거리 점수에 한해** 맞는 말로 이해하세요. 강의의 0.35 같은 경계값도 설명용이며, 실제 임계값은 모델·문서·질문으로 확인해야 합니다.

---

## 4. 메타데이터 스키마와 필터 검색 (2-6)

### 4.1 왜 메타데이터가 필요한가

벡터 검색은 **의미가 비슷한지**만 봅니다. "학부생은 최대 5권까지 14일" 과 "학부생은 최대 7권까지 21일"은 의미상 거의 같은 문장이라, 질문이 "최신 대출 규정"이어도 2026년 문서가 먼저 나올 수 있습니다. 연도·분류 같은 **조건**은 메타데이터로 걸러야 합니다.

자막 정리본 기준 강사가 꼽은 메타데이터의 두 용도:

1. **출처 표시** — 답변에 어떤 문서·페이지를 근거로 썼는지 보여 주기
2. **검색 범위 제한** — 연도·분류로 조건에 안 맞는 비슷한 문서를 미리 빼기

### 4.2 스키마 설계 (교안 표 기반, 예시 값·2-7 연결은 노트 보충)

| 필드 | 타입 | 예 | 검색 활용 |
|---|---|---|---|
| `source` | 문자열 | `library_guide_2027.pdf` | 출처 범위 한정, 2-7에서 incremental cleanup의 정리 범위 키 |
| `category` | 문자열 | `library`, `scholarship` | 업무 분야 필터 |
| `year` | 정수 | `2027` | 최신 규정 필터 |
| `author` | 문자열 | 작성 부서 | 부서별 분류 |

설계 요령은 "검색 시나리오에서 거꾸로" 정하는 것입니다. "2027년 도서관 규정만"이라는 질문이 예상되면 `year`, `category`가 필수 필드가 됩니다. 같은 필드는 모든 문서에서 **같은 이름과 타입**이어야 필터가 일관되게 동작합니다(예: 어떤 문서는 `year: 2027`, 다른 문서는 `year: "2027"`이면 조건 비교가 엇갈릴 수 있으므로 통일).

### 4.3 실습 — Document 저장과 필터 검색

[02_06.ipynb](../chapter02/src/02_06.ipynb):

```python
from langchain_core.documents import Document

documents_to_insert = [
    Document(page_content="[도서관 규정] 학부생은 최대 5권까지 14일간 도서 대출이 가능합니다.",
             metadata={"source": "library_guide_2026.pdf", "category": "library", "year": 2026}),
    Document(page_content="[개정 도서관 규정] 학부생은 최대 7권까지 21일간 도서 대출이 가능합니다.",
             metadata={"source": "library_guide_2027.pdf", "category": "library", "year": 2027}),
    Document(page_content="[장학금 규정] 직전 학기 평점 3.5 이상인 학생은 성적 우수 장학금 대상자입니다.",
             metadata={"source": "scholarship_2027.pdf", "category": "scholarship", "year": 2027}),
]
vector_store.add_documents(documents=documents_to_insert,
                           ids=["doc_lib_2026", "doc_lib_2027", "doc_sch_2027"])

search_results = vector_store.similarity_search(
    query="최대 대출 일수를 알려주세요",
    k=1,
    filter={"year": 2027, "category": "library"},
)
```

기록된 출력:

```text
검색 본문: [개정 도서관 규정] 학부생은 최대 7권까지 21일간 도서 대출이 가능합니다.
메타데이터: {'year': 2027, 'source': 'library_guide_2027.pdf', 'category': 'library'}
```

**눈여겨볼 점**

1. 메타데이터는 `langchain_pg_embedding.cmetadata` **JSONB 컬럼**에 저장되고, 설치본은 이 컬럼에 GIN 인덱스(`jsonb_path_ops`)를 만듭니다. GIN은 JSON 안의 값(경로)들을 색인해 "이 값을 가진 행 목록"을 바로 찾게 하는 역인덱스이고, `jsonb_path_ops`는 경로·값 조합만 색인하는 가벼운 방식입니다(PostgreSQL 일반 개념이며 공식 문서로 재확인하지 않음). 설치본의 필터는 `jsonb_path_match()` 함수 호출로 만들어지는데(평가 단계의 오프라인 SQL 컴파일로 확인), 이 형태에서 GIN 인덱스가 실제로 쓰이는지는 확인하지 않았습니다. 교안 Q3(JSONB) 정답과 일치합니다.
2. 필터 딕셔너리에 키를 여러 개 넣으면 **모두 만족(AND)** 하는 문서만 남습니다. `{"year": 2027}`처럼 값만 쓰면 `$eq`(같음)로 해석됩니다(설치본 소스 확인).
3. 설치본이 지원하는 연산자: `$eq $ne $lt $lte $gt $gte $in $nin $between $exists $like $ilike $and $or $not`. 예를 들어 `{"year": {"$gte": 2027}}`은 "2027년 이후"입니다(소스 확인, 실행하지 않음).
4. 이 실습 설정(벡터 인덱스 없음)에서는 필터 조건이 거리 정렬과 **같은 SQL의 WHERE 절**로 들어가, 조건에 맞는 행만 거리순으로 고릅니다(설치본 소스 확인). HNSW/IVFFlat 같은 ANN 인덱스를 둘 때의 동작은 확인하지 않았습니다. 필터에 맞는 문서가 없으면 결과가 빈 리스트일 수 있으므로 `search_results[0]` 접근 전에 확인하는 습관이 좋습니다.

> 버전 맥락: 교안은 `use_jsonb=True`를 "선택 옵션"처럼 설명하지만, 설치본 0.0.19에서는 기본값이 `True`이고 `False`를 주면 `NotImplementedError`가 납니다. 사실상 JSONB만 지원됩니다.

### 4.4 Top-K · 임계값 · 메타데이터 필터 구분 (자막 약 26:59~31:33)

세 설정은 모두 결과를 조정하지만 답하는 질문이 다릅니다.

| 설정 | 답하는 질문 | 예 |
|---|---|---|
| Top-K (`k`) | 몇 개까지 가져올까? | `k=3` |
| 점수 임계값 | 얼마나 가까워야 포함할까? | 거리 ≤ 0.5 (거리면 **작은 쪽**을 통과) |
| 메타데이터 필터 | 어떤 조건의 문서 중에서 찾을까? | `year=2027, category=library` |

Top-K만 쓰면 관련 없는 문서도 "상위 K개"라는 이유로 들어옵니다. 2-5 예에서 `k=3`이면 거리 0.7499인 제3조(연체)도 컨텍스트에 들어갑니다.

---

## 5. 검색 결과로 답변 만들기 — 근거 충실성 (교안 4.2 · 자막 약 13:19~18:59, 31:33~33:11)

교안 2-5~2-7은 모두 같은 형태의 체인을 씁니다. 아래 프롬프트는 세 교안의 문구를 합쳐 줄인 요약형입니다(교안마다 "[참고 청크]"/"[참고 문서]", 강조 표현이 조금씩 다름).

```python
qa_prompt = ChatPromptTemplate.from_messages([
    ("system", "제공된 [참고 문서]의 내용에만 근거하여 답변하세요.\n"
               "내용에 없는 사실은 지어내지 마세요.\n\n[참고 문서]:\n{context}"),
    ("user", "{question}"),
])
rag_chain = qa_prompt | model | StrOutputParser()
rag_chain.invoke({"context": retrieved_context, "question": question})
```

- `|`는 앞 단계의 출력을 다음 단계의 입력으로 넘기는 LangChain Runnable 연결입니다: 프롬프트 → 모델 → 문자열 파서.
- 실행 수준: Level 3 — 이 체인은 **교안에만 있고 여러분의 노트북(02_05~02_07)에는 아직 실행 기록이 없습니다.** 교안의 답변 출력(예: "학술 연구용 특수 도서는 7일간 …")은 교안이 보고한 결과입니다.

자막 정리본이 꼽은 학습 포인트: **"문서를 잘 찾았는가"와 "모델이 그 문서에 충실하게 답했는가"는 별개의 문제**입니다. 올바른 문서를 줘도 모델이 학습 지식으로 답할 수 있으므로 프롬프트에 ① 문서 근거로만 답하기 ② 근거가 없으면 모른다고 하기 ③ 출처 밝히기 규칙을 둡니다. 출처 밝히기는 4절의 `metadata["source"]`를 컨텍스트에 함께 넣어야 가능합니다.

---

## 6. 인덱싱 파이프라인과 증분 갱신 (2-7)

### 6.1 문제 상황

규정 문서가 매 학기 조금씩 바뀝니다. 매번 전체를 지우고 다시 임베딩하면 ① 임베딩 API 비용이 계속 나가고 ② DB 쓰기가 몰립니다. 그렇다고 ID 없이(또는 버전마다 다른 ID로) 다시 `add_documents`를 하면 **옛 규정과 새 규정이 같이 남아** 검색에 옛 내용이 섞입니다.

증분 갱신은 "이미 처리한 것은 건너뛰고, 바뀐 것만 반영하고, 낡은 것은 지운다"는 방식입니다.

### 6.2 RecordManager — 작업 장부

`SQLRecordManager`는 **어떤 문서(해시)를 어떤 source로 언제 넣었는지** 기록하는 장부입니다. 설치본에서는 `upsertion_record` 테이블에 `key`(문서 해시), `namespace`, `group_id`(= source 값), 갱신 시각을 저장합니다.

```python
from langchain_classic.indexes import SQLRecordManager, index

record_manager = SQLRecordManager(namespace="integrated_university_rules", db_url=connection_url)
record_manager.create_schema()   # 장부 테이블 생성
```

- `namespace`는 장부 안에서 "어느 저장소의 기록인지" 구분하는 이름표입니다. 교안은 `"pgvector/integrated_university_rules"`, 노트북은 `"integrated_university_rules"`를 썼는데 **둘 다 유효**합니다. 다만 한 저장소에는 **항상 같은 namespace**를 써야 합니다. 중간에 바꾸면 장부가 비어 있는 것으로 보여 전부 새로 추가됩니다.
- `index`는 `langchain_classic.indexes`에서 import했지만 실제 구현은 `langchain_core.indexing.api.index`입니다(설치본 확인).

**문서 해시는 본문 + 메타데이터로 계산됩니다.** 설치본 `_get_document_with_hash`는 `page_content` 해시와 정렬된 `metadata` JSON의 해시를 합쳐 다시 해시합니다. 즉 **본문이 같아도 `year`만 바뀌면 다른 문서로 취급**됩니다(아래 실험 C).

노트북 실행 시 나온 경고:

```text
UserWarning: Using SHA-1 for document hashing. SHA-1 is *not* collision-resistant ...
```

기본 해시가 SHA-1이라는 안내입니다. 학습용 규정 문서라면 실습에 지장은 없지만, 외부 입력을 다루는 서비스라면 `index(..., key_encoder="sha256")`처럼 더 강한 해시를 지정합니다. **해시 방식을 바꾸면 기존 장부와 키가 달라지므로 인덱스를 새로 만들어야 합니다**(설치본 docstring).

### 6.3 `index()`가 하는 일과 cleanup 모드

`index()`는 문서마다 해시를 만들어 장부와 비교합니다.

| 상황 | 결과 카운트 |
|---|---|
| 장부에 같은 해시가 있음 | `num_skipped` (임베딩 호출 없음) |
| 장부에 없는 해시 | 벡터 저장소에 추가 → `num_added` |
| cleanup 대상인 옛 기록 | 벡터 저장소·장부에서 삭제 → `num_deleted` |
| 같은 해시인데 `force_update=True` | 다시 씀 → `num_updated` |

| cleanup | 무엇을 지우나 | 주의 |
|---|---|---|
| `None` | 지우지 않음 | 내용이 바뀌면 옛 버전이 **남음** |
| `"incremental"` | 이번 실행에 **등장한 source**의 옛 버전만 | `source_id_key` 필수 |
| `"full"` | 이번 실행에 **전달되지 않은 모든** 문서 | 로더가 전체 데이터를 넘겨야 함. 일부만 넘기면 나머지가 삭제됨 |
| `"scoped_full"` | full과 비슷하지만 이번에 등장한 source 범위 안에서만 | `source_id_key` 필수. 설치본에 있는 모드, 교안에는 없음 |

![index()는 해시가 장부에 있으면 건너뛰고 없으면 추가하며, 옛 버전 삭제는 cleanup이 맡는다(incremental은 배치마다, full은 모든 배치가 끝난 뒤)](assets/2026-11-16_pgvector-metadata-filter-incremental-indexing/2026-11-16_index-flow.png)
*그림 3. 설치본 `langchain_core/indexing/api.py`의 판단 순서를 그린 개념도(실행 결과가 아님).*

### 6.4 로컬 실험으로 확인한 동작 (Level 1)

**조건:** `langchain-core 1.8.0`의 `index()`를 그대로 쓰되, PostgreSQL·OpenAI 대신 `InMemoryRecordManager`·`InMemoryVectorStore`·`DeterministicFakeEmbedding`으로 바꿔 실행했습니다. 장부·저장소·임베딩을 대체했을 뿐 add/skip/delete 판단 로직은 같은 함수입니다. 1차 인덱싱은 모든 경우 `{'num_added': 2, 'num_updated': 0, 'num_skipped': 0, 'num_deleted': 0}`로 노트북 기록과 같았습니다.

| 경우 | 2차에 넘긴 문서 | added | updated | skipped | deleted | 저장소 문서 수 |
|---|---|---|---|---|---|---|
| A 노트북 재현 (`[개정 …]` 접두어만 변경) | 도서관(변경) + 장학(동일) | 1 | 0 | 1 | 1 | 2 |
| B 교안 재현 (7권·21일·2027로 변경) | 도서관(변경) + 장학(동일) | 1 | 0 | 1 | 1 | 2 |
| C 메타데이터만 변경 (`year` 2026→2027) | 도서관(본문 동일) + 장학 | 1 | 0 | 1 | 1 | 2 |
| D 완전히 같은 재실행 | 둘 다 동일 | 0 | 0 | 2 | 0 | 2 |
| E `cleanup=None` | 도서관(변경) + 장학 | 1 | 0 | 1 | 0 | **3** |
| F incremental, 도서관만 전달 | 도서관(변경) | 1 | 0 | 0 | 1 | 2 |
| G full, 도서관만 전달 | 도서관(변경) | 1 | 0 | 0 | **2** | **1** |
| H `force_update=True`, 동일 재실행 | 둘 다 동일 | 0 | **2** | 0 | 0 | 2 |

![도서관 문서만 다시 넘겼을 때 incremental은 장학금 규정을 남기고 full은 지운다](assets/2026-11-16_pgvector-metadata-filter-incremental-indexing/2026-11-16_cleanup-modes.png)
*그림 4. 실험 F·G를 같은 조건으로 다시 실행해 저장소 상태를 그린 것(Level 1 데이터: `2026-11-16_cleanup-modes.json`).*

**여기서 배울 것**

1. **A·B가 노트북·교안의 2차 결과 `{'num_added': 1, 'num_updated': 0, 'num_skipped': 1, 'num_deleted': 1}`와 같습니다.** 문서를 "수정"해도 `num_updated`가 아니라 **새 해시 추가 1 + 옛 해시 삭제 1**로 처리됩니다.
2. **C:** 본문이 같아도 메타데이터가 바뀌면 재임베딩됩니다. 해시에 메타데이터가 포함되기 때문입니다.
3. **E vs A:** cleanup이 없으면 옛 도서관 규정이 남아 저장소에 3개가 됩니다. 검색에 옛 규정이 섞이는 바로 그 문제입니다.
4. **F vs G:** 도서관 문서만 다시 넘겼을 때, incremental은 장학 문서를 건드리지 않지만 full은 "이번에 안 넘어온 것"이라며 장학 문서까지 지웁니다. full은 **항상 전체 문서 집합을 넘길 때만** 안전합니다.
5. **H:** `num_updated`는 "같은 해시를 강제로 다시 쓴 개수"입니다.

### 6.5 갱신 후 검색 (교안 4.1)

교안은 2차 인덱싱 뒤 "학부생 도서 대출 권수와 기간"을 검색해 2027년 개정 규정이 나오는 것을 확인합니다. 다만 `k=1`이라 결과가 1건뿐이므로 이 출력만으로 옛 버전 삭제를 입증하지는 못합니다. 삭제의 근거는 2차 결과의 `num_deleted: 1`과 6.4 실험 B입니다. 실행 수준: Level 3 — 노트북에는 이 검색이 아직 없고, 교안이 보고한 출력입니다. 노트북은 2차 데이터가 "5권·14일"이므로 같은 검색을 하면 `[개정 도서관 규정] … 5권까지 14일간`이 나올 것으로 예상됩니다(예상, 미실행).

### 6.6 임베딩 캐시와의 차이 (자막 약 06:28~13:19, 18:59~21:33)

| | 임베딩 캐시 | 증분 갱신 |
|---|---|---|
| 기억하는 것 | 텍스트 → 임베딩 결과 | 어떤 문서(해시)를 어떤 source로 넣었는지 |
| 줄이는 것 | 같은 텍스트의 **임베딩 계산** | 같은 문서의 **저장·재처리**, 낡은 문서 잔존 |
| 오늘 실습 | 강의에서 개념만 언급 | `SQLRecordManager` + `index()` |

---

## 7. 강의 후반 미리보기 (자막 약 33:11~01:01:17)

오늘 실습 노트북에는 없지만 같은 강의에서 다음 단원 개념으로 소개된 내용입니다. 자세한 설명과 외부 확인 출처는 [자막 정리본](../chapter02/docs/2026-11-16/2026-11-16-rag-study-notes.txt) 8~12절에 있습니다.

| 개념 | 핵심 | 오늘 내용과의 연결 |
|---|---|---|
| 키워드 검색 · TF-IDF · BM25 | 단어 일치·빈도 기반. BM25는 빈도가 늘어도 점수 증가가 완만해지고(포화) 문서 길이를 고려 | 상품 코드처럼 **정확한 문자열**이 중요한 질문은 벡터 검색만으로 부족 |
| 하이브리드 검색 · RRF | 키워드+벡터 결과를 합침. RRF는 점수 대신 순위로 `1 ÷ (상수 + 순위)`를 더함 | BM25 점수와 코사인 거리는 범위·방향이 달라 **그대로 더하기 어려움** (3절) |
| 재정렬 (Reranking) | 후보를 넉넉히 가져와 LLM·Cross-Encoder로 다시 평가 | Top-K 상위가 곧 "가장 유용함"은 아님 (4.4절) |
| Query Rewriting · HyDE | 검색에 넣을 질문을 고치거나, 가상 답변 문서를 만들어 그 임베딩으로 검색 | HyDE의 가상 문서는 **검색용**이지 답변 근거가 아님 (5절의 근거 충실성) |
| 청크 크기 · 맥락 압축 | 작으면 근거가 잘리고, 크면 잡음이 섞임 → 필요한 부분만 추려 전달 | 설정은 감으로 정하지 말고 평가하며 조정 |

> 강의 중 "영어로 바꾸면 검색이 더 좋다", "청크가 크면 정밀도가 높다"는 발언은 비교 근거가 제시되지 않아 일반 규칙으로 받아들이지 않습니다.

---

## 8. 바로잡기와 자료 간 차이

| # | 대상 | 내용 | 분류 · 근거 |
|---|---|---|---|
| 1 | 교안 2-7 §3.1 | "수정된 청크는 업데이트(update)" → 실제로는 **새 해시 추가 + 옛 해시 삭제**이며 `num_updated`는 `force_update=True`일 때만 증가. 같은 교안 §3.3의 "삭제(1) 후 추가(1)"는 카운트는 맞지만, 실제 순서는 새 해시 **추가 → 옛 해시 삭제** | 오류 · 설치본 `langchain_core/indexing/api.py`, 6.4 실험 A·H |
| 1-1 | 교안 2-7 §3.2 주석 | `source_id_key="source"  # 중복 여부를 판별하는 기준 메타데이터 키` → 중복(건너뛰기)은 **본문+메타데이터 해시**로 판별하고, `source_id_key`는 incremental cleanup이 **어느 문서 묶음의 옛 버전을 지울지** 정하는 범위 키 | 오류 · 설치본 `api.py`, 6.4 실험 C·F |
| 2 | 노트북 02_07 주석 | `incremental: 중복된 record 존재하면 삭제하고 새로 추가` → 같은 해시는 **건너뛰고**, 이번에 등장한 source의 **옛 버전**을 지움 | 오류 · 6.4 실험 A·D |
| 3 | 노트북 02_07 주석 | `full: 전체를 삭제하고 다시 추가` → 변경 없는 문서는 건너뛰고, **이번 실행에 전달되지 않은 문서**를 지움 | 오류 · 설치본 docstring, 6.4 실험 G |
| 4 | 노트북 02_07 주석 | `none: 중분 관리 X` → 정확히는 "삭제(cleanup)를 하지 않음". 같은 해시 건너뛰기는 여전히 동작 (`중분`은 `증분` 오타) | 보완 · 6.4 실험 E |
| 5 | 교안 2-5 §1.2~1.4 | Docker·DBeaver·`.env`의 비밀번호·DB 이름 불일치 | 교안 오타 · 세 값을 컨테이너 설정과 맞춰야 함 |
| 6 | 교안 2-6 §1.1 | `uv init chapter02-6` 후 `cd chapter02-4` | 교안 오타 → `cd chapter02-6` |
| 7 | 교안 2-6 §4.1 | `user_question` 변수가 정의되지 않음 | 교안 누락 · 노트북은 질문 문자열을 직접 넣음 |
| 8 | 노트북 02_06 | `from re import search`는 쓰이지 않는 import | 정리 권장 · 결과에는 영향 없음 |
| 9 | 교안 2-6 `use_jsonb` | 선택 옵션처럼 설명되나 설치본 0.0.19에서는 `False` 불가 | 버전 맥락 · 설치본 소스 |
| 10 | 교안 2-7 vs 노트북 | 2차 문서: 교안은 7권·21일·2027, 노트북은 접두어만 바꾼 5권·14일·2026. namespace도 다름 | 차이 · 6.4 실험 A·B에서 **카운트는 동일**함을 확인 |
| 11 | 교안 2-5 | 개념 체크 하위 번호가 `5.1` 다음 `3.2`, `3.3` | 교안 번호 오류(내용 영향 없음) |

---

## 9. 복습 포인트와 미확인 항목

**꼭 기억할 것**

- PGVector의 기본 점수는 **코사인 거리**: 작을수록 가깝다. 관련도가 필요하면 `1 − 거리`.
- ID를 주고 저장하면 **Upsert**(같은 ID는 덮어씀), 안 주면 중복이 쌓인다.
- 메타데이터 필터는 **조건에 맞는 문서 안에서만 거리순으로 고르게 하는 것**이고(이 실습 설정 기준), 여러 키는 AND.
- 증분 갱신의 판단 기준은 **본문+메타데이터 해시**, 정리 범위는 **source**.
- `full` cleanup은 전체 데이터를 넘길 때만 안전하다.

**확인하지 못한 것**

- 실제 PostgreSQL 컨테이너, DBeaver 화면, OpenAI 임베딩·채팅 호출은 이 노트 작성 중 실행하지 않았습니다. 노트북 출력은 저장된 기록입니다.
- `SQLRecordManager` 자체는 실행하지 않고 소스만 읽었습니다(6.4는 같은 `index()`를 인메모리 장부로 실행).
- 교안의 LLM 답변 출력과 2-7 §4.1 검색 결과는 교안 보고값입니다.
- 공식 문서 웹페이지는 이번에 다시 조회하지 않았고, 설치본 소스를 1차 근거로 사용했습니다. pgvector README·BM25·RRF·HyDE 근거는 자막 정리본이 2026-11-16에 확인한 출처를 재사용합니다.

---

## 10. 셀프 체크

**Q1.** `similarity_search_with_score`가 `[0.44, 0.58, 0.75]`를 돌려줬다. 어느 문서가 가장 관련 있고, 관련도 점수로 바꾸면 각각 얼마인가?

<details><summary>정답</summary>

PGVector 기본 전략은 코사인 거리이므로 0.44가 가장 가깝습니다. 관련도(= 1 − 거리)는 0.56, 0.42, 0.25이고, 이 값은 클수록 좋습니다. 점수를 보기 전에 "유사도인지 거리인지"부터 확인해야 합니다.

</details>

**Q2.** 02_05 노트북의 `add_texts` 셀을 `ids` 없이 두 번 실행하면 어떻게 되는가? `ids`를 줬을 때와 비교하라.

<details><summary>정답</summary>

ID가 없으면 매번 새 UUID가 만들어져, 빈 컬렉션 기준으로 같은 청크가 6행으로 중복 저장됩니다(이미 행이 있으면 그 위에 6행이 더해짐). ID를 주면 `ON CONFLICT (id) DO UPDATE`로 같은 행을 덮어써서 3개가 유지됩니다(Upsert).

</details>

**Q3.** `filter={"year": 2027, "category": "library"}`는 어떤 문서를 남기는가? "2027년 이후 모든 분야"를 찾으려면 어떻게 쓰는가?

<details><summary>정답</summary>

두 조건을 모두 만족(AND)하는 2027년 도서관 문서만 남습니다. "2027년 이후"는 `{"year": {"$gte": 2027}}`처럼 비교 연산자를 씁니다.

</details>

**Q4.** 2차 인덱싱 결과가 `{'num_added': 1, 'num_updated': 0, 'num_skipped': 1, 'num_deleted': 1}`이다. 도서관 규정을 고쳤는데 왜 `num_updated`가 0인가?

<details><summary>정답</summary>

문서 ID가 본문+메타데이터의 해시이기 때문입니다. 내용이 바뀌면 해시가 바뀌어 "새 문서 추가"가 되고, 같은 source의 옛 해시는 incremental cleanup으로 삭제됩니다. `num_updated`는 같은 해시를 `force_update=True`로 다시 쓸 때만 올라갑니다.

</details>

**Q5.** 장학 규정은 그대로 두고 도서관 규정 파일만 다시 읽어 `index(..., cleanup="full")`을 실행했다. 무슨 일이 생기는가?

<details><summary>정답</summary>

full은 이번 실행에 전달되지 않은 문서를 모두 지우므로 장학 규정까지 삭제됩니다(실험 G: 저장소 문서 1개). 일부 source만 갱신할 때는 incremental을 써야 합니다.

</details>

**Q6.** 올바른 문서를 검색해 넣었는데도 답변에 문서에 없는 내용이 섞였다. 검색 설정 외에 무엇을 점검해야 하는가?

<details><summary>정답</summary>

답변의 근거 충실성 문제입니다. 프롬프트에 "제공 문서에만 근거, 없으면 모른다고 답하기, 출처 명시" 규칙이 있는지, 컨텍스트에 출처 메타데이터를 넣었는지 확인합니다. 검색 성공과 근거 충실성은 따로 평가해야 합니다.

</details>

---

**더 생각해 볼 질문**

1. 하나의 PDF를 15개 청크로 나눠 `source`를 같게 두고 incremental로 인덱싱할 때, `batch_size`가 작으면 왜 중복 작업이 생길까? (설치본 docstring에 설명 있음)
2. `year` 필터 대신 "가장 최근 연도 문서만"을 자동으로 고르려면 어떤 정보를 어디에 저장해야 할까?
3. 임베딩 캐시와 RecordManager를 함께 쓰면 각각 어떤 비용을 줄이는가?

---

## 근거 기록

| 자료 | 위치 | 날짜·버전 | 지원하는 내용 | 한계 |
|---|---|---|---|---|
| 교안 2-5 | [rag-02-05.md](../chapter02/docs/2026-11-16/rag-02-05.md) | 2026-11-16 수업, 라이브러리 버전 미표기 | 2절 환경·저장·검색, 5절 체인 | 이미지(`image.png`) 2개 미포함 |
| 교안 2-6 | [rag-02-06.md](../chapter02/docs/2026-11-16/rag-02-06.md) | 동일 | 4절 스키마·필터 | — |
| 교안 2-7 | [rag-02-07.md](../chapter02/docs/2026-11-16/rag-02-07.md) | 동일 | 6절 증분 갱신 | — |
| 실습 노트북 | [02_05.ipynb](../chapter02/src/02_05.ipynb), [02_06.ipynb](../chapter02/src/02_06.ipynb), [02_07.ipynb](../chapter02/src/02_07.ipynb) | 저장된 출력 | 기록 출력·점수·인덱싱 결과 | 재실행하지 않음, LLM 체인 셀 없음 |
| 강의 자막 정리본 | [2026-11-16-rag-study-notes.txt](../chapter02/docs/2026-11-16/2026-11-16-rag-study-notes.txt) | 자막 00:00:02~01:02:01 | 1·3·4.4·5·6.6·7절의 강의 진술과 보정 사항, 외부 출처 4건 | 자막은 진술일 뿐 정확성 근거 아님 |
| 설치본 소스 | `chapter02/.venv` 의 `langchain_postgres/vectorstores.py` | `langchain-postgres 0.0.19`, 2026-11-16 확인 | 기본 코사인 거리, 테이블·JSONB·GIN, Upsert SQL, 필터 연산자·AND, `create_extension`, `use_jsonb=False` 불가 | 설치본 기준, 최신 릴리스와 다를 수 있음 |
| 설치본 소스 | `langchain_core/indexing/api.py`, `langchain_core/vectorstores/base.py`, `langchain_classic/indexes/` | `langchain-core 1.8.0`, `langchain-classic 1.0.8` | 해시 계산(본문+메타데이터), cleanup 모드, 카운트 의미, `1 − 거리` 변환, `upsertion_record` | 동일 |
| 로컬 실행 | 스크래치 스크립트(인메모리 장부·저장소, 가짜 임베딩) | 2026-11-16, Python 3.13, `langchain-core 1.8.0` | 6.4 표 A~H | PostgreSQL·`SQLRecordManager` 대체 실행 |
| 로컬 실행 | numpy 계산 | 2026-11-16 | 3절 거리·유사도 표, 관련도 재계산 | 2차원 예시 벡터 |
| 그림 1~4 | [generate_figures.py](assets/2026-11-16_pgvector-metadata-filter-incremental-indexing/generate_figures.py) | 2026-11-16, `data`는 chapter02 `.venv`(langchain-core 1.8.0), `plot`은 임시 환경 matplotlib | 그림 1·2는 예시 벡터와 기록값·재계산값, 그림 3은 소스 기반 개념도, 그림 4는 Level 1 실행 데이터 | 렌더링 후 4장 모두 직접 열어 확인 |
