import { NextRequest, NextResponse } from 'next/server'
import { db } from '@/lib/db'

/**
 * POST /api/forums/ensure
 * Ensures every course has a forum. Creates missing forums.
 * Called by admin/instructor or automatically by the system.
 */
export async function POST(request: NextRequest) {
  try {
    const body = await request.json()
    const { userId } = body

    // Verify user is admin or instructor (or allow system calls)
    if (userId) {
      const user = await db.user.findUnique({ where: { id: userId } })
      if (!user || (user.role !== 'admin' && user.role !== 'instructor')) {
        return NextResponse.json(
          { error: 'Only admins or instructors can run this operation' },
          { status: 403 }
        )
      }
    }

    // Find all courses without forums
    const coursesWithoutForums = await db.course.findMany({
      where: { forum: null },
      select: { id: true, title: true },
    })

    // Create forums for each course
    const created = []
    for (const course of coursesWithoutForums) {
      try {
        const forum = await db.forum.create({
          data: {
            courseId: course.id,
            title: `${course.title} Discussion Forum`,
            description: `Discussion forum for ${course.title}`,
          },
        })
        created.push({ courseId: course.id, forumId: forum.id, title: forum.title })
      } catch (err) {
        // Skip if forum was already created (race condition)
        console.error(`Failed to create forum for course ${course.id}:`, err)
      }
    }

    return NextResponse.json({
      message: `Created ${created.length} forums`,
      created,
      totalCoursesWithoutForums: coursesWithoutForums.length,
    })
  } catch (error) {
    console.error('Error ensuring forums:', error)
    return NextResponse.json({ error: 'Failed to ensure forums' }, { status: 500 })
  }
}
