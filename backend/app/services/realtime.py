"""In-process pub/sub for WebSocket clients, partitioned by organization (tenant isolation)."""
import asyncio
import uuid


class Hub:
    def __init__(self) -> None:
        self._subs: dict[uuid.UUID, set[asyncio.Queue]] = {}
        self._loop: asyncio.AbstractEventLoop | None = None

    def subscribe(self, org_id: uuid.UUID) -> asyncio.Queue:
        self._loop = asyncio.get_running_loop()
        q: asyncio.Queue = asyncio.Queue(maxsize=100)
        self._subs.setdefault(org_id, set()).add(q)
        return q

    def unsubscribe(self, org_id: uuid.UUID, q: asyncio.Queue) -> None:
        self._subs.get(org_id, set()).discard(q)

    def publish(self, org_id: uuid.UUID, event: dict) -> None:
        """Thread-safe; called from sync request handlers. Events carry ids only, never sensitive content."""
        loop = self._loop
        if loop is None or loop.is_closed() or org_id not in self._subs:
            return

        def _put() -> None:
            for q in list(self._subs.get(org_id, ())):
                if not q.full():
                    q.put_nowait(event)

        loop.call_soon_threadsafe(_put)


hub = Hub()
