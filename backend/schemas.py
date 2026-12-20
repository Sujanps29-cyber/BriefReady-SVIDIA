from __future__ import annotations

from typing import Literal
from pydantic import BaseModel, Field


StatusType = Literal["confirmed", "unclear", "missing"]
PriorityType = Literal["P0", "P1", "P2"]
AxisType = Literal[
    "deliverables",
    "features",
    "timeline",
    "ownership",
    "constraints",
    "definition_of_done",
]


class AnalyzeRequest(BaseModel):
    raw_request: str = Field(..., min_length=3, max_length=25000)
    scrub_pii: bool = False
    channel_format: Literal["whatsapp", "email", "plain"] = "whatsapp"


class QuoteSpan(BaseModel):
    id: str
    quote: str
    start: int
    end: int
    status: Literal["confirmed", "unclear"]
    axis: AxisType
    label: str
    match_type: Literal["EXACT_MATCH", "NORMALIZED_MATCH", "LEXICON_FLAG"]


class TriagedPoint(BaseModel):
    id: str
    axis: AxisType
    status: StatusType
    title: str
    detail: str
    quote: str | None = None
    span_start: int | None = None
    span_end: int | None = None
    vague_term: str | None = None
    unsettled_decision: str | None = None
    verification_status: Literal[
        "EXACT_MATCH",
        "NORMALIZED_MATCH",
        "LEXICON_FLAG",
        "MISSING_DECISION",
    ]


class ChecklistItem(BaseModel):
    id: str
    title: str
    status: Literal["confirmed", "to_be_confirmed"]
    checked: bool = False
    citation: str | None = None
    axis: AxisType


class ClientQuestion(BaseModel):
    id: str
    priority: PriorityType
    axis: AxisType
    question: str
    reason: str
    citation: str | None = None


class DraftBrief(BaseModel):
    project_summary: str
    deliverables: str
    key_features: str
    timeline: str
    content_and_ownership: str
    constraints_and_budget: str
    definition_of_done: str


class AxisBreakdown(BaseModel):
    axis: AxisType
    label: str
    score: float
    max_score: float
    status: StatusType
    confirmed_count: int
    unclear_count: int
    missing_count: int
    reason: str


class VerifierAuditItem(BaseModel):
    claim: str
    quote: str | None = None
    span: str
    outcome: Literal[
        "EXACT_MATCH",
        "NORMALIZED_MATCH",
        "LEXICON_FLAG",
        "MISSING_DECISION",
        "REJECTED_UNANCHORED",
    ]
    note: str


class AnalyzeResponse(BaseModel):
    analysis_id: str
    engine_mode: str
    latency_ms: float
    original_request: str
    processed_request: str
    pii_masked_count: int
    clarity_score: int
    readiness_label: str
    quote_spans: list[QuoteSpan]
    triaged_points: list[TriagedPoint]
    draft_brief: DraftBrief
    deliverables_checklist: list[ChecklistItem]
    client_questions: list[ClientQuestion]
    axis_breakdown: list[AxisBreakdown]
    verifier_audit: list[VerifierAuditItem]
    formatted_questions: dict[str, str]


class ExportRequest(BaseModel):
    original_request: str
    clarity_score: int
    draft_brief: DraftBrief
    triaged_points: list[TriagedPoint]
    deliverables_checklist: list[ChecklistItem]
    client_questions: list[ClientQuestion]
    channel_format: Literal["whatsapp", "email", "plain"] = "whatsapp"


class UserRegisterInput(BaseModel):
    full_name: str = Field(..., min_length=2, max_length=80)
    email: str = Field(..., min_length=5, max_length=120)
    password: str = Field(..., min_length=6, max_length=128)
    role: str = Field(default="Freelancer", max_length=60)


class UserLoginInput(BaseModel):
    email: str = Field(..., min_length=5, max_length=120)
    password: str = Field(..., min_length=1, max_length=128)


class SaveBriefInput(BaseModel):
    payload: dict

