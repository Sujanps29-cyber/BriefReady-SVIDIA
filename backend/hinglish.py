"""Hinglish and code-mixed Indian client language intelligence.

Detects code-mixed expressions while ALWAYS preserving exact verbatim quotes
and character offsets [start:end] from the original client text.
"""

from __future__ import annotations

from dataclasses import dataclass
import re
from typing import Literal

from backend.schemas import AxisType, HinglishMatch, PriorityType


@dataclass(frozen=True)
class HinglishRule:
    pattern: re.Pattern[str]
    category: Literal["urgency", "aesthetic", "feature", "constraint", "scope_hedge"]
    axis: AxisType
    status: Literal["confirmed", "unclear"]
    priority: PriorityType
    normalized_meaning: str
    extracted_title: str
    english_question: str
    implies_feature: str | None = None


HINGLISH_RULES: list[HinglishRule] = [
    # --- Urgency / Timeline ---
    HinglishRule(
        pattern=re.compile(
            r"\b(?:bahut\s+)?(?:jaldi|jldi|turant|fatafat|abhi)\s+(?:chahiye|banao|banwana\s+hai|karna\s+hai|dena|complete\s+karna)?\b",
            re.IGNORECASE,
        ),
        category="urgency",
        axis="timeline",
        status="unclear",
        priority="P0",
        normalized_meaning="Urgent delivery requested in Hinglish ('jaldi/turant') without an exact calendar date.",
        extracted_title="Vague Hinglish timeline",
        english_question='You mentioned wanting it urgently ("{quote}") — what exact launch date or week do you need this live?',
    ),
    HinglishRule(
        pattern=re.compile(r"\b(?:kal\s+tak|aaj\s+hi|is\s+hafte|agle\s+hafte|agla\s+mahina)\b", re.IGNORECASE),
        category="urgency",
        axis="timeline",
        status="unclear",
        priority="P0",
        normalized_meaning="Relative Hinglish deadline expression without confirmed calendar date.",
        extracted_title="Relative Hinglish timeframe",
        english_question='Could you confirm the exact calendar date meant by "{quote}"?',
    ),
    # --- Aesthetic / Subjective look ---
    HinglishRule(
        pattern=re.compile(
            r"\b(?:thoda\s+)?(?:modern|mast|badhiya|sundar|clean|simple|stylish|attractive)\s+(?:look|design|UI|interface|website)?(?:\s+hona\s+chahiye)?\b",
            re.IGNORECASE,
        ),
        category="aesthetic",
        axis="deliverables",
        status="unclear",
        priority="P1",
        normalized_meaning="Subjective Hinglish visual preference ('thoda modern look') without design references.",
        extracted_title="Subjective Hinglish aesthetic request",
        english_question='You asked for "{quote}" — could you share 2–3 reference websites or brand colors that match the style you like?',
    ),
    # --- Features (Confirmed when explicitly requested) ---
    HinglishRule(
        pattern=re.compile(
            r"\bpayment\s+option\s+(?:bhi\s+)?(?:add\s+karna\s+hai|lagana\s+hai|chahiye)\b",
            re.IGNORECASE,
        ),
        category="feature",
        axis="features",
        status="confirmed",
        priority="P0",
        normalized_meaning="Online payment capability explicitly requested ('payment option add karna hai').",
        extracted_title="Confirmed feature: Online payment option",
        english_question='Which payment gateway (Razorpay, UPI, Stripe) and currency should be integrated for "{quote}"?',
        implies_feature="Payments / Ordering",
    ),
    HinglishRule(
        pattern=re.compile(
            r"\b(?:login|signup|admin\s+panel|dashboard|tracking|chat)\s+(?:bhi\s+)?(?:chahiye|add\s+karna\s+hai|hona\s+chahiye)\b",
            re.IGNORECASE,
        ),
        category="feature",
        axis="features",
        status="confirmed",
        priority="P1",
        normalized_meaning="Explicit functional module requested in Hinglish.",
        extracted_title="Confirmed feature module (code-mixed)",
        english_question='What specific user roles or workflows are required inside "{quote}"?',
    ),
    # --- Budget / Constraints ---
    HinglishRule(
        pattern=re.compile(
            r"\bbudget\s+(?:abhi\s+)?(?:fix\s+nahi\s+hai|decide\s+nahi\s+hua|confirmed\s+nahi\s+hai|baad\s+mein\s+batayenge)\b",
            re.IGNORECASE,
        ),
        category="constraint",
        axis="constraints",
        status="unclear",
        priority="P1",
        normalized_meaning="Client explicitly states the project budget is not yet finalized.",
        extracted_title="Unconfirmed budget (Hinglish)",
        english_question='Since you noted "{quote}", could you share an approximate budget range so we can recommend the right scope?',
    ),
    HinglishRule(
        pattern=re.compile(
            r"\b(?:kam\s+budget|sasta|low\s+budget|budget\s+kam\s+hai|zyada\s+mehnga\s+nahi)\b",
            re.IGNORECASE,
        ),
        category="constraint",
        axis="constraints",
        status="unclear",
        priority="P1",
        normalized_meaning="Low/constrained budget signaled in Hinglish without a numeric cap.",
        extracted_title="Vague budget constraint (Hinglish)",
        english_question='You mentioned "{quote}" — what maximum budget range should we design the MVP scope around?',
    ),
    # --- Scope Hedges / Contradictory Expectations ---
    HinglishRule(
        pattern=re.compile(
            r"\b(?:sab\s+kuch|all\s+features\s+should\s+be\s+there|pura\s+system|ekdum\s+full|sab\s+hona\s+chahiye)\b",
            re.IGNORECASE,
        ),
        category="scope_hedge",
        axis="features",
        status="unclear",
        priority="P0",
        normalized_meaning="Unbounded scope expectation ('all features / sab kuch') requiring explicit feature list.",
        extracted_title="Unbounded feature expectation",
        english_question='You wrote "{quote}" — could you list the exact must-have features for version 1 so nothing important is missed?',
    ),
    HinglishRule(
        pattern=re.compile(r"\b(?:baad\s+mein|content\s+baad\s+mein|photos\s+baad\s+mein)\b", re.IGNORECASE),
        category="scope_hedge",
        axis="ownership",
        status="unclear",
        priority="P1",
        normalized_meaning="Content/asset delivery deferred ('baad mein') without a concrete asset handoff date.",
        extracted_title="Deferred asset ownership (Hinglish)",
        english_question='Since "{quote}" was deferred, by which date will your team provide final text and media assets?',
    ),
]


def detect_hinglish_expressions(text: str) -> list[tuple[HinglishMatch, HinglishRule]]:
    """
    Scans `text` for Hinglish/code-mixed expressions and returns matched objects
    preserving the exact verbatim slice and [start, end] offsets.
    """
    findings: list[tuple[HinglishMatch, HinglishRule]] = []
    used_ranges: list[tuple[int, int]] = []

    for rule in HINGLISH_RULES:
        for m in rule.pattern.finditer(text):
            s, e = m.start(), m.end()
            # Avoid overlapping duplicate matches on same exact token
            if any(not (e <= us or s >= ue) for us, ue in used_ranges):
                continue
            used_ranges.append((s, e))
            exact_quote = text[s:e]
            hm = HinglishMatch(
                id=f"hg-{len(findings) + 1}",
                original_quote=exact_quote,
                span_start=s,
                span_end=e,
                normalized_meaning=rule.normalized_meaning,
                category=rule.category,
                english_question=rule.english_question.replace("{quote}", exact_quote),
            )
            findings.append((hm, rule))

    findings.sort(key=lambda pair: pair[0].span_start)
    return findings
