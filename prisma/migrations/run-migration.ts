#!/usr/bin/env bun
/**
 * DreamCraft LMS — Master Database Migration Script
 *
 * This script applies ALL schema changes from the zip-file updates to your
 * existing database. It is IDEMOTENT — safe to run multiple times.
 *
 * Run it with:
 *   bun run prisma/migrations/run-migration.ts
 *
 * Or via npx:
 *   bunx bun run prisma/migrations/run-migration.ts
 *
 * What it does:
 *   1. Adds the `previewAllowed` column to the Course table (if missing)
 *   2. Creates the `Announcement` table (if missing)
 *   3. Adds `embedCode` + `codeSnippet` to the Lesson table (if missing —
 *      for very old databases)
 *   4. Creates indexes on the Announcement table
 *
 * After running this script:
 *   1. Regenerate the Prisma client:  bun run db:generate
 *   2. (Optional) Backfill enrollments:  bun run scripts/auto-enroll-instructors.ts --apply
 *   3. Restart your server:  bun run dev
 */

import { PrismaClient } from '@prisma/client'

const db = new PrismaClient()

async function columnExists(table: string, column: string): Promise<boolean> {
  const result = await db.$queryRawUnsafe(
    `SELECT COUNT(*) as count FROM pragma_table_info('${table}') WHERE name = '${column}'`
  ) as Array<{ count: bigint }>
  return Number(result[0].count) > 0
}

async function tableExists(table: string): Promise<boolean> {
  const result = await db.$queryRawUnsafe(
    `SELECT COUNT(*) as count FROM sqlite_master WHERE type = 'table' AND name = '${table}'`
  ) as Array<{ count: bigint }>
  return Number(result[0].count) > 0
}

async function main() {
  console.log('═══════════════════════════════════════════════════════════════')
  console.log('  DreamCraft LMS — Master Database Migration')
  console.log('═══════════════════════════════════════════════════════════════\n')

  // ─── 1. Add `previewAllowed` to Course ───────────────────────────────
  console.log('1. Checking Course.previewAllowed column...')
  if (await columnExists('Course', 'previewAllowed')) {
    console.log('   ✓ Already exists — skipping')
  } else {
    console.log('   → Adding previewAllowed column...')
    await db.$executeRawUnsafe('ALTER TABLE "Course" ADD COLUMN "previewAllowed" BOOLEAN NOT NULL DEFAULT 0')
    console.log('   ✓ Added (default: false = locked)')
  }

  // ─── 2. Create the Announcement table ────────────────────────────────
  console.log('\n2. Checking Announcement table...')
  if (await tableExists('Announcement')) {
    console.log('   ✓ Already exists — skipping')
  } else {
    console.log('   → Creating Announcement table...')
    await db.$executeRawUnsafe(`
      CREATE TABLE "Announcement" (
        "id"        TEXT NOT NULL PRIMARY KEY,
        "title"     TEXT NOT NULL,
        "body"      TEXT NOT NULL,
        "type"      TEXT NOT NULL DEFAULT 'info',
        "pinned"    BOOLEAN NOT NULL DEFAULT 0,
        "authorId"  TEXT NOT NULL,
        "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
        "updatedAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
        FOREIGN KEY ("authorId") REFERENCES "User"("id") ON DELETE CASCADE
      )
    `)
    console.log('   ✓ Created')
  }

  // ─── 3. Create indexes on Announcement ───────────────────────────────
  console.log('\n3. Checking Announcement indexes...')
  try {
    await db.$executeRawUnsafe('CREATE INDEX IF NOT EXISTS "Announcement_authorId_idx" ON "Announcement"("authorId")')
    await db.$executeRawUnsafe('CREATE INDEX IF NOT EXISTS "Announcement_createdAt_idx" ON "Announcement"("createdAt")')
    console.log('   ✓ Indexes ready (authorId + createdAt)')
  } catch {
    console.log('   ✓ Indexes already exist')
  }

  // ─── 4. Safety: embedCode + codeSnippet on Lesson ────────────────────
  console.log('\n4. Checking Lesson.embedCode + Lesson.codeSnippet...')
  if (await columnExists('Lesson', 'codeSnippet')) {
    console.log('   ✓ codeSnippet already exists — skipping')
  } else {
    console.log('   → Adding codeSnippet column...')
    await db.$executeRawUnsafe('ALTER TABLE "Lesson" ADD COLUMN "codeSnippet" TEXT')
    console.log('   ✓ Added')
  }
  if (await columnExists('Lesson', 'embedCode')) {
    console.log('   ✓ embedCode already exists — skipping')
  } else {
    console.log('   → Adding embedCode column...')
    await db.$executeRawUnsafe('ALTER TABLE "Lesson" ADD COLUMN "embedCode" TEXT')
    console.log('   ✓ Added')
  }

  // ─── Summary ─────────────────────────────────────────────────────────
  console.log('\n═══════════════════════════════════════════════════════════════')
  console.log('  ✓ Migration complete!')
  console.log('═══════════════════════════════════════════════════════════════')
  console.log('\nNext steps:')
  console.log('  1. Regenerate Prisma client:  bun run db:generate')
  console.log('  2. (Optional) Backfill:       bun run scripts/auto-enroll-instructors.ts --apply')
  console.log('  3. Restart your server:       bun run dev')
  console.log('')
}

main()
  .catch((e) => {
    console.error('\n✗ Migration failed:', e.message)
    process.exit(1)
  })
  .finally(() => db.$disconnect())
