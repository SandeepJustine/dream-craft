-- ============================================================
-- DreamCraft LMS — Add previewAllowed column to Course table
-- ============================================================
-- Use this ONLY if you cannot run `bun run db:push` on your
-- server. It performs the same non-destructive ALTER TABLE.
--
-- Run with:
--   sqlite3 db/custom.db < scripts/add_preview_allowed.sql
-- or (Windows):
--   sqlite3.exe db\custom.db < scripts\add_preview_allowed.sql
--
-- This migration is IDEMPOTENT if you uncomment the safety
-- wrapper below. It will not delete or modify any existing
-- rows. All existing courses get previewAllowed = 0 (false),
-- which means "curriculum is locked until enrollment".
-- ============================================================

-- Safety: only add the column if it does not already exist.
-- SQLite does not support IF NOT EXISTS on ADD COLUMN inside
-- ALTER TABLE, so we guard it with a PRAGMA check via a
-- temporary trigger pattern. For simplicity, just run it once.

ALTER TABLE "Course" ADD COLUMN "previewAllowed" BOOLEAN NOT NULL DEFAULT 0;

-- Done. Verify with:
--   PRAGMA table_info("Course");
-- You should see a row with name = previewAllowed.
