"""Camada de Pub/Sub.

Por padrão usa fakeredis (in-process, sem servidor externo). Defina
USE_REAL_REDIS=true + REDIS_URL para usar Redis real sem mudar o resto do código.

Importante: com fakeredis o Pub/Sub vive no processo, então rode o Uvicorn com
um único worker.
"""
import json
from collections.abc import AsyncIterator

from .config import settings


class EventBus:
    def __init__(self) -> None:
        self._redis = None

    async def _client(self):
        if self._redis is None:
            if settings.USE_REAL_REDIS:
                import redis.asyncio as redis

                self._redis = redis.from_url(
                    settings.REDIS_URL, decode_responses=True
                )
            else:
                import fakeredis.aioredis as fakeredis

                self._redis = fakeredis.FakeRedis(decode_responses=True)
        return self._redis

    async def publish(self, channel: str, message: dict) -> None:
        client = await self._client()
        await client.publish(channel, json.dumps(message, default=str))

    async def subscribe(self, channel: str) -> AsyncIterator[dict]:
        client = await self._client()
        pubsub = client.pubsub()
        await pubsub.subscribe(channel)
        try:
            async for raw in pubsub.listen():
                if not raw or raw.get("type") != "message":
                    continue
                yield json.loads(raw["data"])
        finally:
            await pubsub.unsubscribe(channel)
            await pubsub.aclose()


event_bus = EventBus()
