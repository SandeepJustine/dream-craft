import { NextRequest, NextResponse } from 'next/server'
import { db } from '@/lib/db'
import { calculateLetterGrade } from '@/lib/grading'

// ─── GET /api/transcripts?userId=… ───────────────────────────────────────────
// Lists one transcript per COMPLETED course. A transcript becomes available
// automatically the moment the student finishes the course (status completed
// or completion date set). The branded PDF itself is produced on demand by
// GET /api/transcripts/pdf — always generated from live grade data.

export async function GET(request: NextRequest) {
  try {
    const userId = request.nextUrl.searchParams.get('userId') || ''
    if (!userId) {
      return NextResponse.json({ error: 'userId is required' }, { status: 400 })
    }

    const user = await db.user.findUnique({ where: { id: userId }, select: { id: true } })
    if (!user) {
      return NextResponse.json({ error: 'User not found' }, { status: 404 })
    }

    const enrollments = await db.enrollment.findMany({
      where: {
        userId,
        OR: [{ status: 'completed' }, { completedAt: { not: null } }],
      },
      select: {
        id: true,
        status: true,
        completedAt: true,
        overallGrade: true,
        letterGrade: true,
        progress: true,
        course: {
          select: {
            id: true,
            title: true,
            category: true,
            level: true,
            duration: true,
            instructor: true,
          },
        },
        certificate: { select: { certificateNumber: true, type: true, issuedAt: true } },
      },
      orderBy: { completedAt: 'desc' },
    }).catch(() => null)

    // The select above intentionally stays simple; module counts need a
    // separate query (Enrollment has no direct module relation).
    const enriched = []
    for (const enrollment of enrollments ?? []) {
      const modulesCount = await db.module.count({ where: { courseId: enrollment.course.id } })
      const letter =
        enrollment.letterGrade || calculateLetterGrade(enrollment.overallGrade || 0)
      enriched.push({
        enrollmentId: enrollment.id,
        courseId: enrollment.course.id,
        courseTitle: enrollment.course.title,
        category: enrollment.course.category,
        level: enrollment.course.level,
        duration: enrollment.course.duration,
        instructor: enrollment.course.instructor,
        completedAt: enrollment.completedAt,
        finalGrade: enrollment.overallGrade,
        letterGrade: letter,
        certificateNumber: enrollment.certificate?.certificateNumber || null,
        certificateType: enrollment.certificate?.type || null,
        modulesCount,
      })
    }

    return NextResponse.json({ transcripts: enriched })
  } catch (error) {
    console.error('Error listing transcripts:', error)
    return NextResponse.json({ error: 'Failed to list transcripts' }, { status: 500 })
  }
}
