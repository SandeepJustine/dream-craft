// ─── DreamCraft LMS — Bulk Delete Demo Courses ───────────────────────────
// Usage on a new server (after deploying) to wipe ALL demo courses:
//
//   bun run scripts/delete-all-courses.ts                        # delete every course
//   bun run scripts/delete-all-courses.ts --keep="Foundations"   # delete all EXCEPT matches
//   bun run scripts/delete-all-courses.ts --yes                  # skip confirmation
//
// Prisma's onDelete: Cascade on Module / Enrollment means deleting a Course
// automatically removes its modules, lessons, quizzes, assignments, and
// student progress for that course.
//
// Safe to run multiple times. Always prints a summary at the end.

import { PrismaClient } from '@prisma/client'

const db = new PrismaClient()

async function main() {
  const keepArg = process.argv.find((a) => a.startsWith('--keep='))
  const keepNames: string[] = keepArg
    ? keepArg.slice('--keep='.length).split('|').map((s) => s.trim().toLowerCase()).filter(Boolean)
    : []

  const allCourses = await db.course.findMany({
    select: { id: true, title: true, instructor: true },
    orderBy: { createdAt: 'asc' },
  })

  console.log(`\nFound ${allCourses.length} course(s) in the database.`)
  if (keepNames.length > 0) {
    console.log(`Keeping courses whose title matches: ${keepNames.join(' | ')}\n`)
  }

  const toDelete = allCourses.filter(
    (c) => !keepNames.some((k) => c.title.toLowerCase().includes(k)),
  )
  const toKeep = allCourses.filter((c) =>
    keepNames.some((k) => c.title.toLowerCase().includes(k)),
  )

  if (toDelete.length === 0) {
    console.log('Nothing to delete. Exiting.')
    return
  }

  console.log('Courses to DELETE:')
  for (const c of toDelete) console.log(`  - ${c.title}  (instructor: ${c.instructor})`)
  if (toKeep.length > 0) {
    console.log('\nCourses to KEEP:')
    for (const c of toKeep) console.log(`  - ${c.title}`)
  }

  const autoYes = process.argv.includes('--yes')
  if (!autoYes) {
    console.log('\nThis action cannot be undone. Type "yes" to confirm, or anything else to abort:')
    const answer = await new Promise<string>((resolve) => {
      process.stdin.once('data', (data) => resolve(data.toString().trim().toLowerCase()))
    })
    if (answer !== 'yes') {
      console.log('Aborted. No courses were deleted.')
      return
    }
  }

  console.log('\nDeleting...')
  let deleted = 0
  for (const c of toDelete) {
    try {
      await db.course.delete({ where: { id: c.id } })
      console.log(`  OK Deleted: ${c.title}`)
      deleted++
    } catch (err) {
      console.error(`  X Failed to delete ${c.title}:`, err instanceof Error ? err.message : err)
    }
  }

  console.log(`\nDone. ${deleted} of ${toDelete.length} course(s) deleted.`)
  const remaining = await db.course.count()
  console.log(`${remaining} course(s) remaining in the database.`)
}

main()
  .catch((err) => {
    console.error('Script failed:', err)
    process.exit(1)
  })
  .finally(async () => {
    await db.$disconnect()
  })
