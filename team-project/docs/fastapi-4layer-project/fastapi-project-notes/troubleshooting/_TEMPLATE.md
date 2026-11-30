# [NN] 제목 — 증상을 한 줄로

> 발생: Day NN · 계층: presentation / application / domain / infrastructure / 환경
> 소요 시간: 약 N분 · PPT 후보: ⭐ / -

> 💡 **막힌 순간에는 "증상" 칸만 채워도 됩니다.** 에러 원문은 시간이 지나면 다시 재현하기 어렵기 때문에 그때 바로 복사해두는 것이 핵심입니다. 나머지는 해결 후 채웁니다.

## 1. 증상 (에러 원문 그대로)
```
(터미널 / 응답 JSON 복사)
```

## 2. 재현 방법
```bash
```

## 3. 가설과 시도
| # | 가설 | 시도한 것 | 결과 |
|---|---|---|---|
| 1 | | | ❌ / ✅ |

## 4. 근본 원인

## 5. 해결

## 6. 배운 점 (다음에 같은 실수를 막는 규칙 1줄)

---
---

# 📝 작성 예시 (가상의 사례)

# [01] uvicorn 실행 시 `ModuleNotFoundError: No module named 'registration'`

> 발생: Day 03 · 계층: 환경 · 소요 시간: 약 25분 · PPT 후보: ⭐

## 1. 증상
```
File "/.../src/main.py", line 4, in <module>
    from registration.presentation.router import router as course_router
ModuleNotFoundError: No module named 'registration'
```

## 2. 재현 방법
```bash
# 프로젝트 루트에서
uv run uvicorn src.main:app --reload
```

## 3. 가설과 시도
| # | 가설 | 시도한 것 | 결과 |
|---|---|---|---|
| 1 | `__init__.py` 누락 | 모든 계층 폴더에 빈 `__init__.py` 추가 | ❌ 같은 에러 |
| 2 | import 경로를 `src.registration...` 으로 써야 함 | main.py import 수정 | ⚠️ 동작은 하지만 교안 실행 명령어와 불일치 |
| 3 | 모듈 탐색 경로(sys.path)에 `src/` 가 없음 | `--app-dir src` 옵션으로 실행 | ✅ |

## 4. 근본 원인
uvicorn은 **실행한 위치(프로젝트 루트)**를 모듈 탐색 경로로 사용합니다. `src.main:app` 으로 실행하면 `src` 는 찾지만, main.py 안의 `from registration...` 은 루트 바로 아래에서 `registration` 을 찾으므로 실패합니다.

## 5. 해결
```bash
uv run uvicorn main:app --app-dir src --reload
```
`--app-dir src` 가 `src/` 를 탐색 경로에 추가 → `main`, `registration` 모두 최상위 패키지로 인식됩니다.

## 6. 배운 점
- **실행 명령어는 교안 표준(`--app-dir src`)으로 팀 전체 통일**하고 README 맨 위에 적는다.
- `__init__.py` 는 여전히 필요하지만(교안 규칙), 이번 에러의 원인은 아니었다 → 가설을 하나씩 검증한 기록 자체가 발표 소재.
