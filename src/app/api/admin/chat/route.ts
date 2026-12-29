import { NextRequest, NextResponse } from 'next/server'
import { db } from '@/lib/db'

export async function GET(request: NextRequest) {
  try {
    const searchParams = request.nextUrl.searchParams
    const action = searchParams.get('action') || 'conversations'

    if (action === 'conversations') {
      // Get all unique conversations (grouped by courseId + sender/receiver pairs)
      const messages = await db.chatMessage.findMany({
        include: {
          sender: { select: { id: true, name: true, email: true, avatar: true, role: true } },
          receiver: { select: { id: true, name: true, email: true, avatar: true, role: true } },
        },
        orderBy: { createdAt: 'desc' },
      })

      // Group into conversations
      const conversationMap = new Map<string, {
        id: string
        courseId: string
        participants: { id: string; name: string; email: string; avatar: string | null; role: string }[]
        lastMessage: string
        lastMessageAt: string
        unreadCount: number
        totalMessages: number
      }>()

      for (const msg of messages) {
        const key = [msg.courseId, msg.senderId, msg.receiverId].sort().join('-')
        const existing = conversationMap.get(key)

        if (!existing) {
          conversationMap.set(key, {
            id: key,
            courseId: msg.courseId,
            participants: [msg.sender, msg.receiver],
            lastMessage: msg.content,
            lastMessageAt: msg.createdAt.toISOString(),
            unreadCount: msg.isRead ? 0 : 1,
            totalMessages: 1,
          })
        } else {
          existing.totalMessages++
          if (!msg.isRead) {
            existing.unreadCount++
          }
        }
      }

      // Get course titles for each conversation
      const courseIds = [...new Set(messages.map(m => m.courseId))]
      const courses = await db.course.findMany({
        where: { id: { in: courseIds } },
        select: { id: true, title: true },
      })
      const courseMap = new Map(courses.map(c => [c.id, c.title]))

      const conversations = [...conversationMap.values()].map(conv => ({
        ...conv,
        courseTitle: courseMap.get(conv.courseId) || 'Unknown Course',
      }))

      // Sort by last message time
      conversations.sort((a, b) => new Date(b.lastMessageAt).getTime() - new Date(a.lastMessageAt).getTime())

      return NextResponse.json({ conversations, totalMessages: messages.length })
    }

    if (action === 'messages') {
      // Get all messages for a specific conversation
      const courseId = searchParams.get('courseId')
      const userId1 = searchParams.get('userId1')
      const userId2 = searchParams.get('userId2')

      if (!courseId || !userId1 || !userId2) {
        return NextResponse.json(
          { error: 'courseId, userId1, and userId2 are required' },
          { status: 400 }
        )
      }

      const messages = await db.chatMessage.findMany({
        where: {
          courseId,
          OR: [
            { senderId: userId1, receiverId: userId2 },
            { senderId: userId2, receiverId: userId1 },
          ],
        },
        include: {
          sender: { select: { id: true, name: true, email: true, avatar: true, role: true } },
          receiver: { select: { id: true, name: true, email: true, avatar: true, role: true } },
        },
        orderBy: { createdAt: 'asc' },
      })

      return NextResponse.json(messages)
    }

    if (action === 'stats') {
      const totalMessages = await db.chatMessage.count()
      const unreadMessages = await db.chatMessage.count({ where: { isRead: false } })

      // Count unique conversations
      const uniquePairs = await db.chatMessage.groupBy({
        by: ['courseId', 'senderId', 'receiverId'],
      })

      // Deduplicate pairs (A->B and B->A are the same conversation)
      const conversationKeys = new Set<string>()
      for (const pair of uniquePairs) {
        const key = [pair.courseId, pair.senderId, pair.receiverId].sort().join('-')
        conversationKeys.add(key)
      }

      const recentMessages = await db.chatMessage.findMany({
        take: 10,
        orderBy: { createdAt: 'desc' },
        include: {
          sender: { select: { id: true, name: true, avatar: true, role: true } },
          receiver: { select: { id: true, name: true, avatar: true, role: true } },
        },
      })

      return NextResponse.json({
        totalMessages,
        unreadMessages,
        totalConversations: conversationKeys.size,
        recentMessages,
      })
    }

    return NextResponse.json({ error: 'Invalid action' }, { status: 400 })
  } catch (error) {
    console.error('Error fetching admin chat data:', error)
    return NextResponse.json({ error: 'Failed to fetch chat data' }, { status: 500 })
  }
}

export async function POST(request: NextRequest) {
  try {
    const body = await request.json()
    const { action } = body

    if (action === 'send') {
      // Admin sends a message to a user
      const { courseId, senderId, receiverId, content } = body

      if (!courseId || !senderId || !receiverId || !content) {
        return NextResponse.json(
          { error: 'courseId, senderId, receiverId, and content are required' },
          { status: 400 }
        )
      }

      const message = await db.chatMessage.create({
        data: { courseId, senderId, receiverId, content },
        include: {
          sender: { select: { id: true, name: true, email: true, avatar: true, role: true } },
          receiver: { select: { id: true, name: true, email: true, avatar: true, role: true } },
        },
      })

      return NextResponse.json(message, { status: 201 })
    }

    if (action === 'delete-message') {
      const { messageId } = body
      if (!messageId) {
        return NextResponse.json({ error: 'messageId is required' }, { status: 400 })
      }

      await db.chatMessage.delete({ where: { id: messageId } })
      return NextResponse.json({ success: true })
    }

    return NextResponse.json({ error: 'Invalid action' }, { status: 400 })
  } catch (error) {
    console.error('Error managing chat:', error)
    return NextResponse.json({ error: 'Failed to manage chat' }, { status: 500 })
  }
}
