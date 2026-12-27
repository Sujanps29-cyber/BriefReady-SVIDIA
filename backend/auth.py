"""Secure salted PBKDF2-HMAC-SHA256 authentication & session tokens backed by MongoDB Atlas / SQLite."""

from __future__ import annotations

from datetime import datetime, timedelta, timezone
import hashlib
import hmac
import secrets
import uuid
from typing import Any

from pymongo.errors import DuplicateKeyError, PyMongoError

from backend.database import _ensure_sqlite, get_db, is_mongo_live, log_audit_event

SESSION_TTL_DAYS = 7
PBKDF2_ROUNDS = 210_000
DEMO_JUDGE_EMAIL = "demo@briefready.app"
DEMO_JUDGE_PASSWORD = "Demo@2026"
DEMO_JUDGE_NAME = "Judge Demo"
DEMO_JUDGE_ROLE = "Hackathon Judge"


def ensure_demo_account() -> None:
    """Idempotently seeds the public Judge Demo account for evaluation guidelines."""
    pwd_hash = _hash_password(DEMO_JUDGE_PASSWORD)
    now = datetime.now(timezone.utc)
    demo_id = "usr-judge-demo"

    if is_mongo_live():
        db = get_db()
        if db is not None:
            try:
                existing = db.users.find_one({"email": DEMO_JUDGE_EMAIL}, {"_id": 1})
                if not existing:
                    db.users.insert_one(
                        {
                            "id": demo_id,
                            "full_name": DEMO_JUDGE_NAME,
                            "email": DEMO_JUDGE_EMAIL,
                            "role": DEMO_JUDGE_ROLE,
                            "password_hash": pwd_hash,
                            "created_at": now,
                        }
                    )
            except PyMongoError:
                pass

    conn = _ensure_sqlite()
    try:
        existing_row = conn.execute(
            "SELECT id FROM users WHERE email = ?",
            (DEMO_JUDGE_EMAIL,),
        ).fetchone()
        if not existing_row:
            conn.execute(
                "INSERT INTO users (id, full_name, email, role, password_hash, created_at) VALUES (?, ?, ?, ?, ?, ?)",
                (demo_id, DEMO_JUDGE_NAME, DEMO_JUDGE_EMAIL, DEMO_JUDGE_ROLE, pwd_hash, now.isoformat()),
            )
            conn.commit()
    finally:
        conn.close()


def _hash_password(password: str, salt: str | None = None) -> str:
    use_salt = salt or secrets.token_hex(16)
    digest = hashlib.pbkdf2_hmac(
        "sha256",
        password.encode("utf-8"),
        use_salt.encode("utf-8"),
        PBKDF2_ROUNDS,
    ).hex()
    return f"pbkdf2_sha256${PBKDF2_ROUNDS}${use_salt}${digest}"


def _verify_password(password: str, stored_hash: str) -> bool:
    try:
        _, rounds_str, salt, expected = stored_hash.split("$", 3)
        digest = hashlib.pbkdf2_hmac(
            "sha256",
            password.encode("utf-8"),
            salt.encode("utf-8"),
            int(rounds_str),
        ).hex()
        return hmac.compare_digest(digest, expected)
    except (ValueError, TypeError):
        return False


def _create_session(user_id: str) -> str:
    token = secrets.token_urlsafe(32)
    now = datetime.now(timezone.utc)
    expires = now + timedelta(days=SESSION_TTL_DAYS)

    if is_mongo_live():
        db = get_db()
        if db is not None:
            try:
                db.sessions.insert_one(
                    {
                        "token": token,
                        "user_id": user_id,
                        "created_at": now,
                        "expires_at": expires,
                    }
                )
                return token
            except PyMongoError:
                pass

    conn = _ensure_sqlite()
    conn.execute(
        "INSERT INTO sessions (token, user_id, expires_at, created_at) VALUES (?, ?, ?, ?)",
        (token, user_id, expires.isoformat(), now.isoformat()),
    )
    conn.commit()
    conn.close()
    return token


def register_user(full_name: str, email: str, password: str, role: str = "Freelancer") -> dict[str, Any]:
    clean_email = email.strip().lower()
    clean_name = full_name.strip()
    clean_role = role.strip() or "Freelancer"
    user_id = f"usr-{uuid.uuid4().hex[:10]}"
    pwd_hash = _hash_password(password)
    now = datetime.now(timezone.utc)

    if is_mongo_live():
        db = get_db()
        if db is not None:
            try:
                db.users.insert_one(
                    {
                        "id": user_id,
                        "full_name": clean_name,
                        "email": clean_email,
                        "role": clean_role,
                        "password_hash": pwd_hash,
                        "created_at": now,
                    }
                )
                token = _create_session(user_id)
                log_audit_event("auth_register", user_id=user_id, email=clean_email, details={"role": clean_role})
                return {
                    "token": token,
                    "storage": "mongodb_atlas",
                    "user": {"id": user_id, "full_name": clean_name, "email": clean_email, "role": clean_role},
                }
            except DuplicateKeyError:
                raise ValueError("An account with this email already exists.")
            except PyMongoError:
                pass

    conn = _ensure_sqlite()
    existing = conn.execute("SELECT id FROM users WHERE email = ?", (clean_email,)).fetchone()
    if existing:
        conn.close()
        raise ValueError("An account with this email already exists.")
    conn.execute(
        "INSERT INTO users (id, full_name, email, role, password_hash, created_at) VALUES (?, ?, ?, ?, ?, ?)",
        (user_id, clean_name, clean_email, clean_role, pwd_hash, now.isoformat()),
    )
    conn.commit()
    conn.close()
    token = _create_session(user_id)
    log_audit_event("auth_register", user_id=user_id, email=clean_email, details={"role": clean_role})
    return {
        "token": token,
        "storage": "sqlite_fallback",
        "user": {"id": user_id, "full_name": clean_name, "email": clean_email, "role": clean_role},
    }


def authenticate_user(email: str, password: str) -> dict[str, Any]:
    clean_email = email.strip().lower()
    user_doc: dict[str, Any] | None = None
    storage = "sqlite_fallback"

    if is_mongo_live():
        db = get_db()
        if db is not None:
            try:
                found = db.users.find_one({"email": clean_email})
                if found:
                    user_doc = found
                    storage = "mongodb_atlas"
            except PyMongoError:
                pass

    if user_doc is None:
        conn = _ensure_sqlite()
        row = conn.execute(
            "SELECT id, full_name, email, role, password_hash FROM users WHERE email = ?",
            (clean_email,),
        ).fetchone()
        conn.close()
        if row:
            user_doc = dict(row)

    if not user_doc or not _verify_password(password, user_doc["password_hash"]):
        raise ValueError("Invalid email or password.")

    token = _create_session(user_doc["id"])
    log_audit_event("auth_login", user_id=user_doc["id"], email=clean_email)
    return {
        "token": token,
        "storage": storage,
        "user": {
            "id": user_doc["id"],
            "full_name": user_doc["full_name"],
            "email": user_doc["email"],
            "role": user_doc["role"],
        },
    }


def get_session_user(token: str | None) -> dict[str, Any] | None:
    if not token:
        return None
    now = datetime.now(timezone.utc)

    if is_mongo_live():
        db = get_db()
        if db is not None:
            try:
                sess = db.sessions.find_one({"token": token})
                if sess:
                    exp = sess.get("expires_at")
                    if exp and exp.tzinfo is None:
                        exp = exp.replace(tzinfo=timezone.utc)
                    if exp and exp > now:
                        u = db.users.find_one({"id": sess["user_id"]}, {"_id": 0, "password_hash": 0})
                        if u:
                            return u
            except PyMongoError:
                pass

    conn = _ensure_sqlite()
    sess = conn.execute(
        "SELECT user_id, expires_at FROM sessions WHERE token = ?",
        (token,),
    ).fetchone()
    if not sess:
        conn.close()
        return None
    try:
        exp = datetime.fromisoformat(sess["expires_at"])
        if exp <= now:
            conn.execute("DELETE FROM sessions WHERE token = ?", (token,))
            conn.commit()
            conn.close()
            return None
    except ValueError:
        conn.close()
        return None

    u = conn.execute(
        "SELECT id, full_name, email, role FROM users WHERE id = ?",
        (sess["user_id"],),
    ).fetchone()
    conn.close()
    return dict(u) if u else None


def revoke_session(token: str | None) -> None:
    if not token:
        return
    if is_mongo_live():
        db = get_db()
        if db is not None:
            try:
                db.sessions.delete_one({"token": token})
            except PyMongoError:
                pass
    conn = _ensure_sqlite()
    conn.execute("DELETE FROM sessions WHERE token = ?", (token,))
    conn.commit()
    conn.close()
