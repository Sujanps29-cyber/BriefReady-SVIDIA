from __future__ import annotations

from typing import Any, Literal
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
DomainIdType = Literal[
    "website_development",
    "saas_application",
    "mobile_application",
    "ecommerce_platform",
    "ui_ux_branding",
    "ai_ml_project",
    "automation_system",
    "dashboard_analytics",
    "custom_software",
]


class AnalyzeRequest(BaseModel):
    raw_request: str = Field(..., min_length=3, max_length=25000)
    scrub_pii: bool = False
    channel_format: Literal["whatsapp", "email", "plain"] = "whatsapp"
    domain_override: DomainIdType | None = None


class QuoteSpan(BaseModel):
    id: str
    quote: str
    start: int
    end: int
    status: Literal["confirmed", "unclear"]
    axis: AxisType
    label: str
    match_type: Literal["EXACT_MATCH", "NORMALIZED_MATCH", "LEXICON_FLAG", "HINGLISH_MATCH"]
    turn_index: int = 1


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
    normalized_meaning: str | None = None
    turn_index: int = 1
    newly_resolved: bool = False
    verification_status: Literal[
        "EXACT_MATCH",
        "NORMALIZED_MATCH",
        "LEXICON_FLAG",
        "HINGLISH_MATCH",
        "MISSING_DECISION",
    ]


class ChecklistItem(BaseModel):
    id: str
    title: str
    status: Literal["confirmed", "to_be_confirmed"]
    checked: bool = False
    citation: str | None = None
    axis: AxisType
    resolved_in_turn: int | None = None


class ClientQuestion(BaseModel):
    id: str
    priority: PriorityType
    axis: AxisType
    question: str
    reason: str
    citation: str | None = None
    topic_group: str = "Scope & Deliverables"
    why_it_matters: str = "Prevents unconfirmed scope assumptions before kickoff."
    blocks_execution: bool = False
    status: Literal["unanswered", "answered", "dismissed"] = "unanswered"
    answered_by_quote: str | None = None
    answered_in_turn: int | None = None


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
        "HINGLISH_MATCH",
        "MISSING_DECISION",
        "REJECTED_UNANCHORED",
    ]
    note: str


# --- New Advanced Capability Schemas ---

class HinglishMatch(BaseModel):
    id: str
    original_quote: str
    span_start: int
    span_end: int
    normalized_meaning: str
    category: Literal["urgency", "aesthetic", "feature", "constraint", "scope_hedge"]
    english_question: str
    language: str = "Hinglish"


class DomainAssessment(BaseModel):
    detected_domain: DomainIdType
    active_domain: DomainIdType
    domain_label: str
    confidence: float
    detection_reasons: list[str]
    expected_deliverables: list[str]
    domain_missing_checks: list[str]
    domain_questions: list[str]


class ContradictionItem(BaseModel):
    id: str
    title: str
    severity: Literal["high", "medium"]
    quote_a: str
    span_a: str
    quote_b: str
    span_b: str
    explanation: str
    clarification_question: str
    status: Literal["open", "resolved", "dismissed"] = "open"
    resolution_note: str | None = None


class DependencyEdge(BaseModel):
    source_id: str
    target_id: str
    kind: Literal["mandatory", "optional"]


class DependencyNode(BaseModel):
    id: str
    label: str
    node_type: Literal["feature", "mandatory_dep", "optional_dep"]
    parent_feature: str | None = None
    source_quote: str | None = None
    client_decision_missing: bool = True
    rationale: str


class DependencyItem(BaseModel):
    id: str
    feature: str
    source_quote: str
    mandatory_dependencies: list[str]
    optional_recommendations: list[str]
    missing_decisions: list[str]
    targeted_question: str


class DependencyRadarReport(BaseModel):
    items: list[DependencyItem]
    nodes: list[DependencyNode]
    edges: list[DependencyEdge]
    total_mandatory: int
    total_optional: int


class ScopeComplexityReport(BaseModel):
    complexity_level: Literal["Low", "Moderate", "High", "Enterprise-Grade"]
    completeness_pct: int
    feature_count: int
    integration_count: int
    dependency_count: int
    security_surface_count: int
    estimated_role_count: int
    unresolved_count: int
    delivery_constraint_count: int
    scope_creep_indicators: list[str]
    high_risk_requirements: list[str]
    missing_technical_decisions: list[str]
    recommended_next_actions: list[str]
    estimation_disclaimer: str = (
        "Heuristic structural complexity indicators only; no costs or calendar timelines are invented."
    )


class AcceptanceCriterion(BaseModel):
    id: str
    requirement_id: str
    requirement_title: str
    source_quote: str | None = None
    criterion: str
    status: Literal["Pending", "Verified", "Not Applicable"] = "Pending"


class ProjectRiskItem(BaseModel):
    id: str
    category: str
    severity: Literal["critical", "high", "medium", "low"]
    supporting_evidence: str
    potential_impact: str
    recommended_mitigation: str
    status: Literal["open", "mitigated"] = "open"
    is_heuristic: bool = True


class ReadinessReport(BaseModel):
    overall_score: int
    readiness_label: str
    category_scores: list[AxisBreakdown]
    contradiction_penalty: float
    dependency_gap_penalty: float
    major_blockers: list[str]
    unresolved_questions_count: int
    technical_risks_count: int
    recommended_next_steps: list[str]
    score_explanation: str


class TraceabilityRow(BaseModel):
    requirement_id: str
    original_quote: str | None = None
    span_start: int | None = None
    span_end: int | None = None
    extracted_requirement: str
    axis: AxisType
    verification_status: StatusType
    related_question_ids: list[str]
    related_criteria_ids: list[str]
    related_dependencies: list[str]
    related_risk_ids: list[str]


class ConversationTurn(BaseModel):
    turn_index: int
    sender: Literal["client_initial", "client_reply"]
    label: str
    raw_message: str
    processed_message: str
    resolved_questions: list[str]
    new_confirmed_count: int
    clarity_after: int


class ScopeChangeDiff(BaseModel):
    before_score: int
    after_score: int
    score_delta: int
    added_requirements: list[str]
    removed_requirements: list[str]
    modified_requirements: list[str]
    constraint_shifts: list[str]
    scope_creep_warnings: list[str]
    side_by_side: list[dict[str, str]]
    summary: str


class BriefVersionSnapshot(BaseModel):
    version_id: str
    label: str
    timestamp: str
    clarity_score: int
    note: str
    draft_brief: DraftBrief
    confirmed_items: list[str]
    unclear_items: list[str]
    missing_items: list[str]
    resolved_questions_count: int


class ActivityEvent(BaseModel):
    timestamp: str
    action: str
    detail: str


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
    # Expanded capabilities
    hinglish_matches: list[HinglishMatch] = []
    domain_assessment: DomainAssessment
    contradictions: list[ContradictionItem] = []
    dependency_radar: DependencyRadarReport
    complexity_report: ScopeComplexityReport
    acceptance_criteria: list[AcceptanceCriterion] = []
    risk_predictions: list[ProjectRiskItem] = []
    readiness_report: ReadinessReport
    traceability_matrix: list[TraceabilityRow] = []
    conversation_turns: list[ConversationTurn] = []
    scope_diff: ScopeChangeDiff | None = None
    versions: list[BriefVersionSnapshot] = []
    activity_timeline: list[ActivityEvent] = []


class FollowUpRequest(BaseModel):
    base_analysis: AnalyzeResponse
    client_reply: str = Field(..., min_length=2, max_length=25000)
    turn_label: str = "Client Reply"
    scrub_pii: bool = False
    domain_override: DomainIdType | None = None


class ScopeCompareRequest(BaseModel):
    base_analysis: AnalyzeResponse
    revised_request: str = Field(..., min_length=3, max_length=25000)
    scrub_pii: bool = False
    domain_override: DomainIdType | None = None


class ExportRequest(BaseModel):
    original_request: str
    clarity_score: int
    draft_brief: DraftBrief
    triaged_points: list[TriagedPoint]
    deliverables_checklist: list[ChecklistItem]
    client_questions: list[ClientQuestion]
    channel_format: Literal["whatsapp", "email", "plain"] = "whatsapp"
    domain_assessment: DomainAssessment | None = None
    contradictions: list[ContradictionItem] = []
    dependency_radar: DependencyRadarReport | None = None
    acceptance_criteria: list[AcceptanceCriterion] = []
    risk_predictions: list[ProjectRiskItem] = []
    traceability_matrix: list[TraceabilityRow] = []
    complexity_report: ScopeComplexityReport | None = None


class UserRegisterInput(BaseModel):
    full_name: str = Field(..., min_length=2, max_length=80)
    email: str = Field(..., min_length=5, max_length=120)
    password: str = Field(..., min_length=6, max_length=128)
    role: str = Field(default="Freelancer", max_length=60)


class UserLoginInput(BaseModel):
    email: str = Field(..., min_length=5, max_length=120)
    password: str = Field(..., min_length=1, max_length=128)


class SaveBriefInput(BaseModel):
    payload: dict[str, Any]


# --- Round 3 Committed Improvements Schemas ---

class ShareCreateRequest(BaseModel):
    analysis: AnalyzeResponse
    client_name: str = Field(default="Client", max_length=100)
    project_title: str = Field(default="", max_length=140)
    builder_note: str = Field(default="", max_length=1000)


class ShareRespondRequest(BaseModel):
    responder_name: str = Field(..., min_length=1, max_length=100)
    answer_text: str = Field(default="", max_length=12000)
    question_answers: dict[str, str] = Field(default_factory=dict)
    contradiction_resolutions: dict[str, str] = Field(default_factory=dict)
    approve_sign_off: bool = False
    sign_off_note: str = Field(default="", max_length=600)


class WebhookIntakeRequest(BaseModel):
    channel: Literal["whatsapp", "email", "slack", "webhook"] = "webhook"
    sender: str = Field(default="Client", max_length=120)
    subject: str = Field(default="", max_length=200)
    body: str = Field(..., min_length=3, max_length=25000)
    scrub_pii: bool = False
    domain_override: DomainIdType | None = None
    auto_create_share_link: bool = True


class IntegrationExportRequest(BaseModel):
    analysis: AnalyzeResponse
    target: Literal["jira", "linear", "notion"] = "jira"
    workspace_key: str = Field(default="BR", max_length=80)


class IntegrationPushRequest(BaseModel):
    analysis: AnalyzeResponse
    target: Literal["jira", "linear", "notion"] = "jira"
    workspace_key: str = Field(default="BR", max_length=80)
    webhook_url: str = Field(..., min_length=10, max_length=500)
