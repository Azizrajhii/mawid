"""The clinic's local time. Everything is stored and compared as naive Africa/Tunis datetimes."""
import os
from datetime import datetime
from zoneinfo import ZoneInfo

TUNIS = ZoneInfo("Africa/Tunis")


def now() -> datetime:
    """MAWID_NOW freezes the clock so tests and the evaluation are reproducible."""
    if fixed := os.getenv("MAWID_NOW"):
        return datetime.fromisoformat(fixed)
    return datetime.now(TUNIS).replace(tzinfo=None, microsecond=0)
