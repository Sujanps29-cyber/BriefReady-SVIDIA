"""Direct Intake Webhooks & Sprint-Board Handover Sync (Jira, Linear, Notion).

Generates structured, ready-to-import/push payloads from verified BriefReady
analyses while preserving verbatim quote citations, hidden dependencies, and
Pending DoD acceptance criteria. Includes SSRF-safe outbound HTTPS dispatch.
"""

from __future__ import annotations

import csv
import io
import ipaddress
import json
import socket
from typing import Any, Literal
import urllib.error
import urllib.parse
import urllib.request

from backend.schemas import AnalyzeResponse


def _priority_to_jira(prio: str) -> str:
    return {"P0": "Highest", "P1": "High", "P2": "Medium"}.get(prio, "Medium")


def _priority_to_linear(prio: str) -> int:
    # Linear: 1 = Urgent, 2 = High, 3 = Medium, 4 = Low
    return {"P0": 1, "P1": 2, "P2": 3}.get(prio, 3)


def _adf_doc(lines: list[str]) -> dict[str, Any]:
    """Builds minimal valid Atlassian Document Format (ADF) for Jira Cloud REST v3."""
    return {
        "type": "doc",
        "version": 1,
        "content": [
            {
                "type": "paragraph",
                "content": [{"type": "text", "text": line}],
            }
            for line in lines
            if line.strip()
        ],
    }


def build_jira_bundle(analysis: AnalyzeResponse, project_key: str = "BR") -> dict[str, Any]:
    clean_key = (project_key or "BR").strip().upper()[:10]
    domain_label = analysis.domain_assessment.domain_label
    issues: list[dict[str, Any]] = [
        {
            "fields": {
                "project": {"key": clean_key},
                "issuetype": {"name": "Epic"},
                "summary": f"[BriefReady] {domain_label} — Scope ({analysis.clarity_score}% Clarity)",
                "labels": ["briefready", analysis.domain_assessment.active_domain],
                "description": _adf_doc(
                    [
                        f"Summary: {analysis.draft_brief.project_summary}",
                        f"Original Client Request: \"{analysis.original_request}\"",
                        f"Timeline: {analysis.draft_brief.timeline}",
                        f"Constraints & Budget: {analysis.draft_brief.constraints_and_budget}",
                        f"Ownership: {analysis.draft_brief.content_and_ownership}",
                    ]
                ),
            }
        }
    ]

    for pt in analysis.triaged_points:
        if pt.status != "confirmed":
            continue
        ac_lines = [
            f"- [{ac.status}] {ac.criterion}"
            for ac in analysis.acceptance_criteria
            if ac.requirement_id == pt.id
        ]
        issues.append(
            {
                "fields": {
                    "project": {"key": clean_key},
                    "issuetype": {"name": "Story"},
                    "priority": {"name": "High"},
                    "summary": pt.title[:120],
                    "labels": ["verified", pt.axis, "briefready"],
                    "description": _adf_doc(
                        [
                            pt.detail,
                            f'Source Quote [{pt.span_start}:{pt.span_end}]: "{pt.quote}"' if pt.quote else "",
                            *(["Acceptance Criteria (Pending QA):"] + ac_lines if ac_lines else []),
                        ]
                    ),
                }
            }
        )

    for q in analysis.client_questions:
        if q.status == "answered":
            continue
        issues.append(
            {
                "fields": {
                    "project": {"key": clean_key},
                    "issuetype": {"name": "Task"},
                    "priority": {"name": _priority_to_jira(q.priority)},
                    "summary": f"[{q.priority} Clarify] {q.question[:95]}",
                    "labels": ["client-question", q.priority.lower(), q.axis],
                    "description": _adf_doc(
                        [
                            f"Question: {q.question}",
                            f"Why it matters: {q.why_it_matters}",
                            f"Reason: {q.reason}",
                        ]
                    ),
                }
            }
        )

    # Also build Jira CSV import format
    buf = io.StringIO()
    writer = csv.writer(buf)
    writer.writerow(["Issue Type", "Summary", "Priority", "Labels", "Description"])
    for iss in issues:
        f = iss["fields"]
        desc_text = " | ".join(
            p["content"][0]["text"]
            for p in f["description"]["content"]
            if p.get("content")
        )
        writer.writerow(
            [
                f["issuetype"]["name"],
                f["summary"],
                f.get("priority", {}).get("name", "Medium"),
                ";".join(f.get("labels", [])),
                desc_text,
            ]
        )

    return {
        "target": "jira",
        "project_key": clean_key,
        "issue_count": len(issues),
        "payload": {"issueUpdates": issues},
        "csv": buf.getvalue(),
        "preview_markdown": "\n".join(
            f"- **[{i['fields']['issuetype']['name']}]** {i['fields']['summary']}"
            for i in issues
        ),
    }


def build_linear_bundle(analysis: AnalyzeResponse, team_id: str = "TEAM_ID") -> dict[str, Any]:
    mutations: list[dict[str, Any]] = []
    md_lines: list[str] = [
        f"# Linear Backlog — {analysis.domain_assessment.domain_label} ({analysis.clarity_score}% Clarity)",
        "",
    ]

    for pt in analysis.triaged_points:
        if pt.status != "confirmed":
            continue
        desc_parts = [
            f"**Axis:** `{pt.axis}` | **Status:** Verified",
            f"**Verbatim Source Quote:** `\"{pt.quote}\"` [{pt.span_start}:{pt.span_end}]" if pt.quote else "",
            "",
            pt.detail,
        ]
        acs = [ac for ac in analysis.acceptance_criteria if ac.requirement_id == pt.id]
        if acs:
            desc_parts.append("\n### Acceptance Criteria (DoD)")
            desc_parts.extend(f"- [ ] {ac.criterion} (`{ac.status}`)" for ac in acs)
        description = "\n".join(x for x in desc_parts if x is not None)
        mutations.append(
            {
                "query": "mutation IssueCreate($input: IssueCreateInput!) { issueCreate(input: $input) { success issue { id identifier url } } }",
                "variables": {
                    "input": {
                        "teamId": team_id,
                        "title": pt.title[:120],
                        "description": description,
                        "priority": 2,
                    }
                },
            }
        )
        md_lines.append(f"- [ ] **[Verified · {pt.axis}]** {pt.title}")

    for q in analysis.client_questions:
        if q.status == "answered":
            continue
        mutations.append(
            {
                "query": "mutation IssueCreate($input: IssueCreateInput!) { issueCreate(input: $input) { success issue { id identifier url } } }",
                "variables": {
                    "input": {
                        "teamId": team_id,
                        "title": f"[{q.priority}] Clarify: {q.question[:90]}",
                        "description": f"{q.question}\n\n**Why it matters:** {q.why_it_matters}",
                        "priority": _priority_to_linear(q.priority),
                    }
                },
            }
        )
        md_lines.append(f"- [ ] **[{q.priority} Blocker]** {q.question}")

    return {
        "target": "linear",
        "team_id": team_id,
        "issue_count": len(mutations),
        "payload": {"graphql_mutations": mutations},
        "preview_markdown": "\n".join(md_lines),
    }


def build_notion_bundle(analysis: AnalyzeResponse, database_id: str = "DATABASE_ID") -> dict[str, Any]:
    children: list[dict[str, Any]] = [
        {
            "object": "block",
            "type": "heading_2",
            "heading_2": {
                "rich_text": [{"type": "text", "text": {"content": "Original Client Request (Verbatim)"}}]
            },
        },
        {
            "object": "block",
            "type": "quote",
            "quote": {
                "rich_text": [{"type": "text", "text": {"content": analysis.original_request[:1900]}}]
            },
        },
        {
            "object": "block",
            "type": "heading_2",
            "heading_2": {
                "rich_text": [{"type": "text", "text": {"content": "Verified Requirements & DoD"}}]
            },
        },
    ]

    for pt in analysis.triaged_points:
        if pt.status == "confirmed":
            children.append(
                {
                    "object": "block",
                    "type": "to_do",
                    "to_do": {
                        "checked": False,
                        "rich_text": [
                            {
                                "type": "text",
                                "text": {
                                    "content": f"{pt.title} — Cite: \"{pt.quote}\"" if pt.quote else pt.title
                                },
                            }
                        ],
                    },
                }
            )

    open_qs = [q for q in analysis.client_questions if q.status != "answered"]
    if open_qs:
        children.append(
            {
                "object": "block",
                "type": "heading_2",
                "heading_2": {
                    "rich_text": [{"type": "text", "text": {"content": "Open Client Questions"}}]
                },
            }
        )
        for q in open_qs:
            children.append(
                {
                    "object": "block",
                    "type": "bulleted_list_item",
                    "bulleted_list_item": {
                        "rich_text": [
                            {"type": "text", "text": {"content": f"[{q.priority}] {q.question}"}}
                        ]
                    },
                }
            )

    payload = {
        "parent": {"database_id": database_id},
        "properties": {
            "Name": {
                "title": [
                    {
                        "text": {
                            "content": f"BriefReady: {analysis.domain_assessment.domain_label} ({analysis.clarity_score}%)"
                        }
                    }
                ]
            },
            "Clarity Score": {"number": analysis.clarity_score},
            "Readiness Score": {"number": analysis.readiness_report.overall_score},
            "Status": {"select": {"name": analysis.readiness_report.readiness_label[:60]}},
        },
        "children": children,
    }

    md_lines = [
        f"# Notion Brief Spec — {analysis.domain_assessment.domain_label}",
        f"> {analysis.original_request}",
        "",
        f"**Clarity:** {analysis.clarity_score}% | **Readiness:** {analysis.readiness_report.overall_score}%",
        "",
        "## Confirmed Requirements",
        *[f"- [ ] **{p.title}** — `{p.quote}`" for p in analysis.triaged_points if p.status == "confirmed"],
        "",
        "## Open Questions",
        *[f"- **[{q.priority}]** {q.question}" for q in open_qs],
    ]

    return {
        "target": "notion",
        "database_id": database_id,
        "issue_count": len(children),
        "payload": payload,
        "preview_markdown": "\n".join(md_lines),
    }


def build_integration_export(
    analysis: AnalyzeResponse,
    target: Literal["jira", "linear", "notion"],
    workspace_key: str = "BR",
) -> dict[str, Any]:
    if target == "jira":
        return build_jira_bundle(analysis, project_key=workspace_key or "BR")
    if target == "linear":
        return build_linear_bundle(analysis, team_id=workspace_key or "TEAM_ID")
    return build_notion_bundle(analysis, database_id=workspace_key or "DATABASE_ID")


def _validate_public_https_url(url: str) -> str:
    """Blocks non-HTTPS schemes and private/loopback/reserved IPs to prevent SSRF."""
    parsed = urllib.parse.urlparse(url.strip())
    if parsed.scheme != "https":
        raise ValueError("Only https:// destination URLs are permitted for outbound webhook push.")
    host = parsed.hostname
    if not host:
        raise ValueError("Webhook URL is missing a valid hostname.")
    if host.lower() in ("localhost", "127.0.0.1", "0.0.0.0", "::1") or host.lower().endswith(".local"):
        raise ValueError("Private/loopback hosts are blocked for security.")
    try:
        infos = socket.getaddrinfo(host, parsed.port or 443, type=socket.SOCK_STREAM)
    except socket.gaierror as exc:
        raise ValueError(f"Could not resolve hostname '{host}'.") from exc
    for _, _, _, _, sockaddr in infos:
        ip_str = sockaddr[0]
        ip_obj = ipaddress.ip_address(ip_str)
        if (
            ip_obj.is_private
            or ip_obj.is_loopback
            or ip_obj.is_link_local
            or ip_obj.is_multicast
            or ip_obj.is_reserved
            or ip_obj.is_unspecified
        ):
            raise ValueError("Target hostname resolves to a non-public IP range (blocked).")
    return url.strip()


def push_outbound_webhook(target_url: str, payload: dict[str, Any]) -> dict[str, Any]:
    """Safely pushes formatted integration payload over verified public HTTPS."""
    safe_url = _validate_public_https_url(target_url)
    data = json.dumps(payload).encode("utf-8")
    req = urllib.request.Request(
        safe_url,
        data=data,
        method="POST",
        headers={
            "Content-Type": "application/json",
            "User-Agent": "BriefReady-SVIDIA/3.0",
        },
    )
    try:
        with urllib.request.urlopen(req, timeout=8.0) as resp:
            status_code = getattr(resp, "status", 200)
            body_preview = resp.read(512).decode("utf-8", errors="replace")
            return {
                "ok": 200 <= status_code < 300,
                "status_code": status_code,
                "response_preview": body_preview,
            }
    except urllib.error.HTTPError as exc:
        return {
            "ok": False,
            "status_code": exc.code,
            "response_preview": f"Remote HTTP error: {exc.reason}",
        }
    except (urllib.error.URLError, TimeoutError) as exc:
        return {
            "ok": False,
            "status_code": 0,
            "response_preview": f"Connection failed: {exc}",
        }
