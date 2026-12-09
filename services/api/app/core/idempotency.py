import hashlib
import json
from typing import Any

from redis.asyncio import Redis
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.config import get_settings
from app.db.models import WebhookIngestionAudit


class IdempotencyGuard:
    """
    Distributed idempotency & webhook deduplication guard.
    Uses Redis when available and falls back seamlessly to an in-process bounded cache.
    """

    def __init__(self, ttl_seconds: int = 3600, max_memory_entries: int = 2048) -> None:
        self.ttl_seconds = ttl_seconds
        self.max_memory_entries = max_memory_entries
        self._memory_cache: dict[str, dict[str, Any]] = {}
        self._redis: Redis | None = None
        self._redis_checked = False

    async def _get_redis(self) -> Redis | None:
        if self._redis_checked:
            return self._redis
        self._redis_checked = True
        settings = get_settings()
        try:
            client = Redis.from_url(settings.redis_url, decode_responses=True, socket_timeout=0.4)
            await client.ping()
            self._redis = client
        except Exception:
            self._redis = None
        return self._redis

    @staticmethod
    def _compose_key(namespace: str, idempotency_key: str) -> str:
        return f"aegis:idem:{namespace}:{idempotency_key}"

    async def get_cached_response(self, namespace: str, idempotency_key: str) -> dict[str, Any] | None:
        cache_key = self._compose_key(namespace, idempotency_key)
        redis_client = await self._get_redis()
        if redis_client is not None:
            try:
                raw = await redis_client.get(cache_key)
                if raw:
                    return json.loads(raw)
            except Exception:
                pass
        return self._memory_cache.get(cache_key)

    async def store_response(
        self, namespace: str, idempotency_key: str, payload: dict[str, Any]
    ) -> None:
        cache_key = self._compose_key(namespace, idempotency_key)
        redis_client = await self._get_redis()
        if redis_client is not None:
            try:
                await redis_client.setex(cache_key, self.ttl_seconds, json.dumps(payload))
            except Exception:
                pass
        if len(self._memory_cache) >= self.max_memory_entries:
            oldest_key = next(iter(self._memory_cache))
            self._memory_cache.pop(oldest_key, None)
        self._memory_cache[cache_key] = payload

    def clear_memory(self) -> None:
        self._memory_cache.clear()


idempotency_guard = IdempotencyGuard()


async def ingest_webhook_idempotent(
    session: AsyncSession,
    *,
    source_partner: str,
    idempotency_key: str,
    payload: dict[str, Any],
) -> tuple[str, WebhookIngestionAudit]:
    """
    Guarantee exactly-once webhook processing backed by PostgreSQL/SQLite unique constraints.
    Returns (action, audit_row) where action is COMMITTED, DEDUPED, or QUARANTINED.
    """
    payload_sha256 = hashlib.sha256(
        json.dumps(payload, sort_keys=True, separators=(",", ":")).encode("utf-8")
    ).hexdigest()

    existing = (
        await session.execute(
            select(WebhookIngestionAudit).where(
                WebhookIngestionAudit.idempotency_key == idempotency_key
            )
        )
    ).scalar_one_or_none()

    if existing is not None:
        if existing.payload_sha256 == payload_sha256:
            return "DEDUPED", existing
        return "QUARANTINED", existing

    audit = WebhookIngestionAudit(
        source_partner=source_partner,
        idempotency_key=idempotency_key,
        payload_sha256=payload_sha256,
        guard_action="COMMITTED",
    )
    session.add(audit)
    await session.flush()
    return "COMMITTED", audit
