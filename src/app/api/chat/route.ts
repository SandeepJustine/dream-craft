import { NextRequest, NextResponse } from 'next/server'
import { db } from '@/lib/db'
import { notifyNewMessage } from '@/lib/notifications'

export async function GET(request: NextRequest) {
  try {
    const searchParams = request.nextUrl.searchParams
    const courseId = searchParams.get('courseId')
    const userId = searchParams.get('userId')
    const instructorId = searchParams.get('instructorId')

    if (!courseId || !userId || !instructorId) {
      return NextResponse.json(
        { error: 'courseId, userId, and instructorId query parameters are required' },
        { status: 400 }
      )
    }

    // Fetch messages between the two users for the given course
    const messages = await db.chatMessage.findMany({
      where: {
        courseId,
        OR: [
          { senderId: userId, receiverId: instructorId },
          { senderId: instructorId, receiverId: userId },
        ],
      },
      include: {
        sender: {
          select: { id: true, name: true, email: true, avatar: true, role: true },
        },
        receiver: {
          select: { id: true, name: true, email: true, avatar: true, role: true },
        },
      },
      orderBy: { createdAt: 'asc' },
    })

    // Mark unread messages as read (messages sent to the current user that are unread)
    await db.chatMessage.updateMany({
      where: {
        courseId,
        senderId: instructorId,
        receiverId: userId,
        isRead: false,
      },
      data: { isRead: true },
    })

    return NextResponse.json(messages)
  } catch (error) {
    console.error('Error fetching chat messages:', error)
    return NextResponse.json({ error: 'Failed to fetch chat messages' }, { status: 500 })
  }
}

export async function POST(request: NextRequest) {
  try {
    const body = await request.json()
    const { courseId, senderId, receiverId, content } = body

    if (!courseId || !senderId || !receiverId || !content) {
      return NextResponse.json(
        { error: 'courseId, senderId, receiverId, and content are required' },
        { status: 400 }
      )
    }

    // Verify sender exists
    const sender = await db.user.findUnique({ where: { id: senderId } })
    if (!sender) {
      return NextResponse.json({ error: 'Sender not found' }, { status: 404 })
    }

    // Verify receiver exists
    const receiver = await db.user.findUnique({ where: { id: receiverId } })
    if (!receiver) {
      return NextResponse.json({ error: 'Receiver not found' }, { status: 404 })
    }

    const message = await db.chatMessage.create({
      data: {
        courseId,
        senderId,
        receiverId,
        content,
      },
      include: {
        sender: {
          select: { id: true, name: true, email: true, avatar: true, role: true },
        },
        receiver: {
          select: { id: true, name: true, email: true, avatar: true, role: true },
        },
      },
    })

    // Send notification email if the sender is an instructor/admin messaging a student
    if (sender.role === 'instructor' || sender.role === 'admin') {
      if (receiver.role === 'student') {
        try {
          const course = await db.course.findUnique({ where: { id: courseId } })
          if (course) {
            await notifyNewMessage(
              receiverId,
              courseId,
              course.title,
              receiver.name || 'Student',
              receiver.email,
              sender.name || 'Instructor'
            )
          }
        } catch (notifError) {
          console.error('Failed to send message notification:', notifError)
        }
      }
    }

    return NextResponse.json(message, { status: 201 })
  } catch (error) {
    console.error('Error sending chat message:', error)
    return NextResponse.json({ error: 'Failed to send chat message' }, { status: 500 })
  }
}
