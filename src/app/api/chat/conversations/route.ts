import { NextRequest, NextResponse } from 'next/server'
import { db } from '@/lib/db'

export async function GET(request: NextRequest) {
  try {
    const searchParams = request.nextUrl.searchParams
    const userId = searchParams.get('userId')

    if (!userId) {
      return NextResponse.json(
        { error: 'userId query parameter is required' },
        { status: 400 }
      )
    }

    // Fetch all messages where the user is either sender or receiver
    const messages = await db.chatMessage.findMany({
      where: {
        OR: [
          { senderId: userId },
          { receiverId: userId },
        ],
      },
      include: {
        sender: {
          select: { id: true, name: true, avatar: true, role: true },
        },
        receiver: {
          select: { id: true, name: true, avatar: true, role: true },
        },
      },
      orderBy: { createdAt: 'desc' },
    })

    // Group by courseId + otherParticipant
    const conversationMap = new Map<string, {
      courseId: string
      courseTitle: string
      otherParticipant: { id: string; name: string; avatar: string | null; role: string }
      lastMessage: {
        id: string
        content: string
        senderId: string
        createdAt: string
      }
      unreadCount: number
    }>()

    // Get course titles for all courseIds
    const courseIds = [...new Set(messages.map(m => m.courseId))]
    const courses = await db.course.findMany({
      where: { id: { in: courseIds } },
      select: { id: true, title: true },
    })
    const courseMap = new Map(courses.map(c => [c.id, c.title]))

    for (const msg of messages) {
      const isSender = msg.senderId === userId
      const otherParticipant = isSender
        ? { id: msg.receiver.id, name: msg.receiver.name || 'Unknown', avatar: msg.receiver.avatar, role: msg.receiver.role }
        : { id: msg.sender.id, name: msg.sender.name || 'Unknown', avatar: msg.sender.avatar, role: msg.sender.role }

      const key = `${msg.courseId}_${otherParticipant.id}`

      if (!conversationMap.has(key)) {
        conversationMap.set(key, {
          courseId: msg.courseId,
          courseTitle: courseMap.get(msg.courseId) || 'Unknown Course',
          otherParticipant,
          lastMessage: {
            id: msg.id,
            content: msg.content,
            senderId: msg.senderId,
            createdAt: msg.createdAt.toISOString(),
          },
          unreadCount: 0,
        })
      }

      // Count unread messages sent to this user
      if (!isSender && !msg.isRead) {
        const conv = conversationMap.get(key)!
        conv.unreadCount++
      }
    }

    // Sort conversations by lastMessage createdAt (most recent first)
    const conversations = [...conversationMap.values()].sort(
      (a, b) => new Date(b.lastMessage.createdAt).getTime() - new Date(a.lastMessage.createdAt).getTime()
    )

    return NextResponse.json(conversations)
  } catch (error) {
    console.error('Error fetching conversations:', error)
    return NextResponse.json({ error: 'Failed to fetch conversations' }, { status: 500 })
  }
}
