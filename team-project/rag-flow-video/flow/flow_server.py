"""흐름 장면용 로컬 서버(127.0.0.1:8765).

- POST / , GET /?after=N : 두 패널 사이 애니메이션 신호 중계(기존 relay.py와 같은 규격)
- GET /flow.html          : 흐름 장면 페이지
- GET /corpus?district=   : 색인 청크 목록(장면의 점 배치용, 실제 색인에서 계산)
- GET /run?after=ms&question=q | /run?id=<run_id>&dir=verify : 실행 기록 + 다듬기 대조 결과

프로젝트 루트에서 PYTHONPATH=. uv run --locked python <이 파일> 로 실행한다. 팀 파일은 읽기만 한다.
"""

import difflib
import json
import threading
import time
from datetime import datetime
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from urllib.parse import parse_qs, urlparse

from src.infrastructure.stores import load_index
from src.retrieval.search import is_searchable

HERE = Path(__file__).resolve().parent
PROJECT = Path.cwd()
PORT = 8765
RUN_DIRS = {
    "live": PROJECT / "results/local/catalog-chat/runs",
    "verify": HERE / "verify-runs",
}
INDEX_PATH = PROJECT / "data/processed/ordinance-v2-openai-small/index-json.json"
CATALOG_PATH = PROJECT / "src/rewrite_dictionary/item_catalog.json"
MAX_BODY_BYTES = 10_000

events: list[dict] = []
lock = threading.Lock()


def _document_group(title: str) -> str:
    """장면 범례용 문서 묶음 이름. 제목 앞부분만 쓴다."""
    if title.startswith("[별표"):
        return title.split("]")[0] + "]"
    if "시행규칙" in title:
        return "조례 시행규칙"
    if "조례" in title:
        return "조례"
    return "기타"


def build_corpus() -> dict:
    index = load_index(INDEX_PATH)
    chunks = [entry.chunk for entry in index.entries]
    corpus = {
        "total": len(chunks),
        "dimensions": len(index.entries[0].vector),
        "embedding_model": json.loads(index.metadata.embedding_identity).get("model"),
        "districts": {},
    }
    for district in sorted({d for c in chunks for d in c.districts}):
        searchable = [c for c in chunks if is_searchable(c, district)]
        groups: dict[str, list[str]] = {}
        for chunk in searchable:
            groups.setdefault(_document_group(chunk.title), []).append(chunk.chunk_id)
        corpus["districts"][district] = {
            "count": len(searchable),
            "groups": sorted(
                ({"name": k, "ids": v} for k, v in groups.items()),
                key=lambda g: -len(g["ids"]),
            ),
        }
    return corpus


def load_rules() -> list[dict]:
    """방언·외래어 규칙을 (원래 표현, 바뀐 표현, 출처 분류) 목록으로 편다."""
    catalog = json.loads(CATALOG_PATH.read_text(encoding="utf-8"))
    rules = []
    for rule in catalog["dialect"]["rules"]:
        label = f"방언·구어 · {'/'.join(rule['regions'])}"
        rules += [{"from": k, "to": v, "label": label} for k, v in rule["forms"].items()]
    for rule in catalog["loanwords"]["rules"]:
        rules += [{"from": k, "to": v, "label": f"외래어 · {rule['category']}"} for k, v in rule["forms"].items()]
    return rules


def rewrite_changes(question: str, search_query: str, rules: list[dict]) -> list[dict]:
    """원질문과 검색어의 낱말 차이와, 그 차이를 만든 사전 규칙을 찾는다."""
    before, after = question.split(), search_query.split()
    changes = []
    matcher = difflib.SequenceMatcher(a=before, b=after, autojunk=False)
    for op, i1, i2, j1, j2 in matcher.get_opcodes():
        if op == "equal":
            continue
        # 낱말 수가 같은 치환은 낱말별로 나눠, 각 낱말에 적용된 규칙을 따로 보인다.
        pairs = (
            [(i1 + k, i1 + k + 1, j1 + k, j1 + k + 1) for k in range(i2 - i1)]
            if op == "replace" and i2 - i1 == j2 - j1
            else [(i1, i2, j1, j2)]
        )
        for a1, a2, b1, b2 in pairs:
            old, new = " ".join(before[a1:a2]), " ".join(after[b1:b2])
            hit = next(
                (r for r in rules if old and new and r["from"] in old and r["to"] in new),
                None,
            )
            label = hit["label"] if hit else ("품목 별칭(덧붙임)" if op == "insert" else "사전 규칙")
            changes.append({"op": op, "from": old, "to": new, "label": label,
                            "after_start": b1, "after_end": b2})
    return changes


CORPUS = build_corpus()
RULES = load_rules()


def find_run(query: dict) -> dict | None:
    if "id" in query:
        directory = RUN_DIRS.get(query.get("dir", ["live"])[0], RUN_DIRS["live"])
        path = directory / f"{query['id'][0]}.json"
        return json.loads(path.read_text(encoding="utf-8")) if path.exists() else None
    after_ms = int(query.get("after", ["0"])[0])
    question = query.get("question", [""])[0].strip()
    newest = None
    for path in RUN_DIRS["live"].glob("*.json"):
        if path.stat().st_mtime * 1000 < after_ms - 2000:
            continue
        record = json.loads(path.read_text(encoding="utf-8"))
        started = datetime.fromisoformat(record["started_at"]).timestamp() * 1000
        if started < after_ms - 2000:
            continue
        if question and record["request"]["question"].strip() != question:
            continue
        if newest is None or record["started_at"] > newest["started_at"]:
            newest = record
    return newest


def enrich(record: dict) -> dict:
    question = record["request"]["question"]
    search_query = record.get("search_query") or question
    return {
        "record": record,
        "changes": rewrite_changes(question, search_query, RULES) if search_query != question else [],
        "corpus": CORPUS,
    }


class FlowHandler(BaseHTTPRequestHandler):
    def _cors(self) -> None:
        self.send_header("Access-Control-Allow-Origin", "*")
        self.send_header("Access-Control-Allow-Methods", "GET, POST, OPTIONS")
        self.send_header("Access-Control-Allow-Headers", "content-type")
        self.send_header("Access-Control-Allow-Private-Network", "true")

    def _send(self, status: int, body: bytes, content_type: str) -> None:
        self.send_response(status)
        self._cors()
        self.send_header("Content-Type", content_type)
        self.send_header("Content-Length", str(len(body)))
        self.send_header("Cache-Control", "no-store")
        self.end_headers()
        self.wfile.write(body)

    def _json(self, status: int, payload: object) -> None:
        self._send(status, json.dumps(payload, ensure_ascii=False).encode(), "application/json; charset=utf-8")

    def do_OPTIONS(self) -> None:
        self.send_response(204)
        self._cors()
        self.end_headers()

    def do_POST(self) -> None:
        size = int(self.headers.get("Content-Length", "0"))
        if size > MAX_BODY_BYTES:
            self._json(413, {"error": "too large"})
            return
        try:
            event = json.loads(self.rfile.read(size) or b"{}")
        except ValueError:
            self._json(400, {"error": "invalid json"})
            return
        if not isinstance(event, dict):
            self._json(400, {"error": "object expected"})
            return
        with lock:
            event["seq"] = len(events) + 1
            event["server_ms"] = int(time.time() * 1000)
            events.append(event)
        self._json(200, {"seq": event["seq"]})

    def do_GET(self) -> None:
        url = urlparse(self.path)
        query = parse_qs(url.query)
        if url.path == "/flow.html":
            self._send(200, (HERE / "flow.html").read_bytes(), "text/html; charset=utf-8")
        elif url.path == "/corpus":
            self._json(200, CORPUS)
        elif url.path == "/run":
            record = find_run(query)
            self._json(200, enrich(record) if record else {"pending": True})
        elif url.path == "/":
            after = int(query.get("after", ["0"])[0] or 0)
            with lock:
                newer = [e for e in events if e["seq"] > after]
                latest = len(events)
            self._json(200, {"latest": latest, "events": newer})
        else:
            self._json(404, {"error": "not found"})

    def log_message(self, *args) -> None:
        pass


if __name__ == "__main__":
    print(json.dumps({"ready": PORT, "total": CORPUS["total"],
                      "districts": {k: v["count"] for k, v in CORPUS["districts"].items()}},
                     ensure_ascii=False), flush=True)
    ThreadingHTTPServer(("127.0.0.1", PORT), FlowHandler).serve_forever()
