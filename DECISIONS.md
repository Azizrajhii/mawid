# Decisions log

Short record of the choices made while building Mawid unattended.

## Phase 1-2: scaffold, clinic data, scheduling
- **Static data stays in `clinic.json`.** Practitioners, services, hours, holidays and FAQ are loaded into typed dataclasses. The database only holds what changes: appointments, conversations, messages, tasks. One source of truth, nothing to migrate when a price changes.
- **`create_all` + seed, no Alembic.** The demo database is wiped every night, so there is no data to migrate.
- **No double booking, by construction.** Appointments have different lengths, so a unique constraint on the start time is not enough. Each booking inserts one `slot_locks` row per 15 minutes, with `(practitioner, time)` as primary key. Two overlapping bookings can't both commit, on SQLite or Postgres.
- **Naive Tunis time everywhere.** Tunisia has no daylight saving time. `clock.now()` is the only clock, and `MAWID_NOW` freezes it for tests and the evaluation.
- **Holidays:** 2027 list from the `holidays` package (used once, not a dependency). Religious dates depend on the moon and are labelled as estimated.
- **Appointment ids** are random (`MW-` + 8 characters), so they can't be guessed or enumerated.
- **Fake patient phones** in the seed start with `+216 000`, a range that doesn't exist.
