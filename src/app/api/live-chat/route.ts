import { NextRequest, NextResponse } from 'next/server'
import { db } from '@/lib/db'

export async function GET(request: NextRequest) {
  try {
    const searchParams = request.nextUrl.searchParams
    const action = searchParams.get('action')

    // List all sessions
    if (action === 'list' || !action) {
      const status = searchParams.get('status')
      const where: Record<string, unknown> = {}
      if (status) where.status = status

      const sessions = await db.liveChatSession.findMany({
        where,
        include: {
          messages: {
            orderBy: { createdAt: 'asc' },
          },
          assignedTo: {
            select: { id: true, name: true, email: true, avatar: true },
          },
        },
        orderBy: { createdAt: 'desc' },
      })

      return NextResponse.json({ sessions })
    }

    // Stats
    if (action === 'stats') {
      const [total, waiting, active, closed] = await Promise.all([
        db.liveChatSession.count(),
        db.liveChatSession.count({ where: { status: 'waiting' } }),
        db.liveChatSession.count({ where: { status: 'active' } }),
        db.liveChatSession.count({ where: { status: 'closed' } }),
      ])

      // Count visitor messages in waiting/active sessions as "unread"
      const visitorMessages = await db.liveChatMessage.count({
        where: { senderType: 'visitor' },
      })

      return NextResponse.json({
        stats: { total, waiting, active, closed, visitorMessages },
      })
    }

    // Messages for a specific session
    if (action === 'messages') {
      const sessionId = searchParams.get('sessionId')
      if (!sessionId) {
        return NextResponse.json({ error: 'sessionId is required' }, { status: 400 })
      }

      const session = await db.liveChatSession.findUnique({
        where: { id: sessionId },
        include: {
          messages: { orderBy: { createdAt: 'asc' } },
          assignedTo: {
            select: { id: true, name: true, email: true, avatar: true },
          },
        },
      })

      if (!session) {
        return NextResponse.json({ error: 'Session not found' }, { status: 404 })
      }

      return NextResponse.json({ session })
    }

    return NextResponse.json({ error: 'Invalid action. Use "list", "stats", or "messages"' }, { status: 400 })
  } catch (error) {
    console.error('Error in live-chat GET:', error)
    return NextResponse.json({ error: 'Failed to process live chat request' }, { status: 500 })
  }
}

export async function POST(request: NextRequest) {
  try {
    const body = await request.json()
    const { action } = body

    // Create a new chat session from a visitor
    if (action === 'create-session') {
      const { visitorName, visitorEmail } = body
      if (!visitorName) {
        return NextResponse.json({ error: 'visitorName is required' }, { status: 400 })
      }

      const session = await db.liveChatSession.create({
        data: {
          visitorName,
          visitorEmail: visitorEmail || null,
          status: 'waiting',
        },
      })

      return NextResponse.json({ session, message: 'Chat session created' }, { status: 201 })
    }

    // Send a message in a session
    if (action === 'send-message') {
      const { sessionId, senderType, senderId, content } = body
      if (!sessionId || !senderType || !content) {
        return NextResponse.json(
          { error: 'sessionId, senderType, and content are required' },
          { status: 400 }
        )
      }

      // Verify session exists
      const session = await db.liveChatSession.findUnique({ where: { id: sessionId } })
      if (!session) {
        return NextResponse.json({ error: 'Session not found' }, { status: 404 })
      }

      // If session was waiting and an admin/instructor sends a message, activate it
      if (session.status === 'waiting' && (senderType === 'admin' || senderType === 'instructor')) {
        await db.liveChatSession.update({
          where: { id: sessionId },
          data: { status: 'active' },
        })
      }

      const message = await db.liveChatMessage.create({
        data: {
          sessionId,
          senderType, // visitor, admin, instructor
          senderId: senderId || null,
          content,
        },
      })

      return NextResponse.json({ message, message: 'Message sent' }, { status: 201 })
    }

    // Assign session to an instructor
    if (action === 'assign') {
      const { sessionId, assignedToId } = body
      if (!sessionId || !assignedToId) {
        return NextResponse.json(
          { error: 'sessionId and assignedToId are required' },
          { status: 400 }
        )
      }

      const session = await db.liveChatSession.findUnique({ where: { id: sessionId } })
      if (!session) {
        return NextResponse.json({ error: 'Session not found' }, { status: 404 })
      }

      // Verify the assigned user exists and is an instructor or admin
      const assignedUser = await db.user.findUnique({ where: { id: assignedToId } })
      if (!assignedUser) {
        return NextResponse.json({ error: 'Assigned user not found' }, { status: 404 })
      }

      const updatedSession = await db.liveChatSession.update({
        where: { id: sessionId },
        data: {
          assignedToId,
          status: 'active',
        },
        include: {
          assignedTo: { select: { id: true, name: true, email: true, avatar: true } },
        },
      })

      return NextResponse.json({ session: updatedSession, message: 'Session assigned successfully' })
    }

    // Close a session
    if (action === 'close') {
      const { sessionId } = body
      if (!sessionId) {
        return NextResponse.json({ error: 'sessionId is required' }, { status: 400 })
      }

      const session = await db.liveChatSession.findUnique({ where: { id: sessionId } })
      if (!session) {
        return NextResponse.json({ error: 'Session not found' }, { status: 404 })
      }

      const updatedSession = await db.liveChatSession.update({
        where: { id: sessionId },
        data: { status: 'closed' },
      })

      return NextResponse.json({ session: updatedSession, message: 'Session closed' })
    }

    // Update session status
    if (action === 'update-status') {
      const { sessionId, status } = body
      if (!sessionId || !status) {
        return NextResponse.json({ error: 'sessionId and status are required' }, { status: 400 })
      }

      const validStatuses = ['waiting', 'active', 'closed']
      if (!validStatuses.includes(status)) {
        return NextResponse.json(
          { error: `Invalid status. Must be one of: ${validStatuses.join(', ')}` },
          { status: 400 }
        )
      }

      const session = await db.liveChatSession.findUnique({ where: { id: sessionId } })
      if (!session) {
        return NextResponse.json({ error: 'Session not found' }, { status: 404 })
      }

      const updatedSession = await db.liveChatSession.update({
        where: { id: sessionId },
        data: { status },
      })

      return NextResponse.json({ session: updatedSession, message: 'Status updated' })
    }

    return NextResponse.json(
      { error: 'Invalid action. Use "create-session", "send-message", "assign", "close", or "update-status"' },
      { status: 400 }
    )
  } catch (error) {
    console.error('Error in live-chat POST:', error)
    return NextResponse.json({ error: 'Failed to process live chat request' }, { status: 500 })
  }
}
