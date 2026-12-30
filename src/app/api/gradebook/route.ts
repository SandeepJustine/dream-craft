import { NextRequest, NextResponse } from 'next/server'
import { db } from '@/lib/db'
import { loadCourseGradebook } from '@/lib/grading'

// ─── GET /api/gradebook?userId=… ─────────────────────────────────────────────
// The student grade book: for EVERY enrolled course, the grade of each quiz,
// final exam and assignment (best attempt), its calculated weight, range,
// percentage, letter grade and feedback — recomputed live on every call, so
// it is always up to date the moment a quiz/exam is finished. Completed
// courses carry the final course grade (60% quizzes / 40% assignments rule,
// or 100% quizzes when the course has no assignments).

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
      where: { userId },
      select: { id: true },
      orderBy: { enrolledAt: 'desc' },
    })

    const courses = []
    for (const { id } of enrollments) {
      const gradebook = await loadCourseGradebook(id)
      if (gradebook) courses.push(gradebook)
    }

    // Sort: completed courses first (newest completion), then in-progress
    courses.sort((a, b) => {
      if (!!a.finalGrade !== !!b.finalGrade) return a.finalGrade ? -1 : 1
      if (a.completedAt && b.completedAt) {
        return new Date(b.completedAt).getTime() - new Date(a.completedAt).getTime()
      }
      return 0
    })

    return NextResponse.json({ courses })
  } catch (error) {
    console.error('Error building gradebook:', error)
    return NextResponse.json({ error: 'Failed to build gradebook' }, { status: 500 })
  }
}
