import { NextRequest, NextResponse } from 'next/server'
import { db } from '@/lib/db'

// ─── GET /api/announcements ──────────────────────────────────────────────────
// Returns all announcements, newest first. Pinned announcements are sorted to
// the top. Public — any logged-in user (student/instructor/admin) can read.
export async function GET(request: NextRequest) {
  try {
    const searchParams = request.nextUrl.searchParams
    const limit = parseInt(searchParams.get('limit') || '50', 10)

    const announcements = await db.announcement.findMany({
      include: {
        author: {
          select: { id: true, name: true, email: true, role: true, avatar: true },
        },
      },
      orderBy: [
        { pinned: 'desc' },   // pinned first
        { createdAt: 'desc' }, // then newest
      ],
      take: Math.min(limit, 200),
    })

    return NextResponse.json(announcements)
  } catch (error) {
    console.error('Error fetching announcements:', error)
    return NextResponse.json({ error: 'Failed to fetch announcements' }, { status: 500 })
  }
}

// ─── POST /api/announcements ─────────────────────────────────────────────────
// Actions: create | delete
// Only admins and instructors can create/delete announcements.
export async function POST(request: NextRequest) {
  try {
    const body = await request.json()
    const { action, userId } = body

    // ── Verify the user exists + has permission ──
    if (!userId) {
      return NextResponse.json({ error: 'userId is required' }, { status: 400 })
    }
    const user = await db.user.findUnique({ where: { id: userId } })
    if (!user) {
      return NextResponse.json({ error: 'User not found' }, { status: 404 })
    }
    if (user.role !== 'admin' && user.role !== 'instructor') {
      return NextResponse.json(
        { error: 'Only admins and instructors can manage announcements' },
        { status: 403 }
      )
    }

    // ── Create a new announcement ──
    if (action === 'create') {
      const { title, body: text, type, pinned } = body
      if (!title || !title.trim()) {
        return NextResponse.json({ error: 'title is required' }, { status: 400 })
      }
      if (!text || !text.trim()) {
        return NextResponse.json({ error: 'body is required' }, { status: 400 })
      }

      const announcement = await db.announcement.create({
        data: {
          title: title.trim(),
          body: text.trim(),
          type: type || 'info',
          pinned: !!pinned,
          authorId: userId,
        },
        include: {
          author: {
            select: { id: true, name: true, email: true, role: true, avatar: true },
          },
        },
      })

      return NextResponse.json(announcement, { status: 201 })
    }

    // ── Delete an announcement ──
    if (action === 'delete') {
      const { id } = body
      if (!id) {
        return NextResponse.json({ error: 'id is required' }, { status: 400 })
      }

      const existing = await db.announcement.findUnique({ where: { id } })
      if (!existing) {
        return NextResponse.json({ error: 'Announcement not found' }, { status: 404 })
      }

      // Only the author or an admin can delete
      if (existing.authorId !== userId && user.role !== 'admin') {
        return NextResponse.json(
          { error: 'You can only delete your own announcements (or be an admin)' },
          { status: 403 }
        )
      }

      await db.announcement.delete({ where: { id } })
      return NextResponse.json({ success: true })
    }

    // ── Update an announcement (edit title/body/type/pinned) ──
    if (action === 'update') {
      const { id, title, body: text, type, pinned } = body
      if (!id) {
        return NextResponse.json({ error: 'id is required' }, { status: 400 })
      }

      const existing = await db.announcement.findUnique({ where: { id } })
      if (!existing) {
        return NextResponse.json({ error: 'Announcement not found' }, { status: 404 })
      }

      // Only the author or an admin can edit
      if (existing.authorId !== userId && user.role !== 'admin') {
        return NextResponse.json(
          { error: 'You can only edit your own announcements (or be an admin)' },
          { status: 403 }
        )
      }

      const updateData: Record<string, unknown> = {}
      if (title !== undefined) updateData.title = title.trim()
      if (text !== undefined) updateData.body = text.trim()
      if (type !== undefined) updateData.type = type
      if (pinned !== undefined) updateData.pinned = !!pinned

      const updated = await db.announcement.update({
        where: { id },
        data: updateData,
        include: {
          author: {
            select: { id: true, name: true, email: true, role: true, avatar: true },
          },
        },
      })

      return NextResponse.json(updated)
    }

    return NextResponse.json(
      { error: 'Invalid action. Use "create", "delete", or "update"' },
      { status: 400 }
    )
  } catch (error) {
    console.error('Error with announcement action:', error)
    return NextResponse.json({ error: 'Failed to process announcement action' }, { status: 500 })
  }
}
