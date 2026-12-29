/**
 * Backfill script — auto-enrolls every course's instructor in their own course.
 *
 * Run this ONCE after applying the instructor-admin-access patch to an
 * existing server. It ensures that instructors who created courses BEFORE
 * the auto-enrollment feature was added are retroactively enrolled, so they
 * can use Student View, track progress, and see their courses on My Learning.
 *
 * Usage:
 *   bun run scripts/auto-enroll-instructors.ts          # dry-run (preview)
 *   bun run scripts/auto-enroll-instructors.ts --apply   # actually enroll
 *
 * The script matches each Course.instructor (a name string) to a User with
 * role 'instructor' or 'admin' by name. Courses whose instructor can't be
 * matched to a user are skipped (reported, not failed).
 */
import { PrismaClient } from '@prisma/client'

const db = new PrismaClient()

async function main() {
  const apply = process.argv.includes('--apply')
  console.log(apply ? '▶ APPLY mode — enrollments WILL be created.' : '▶ DRY-RUN mode (use --apply to write).')

  const courses = await db.course.findMany({
    include: { _count: { select: { enrollments: true } } },
    orderBy: { createdAt: 'asc' },
  })
  console.log(`Found ${courses.length} course(s).`)

  const users = await db.user.findMany({
    where: { role: { in: ['instructor', 'admin'] } },
    select: { id: true, name: true, email: true, role: true },
  })
  console.log(`Found ${users.length} instructor/admin user(s).`)

  let created = 0
  let skipped = 0
  let unmatched = 0

  for (const course of courses) {
    // Find the user whose name matches the course.instructor field.
    const match = users.find((u) => u.name && u.name === course.instructor)
    if (!match) {
      console.log(`  ⚠ SKIP (no user match): "${course.title}" → instructor="${course.instructor}"`)
      unmatched++
      continue
    }

    const existing = await db.enrollment.findUnique({
      where: { userId_courseId: { userId: match.id, courseId: course.id } },
    })
    if (existing) {
      skipped++
      continue
    }

    if (apply) {
      await db.enrollment.create({
        data: {
          userId: match.id,
          courseId: course.id,
          progress: 0,
          status: 'active',
        },
      })
      await db.course.update({
        where: { id: course.id },
        data: { enrolled: { increment: 1 } },
      })
    }
    created++
    console.log(`  ${apply ? '✓ ENROLLED' : '• would enroll'} "${match.name}" (${match.email}) → "${course.title}"`)
  }

  console.log('\n─ Summary ─────────────────────────────')
  console.log(`  ${apply ? 'Created' : 'Would create'}: ${created} enrollment(s)`)
  console.log(`  Already enrolled (skipped): ${skipped}`)
  console.log(`  Unmatched instructor name:  ${unmatched}`)
  console.log(apply ? 'Done.' : 'Dry-run complete. Re-run with --apply to write to the database.')
}

main()
  .catch((e) => {
    console.error(e)
    process.exit(1)
  })
  .finally(async () => {
    await db.$disconnect()
  })
