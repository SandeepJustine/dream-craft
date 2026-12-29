import { NextRequest, NextResponse } from 'next/server'
import { db } from '@/lib/db'

export async function GET(request: NextRequest) {
  try {
    const searchParams = request.nextUrl.searchParams
    const action = searchParams.get('action')

    // List conversations between admin and instructors
    if (action === 'conversations') {
      const adminId = searchParams.get('adminId')

      // Get all instructors
      const instructors = await db.user.findMany({
        where: { role: 'instructor' },
        select: { id: true, name: true, email: true, avatar: true },
      })

      // For each instructor, get the latest message and unread count
      const conversations = await Promise.all(
        instructors.map(async (instructor) => {
          const latestMessage = await db.adminInstructorMessage.findFirst({
            where: {
              OR: [
                { senderId: instructor.id },
                { receiverId: instructor.id },
              ],
            },
            orderBy: { createdAt: 'desc' },
          })

          const unreadCount = await db.adminInstructorMessage.count({
            where: {
              senderId: instructor.id,
              receiverId: adminId || undefined,
              isRead: false,
              isGroup: false,
            },
          })

          return {
            instructor,
            latestMessage: latestMessage
              ? {
                  id: latestMessage.id,
                  content: latestMessage.content,
                  senderId: latestMessage.senderId,
                  isGroup: latestMessage.isGroup,
                  isRead: latestMessage.isRead,
                  createdAt: latestMessage.createdAt,
                }
              : null,
            unreadCount,
          }
        })
      )

      // Filter out instructors with no messages if requested
      const showAll = searchParams.get('showAll') !== 'false'
      const filtered = showAll
        ? conversations
        : conversations.filter((c) => c.latestMessage !== null)

      return NextResponse.json({ conversations: filtered })
    }

    // Get messages between two users
    if (action === 'messages') {
      const userId1 = searchParams.get('userId1')
      const userId2 = searchParams.get('userId2')

      if (!userId1 || !userId2) {
        return NextResponse.json(
          { error: 'userId1 and userId2 are required' },
          { status: 400 }
        )
      }

      const limit = parseInt(searchParams.get('limit') || '50')
      const before = searchParams.get('before') // message ID for pagination

      const where: Record<string, unknown> = {
        isGroup: false,
        OR: [
          { senderId: userId1, receiverId: userId2 },
          { senderId: userId2, receiverId: userId1 },
        ],
      }

      if (before) {
        const beforeMessage = await db.adminInstructorMessage.findUnique({
          where: { id: before },
          select: { createdAt: true },
        })
        if (beforeMessage) {
          (where as Record<string, unknown>).createdAt = { lt: beforeMessage.createdAt }
        }
      }

      const messages = await db.adminInstructorMessage.findMany({
        where,
        include: {
          sender: { select: { id: true, name: true, email: true, avatar: true, role: true } },
          receiver: { select: { id: true, name: true, email: true, avatar: true, role: true } },
        },
        orderBy: { createdAt: 'desc' },
        take: limit,
      })

      // Reverse so oldest is first
      const sorted = [...messages].reverse()

      return NextResponse.json({ messages: sorted })
    }

    // Get group broadcast messages
    if (action === 'group-messages') {
      const limit = parseInt(searchParams.get('limit') || '50')

      const messages = await db.adminInstructorMessage.findMany({
        where: { isGroup: true },
        include: {
          sender: { select: { id: true, name: true, email: true, avatar: true, role: true } },
        },
        orderBy: { createdAt: 'desc' },
        take: limit,
      })

      return NextResponse.json({ messages })
    }

    // Get message stats
    if (action === 'stats') {
      const userId = searchParams.get('userId')

      const where: Record<string, unknown> = {}
      if (userId) {
        where.OR = [{ senderId: userId }, { receiverId: userId }]
      }

      const [totalMessages, directMessages, groupMessages, unreadDirect] = await Promise.all([
        db.adminInstructorMessage.count({ where }),
        db.adminInstructorMessage.count({ where: { ...where, isGroup: false } }),
        db.adminInstructorMessage.count({ where: { ...where, isGroup: true } }),
        userId
          ? db.adminInstructorMessage.count({
              where: { receiverId: userId, isRead: false, isGroup: false },
            })
          : db.adminInstructorMessage.count({ where: { isRead: false, isGroup: false } }),
      ])

      const unreadGroup = userId
        ? await db.adminInstructorMessage.count({
            where: { isGroup: true, isRead: false, senderId: { not: userId } },
          })
        : await db.adminInstructorMessage.count({
            where: { isGroup: true, isRead: false },
          })

      return NextResponse.json({
        stats: {
          totalMessages,
          directMessages,
          groupMessages,
          unreadDirect,
          unreadGroup,
        },
      })
    }

    return NextResponse.json(
      { error: 'Invalid action. Use "conversations", "messages", "group-messages", or "stats"' },
      { status: 400 }
    )
  } catch (error) {
    console.error('Error in admin-instructor-messages GET:', error)
    return NextResponse.json({ error: 'Failed to process message request' }, { status: 500 })
  }
}

export async function POST(request: NextRequest) {
  try {
    const body = await request.json()
    const { action } = body

    // Send a direct message
    if (action === 'send') {
      const { senderId, receiverId, content } = body

      if (!senderId || !receiverId || !content) {
        return NextResponse.json(
          { error: 'senderId, receiverId, and content are required' },
          { status: 400 }
        )
      }

      // Verify both users exist
      const [sender, receiver] = await Promise.all([
        db.user.findUnique({ where: { id: senderId }, select: { id: true, role: true } }),
        db.user.findUnique({ where: { id: receiverId }, select: { id: true, role: true } }),
      ])

      if (!sender) {
        return NextResponse.json({ error: 'Sender not found' }, { status: 404 })
      }
      if (!receiver) {
        return NextResponse.json({ error: 'Receiver not found' }, { status: 404 })
      }

      const message = await db.adminInstructorMessage.create({
        data: {
          senderId,
          receiverId,
          content,
          isGroup: false,
          isRead: false,
        },
        include: {
          sender: { select: { id: true, name: true, email: true, avatar: true, role: true } },
          receiver: { select: { id: true, name: true, email: true, avatar: true, role: true } },
        },
      })

      return NextResponse.json({ message, info: 'Message sent' }, { status: 201 })
    }

    // Send a group/broadcast message to all instructors
    if (action === 'send-group') {
      const { senderId, content } = body

      if (!senderId || !content) {
        return NextResponse.json(
          { error: 'senderId and content are required' },
          { status: 400 }
        )
      }

      // Verify sender exists
      const sender = await db.user.findUnique({
        where: { id: senderId },
        select: { id: true, name: true, email: true, avatar: true, role: true },
      })

      if (!sender) {
        return NextResponse.json({ error: 'Sender not found' }, { status: 404 })
      }

      // Create a group broadcast message (receiverId is null for broadcasts)
      const message = await db.adminInstructorMessage.create({
        data: {
          senderId,
          receiverId: null,
          content,
          isGroup: true,
          isRead: false,
        },
        include: {
          sender: { select: { id: true, name: true, email: true, avatar: true, role: true } },
        },
      })

      return NextResponse.json({ message, info: 'Group message sent to all instructors' }, { status: 201 })
    }

    // Mark messages as read
    if (action === 'mark-read') {
      const { messageId, receiverId } = body

      if (!messageId && !receiverId) {
        return NextResponse.json(
          { error: 'messageId or receiverId is required' },
          { status: 400 }
        )
      }

      if (messageId) {
        // Mark a specific message as read
        const message = await db.adminInstructorMessage.findUnique({
          where: { id: messageId },
        })
        if (!message) {
          return NextResponse.json({ error: 'Message not found' }, { status: 404 })
        }

        await db.adminInstructorMessage.update({
          where: { id: messageId },
          data: { isRead: true },
        })

        return NextResponse.json({ message: 'Message marked as read' })
      }

      // Mark all unread messages for a receiver as read
      if (receiverId) {
        const result = await db.adminInstructorMessage.updateMany({
          where: {
            receiverId,
            isRead: false,
          },
          data: { isRead: true },
        })

        return NextResponse.json({
          message: `${result.count} messages marked as read`,
          count: result.count,
        })
      }

      return NextResponse.json({ error: 'Invalid mark-read parameters' }, { status: 400 })
    }

    return NextResponse.json(
      { error: 'Invalid action. Use "send", "send-group", or "mark-read"' },
      { status: 400 }
    )
  } catch (error) {
    console.error('Error in admin-instructor-messages POST:', error)
    return NextResponse.json({ error: 'Failed to process message request' }, { status: 500 })
  }
}
