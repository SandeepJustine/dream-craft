import { NextRequest, NextResponse } from 'next/server'
import { db } from '@/lib/db'
import { buildCSV, csvDateTime, csvToday, slugify } from '@/lib/csv'

/**
 * GET /api/instructor/students-export
 *
 * CSV export of the students enrolled in a course (or every course visible
 * to the requester) WITH their progress — used by:
 *   • InstructorDashboard → Students page ("Export CSV" button)
 *   • AdminDashboard      → Courses page (per-course "Students CSV" button)
 *
 * Query params:
 *   instructorId (required) — the requester's user id. Admins may export
 *                             every course; instructors only their own.
 *   courseId     (optional) — a specific course id, or "all" / omitted for
 *                             every visible course.
 *
 * Response: text/csv attachment (Content-Disposition), RFC 4180 + UTF-8 BOM
 * so Excel renders it correctly. One row per enrollment.
 */
export async function GET(request: NextRequest) {
  try {
    const searchParams = request.nextUrl.searchParams
    const instructorId = searchParams.get('instructorId')
    const courseId = searchParams.get('courseId')

    if (!instructorId) {
      return NextResponse.json({ error: 'instructorId is required' }, { status: 400 })
    }

    // Requester must be an admin or instructor (same trust model as the
    // rest of the dashboard APIs: the client sends its own user id, the
    // server verifies the ROLE from the database before scoping data).
    const requester = await db.user.findUnique({
      where: { id: instructorId },
      select: { role: true, name: true },
    })
    if (!requester || (requester.role !== 'admin' && requester.role !== 'instructor')) {
      return NextResponse.json({ error: 'Not authorized to export students' }, { status: 403 })
    }
    const isAdmin = requester.role === 'admin'

    // Scope the courses exactly like /api/instructor does:
    //   admin → every course; instructor → only courses they teach
    //   (Course.instructor stores the instructor's NAME).
    const courseWhere: Record<string, unknown> = {}
    if (!isAdmin) courseWhere.instructor = requester.name ?? '__none__'
    if (courseId && courseId !== 'all') courseWhere.id = courseId

    const courses = await db.course.findMany({
      where: courseWhere,
      select: { id: true, title: true },
      orderBy: { title: 'asc' },
    })
    const courseIds = courses.map((c) => c.id)

    // Nothing visible → still return a valid (header-only) CSV so the
    // client download flow stays uniform.
    if (courseIds.length === 0) {
      return csvResponse(
        buildCSV(CSV_HEADERS, []),
        'students-all-courses',
        courseId
      )
    }

    const enrollments = await db.enrollment.findMany({
      where: { courseId: { in: courseIds } },
      select: {
        id: true,
        progress: true,
        overallGrade: true,
        letterGrade: true,
        status: true,
        enrolledAt: true,
        completedAt: true,
        lastAccessedAt: true,
        user: { select: { name: true, email: true, country: true } },
        course: { select: { title: true, instructor: true } },
        certificate: { select: { certificateNumber: true } },
        _count: { select: { quizAttempts: true } },
      },
      orderBy: [{ courseId: 'asc' }, { enrolledAt: 'asc' }],
    })

    // Completed-lesson count per enrollment (grouped separately so this
    // works on any Prisma version — no filtered relation counts needed).
    const completedCounts = await db.lessonProgress.groupBy({
      by: ['enrollmentId'],
      where: {
        completed: true,
        enrollmentId: { in: enrollments.map((e) => e.id) },
      },
      _count: { _all: true },
    })
    const completedMap = new Map<string, number>(
      completedCounts.map((r) => [r.enrollmentId, r._count._all])
    )

    const rows = enrollments.map((e) => [
      e.user.name || '',
      e.user.email,
      e.user.country || '',
      e.course.title,
      e.course.instructor,
      Math.round(e.progress),
      Math.round(e.overallGrade),
      e.letterGrade || '',
      e.status,
      completedMap.get(e.id) ?? 0,
      e._count.quizAttempts,
      csvDateTime(e.enrolledAt.toISOString()),
      csvDateTime(e.lastAccessedAt.toISOString()),
      csvDateTime(e.completedAt?.toISOString()),
      e.certificate?.certificateNumber || '',
    ])

    const baseName =
      courseId && courseId !== 'all'
        ? `students-${slugify(courses[0]?.title || 'course')}`
        : 'students-all-courses'
    return csvResponse(buildCSV(CSV_HEADERS, rows), baseName, courseId)
  } catch (error) {
    console.error('Error exporting students CSV:', error)
    return NextResponse.json({ error: 'Failed to export students' }, { status: 500 })
  }
}

// ─── Helpers ─────────────────────────────────────────────────────────────────

const CSV_HEADERS = [
  'Student Name',
  'Student Email',
  'Country',
  'Course',
  'Instructor',
  'Progress %',
  'Overall Grade %',
  'Letter Grade',
  'Status',
  'Lessons Completed',
  'Quizzes Taken',
  'Enrolled At',
  'Last Accessed',
  'Completed At',
  'Certificate #',
]

function csvResponse(csv: string, baseName: string, courseId: string | null) {
  const filename = `${baseName}-${csvToday()}.csv`
  return new NextResponse(csv, {
    headers: {
      'Content-Type': 'text/csv; charset=utf-8',
      'Content-Disposition': `attachment; filename="${filename}"`,
      'Cache-Control': 'no-store',
      // Exposed for clients that want to read it before downloading.
      'X-Export-Course': courseId || 'all',
    },
  })
}
