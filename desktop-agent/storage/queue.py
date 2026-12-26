"""Durable, bounded local queue (SQLite) so telemetry survives server outages and restarts."""
import json
import sqlite3
import threading
import time

from core.config import home_dir


class EventQueue:
    def __init__(self, path=None, max_batches: int = 2000):
        self.max = max_batches
        self._lock = threading.Lock()
        self._db = sqlite3.connect(str(path or home_dir() / "queue.db"), check_same_thread=False)
        self._db.execute("CREATE TABLE IF NOT EXISTS q (id INTEGER PRIMARY KEY AUTOINCREMENT, ts REAL NOT NULL, priority INTEGER NOT NULL, body TEXT NOT NULL)")
        self._db.commit()

    def put(self, payload: dict, priority: int = 0) -> None:
        """priority 1 = security events (USB), kept longest when the queue overflows."""
        with self._lock:
            self._db.execute("INSERT INTO q (ts, priority, body) VALUES (?, ?, ?)", (time.time(), priority, json.dumps(payload)))
            over = self.size_unlocked() - self.max
            if over > 0:  # drop the oldest low-priority batches first, then the oldest of anything
                self._db.execute("DELETE FROM q WHERE id IN (SELECT id FROM q ORDER BY priority ASC, id ASC LIMIT ?)", (over,))
            self._db.commit()

    def size_unlocked(self) -> int:
        return self._db.execute("SELECT COUNT(*) FROM q").fetchone()[0]

    def size(self) -> int:
        with self._lock:
            return self.size_unlocked()

    def peek(self, n: int = 1) -> list[tuple[int, dict]]:
        with self._lock:
            rows = self._db.execute("SELECT id, body FROM q ORDER BY id ASC LIMIT ?", (n,)).fetchall()
        return [(i, json.loads(b)) for i, b in rows]

    def delete(self, ids: list[int]) -> None:
        with self._lock:
            self._db.executemany("DELETE FROM q WHERE id = ?", [(i,) for i in ids])
            self._db.commit()

    def close(self) -> None:
        self._db.close()
