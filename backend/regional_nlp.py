"""Expanded Regional Indian Code-Mixed NLP Engine.

Supports:
  - Hinglish (Hindi-English) — delegated to backend.hinglish (preserved 100%)
  - Kannada-English (Kanglish)
  - Tamil-English (Tanglish)
  - Telugu-English (Tenglish)
  - Marathi-English (Minglish)

STRICT EVIDENCE RULE: Every match ALWAYS preserves the exact verbatim original
substring and [start:end] character offsets from the client message. Normalized
English meanings are stored separately and NEVER overwrite original quotes.
"""

from __future__ import annotations

from dataclasses import dataclass
import re
from typing import Literal

from backend.hinglish import HinglishRule, detect_hinglish_expressions
from backend.schemas import AxisType, HinglishMatch, PriorityType

LanguageTag = Literal[
    "Hinglish",
    "Kannada-English",
    "Tamil-English",
    "Telugu-English",
    "Marathi-English",
]


@dataclass(frozen=True)
class RegionalRule:
    language: LanguageTag
    pattern: re.Pattern[str]
    category: Literal["urgency", "aesthetic", "feature", "constraint", "scope_hedge"]
    axis: AxisType
    status: Literal["confirmed", "unclear"]
    priority: PriorityType
    normalized_meaning: str
    extracted_title: str
    english_question: str
    implies_feature: str | None = None


REGIONAL_RULES: list[RegionalRule] = [
    # ==================== KANNADA-ENGLISH (KANGLISH) ====================
    RegionalRule(
        language="Kannada-English",
        pattern=re.compile(
            r"\b(?:bega|begane|thumba\s+bega|jaldhi|urgent\s+aagi)\s+(?:beku|maadbeku|kodi|ready\s+aagbeku|agbeku)\b",
            re.IGNORECASE,
        ),
        category="urgency",
        axis="timeline",
        status="unclear",
        priority="P0",
        normalized_meaning="Urgent delivery requested in Kannada-English ('bega beku') without a confirmed calendar date.",
        extracted_title="Vague Kannada-English timeline",
        english_question='You mentioned "{quote}" — what exact calendar launch date or milestone week do you need?',
    ),
    RegionalRule(
        language="Kannada-English",
        pattern=re.compile(
            r"\b(?:channagide|chennagiro|olleya|tumba\s+modern|stylish)\s+(?:modern\s+)?(?:look|design|UI|website)?(?:\s+irbeku|\s+beku)?\b",
            re.IGNORECASE,
        ),
        category="aesthetic",
        axis="deliverables",
        status="unclear",
        priority="P1",
        normalized_meaning="Subjective visual style request in Kannada-English without reference links or brand tokens.",
        extracted_title="Subjective Kannada-English aesthetic request",
        english_question='You asked for "{quote}" — could you share 2–3 reference sites or brand colors that show the look you want?',
    ),
    RegionalRule(
        language="Kannada-English",
        pattern=re.compile(
            r"\bpayment\s+(?:option|gateway)?\s*(?:kuda\s+|kooda\s+)?(?:haakbeku|add\s+maadbeku|beku|irbeku)\b",
            re.IGNORECASE,
        ),
        category="feature",
        axis="features",
        status="confirmed",
        priority="P0",
        normalized_meaning="Online payment capability explicitly requested in Kannada-English.",
        extracted_title="Confirmed feature: Online payment option",
        english_question='Which payment gateway (Razorpay, UPI, Stripe) and currency should be configured for "{quote}"?',
        implies_feature="Payments / Ordering",
    ),
    RegionalRule(
        language="Kannada-English",
        pattern=re.compile(
            r"\b(?:login|signup|admin\s+panel|dashboard|tracking|chat|mobile\s+app)\s+(?:kuda\s+|kooda\s+)?(?:haakbeku|add\s+maadbeku|beku|irbeku)\b",
            re.IGNORECASE,
        ),
        category="feature",
        axis="features",
        status="confirmed",
        priority="P1",
        normalized_meaning="Explicit functional module requested in Kannada-English.",
        extracted_title="Confirmed feature module (Kannada-English)",
        english_question='What exact user roles and core actions should "{quote}" support in v1?',
    ),
    RegionalRule(
        language="Kannada-English",
        pattern=re.compile(
            r"\bbudget\s+(?:innu\s+)?(?:fix\s+aagilla|decide\s+aagilla|confirmed\s+illa|gothilla)\b",
            re.IGNORECASE,
        ),
        category="constraint",
        axis="constraints",
        status="unclear",
        priority="P1",
        normalized_meaning="Project budget explicitly stated as not yet finalized in Kannada-English.",
        extracted_title="Unconfirmed budget (Kannada-English)",
        english_question='Since you wrote "{quote}", could you share a rough budget range so we can size the MVP properly?',
    ),
    RegionalRule(
        language="Kannada-English",
        pattern=re.compile(
            r"\b(?:ella\s+features|yella\s+features)\s+(?:irbeku|beku|add\s+maadbeku)\b",
            re.IGNORECASE,
        ),
        category="scope_hedge",
        axis="features",
        status="unclear",
        priority="P0",
        normalized_meaning="Unbounded feature expectation ('ella features irbeku') needing an explicit v1 feature list.",
        extracted_title="Unbounded scope expectation (Kannada-English)",
        english_question='You mentioned "{quote}" — which specific features are must-haves for the initial release?',
    ),
    RegionalRule(
        language="Kannada-English",
        pattern=re.compile(
            r"\b(?:content|photos|text)\s+(?:naanu|naavu|namma\s+team)\s+(?:kodthini|kodtheevi|kalisthini)\b",
            re.IGNORECASE,
        ),
        category="scope_hedge",
        axis="ownership",
        status="confirmed",
        priority="P1",
        normalized_meaning="Client confirms responsibility for supplying content/assets in Kannada-English.",
        extracted_title="Confirmed asset ownership (Kannada-English)",
        english_question='Thanks for confirming "{quote}" — by what date will final text and photos be ready?',
    ),
    RegionalRule(
        language="Kannada-English",
        pattern=re.compile(r"\b(?:aamele|baadalli)\s+(?:kodthini|kalisthini|helthini)\b", re.IGNORECASE),
        category="scope_hedge",
        axis="ownership",
        status="unclear",
        priority="P1",
        normalized_meaning="Deferred asset or detail handoff ('aamele/baadalli') with no target date.",
        extracted_title="Deferred asset handoff (Kannada-English)",
        english_question='Since "{quote}" defers details, when can your team share the final assets?',
    ),

    # ==================== TAMIL-ENGLISH (TANGLISH) ====================
    RegionalRule(
        language="Tamil-English",
        pattern=re.compile(
            r"\b(?:seekiram|sekkiram|odane|udane|urgent\s+ah)\s+(?:venum|pannanum|mudikkanum|ready\s+aaganum)\b",
            re.IGNORECASE,
        ),
        category="urgency",
        axis="timeline",
        status="unclear",
        priority="P0",
        normalized_meaning="Urgent delivery requested in Tamil-English ('seekiram venum') without an exact calendar date.",
        extracted_title="Vague Tamil-English timeline",
        english_question='You asked for "{quote}" — what exact target launch date or week should we plan for?',
    ),
    RegionalRule(
        language="Tamil-English",
        pattern=re.compile(
            r"\b(?:nalla|romba\s+nalla|super|attractive|clean)\s+(?:modern\s+)?(?:look|design|UI|website)?(?:\s+irukkanum|\s+venum)\b",
            re.IGNORECASE,
        ),
        category="aesthetic",
        axis="deliverables",
        status="unclear",
        priority="P1",
        normalized_meaning="Subjective design preference in Tamil-English without visual references.",
        extracted_title="Subjective Tamil-English aesthetic request",
        english_question='Regarding "{quote}", can you share 2–3 reference sites or brand colors you like?',
    ),
    RegionalRule(
        language="Tamil-English",
        pattern=re.compile(
            r"\bpayment\s+(?:option|gateway)?\s*(?:um\s+|kooda\s+)?(?:add\s+pannanum|vaikkanum|venum|irukkanum)\b",
            re.IGNORECASE,
        ),
        category="feature",
        axis="features",
        status="confirmed",
        priority="P0",
        normalized_meaning="Online payment capability explicitly requested in Tamil-English.",
        extracted_title="Confirmed feature: Online payment option",
        english_question='Which payment gateway (Razorpay, UPI, Stripe) and refund flow should we build for "{quote}"?',
        implies_feature="Payments / Ordering",
    ),
    RegionalRule(
        language="Tamil-English",
        pattern=re.compile(
            r"\b(?:login|signup|admin\s+panel|dashboard|tracking|chat|mobile\s+app)\s*(?:um\s+)?(?:add\s+pannanum|venum|irukkanum)\b",
            re.IGNORECASE,
        ),
        category="feature",
        axis="features",
        status="confirmed",
        priority="P1",
        normalized_meaning="Explicit functional module requested in Tamil-English.",
        extracted_title="Confirmed feature module (Tamil-English)",
        english_question='Which user roles and workflows are required inside "{quote}"?',
    ),
    RegionalRule(
        language="Tamil-English",
        pattern=re.compile(
            r"\bbudget\s+(?:innum\s+|ippo\s+)?(?:fix\s+pannala|decide\s+pannala|fix\s+aagala|sollala)\b",
            re.IGNORECASE,
        ),
        category="constraint",
        axis="constraints",
        status="unclear",
        priority="P1",
        normalized_meaning="Budget explicitly unconfirmed in Tamil-English.",
        extracted_title="Unconfirmed budget (Tamil-English)",
        english_question='Since you mentioned "{quote}", what approximate budget range should guide the MVP scope?',
    ),
    RegionalRule(
        language="Tamil-English",
        pattern=re.compile(
            r"\b(?:ella\s+features|ellam|yella\s+features)\s*(?:um\s+)?(?:irukkanum|venum|add\s+pannanum)\b",
            re.IGNORECASE,
        ),
        category="scope_hedge",
        axis="features",
        status="unclear",
        priority="P0",
        normalized_meaning="Unbounded feature expectation ('ella features irukkanum') requiring an explicit list.",
        extracted_title="Unbounded scope expectation (Tamil-English)",
        english_question='You wrote "{quote}" — please list the exact must-have features for version 1.',
    ),
    RegionalRule(
        language="Tamil-English",
        pattern=re.compile(
            r"\b(?:content|photos|text)\s+(?:naanga|naan|engal\s+team)\s+(?:kuduppom|kudukkuren|anuppuren|anuppuvom)\b",
            re.IGNORECASE,
        ),
        category="scope_hedge",
        axis="ownership",
        status="confirmed",
        priority="P1",
        normalized_meaning="Client confirms responsibility for supplying content/assets in Tamil-English.",
        extracted_title="Confirmed asset ownership (Tamil-English)",
        english_question='Thanks for confirming "{quote}" — when will the final copy and media files be handed over?',
    ),
    RegionalRule(
        language="Tamil-English",
        pattern=re.compile(r"\b(?:apram|appuram|later)\s+(?:anuppuren|solren|kudukkuren)\b", re.IGNORECASE),
        category="scope_hedge",
        axis="ownership",
        status="unclear",
        priority="P1",
        normalized_meaning="Deferred asset or requirement handoff in Tamil-English.",
        extracted_title="Deferred asset handoff (Tamil-English)",
        english_question='Since "{quote}" defers items, by which date will they be finalized?',
    ),

    # ==================== TELUGU-ENGLISH (TENGLISH) ====================
    RegionalRule(
        language="Telugu-English",
        pattern=re.compile(
            r"\b(?:twaraga|thwaraga|fast\s+ga|urgent\s+ga|ventane)\s+(?:kavali|cheyali|ready\s+avvali|avvali)\b",
            re.IGNORECASE,
        ),
        category="urgency",
        axis="timeline",
        status="unclear",
        priority="P0",
        normalized_meaning="Urgent delivery requested in Telugu-English ('twaraga kavali') without an exact date.",
        extracted_title="Vague Telugu-English timeline",
        english_question='You requested "{quote}" — what exact target launch date or week do you need?',
    ),
    RegionalRule(
        language="Telugu-English",
            pattern=re.compile(
            r"\b(?:manchi|chala\s+manchi|bagunna|modern)\s+(?:modern\s+)?(?:look|design|UI|website)?(?:\s+undali|\s+kavali)\b",
            re.IGNORECASE,
        ),
        category="aesthetic",
        axis="deliverables",
        status="unclear",
        priority="P1",
        normalized_meaning="Subjective visual preference in Telugu-English without concrete references.",
        extracted_title="Subjective Telugu-English aesthetic request",
        english_question='You wrote "{quote}" — could you share 2–3 reference sites or color styles you prefer?',
    ),
    RegionalRule(
        language="Telugu-English",
        pattern=re.compile(
            r"\bpayment\s+(?:option|gateway)?\s*(?:kuda\s+|kooda\s+)?(?:add\s+cheyali|pettali|kavali|undali)\b",
            re.IGNORECASE,
        ),
        category="feature",
        axis="features",
        status="confirmed",
        priority="P0",
        normalized_meaning="Online payment capability explicitly requested in Telugu-English.",
        extracted_title="Confirmed feature: Online payment option",
        english_question='Which payment gateway (Razorpay, UPI, Stripe) and currency should be integrated for "{quote}"?',
        implies_feature="Payments / Ordering",
    ),
    RegionalRule(
        language="Telugu-English",
        pattern=re.compile(
            r"\b(?:login|signup|admin\s+panel|dashboard|tracking|chat|mobile\s+app)\s*(?:kuda\s+)?(?:add\s+cheyali|kavali|undali)\b",
            re.IGNORECASE,
        ),
        category="feature",
        axis="features",
        status="confirmed",
        priority="P1",
        normalized_meaning="Explicit functional module requested in Telugu-English.",
        extracted_title="Confirmed feature module (Telugu-English)",
        english_question='Which user roles and exact workflows should "{quote}" cover in v1?',
    ),
    RegionalRule(
        language="Telugu-English",
        pattern=re.compile(
            r"\bbudget\s+(?:inka\s+)?(?:fix\s+avvaledu|decide\s+avvaledu|final\s+avvaledu|teliyadu)\b",
            re.IGNORECASE,
        ),
        category="constraint",
        axis="constraints",
        status="unclear",
        priority="P1",
        normalized_meaning="Budget explicitly unconfirmed in Telugu-English.",
        extracted_title="Unconfirmed budget (Telugu-English)",
        english_question='Since you wrote "{quote}", could you share an approximate budget range for v1?',
    ),
    RegionalRule(
        language="Telugu-English",
        pattern=re.compile(
            r"\b(?:anni\s+features|all\s+features)\s+(?:undali|kavali|add\s+cheyali)\b",
            re.IGNORECASE,
        ),
        category="scope_hedge",
        axis="features",
        status="unclear",
        priority="P0",
        normalized_meaning="Unbounded feature expectation ('anni features undali') requiring explicit v1 scope.",
        extracted_title="Unbounded scope expectation (Telugu-English)",
        english_question='You mentioned "{quote}" — could you list the exact must-have features for launch?',
    ),
    RegionalRule(
        language="Telugu-English",
        pattern=re.compile(
            r"\b(?:content|photos|text)\s+(?:memu|nenu|maa\s+team)\s+(?:isthamu|isthanu|pampisthamu|pampistha)\b",
            re.IGNORECASE,
        ),
        category="scope_hedge",
        axis="ownership",
        status="confirmed",
        priority="P1",
        normalized_meaning="Client confirms supplying content/assets in Telugu-English.",
        extracted_title="Confirmed asset ownership (Telugu-English)",
        english_question='Thanks for confirming "{quote}" — by what date will final text and media be shared?',
    ),
    RegionalRule(
        language="Telugu-English",
        pattern=re.compile(r"\b(?:tharuvatha|tarvata)\s+(?:pampistha|pampisthamu|cheptha)\b", re.IGNORECASE),
        category="scope_hedge",
        axis="ownership",
        status="unclear",
        priority="P1",
        normalized_meaning="Deferred asset or requirement handoff in Telugu-English.",
        extracted_title="Deferred asset handoff (Telugu-English)",
        english_question='Since "{quote}" defers details, when will your team finalize and share them?',
    ),

    # ==================== MARATHI-ENGLISH (MINGLISH) ====================
    RegionalRule(
        language="Marathi-English",
        pattern=re.compile(
            r"\b(?:lavkar|lawkar|fatafat|urgent\s+madhe)\s+(?:pahije|hava|havi|karaycha\s+aahe|karaychay|banva)\b",
            re.IGNORECASE,
        ),
        category="urgency",
        axis="timeline",
        status="unclear",
        priority="P0",
        normalized_meaning="Urgent delivery requested in Marathi-English ('lavkar pahije') without an exact calendar date.",
        extracted_title="Vague Marathi-English timeline",
        english_question='You mentioned "{quote}" — what exact calendar launch date do you have in mind?',
    ),
    RegionalRule(
        language="Marathi-English",
        pattern=re.compile(
            r"\b(?:changla|chhan|mast|modern)\s+(?:modern\s+)?(?:look|design|UI|website)?(?:\s+hava|\s+havi|\s+pahije)\b",
            re.IGNORECASE,
        ),
        category="aesthetic",
        axis="deliverables",
        status="unclear",
        priority="P1",
        normalized_meaning="Subjective design preference in Marathi-English without reference links.",
        extracted_title="Subjective Marathi-English aesthetic request",
        english_question='You asked for "{quote}" — could you share 2–3 reference sites or brand colors?',
    ),
    RegionalRule(
        language="Marathi-English",
        pattern=re.compile(
            r"\bpayment\s+(?:option|gateway)?\s*(?:pan\s+|sudha\s+)?(?:add\s+karaycha(?:\s+aahe)?|add\s+karaychay|pahije|hava)\b",
            re.IGNORECASE,
        ),
        category="feature",
        axis="features",
        status="confirmed",
        priority="P0",
        normalized_meaning="Online payment capability explicitly requested in Marathi-English.",
        extracted_title="Confirmed feature: Online payment option",
        english_question='Which payment gateway (Razorpay, UPI, Stripe) and refund rules should we configure for "{quote}"?',
        implies_feature="Payments / Ordering",
    ),
    RegionalRule(
        language="Marathi-English",
        pattern=re.compile(
            r"\b(?:login|signup|admin\s+panel|dashboard|tracking|chat|mobile\s+app)\s*(?:pan\s+)?(?:add\s+karaycha(?:\s+aahe)?|pahije|hava|havi)\b",
            re.IGNORECASE,
        ),
        category="feature",
        axis="features",
        status="confirmed",
        priority="P1",
        normalized_meaning="Explicit functional module requested in Marathi-English.",
        extracted_title="Confirmed feature module (Marathi-English)",
        english_question='What user roles and core workflows are needed inside "{quote}"?',
    ),
    RegionalRule(
        language="Marathi-English",
        pattern=re.compile(
            r"\bbudget\s+(?:ajun\s+|azun\s+)?(?:fix\s+nahiye|fix\s+nahi\s+aahe|tharla\s+nahi|decide\s+nahi\s+zala)\b",
            re.IGNORECASE,
        ),
        category="constraint",
        axis="constraints",
        status="unclear",
        priority="P1",
        normalized_meaning="Budget explicitly unconfirmed in Marathi-English.",
        extracted_title="Unconfirmed budget (Marathi-English)",
        english_question='Since you mentioned "{quote}", could you share an approximate budget range?',
    ),
    RegionalRule(
        language="Marathi-English",
        pattern=re.compile(
            r"\b(?:sagale\s+features|sagle\s+features|sagla)\s+(?:have|pahije|hava|add\s+karayche)\b",
            re.IGNORECASE,
        ),
        category="scope_hedge",
        axis="features",
        status="unclear",
        priority="P0",
        normalized_meaning="Unbounded feature expectation ('sagale features have') needing explicit v1 prioritization.",
        extracted_title="Unbounded scope expectation (Marathi-English)",
        english_question='You wrote "{quote}" — please list the exact must-have features for version 1.',
    ),
    RegionalRule(
        language="Marathi-English",
        pattern=re.compile(
            r"\b(?:content|photos|text)\s+(?:amhi|mi|aamchi\s+team)\s+(?:deu|deil|pathavto|pathavu)\b",
            re.IGNORECASE,
        ),
        category="scope_hedge",
        axis="ownership",
        status="confirmed",
        priority="P1",
        normalized_meaning="Client confirms supplying content/assets in Marathi-English.",
        extracted_title="Confirmed asset ownership (Marathi-English)",
        english_question='Thanks for confirming "{quote}" — by what date will final text and photos be delivered?',
    ),
    RegionalRule(
        language="Marathi-English",
        pattern=re.compile(r"\b(?:nantar|natar)\s+(?:pathavto|deu|sangto)\b", re.IGNORECASE),
        category="scope_hedge",
        axis="ownership",
        status="unclear",
        priority="P1",
        normalized_meaning="Deferred asset or requirement handoff in Marathi-English.",
        extracted_title="Deferred asset handoff (Marathi-English)",
        english_question='Since "{quote}" defers items, when can your team send the final assets?',
    ),
]


SUPPORTED_LANGUAGES: list[dict[str, str]] = [
    {"id": "hinglish", "label": "Hinglish (Hindi-English)", "example": "Website jaldi chahiye, payment option bhi add karna hai."},
    {"id": "kannada_english", "label": "Kannada-English (Kanglish)", "example": "Website bega beku, payment option haakbeku."},
    {"id": "tamil_english", "label": "Tamil-English (Tanglish)", "example": "Website seekiram venum, payment option add pannanum."},
    {"id": "telugu_english", "label": "Telugu-English (Tenglish)", "example": "Website twaraga kavali, payment option add cheyali."},
    {"id": "marathi_english", "label": "Marathi-English (Minglish)", "example": "Website lavkar pahije, payment option add karaycha aahe."},
]


def detect_all_code_mixed_expressions(
    text: str,
) -> list[tuple[HinglishMatch, HinglishRule | RegionalRule]]:
    """
    Runs Hinglish + 4 Regional Indian Code-Mixed packs (Kannada, Tamil, Telugu, Marathi)
    without overlapping spans, ALWAYS preserving exact verbatim quotes & [start:end] offsets.
    """
    combined: list[tuple[HinglishMatch, HinglishRule | RegionalRule]] = []
    used_ranges: list[tuple[int, int]] = []

    # 1. Existing Hinglish rules preserved 100%
    for hm, rule in detect_hinglish_expressions(text):
        hm.language = "Hinglish"
        combined.append((hm, rule))
        used_ranges.append((hm.span_start, hm.span_end))

    # 2. Expanded Regional rules (non-overlapping with Hinglish)
    for rule in REGIONAL_RULES:
        for m in rule.pattern.finditer(text):
            s, e = m.start(), m.end()
            if any(not (e <= us or s >= ue) for us, ue in used_ranges):
                continue
            used_ranges.append((s, e))
            exact_quote = text[s:e]
            hm = HinglishMatch(
                id=f"rg-{len(combined) + 1}",
                original_quote=exact_quote,
                span_start=s,
                span_end=e,
                normalized_meaning=rule.normalized_meaning,
                category=rule.category,
                english_question=rule.english_question.replace("{quote}", exact_quote),
                language=rule.language,
            )
            combined.append((hm, rule))

    combined.sort(key=lambda pair: pair[0].span_start)
    return combined
