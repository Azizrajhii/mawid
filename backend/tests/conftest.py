import os
import sys
import tempfile
from collections.abc import Iterator
from pathlib import Path

# Isolated database, frozen clock and offline model, set before the app modules read their config.
# TEST_DATABASE_URL runs the same suite on Postgres. Its tables are dropped: use an empty database.
os.environ["DATABASE_URL"] = os.environ.get("TEST_DATABASE_URL") or f"sqlite:///{Path(tempfile.mkdtemp(prefix='mawid-test-')).as_posix()}/test.sqlite"
os.environ["MAWID_NOW"] = "2027-01-04T09:00:00"  # a Monday
os.environ["LLM_PROVIDER"] = "fake"
os.environ["CRON_SECRET"] = "test-cron"
for name in ("TOKEN", "PHONE_NUMBER_ID", "VERIFY_TOKEN", "APP_SECRET"):
    os.environ[f"WHATSAPP_{name}"] = f"test-{name.lower()}"
sys.path.insert(0, str(Path(__file__).resolve().parent.parent))

import pytest  # noqa: E402
from sqlalchemy.orm import Session  # noqa: E402

from app.db import Base, SessionLocal, engine  # noqa: E402


@pytest.fixture()
def db() -> Iterator[Session]:
    """An empty database: tests that need the demo agenda call reset_demo."""
    Base.metadata.drop_all(engine)
    Base.metadata.create_all(engine)
    with SessionLocal() as session:
        yield session
