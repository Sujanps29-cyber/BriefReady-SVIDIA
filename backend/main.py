from __future__ import annotations

from pathlib import Path

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import FileResponse, JSONResponse
from fastapi.staticfiles import StaticFiles

from backend.engine import (
    analyze_project_request,
    export_markdown_brief,
    format_questions_bundle,
)
from backend.lexicon import AMBIGUITY_LEXICON, LEXICON_COUNT, SAMPLE_REQUESTS
from backend.schemas import AnalyzeRequest, AnalyzeResponse, ExportRequest


PROJECT_ROOT = Path(__file__).resolve().parent.parent
FRONTEND_DIST = PROJECT_ROOT / "frontend" / "dist"

app = FastAPI(
    title="BriefReady API — Team SVIDIA",
    description=(
        "Evidence-grounded client brief & ambiguity intelligence backend. "
        "Separates confirmed requirements, unclear wording, and missing decisions "
        "using a Two-Pass Deterministic Substring Verification Gate."
    ),
    version="2.0.0",
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=False,
    allow_methods=["*"],
    allow_headers=["*"],
)


@app.get("/api/health")
def health_check() -> dict[str, object]:
    return {
        "status": "online",
        "service": "BriefReady Verifier Engine",
        "team": "SVIDIA",
        "round": "Round 2 — The Build",
        "lexicon_terms": LEXICON_COUNT,
        "samples_count": len(SAMPLE_REQUESTS),
    }


@app.get("/api/samples")
def get_samples() -> dict[str, object]:
    return {"samples": SAMPLE_REQUESTS}


@app.get("/api/lexicon")
def get_lexicon_preview() -> dict[str, object]:
    return {
        "count": LEXICON_COUNT,
        "sample_terms": [
            {
                "term": r.term,
                "axis": r.axis,
                "priority": r.priority,
                "unsettled_decision": r.unsettled_decision,
            }
            for r in AMBIGUITY_LEXICON[:24]
        ],
    }


@app.post("/api/analyze", response_model=AnalyzeResponse)
def analyze_endpoint(payload: AnalyzeRequest) -> AnalyzeResponse:
    return analyze_project_request(
        raw_request=payload.raw_request,
        scrub_pii=payload.scrub_pii,
        channel_format=payload.channel_format,
    )


@app.post("/api/export")
def export_endpoint(payload: ExportRequest) -> JSONResponse:
    markdown = export_markdown_brief(payload)
    questions = format_questions_bundle(payload.client_questions)
    return JSONResponse(
        {
            "markdown": markdown,
            "questions": questions,
            "selected_questions": questions.get(payload.channel_format, questions["whatsapp"]),
        }
    )


if FRONTEND_DIST.exists() and (FRONTEND_DIST / "index.html").exists():
    assets_dir = FRONTEND_DIST / "assets"
    if assets_dir.exists():
        app.mount("/assets", StaticFiles(directory=assets_dir), name="assets")

    @app.get("/{full_path:path}")
    def serve_spa(full_path: str) -> FileResponse:
        candidate = FRONTEND_DIST / full_path
        if full_path and candidate.exists() and candidate.is_file():
            return FileResponse(candidate)
        return FileResponse(FRONTEND_DIST / "index.html")
