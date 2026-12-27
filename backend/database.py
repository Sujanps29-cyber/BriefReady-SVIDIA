"""MongoDB Atlas connection, indexes, health check, and automatic local SQLite fallback."""

from __future__ import annotations

from datetime import datetime, timezone
import json
import os
from pathlib import Path
import sqlite3
from urllib.parse import quote, unquote
import uuid
import time
from typing import Any

from dotenv import load_dotenv
from pymongo import ASCENDING, DESCENDING, MongoClient
from pymongo.database import Database
from pymongo.errors import PyMongoError


PROJECT_ROOT = Path(__file__).resolve().parent.parent
load_dotenv(PROJECT_ROOT / ".env")

MONGO_URI = (
    os.environ.get("MONGO_URI")
    or os.environ.get("MONGODB_URI")
    or ""
).strip()
MONGO_DB_NAME = os.environ.get("MONGO_DB_NAME", "briefready_svidia").strip() or "briefready_svidia"
LOCAL_SQLITE_PATH = PROJECT_ROOT / "data" / "briefready_local.db"

_client: MongoClient | None = None
_mongo_ready: bool | None = None
_ping_cache: dict[str, Any] = {"ts": 0.0, "result": None}
_PING_CACHE_TTL_SEC = 30.0
_wal_initialized = False


def _ensure_sqlite() -> sqlite3.Connection:
    global _wal_initialized
    LOCAL_SQLITE_PATH.parent.mkdir(parents=True, exist_ok=True)
    conn = sqlite3.connect(LOCAL_SQLITE_PATH, timeout=10.0, check_same_thread=False)
    conn.row_factory = sqlite3.Row
    if not _wal_initialized:
        try:
            conn.execute("PRAGMA journal_mode=WAL;")
            _wal_initialized = True
        except sqlite3.Error:
            pass
    conn.execute(
        """
        CREATE TABLE IF NOT EXISTS users (
            id TEXT PRIMARY KEY,
            full_name TEXT NOT NULL,
            email TEXT UNIQUE NOT NULL,
            role TEXT NOT NULL,
            password_hash TEXT NOT NULL,
            created_at TEXT NOT NULL
        )
        """
    )
    conn.execute(
        """
        CREATE TABLE IF NOT EXISTS sessions (
            token TEXT PRIMARY KEY,
            user_id TEXT NOT NULL,
            expires_at TEXT NOT NULL,
            created_at TEXT NOT NULL
        )
        """
    )
    conn.execute(
        """
        CREATE TABLE IF NOT EXISTS briefs (
            id TEXT PRIMARY KEY,
            user_id TEXT NOT NULL,
            analysis_id TEXT NOT NULL,
            original_request TEXT NOT NULL,
            clarity_score INTEGER NOT NULL,
            payload_json TEXT NOT NULL,
            created_at_utc TEXT NOT NULL
        )
        """
    )
    conn.execute(
        """
        CREATE TABLE IF NOT EXISTS audit_logs (
            id TEXT PRIMARY KEY,
            action TEXT NOT NULL,
            user_id TEXT,
            email TEXT,
            details_json TEXT NOT NULL,
            created_at_utc TEXT NOT NULL
        )
        """
    )
    conn.execute(
        """
        CREATE TABLE IF NOT EXISTS shared_briefs (
            token TEXT PRIMARY KEY,
            status TEXT NOT NULL,
            payload_json TEXT NOT NULL,
            created_at_utc TEXT NOT NULL,
            updated_at_utc TEXT NOT NULL
        )
        """
    )
    conn.execute(
        """
        CREATE TABLE IF NOT EXISTS intake_events (
            id TEXT PRIMARY KEY,
            channel TEXT NOT NULL,
            sender TEXT NOT NULL,
            clarity_score INTEGER NOT NULL,
            payload_json TEXT NOT NULL,
            created_at_utc TEXT NOT NULL
        )
        """
    )
    conn.commit()
    return conn


def _sanitize_mongo_uri(raw_uri: str) -> str:
    """Safely RFC-3986 percent-encodes username/password in MongoDB URIs without double-encoding."""
    uri = raw_uri.strip().strip('"').strip("'")
    for scheme in ("mongodb+srv://", "mongodb://"):
        if uri.startswith(scheme):
            rest = uri[len(scheme) :]
            authority, sep, tail = rest.partition("/")
            if "@" in authority:
                userinfo, _, hostpart = authority.rpartition("@")
                if ":" in userinfo:
                    raw_user, _, raw_pass = userinfo.partition(":")
                    safe_user = quote(unquote(raw_user), safe="-._~")
                    safe_pass = quote(unquote(raw_pass), safe="-._~")
                    return f"{scheme}{safe_user}:{safe_pass}@{hostpart}{sep}{tail}"
            break
    return uri


def get_mongo_client() -> MongoClient | None:
    global _client
    raw = MONGO_URI.strip()
    if not raw or "<username>" in raw or "<password>" in raw:
        return None
    if _client is None:
        try:
            clean_uri = _sanitize_mongo_uri(raw)
            _client = MongoClient(
                clean_uri,
                serverSelectionTimeoutMS=3000,
                connectTimeoutMS=3000,
            )
        except PyMongoError:
            _client = None
            return None
    return _client


def get_db() -> Database | None:
    client = get_mongo_client()
    if client is None:
        return None
    return client[MONGO_DB_NAME]


def init_database() -> bool:
    """Initializes MongoDB Atlas indexes when MONGO_URI is live, else local SQLite fallback."""
    global _mongo_ready
    _ensure_sqlite().close()
    try:
        db = get_db()
        if db is None:
            _mongo_ready = False
            return False
        db.command("ping")
        db.users.create_index([("email", ASCENDING)], unique=True)
        db.sessions.create_index([("token", ASCENDING)], unique=True)
        db.sessions.create_index([("expires_at", ASCENDING)], expireAfterSeconds=0)
        db.briefs.create_index([("user_id", ASCENDING), ("created_at_utc", DESCENDING)])
        db.audit_logs.create_index([("created_at_utc", DESCENDING)])
        db.shared_briefs.create_index([("token", ASCENDING)], unique=True)
        db.intake_events.create_index([("created_at_utc", DESCENDING)])
        _mongo_ready = True
        return True
    except PyMongoError:
        _mongo_ready = False
        return False


def is_mongo_live() -> bool:
    if _mongo_ready is None:
        return init_database()
    return bool(_mongo_ready)


def _classify_mongo_error(exc: PyMongoError) -> str:
    msg = str(exc).lower()
    if "bad auth" in msg or "authentication failed" in msg or "code': 8000" in msg:
        return "Atlas authentication failed; running on local SQLite fallback."
    return "Atlas unreachable; running on local SQLite fallback."


def ping_database(force: bool = False) -> dict[str, Any]:
    now = time.monotonic()
    cached = _ping_cache.get("result")
    if not force and cached is not None and (now - float(_ping_cache.get("ts", 0.0))) < _PING_CACHE_TTL_SEC:
        return dict(cached)

    db = get_db()
    if db is not None:
        try:
            db.command("ping")
            res = {
                "connected": True,
                "mode": "mongodb_atlas",
                "database": MONGO_DB_NAME,
            }
        except PyMongoError as exc:
            res = {
                "connected": False,
                "mode": "sqlite_fallback",
                "database": MONGO_DB_NAME,
                "note": _classify_mongo_error(exc),
            }
    else:
        res = {
            "connected": False,
            "mode": "sqlite_fallback",
            "database": "briefready_local.db",
            "note": "Set MONGO_URI in .env to connect MongoDB Atlas.",
        }
    _ping_cache["ts"] = now
    _ping_cache["result"] = res
    return dict(res)


def log_audit_event(
    action: str,
    user_id: str | None = None,
    email: str | None = None,
    details: dict[str, Any] | None = None,
) -> None:
    now = datetime.now(timezone.utc)
    if is_mongo_live():
        db = get_db()
        if db is not None:
            try:
                db.audit_logs.insert_one(
                    {
                        "action": action,
                        "user_id": user_id,
                        "email": email,
                        "details": details or {},
                        "created_at_utc": now,
                    }
                )
                return
            except PyMongoError:
                pass
    try:
        conn = _ensure_sqlite()
        conn.execute(
            "INSERT INTO audit_logs (id, action, user_id, email, details_json, created_at_utc) VALUES (?, ?, ?, ?, ?, ?)",
            (uuid.uuid4().hex, action, user_id, email, json.dumps(details or {}), now.isoformat()),
        )
        conn.commit()
        conn.close()
    except sqlite3.Error:
        pass


# ---------------- Briefs Persistence ----------------

def save_user_brief(user_id: str, brief_payload: dict[str, Any]) -> dict[str, Any]:
    now = datetime.now(timezone.utc)
    brief_id = brief_payload.get("analysis_id") or f"br-{uuid.uuid4().hex[:8]}"
    record = {
        "id": brief_id,
        "user_id": user_id,
        "analysis_id": brief_id,
        "original_request": brief_payload.get("original_request", ""),
        "clarity_score": int(brief_payload.get("clarity_score", 0)),
        "payload": brief_payload,
        "created_at_utc": now.isoformat(),
    }

    if is_mongo_live():
        db = get_db()
        if db is not None:
            try:
                db.briefs.update_one(
                    {"user_id": user_id, "analysis_id": brief_id},
                    {
                        "$set": {
                            "original_request": record["original_request"],
                            "clarity_score": record["clarity_score"],
                            "payload": brief_payload,
                            "created_at_utc": now,
                        }
                    },
                    upsert=True,
                )
                record["storage"] = "mongodb_atlas"
                return record
            except PyMongoError:
                pass

    conn = _ensure_sqlite()
    conn.execute(
        """
        INSERT INTO briefs (id, user_id, analysis_id, original_request, clarity_score, payload_json, created_at_utc)
        VALUES (?, ?, ?, ?, ?, ?, ?)
        ON CONFLICT(id) DO UPDATE SET
            clarity_score=excluded.clarity_score,
            payload_json=excluded.payload_json,
            created_at_utc=excluded.created_at_utc
        """,
        (
            brief_id,
            user_id,
            brief_id,
            record["original_request"],
            record["clarity_score"],
            json.dumps(brief_payload),
            now.isoformat(),
        ),
    )
    conn.commit()
    conn.close()
    record["storage"] = "sqlite_fallback"
    return record


def list_user_briefs(user_id: str, limit: int = 30) -> list[dict[str, Any]]:
    if is_mongo_live():
        db = get_db()
        if db is not None:
            try:
                docs = (
                    db.briefs.find({"user_id": user_id}, {"_id": 0})
                    .sort("created_at_utc", DESCENDING)
                    .limit(limit)
                )
                items: list[dict[str, Any]] = []
                for d in docs:
                    payload = dict(d.get("payload", {}))
                    dt = d.get("created_at_utc")
                    payload["savedAt"] = dt.isoformat() if hasattr(dt, "isoformat") else str(dt or "")
                    payload["storage"] = "mongodb_atlas"
                    items.append(payload)
                return items
            except PyMongoError:
                pass

    conn = _ensure_sqlite()
    rows = conn.execute(
        "SELECT payload_json, created_at_utc FROM briefs WHERE user_id = ? ORDER BY created_at_utc DESC LIMIT ?",
        (user_id, limit),
    ).fetchall()
    conn.close()
    results: list[dict[str, Any]] = []
    for r in rows:
        payload = json.loads(r["payload_json"])
        payload["savedAt"] = r["created_at_utc"]
        payload["storage"] = "sqlite_fallback"
        results.append(payload)
    return results


def delete_user_brief(user_id: str, brief_id: str) -> bool:
    if is_mongo_live():
        db = get_db()
        if db is not None:
            try:
                res = db.briefs.delete_one({"user_id": user_id, "analysis_id": brief_id})
                return res.deleted_count > 0
            except PyMongoError:
                pass

    conn = _ensure_sqlite()
    cur = conn.execute(
        "DELETE FROM briefs WHERE user_id = ? AND analysis_id = ?",
        (user_id, brief_id),
    )
    conn.commit()
    deleted = cur.rowcount > 0
    conn.close()
    return deleted


# ---------------- Shareable Client Clarification & Sign-Off Links ----------------

def create_shared_brief(token: str, doc: dict[str, Any]) -> dict[str, Any]:
    now = datetime.now(timezone.utc)
    record = {
        **doc,
        "token": token,
        "created_at_utc": now.isoformat(),
        "updated_at_utc": now.isoformat(),
    }
    if is_mongo_live():
        db = get_db()
        if db is not None:
            try:
                db.shared_briefs.update_one(
                    {"token": token},
                    {"$set": {**record, "updated_dt": now}},
                    upsert=True,
                )
                record["storage"] = "mongodb_atlas"
                return record
            except PyMongoError:
                pass

    conn = _ensure_sqlite()
    conn.execute(
        """
        INSERT INTO shared_briefs (token, status, payload_json, created_at_utc, updated_at_utc)
        VALUES (?, ?, ?, ?, ?)
        ON CONFLICT(token) DO UPDATE SET
            status=excluded.status,
            payload_json=excluded.payload_json,
            updated_at_utc=excluded.updated_at_utc
        """,
        (token, str(record.get("status", "awaiting_client")), json.dumps(record), now.isoformat(), now.isoformat()),
    )
    conn.commit()
    conn.close()
    record["storage"] = "sqlite_fallback"
    return record


def get_shared_brief(token: str) -> dict[str, Any] | None:
    if is_mongo_live():
        db = get_db()
        if db is not None:
            try:
                doc = db.shared_briefs.find_one({"token": token}, {"_id": 0, "updated_dt": 0})
                if doc:
                    doc["storage"] = "mongodb_atlas"
                    return doc
            except PyMongoError:
                pass

    conn = _ensure_sqlite()
    row = conn.execute(
        "SELECT payload_json FROM shared_briefs WHERE token = ?",
        (token,),
    ).fetchone()
    conn.close()
    if not row:
        return None
    data = json.loads(row["payload_json"])
    data["storage"] = "sqlite_fallback"
    return data


def update_shared_brief(token: str, doc: dict[str, Any]) -> dict[str, Any]:
    return create_shared_brief(token, doc)


# ---------------- Direct Intake Webhook Events ----------------

def save_intake_event(event: dict[str, Any]) -> dict[str, Any]:
    now = datetime.now(timezone.utc)
    event_id = str(event.get("id") or f"in-{uuid.uuid4().hex[:8]}")
    record = {
        **event,
        "id": event_id,
        "created_at_utc": now.isoformat(),
    }
    if is_mongo_live():
        db = get_db()
        if db is not None:
            try:
                db.intake_events.insert_one({**record, "created_dt": now})
                record["storage"] = "mongodb_atlas"
                return record
            except PyMongoError:
                pass

    conn = _ensure_sqlite()
    conn.execute(
        """
        INSERT INTO intake_events (id, channel, sender, clarity_score, payload_json, created_at_utc)
        VALUES (?, ?, ?, ?, ?, ?)
        """,
        (
            event_id,
            str(record.get("channel", "webhook")),
            str(record.get("sender", "Client")),
            int(record.get("clarity_score", 0)),
            json.dumps(record),
            now.isoformat(),
        ),
    )
    conn.commit()
    conn.close()
    record["storage"] = "sqlite_fallback"
    return record


def list_intake_events(limit: int = 25) -> list[dict[str, Any]]:
    if is_mongo_live():
        db = get_db()
        if db is not None:
            try:
                docs = (
                    db.intake_events.find({}, {"_id": 0, "created_dt": 0})
                    .sort("created_at_utc", DESCENDING)
                    .limit(limit)
                )
                return [{**d, "storage": "mongodb_atlas"} for d in docs]
            except PyMongoError:
                pass

    conn = _ensure_sqlite()
    rows = conn.execute(
        "SELECT payload_json FROM intake_events ORDER BY created_at_utc DESC LIMIT ?",
        (limit,),
    ).fetchall()
    conn.close()
    return [{**json.loads(r["payload_json"]), "storage": "sqlite_fallback"} for r in rows]
