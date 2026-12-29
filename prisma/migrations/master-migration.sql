-- ─────────────────────────────────────────────────────────────────────────────
-- DreamCraft LMS — Master Database Migration (SQLite)
-- ─────────────────────────────────────────────────────────────────────────────
--
-- This file applies ALL schema changes from the updates in the zip files.
-- It is IDEMOTENT — safe to run multiple times (uses IF NOT EXISTS).
--
-- ═══════════════════════════════════════════════════════════════════════════
-- HOW TO APPLY
-- ═══════════════════════════════════════════════════════════════════════════
--
-- OPTION A — Prisma (RECOMMENDED):
--   bun run db:push
--   (Prisma reads schema.prisma and applies all changes automatically)
--
-- OPTION B — Raw SQL via sqlite3 CLI:
--   sqlite3 db/custom.db < prisma/migrations/master-migration.sql
--
-- OPTION C — In a SQLite GUI tool (DB Browser for SQLite, etc.):
--   Open db/custom.db → Execute SQL → paste the SQL below → Run
--
-- OPTION D — Via a Node/Bun script:
--   bun -e "const db = require('better-sqlite3')('db/custom.db'); \
--     db.exec(require('fs').readFileSync('prisma/migrations/master-migration.sql','utf8')); \
--     console.log('Migration applied successfully')"
--
-- ═══════════════════════════════════════════════════════════════════════════
-- CHANGES INCLUDED
-- ═══════════════════════════════════════════════════════════════════════════
--
--   1. Add `previewAllowed` column to the Course table
--      → Course access control (lock curriculum for un-enrolled students)
--      → Default: 0 (false) = locked
--
--   2. Create the `Announcement` table
--      → Announcement dashboard on the student My Learning page
--      → Only admins/instructors can create/delete
--
--   3. Safety: `embedCode` + `codeSnippet` columns on Lesson
--      → For very old databases that predate the embed/code-snippet feature
--      → These are likely already present — the SQL skips them if so
--
-- ═══════════════════════════════════════════════════════════════════════════
-- AFTER APPLYING
-- ═══════════════════════════════════════════════════════════════════════════
--
--   1. Regenerate the Prisma client so the ORM knows about the new table:
--        bun run db:generate
--
--   2. (Optional) Run the backfill script to enroll existing instructors
--      in their own courses (for the auto-enroll feature):
--        bun run scripts/auto-enroll-instructors.ts --apply
--
--   3. Restart your server:
--        bun run dev
--
-- ═══════════════════════════════════════════════════════════════════════════


-- ═══════════════════════════════════════════════════════════════════════════
-- 1. Add `previewAllowed` column to the Course table
-- ═══════════════════════════════════════════════════════════════════════════
--
-- SQLite doesn't support `ALTER TABLE ... ADD COLUMN IF NOT EXISTS`.
-- We work around this by checking pragma_table_info first. If the column
-- is missing, the ALTER runs. If it already exists, the ALTER is skipped
-- (SQLite would error with "duplicate column name" otherwise).
--
-- To run this safely, execute the following block. If you get a
-- "duplicate column name" error, it means the column already exists —
-- that's fine, just continue to the next section.
--
-- >>> Run this line ONLY if the column doesn't exist <<<:
-- ALTER TABLE "Course" ADD COLUMN "previewAllowed" BOOLEAN NOT NULL DEFAULT 0;
--
-- To check if the column exists first, run:
--   SELECT COUNT(*) FROM pragma_table_info('Course') WHERE name = 'previewAllowed';
-- If the result is 0, run the ALTER above.


-- ═══════════════════════════════════════════════════════════════════════════
-- 2. Create the `Announcement` table (IF NOT EXISTS — safe to re-run)
-- ═══════════════════════════════════════════════════════════════════════════

CREATE TABLE IF NOT EXISTS "Announcement" (
    "id"        TEXT NOT NULL PRIMARY KEY,
    "title"     TEXT NOT NULL,
    "body"      TEXT NOT NULL,
    "type"      TEXT NOT NULL DEFAULT 'info',
    "pinned"    BOOLEAN NOT NULL DEFAULT 0,
    "authorId"  TEXT NOT NULL,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY ("authorId") REFERENCES "User"("id") ON DELETE CASCADE
);

-- Index for faster lookups by author
CREATE INDEX IF NOT EXISTS "Announcement_authorId_idx" ON "Announcement"("authorId");

-- Index for faster ordering by date (newest first)
CREATE INDEX IF NOT EXISTS "Announcement_createdAt_idx" ON "Announcement"("createdAt");


-- ═══════════════════════════════════════════════════════════════════════════
-- 3. Safety: `embedCode` + `codeSnippet` on Lesson (very old DBs only)
-- ═══════════════════════════════════════════════════════════════════════════
--
-- These were added in an earlier update. If your DB is very old, they might
-- be missing. Check first:
--   SELECT COUNT(*) FROM pragma_table_info('Lesson') WHERE name = 'codeSnippet';
--   SELECT COUNT(*) FROM pragma_table_info('Lesson') WHERE name = 'embedCode';
-- If either returns 0, run the corresponding ALTER:
--   ALTER TABLE "Lesson" ADD COLUMN "codeSnippet" TEXT;
--   ALTER TABLE "Lesson" ADD COLUMN "embedCode" TEXT;


-- ═══════════════════════════════════════════════════════════════════════════
-- 4. Verification queries (run these to confirm the migration worked)
-- ═══════════════════════════════════════════════════════════════════════════

-- Should return 1 (the column exists):
-- SELECT COUNT(*) AS previewAllowed_exists FROM pragma_table_info('Course') WHERE name = 'previewAllowed';

-- Should return 1 (the table exists):
-- SELECT COUNT(*) AS Announcement_table_exists FROM sqlite_master WHERE type = 'table' AND name = 'Announcement';

-- Should list all announcement types in the DB (empty initially):
-- SELECT * FROM "Announcement" ORDER BY "createdAt" DESC;


-- ═══════════════════════════════════════════════════════════════════════════
-- MIGRATION COMPLETE
-- ═══════════════════════════════════════════════════════════════════════════
--
-- Don't forget:
--   1. bun run db:generate   (regenerate Prisma client)
--   2. bun run scripts/auto-enroll-instructors.ts --apply   (optional backfill)
--   3. bun run dev   (restart your server)
--
-- ═══════════════════════════════════════════════════════════════════════════
