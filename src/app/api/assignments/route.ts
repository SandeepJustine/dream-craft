import { NextRequest, NextResponse } from 'next/server'
import { db } from '@/lib/db'

export async function GET(request: NextRequest) {
  try {
    const searchParams = request.nextUrl.searchParams
    const moduleId = searchParams.get('moduleId')
    const courseId = searchParams.get('courseId')

    if (moduleId) {
      // Get assignments by module
      const assignments = await db.assignment.findMany({
        where: { moduleId },
        include: {
          module: {
            select: { id: true, title: true, courseId: true },
          },
          _count: { select: { submissions: true } },
        },
        orderBy: { order: 'asc' },
      })

      return NextResponse.json(assignments)
    }

    if (courseId) {
      // Get assignments by course (through modules)
      const assignments = await db.assignment.findMany({
        where: {
          module: { courseId },
        },
        include: {
          module: {
            select: { id: true, title: true, courseId: true },
          },
          _count: { select: { submissions: true } },
        },
        orderBy: [{ module: { order: 'asc' } }, { order: 'asc' }],
      })

      return NextResponse.json(assignments)
    }

    return NextResponse.json(
      { error: 'moduleId or courseId query parameter is required' },
      { status: 400 }
    )
  } catch (error) {
    console.error('Error fetching assignments:', error)
    return NextResponse.json({ error: 'Failed to fetch assignments' }, { status: 500 })
  }
}

export async function POST(request: NextRequest) {
  try {
    const body = await request.json()
    const { action } = body

    // ── Instructor: create a new assignment ──────────────────────────────
    if (action === 'create') {
      const { moduleId, title, description, type, maxScore, dueDate } = body

      if (!moduleId || !title) {
        return NextResponse.json(
          { error: 'moduleId and title are required' },
          { status: 400 }
        )
      }

      // Verify module exists
      const moduleData = await db.module.findUnique({ where: { id: moduleId } })
      if (!moduleData) {
        return NextResponse.json({ error: 'Module not found' }, { status: 404 })
      }

      // Get the next order number
      const existing = await db.assignment.findMany({
        where: { moduleId },
        orderBy: { order: 'desc' },
        take: 1,
      })
      const nextOrder = existing.length > 0 ? existing[0].order + 1 : 0

      const assignment = await db.assignment.create({
        data: {
          moduleId,
          title,
          description: description || '',
          type: type || 'written',
          maxScore: maxScore ?? 100,
          dueDate: dueDate ? new Date(dueDate) : null,
          order: nextOrder,
        },
        include: {
          module: { select: { id: true, title: true, courseId: true } },
          _count: { select: { submissions: true } },
        },
      })

      return NextResponse.json(assignment, { status: 201 })
    }

    // ── Instructor: update an existing assignment ────────────────────────
    if (action === 'update') {
      const { assignmentId, title, description, type, maxScore, dueDate } = body

      if (!assignmentId) {
        return NextResponse.json(
          { error: 'assignmentId is required' },
          { status: 400 }
        )
      }

      const updateData: Record<string, unknown> = {}
      if (title !== undefined) updateData.title = title
      if (description !== undefined) updateData.description = description
      if (type !== undefined) updateData.type = type
      if (maxScore !== undefined) updateData.maxScore = maxScore
      if (dueDate !== undefined) updateData.dueDate = dueDate ? new Date(dueDate) : null

      const assignment = await db.assignment.update({
        where: { id: assignmentId },
        data: updateData,
        include: {
          module: { select: { id: true, title: true, courseId: true } },
          _count: { select: { submissions: true } },
        },
      })

      return NextResponse.json(assignment)
    }

    // ── Instructor: delete an assignment ─────────────────────────────────
    if (action === 'delete') {
      const { assignmentId } = body
      if (!assignmentId) {
        return NextResponse.json(
          { error: 'assignmentId is required' },
          { status: 400 }
        )
      }
      await db.assignment.delete({ where: { id: assignmentId } })
      return NextResponse.json({ success: true })
    }

    // ── Student: submit an assignment (legacy/default action) ────────────
    const { userId, assignmentId, enrollmentId, content, fileUrl } = body

    if (!userId || !assignmentId || !enrollmentId) {
      return NextResponse.json(
        { error: 'userId, assignmentId, and enrollmentId are required' },
        { status: 400 }
      )
    }

    // Verify assignment exists
    const assignment = await db.assignment.findUnique({
      where: { id: assignmentId },
    })

    if (!assignment) {
      return NextResponse.json({ error: 'Assignment not found' }, { status: 404 })
    }

    // Upsert submission (one per user per assignment)
    const submission = await db.assignmentSubmission.upsert({
      where: {
        userId_assignmentId: { userId, assignmentId },
      },
      update: {
        content: content || '',
        fileUrl: fileUrl || null,
        status: 'submitted',
        submittedAt: new Date(),
        enrollmentId,
      },
      create: {
        userId,
        assignmentId,
        enrollmentId,
        content: content || '',
        fileUrl: fileUrl || null,
        status: 'submitted',
      },
    })

    return NextResponse.json(submission, { status: 201 })
  } catch (error) {
    console.error('Error with assignment action:', error)
    return NextResponse.json({ error: 'Failed to process assignment action' }, { status: 500 })
  }
}
