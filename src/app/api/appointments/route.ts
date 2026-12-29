import { NextRequest, NextResponse } from 'next/server'
import { db } from '@/lib/db'

export async function GET(request: NextRequest) {
  try {
    const searchParams = request.nextUrl.searchParams
    const action = searchParams.get('action') || 'list'
    const userId = searchParams.get('userId')
    const role = searchParams.get('role')
    const status = searchParams.get('status')

    if (action === 'list') {
      // List appointments - filter by userId and role
      const where: Record<string, unknown> = {}
      if (userId && role === 'student') {
        where.studentId = userId
      } else if (userId && role === 'instructor') {
        where.instructorId = userId
      }
      if (status && status !== 'all') {
        where.status = status
      }

      const appointments = await db.appointment.findMany({
        where,
        include: {
          student: { select: { id: true, name: true, email: true, avatar: true, role: true } },
          instructor: { select: { id: true, name: true, email: true, avatar: true, role: true } },
        },
        orderBy: { scheduledAt: 'desc' },
      })

      return NextResponse.json(appointments)
    }

    if (action === 'stats') {
      const total = await db.appointment.count()
      const pending = await db.appointment.count({ where: { status: 'pending' } })
      const confirmed = await db.appointment.count({ where: { status: 'confirmed' } })
      const completed = await db.appointment.count({ where: { status: 'completed' } })
      const cancelled = await db.appointment.count({ where: { status: 'cancelled' } })

      return NextResponse.json({ total, pending, confirmed, completed, cancelled })
    }

    return NextResponse.json({ error: 'Invalid action' }, { status: 400 })
  } catch (error) {
    console.error('Error fetching appointments:', error)
    return NextResponse.json({ error: 'Failed to fetch appointments' }, { status: 500 })
  }
}

export async function POST(request: NextRequest) {
  try {
    const body = await request.json()
    const { action } = body

    if (action === 'create') {
      const { studentId, instructorId, courseId, title, description, scheduledAt, duration, meetingUrl, notes } = body

      if (!studentId || !instructorId || !title || !scheduledAt) {
        return NextResponse.json(
          { error: 'studentId, instructorId, title, and scheduledAt are required' },
          { status: 400 }
        )
      }

      const appointment = await db.appointment.create({
        data: {
          studentId,
          instructorId,
          courseId: courseId || null,
          title,
          description: description || null,
          scheduledAt: new Date(scheduledAt),
          duration: duration || 30,
          meetingUrl: meetingUrl || null,
          notes: notes || null,
          status: 'pending',
        },
        include: {
          student: { select: { id: true, name: true, email: true, avatar: true, role: true } },
          instructor: { select: { id: true, name: true, email: true, avatar: true, role: true } },
        },
      })

      return NextResponse.json(appointment, { status: 201 })
    }

    if (action === 'update-status') {
      const { appointmentId, status } = body

      if (!appointmentId || !status) {
        return NextResponse.json({ error: 'appointmentId and status are required' }, { status: 400 })
      }

      const validStatuses = ['pending', 'confirmed', 'completed', 'cancelled']
      if (!validStatuses.includes(status)) {
        return NextResponse.json({ error: 'Invalid status' }, { status: 400 })
      }

      const appointment = await db.appointment.update({
        where: { id: appointmentId },
        data: { status },
        include: {
          student: { select: { id: true, name: true, email: true, avatar: true, role: true } },
          instructor: { select: { id: true, name: true, email: true, avatar: true, role: true } },
        },
      })

      return NextResponse.json(appointment)
    }

    if (action === 'update') {
      const { appointmentId, title, description, scheduledAt, duration, meetingUrl, notes } = body

      if (!appointmentId) {
        return NextResponse.json({ error: 'appointmentId is required' }, { status: 400 })
      }

      const updateData: Record<string, unknown> = {}
      if (title !== undefined) updateData.title = title
      if (description !== undefined) updateData.description = description
      if (scheduledAt !== undefined) updateData.scheduledAt = new Date(scheduledAt)
      if (duration !== undefined) updateData.duration = duration
      if (meetingUrl !== undefined) updateData.meetingUrl = meetingUrl
      if (notes !== undefined) updateData.notes = notes

      const appointment = await db.appointment.update({
        where: { id: appointmentId },
        data: updateData,
        include: {
          student: { select: { id: true, name: true, email: true, avatar: true, role: true } },
          instructor: { select: { id: true, name: true, email: true, avatar: true, role: true } },
        },
      })

      return NextResponse.json(appointment)
    }

    if (action === 'delete') {
      const { appointmentId } = body
      if (!appointmentId) {
        return NextResponse.json({ error: 'appointmentId is required' }, { status: 400 })
      }

      await db.appointment.delete({ where: { id: appointmentId } })
      return NextResponse.json({ success: true })
    }

    return NextResponse.json({ error: 'Invalid action' }, { status: 400 })
  } catch (error) {
    console.error('Error managing appointment:', error)
    return NextResponse.json({ error: 'Failed to manage appointment' }, { status: 500 })
  }
}
