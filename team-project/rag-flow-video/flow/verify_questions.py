"""장면별 데모 질문 후보를 팀 챗봇 런타임으로 실행해 실제 경로를 확인한다.

Langfuse 전송은 끄고(RAG_LANGFUSE_TRACE=0), 실행 기록은 이 파일 옆 verify-runs/ 에 따로 저장한다.
사용(프로젝트 루트에서): PYTHONPATH=. uv run --locked --env-file .env python <이 파일> "질문1" "질문2" ...
"""

import json
import os
import sys
from pathlib import Path

os.environ["RAG_LANGFUSE_TRACE"] = "0"  # 검증 실행은 지연 중인 팀 서버에 보내지 않는다.

PROJECT = Path.cwd()
OUT = Path(__file__).resolve().parent / "verify-runs"

from src.config import load_settings  # noqa: E402
from src.contracts import PipelineRequest  # noqa: E402
from src.evaluation.answer_experiments.answer_evaluation_runtimes import (  # noqa: E402
    create_a_catalog_runtime,
)

settings = load_settings(PROJECT / "configs/team-a-rewrite-chat.json", project_root=PROJECT)
settings = settings.model_copy(update={"runs_path": OUT})
pipeline = create_a_catalog_runtime(settings)

for question in sys.argv[1:]:
    record = pipeline.run(PipelineRequest(question=question, district="서대문구"))
    cited = {c.chunk_id for c in record.response.citations}
    print(json.dumps({
        "question": question,
        "search_query": record.search_query,
        "rewritten": record.search_query != question,
        "status": record.response.status,
        "top": [
            (round(c.score, 3), c.chunk.title[:28], c.chunk.chunk_id in cited)
            for c in record.candidates
        ],
        "answer": (record.response.answer or "")[:70],
        "stages_ms": {s.name: round(s.duration_ms) for s in record.stages},
    }, ensure_ascii=False))
