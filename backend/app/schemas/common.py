from datetime import UTC, datetime
from typing import Annotated

from pydantic import AfterValidator


def _as_utc(value: datetime) -> datetime:
    """Timestamps are stored in UTC; SQLite drops the offset, so restore it before sending."""
    return value.replace(tzinfo=UTC) if value.tzinfo is None else value.astimezone(UTC)


# Always serialised with an explicit offset, e.g. 2026-01-01T10:00:00Z, so browsers
# never read a UTC time as local time.
UTCDateTime = Annotated[datetime, AfterValidator(_as_utc)]
