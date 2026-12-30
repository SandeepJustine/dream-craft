import { db } from '@/lib/db'

// ─── Official Student Identification ─────────────────────────────────────────
// Every student receives a permanent Student ID the moment they sign up.
// Format: DCI-<enrolment year>-<4-digit sequence>, e.g. DCI-2026-0001.
// The ID replaces the email as the student's official identification on
// transcripts, the profile page and the admin users register. It is:
//   • generated automatically at signup (both register + legacy paths)
//   • backfilled at server boot for any student who is still missing one
//   • unique (checked against the DB; collision-safe sequence search)

const YEAR_PREFIX = 'DCI'
const PAD = 4

export function formatStudentId(year: number, seq: number): string {
  return `${YEAR_PREFIX}-${year}-${String(seq).padStart(PAD, '0')}`
}

export function isValidStudentId(value: string): boolean {
  return /^DCI-\d{4}-\d{4,}$/.test(value)
}

/**
 * Idempotent SQLite schema guard — adds the User.studentId column when the
 * running database predates this feature (e.g. a persisted production data
 * directory). Safe to call on every boot; silently ignores an existing column.
 */
export async function ensureStudentIdColumn(): Promise<void> {
  try {
    await db.$executeRawUnsafe(`ALTER TABLE "User" ADD COLUMN "studentId" TEXT`)
  } catch (error) {
    const msg = error instanceof Error ? error.message : String(error)
    if (!/duplicate column name/i.test(msg)) {
      console.error('[student-id] Failed to ensure studentId column:', msg)
    }
  }
}

/**
 * Highest existing sequence number per year across currently assigned IDs.
 * Used so backfills and new signups never collide with (or renumber) an
 * existing Student ID, even after account deletions.
 */
async function maxSequencePerYear(year?: number): Promise<Map<number, number>> {
  const maxByYear = new Map<number, number>()
  const rows = await db.user.findMany({
    where: { studentId: { not: null }, ...(year ? { studentId: { startsWith: `${YEAR_PREFIX}-${year}-` } } : {}) },
    select: { studentId: true },
  })
  for (const row of rows) {
    const id = row.studentId || ''
    const match = /^DCI-(\d{4})-(\d+)$/.exec(id)
    if (!match) continue
    const y = parseInt(match[1], 10)
    const seq = parseInt(match[2], 10)
    if (!Number.isNaN(seq) && seq > (maxByYear.get(y) || 0)) maxByYear.set(y, seq)
  }
  return maxByYear
}

/**
 * Next free Student ID for the given enrolment year (collision-safe).
 */
export async function nextStudentIdForYear(year: number): Promise<string> {
  const prefix = `${YEAR_PREFIX}-${year}-`
  const maxByYear = await maxSequencePerYear(year)
  const start = (maxByYear.get(year) || 0) + 1
  for (let seq = start; seq < start + 1000; seq++) {
    const candidate = formatStudentId(year, seq)
    const clash = await db.user.findUnique({ where: { studentId: candidate }, select: { id: true } })
    if (!clash) return candidate
  }
  // Practically unreachable fallback — timestamp suffix keeps it unique.
  return `${YEAR_PREFIX}-${year}-${Date.now().toString().slice(-6)}`
}

/**
 * Assign a Student ID to a single user (if they don't already have one).
 * Returns the assigned/existing ID, or null for non-students.
 */
export async function assignStudentIdToUser(userId: string): Promise<string | null> {
  const user = await db.user.findUnique({ where: { id: userId }, select: { id: true, role: true, studentId: true, createdAt: true } })
  if (!user || user.role !== 'student') return null
  if (user.studentId) return user.studentId
  const year = new Date(user.createdAt).getFullYear()
  for (let attempt = 0; attempt < 5; attempt++) {
    const candidate = await nextStudentIdForYear(year)
    try {
      const updated = await db.user.update({ where: { id: userId }, data: { studentId: candidate }, select: { studentId: true } })
      return updated.studentId
    } catch {
      // Unique constraint race — loop and try the next sequence number.
    }
  }
  console.error(`[student-id] Could not assign a Student ID to user ${userId} after 5 attempts`)
  return null
}

/**
 * Boot-time backfill: every student missing a Student ID gets one, assigned
 * in signup order per enrolment year so IDs stay chronological. Idempotent —
 * students who already have an ID are never touched or renumbered.
 */
export async function backfillStudentIds(): Promise<{ assigned: number }> {
  await ensureStudentIdColumn()
  const missing = await db.user.findMany({
    where: { role: 'student', OR: [{ studentId: null }, { studentId: '' }] },
    orderBy: { createdAt: 'asc' },
    select: { id: true, createdAt: true },
  })
  if (missing.length === 0) return { assigned: 0 }

  const maxByYear = await maxSequencePerYear()
  let assigned = 0
  for (const user of missing) {
    const year = new Date(user.createdAt).getFullYear()
    const seq = (maxByYear.get(year) || 0) + 1
    maxByYear.set(year, seq)
    const candidate = formatStudentId(year, seq)
    try {
      await db.user.update({ where: { id: user.id }, data: { studentId: candidate } })
      assigned++
    } catch (error) {
      // Unique race (e.g. concurrent boot) — fall back to the collision-safe path
      const id = await assignStudentIdToUser(user.id)
      if (id) assigned++
      else console.error(`[student-id] Backfill failed for user ${user.id}:`, error)
    }
  }
  if (assigned > 0) console.log(`[student-id] Assigned Student IDs to ${assigned} student(s) at boot`)
  return { assigned }
}
