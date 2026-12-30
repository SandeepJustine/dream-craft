import { NextRequest, NextResponse } from 'next/server'
import { db } from '@/lib/db'
import { Prisma } from '@prisma/client'

// ─── GET /api/community/channels?userId=… ────────────────────────────────────
// Lists every community channel open to browse, annotated for the current
// user: membership state, unread count, last activity and moderation state.
export async function GET(request: NextRequest) {
  try {
    const userId = request.nextUrl.searchParams.get('userId') || undefined
    if (!userId) {
      return NextResponse.json({ error: 'userId is required' }, { status: 400 })
    }
    const user = await db.user.findUnique({ where: { id: userId } })
    if (!user) {
      return NextResponse.json({ error: 'User not found' }, { status: 404 })
    }

    const channels = await db.communityChannel.findMany({
      include: {
        createdBy: { select: { id: true, name: true, role: true } },
        _count: { select: { memberships: true, messages: true } },
      },
      orderBy: { createdAt: 'asc' },
    })

    const [memberships, lastMessages, myBans] = await Promise.all([
      db.communityMembership.findMany({ where: { userId } }),
      Promise.all(
        channels.map((c) =>
          db.communityMessage.findFirst({
            where: { channelId: c.id, isDeleted: false },
            orderBy: { createdAt: 'desc' },
            include: { user: { select: { name: true } } },
          })
        )
      ),
      db.communityBan.findMany({ where: { userId } }),
    ])

    const membershipByChannel = new Map(memberships.map((m) => [m.channelId, m]))
    const channelBans = new Map(myBans.filter((b) => b.channelId).map((b) => [b.channelId!, b]))
    const communityBan = myBans.find((b) => b.channelId === null) || null

    const payload = await Promise.all(
      channels.map(async (c, i) => {
        const membership = membershipByChannel.get(c.id) || null
        let unreadCount = 0
        if (membership) {
          unreadCount = await db.communityMessage.count({
            where: {
              channelId: c.id,
              isDeleted: false,
              userId: { not: userId },
              createdAt: { gt: membership.lastReadAt },
            },
          })
        }
        const last = lastMessages[i]
        return {
          id: c.id,
          name: c.name,
          description: c.description,
          category: c.category,
          icon: c.icon,
          locked: c.locked,
          createdBy: c.createdBy,
          createdAt: c.createdAt,
          memberCount: c._count.memberships,
          messageCount: c._count.messages,
          joined: !!membership,
          myRole: membership?.role || null,
          lastReadAt: membership?.lastReadAt || null,
          unreadCount,
          lastMessageAt: last?.createdAt || null,
          lastMessagePreview: last ? `${last.user.name}: ${last.body.slice(0, 80)}` : null,
          bannedHere: channelBans.has(c.id)
            ? { reason: channelBans.get(c.id)!.reason, at: channelBans.get(c.id)!.createdAt }
            : null,
        }
      })
    )

    return NextResponse.json({
      channels: payload,
      bannedFromCommunity: communityBan ? { reason: communityBan.reason, at: communityBan.createdAt } : null,
      canModerate: user.role === 'admin' || user.role === 'instructor',
    })
  } catch (error) {
    console.error('Error fetching community channels:', error)
    return NextResponse.json({ error: 'Failed to fetch community channels' }, { status: 500 })
  }
}

// ─── POST /api/community/channels ────────────────────────────────────────────
// Actions: create | update | delete | join | leave | mark-read |
//          remove-member | ban-community | unban
//
// Permissions (enforced server-side):
//   create / join / leave / mark-read … every signed-in user
//   update / delete (a channel) … its creator OR admin/instructor
//   remove-member / ban-community / unban … ONLY admin + instructor
export async function POST(request: NextRequest) {
  try {
    const body = await request.json()
    const { action, userId } = body
    if (!userId) {
      return NextResponse.json({ error: 'userId is required' }, { status: 400 })
    }
    const user = await db.user.findUnique({ where: { id: userId } })
    if (!user) {
      return NextResponse.json({ error: 'User not found' }, { status: 404 })
    }
    const isModerator = user.role === 'admin' || user.role === 'instructor'

    // ── create — anyone signed in can open a channel for any theme ──
    if (action === 'create') {
      const name = String(body.name || '').trim().slice(0, 60)
      const description = String(body.description || '').trim().slice(0, 300)
      const category = String(body.category || 'General').trim().slice(0, 30) || 'General'
      const icon = String(body.icon || '💬').trim().slice(0, 8) || '💬'

      if (!name || name.length < 2) {
        return NextResponse.json({ error: 'Channel name must be at least 2 characters' }, { status: 400 })
      }
      const createdCount = await db.communityChannel.count({ where: { createdById: userId } })
      if (createdCount >= 10) {
        return NextResponse.json({ error: 'You have reached the limit of 10 channels you can create' }, { status: 400 })
      }

      const channel = await db.communityChannel
        .create({
          data: {
            name,
            description,
            category,
            icon,
            createdById: userId,
            // The creator joins their own channel as its moderator (content
            // moderation only — member removal stays admin/instructor-only).
            memberships: { create: { userId, role: 'moderator' } },
          },
          include: {
            createdBy: { select: { id: true, name: true, role: true } },
            _count: { select: { memberships: true, messages: true } },
          },
        })
        .catch(async (err: unknown) => {
          if (err instanceof Prisma.PrismaClientKnownRequestError && err.code === 'P2002') {
            throw new Error('A channel with that name already exists — try another name')
          }
          throw err
        })

      return NextResponse.json({ ...channel, joined: true, myRole: 'moderator', unreadCount: 0, bannedHere: null }, { status: 201 })
    }

    // ── everything below operates on a channel, EXCEPT community-wide
    //    moderation (ban-community / community-wide unban) which is
    //    intentionally channel-less ──
    const communityWide = action === 'ban-community' || (action === 'unban' && body.channelId === null)
    const channelId = String(body.channelId || '')
    if (!channelId && !communityWide) {
      return NextResponse.json({ error: 'channelId is required' }, { status: 400 })
    }
    const channel = channelId ? await db.communityChannel.findUnique({ where: { id: channelId } }) : null
    if (channelId && !channel) {
      return NextResponse.json({ error: 'Channel not found' }, { status: 404 })
    }
    const isChannelCreator = channel ? channel.createdById === userId : false

    // ── update — creator or admin/instructor ──
    if (action === 'update') {
      if (!isModerator && !isChannelCreator) {
        return NextResponse.json(
          { error: 'Only the channel creator, admins or instructors can update this channel' },
          { status: 403 }
        )
      }
      const data: Prisma.CommunityChannelUpdateInput = {}
      if (typeof body.name === 'string' && body.name.trim().length >= 2) data.name = body.name.trim().slice(0, 60)
      if (typeof body.description === 'string') data.description = body.description.trim().slice(0, 300)
      if (typeof body.category === 'string' && body.category.trim()) data.category = body.category.trim().slice(0, 30)
      if (typeof body.icon === 'string' && body.icon.trim()) data.icon = body.icon.trim().slice(0, 8)
      if (typeof body.locked === 'boolean' && isModerator) data.locked = body.locked
      const updated = await db.communityChannel.update({
        where: { id: channelId },
        data,
        include: {
          createdBy: { select: { id: true, name: true, role: true } },
          _count: { select: { memberships: true, messages: true } },
        },
      })
      return NextResponse.json(updated)
    }

    // ── delete — creator or admin/instructor ──
    if (action === 'delete') {
      if (!isModerator && !isChannelCreator) {
        return NextResponse.json(
          { error: 'Only the channel creator, admins or instructors can delete this channel' },
          { status: 403 }
        )
      }
      await db.communityChannel.delete({ where: { id: channelId } })
      return NextResponse.json({ ok: true })
    }

    // ── join — anyone signed in (unless banned) ──
    if (action === 'join') {
      const communityBan = await db.communityBan.findFirst({ where: { userId, channelId: null } })
      if (communityBan) {
        return NextResponse.json(
          { error: `You are removed from the community${communityBan.reason ? ` — ${communityBan.reason}` : ''}`, banned: true },
          { status: 403 }
        )
      }
      const channelBan = await db.communityBan.findFirst({ where: { userId, channelId } })
      if (channelBan) {
        return NextResponse.json(
          { error: `You were removed from this channel${channelBan.reason ? ` — ${channelBan.reason}` : ''}`, banned: true },
          { status: 403 }
        )
      }
      const membership = await db.communityMembership.upsert({
        where: { channelId_userId: { channelId, userId } },
        update: {},
        create: { channelId, userId },
        include: { user: { select: { id: true, name: true, role: true, avatar: true } } },
      })
      return NextResponse.json(membership, { status: 201 })
    }

    // ── leave — self only ──
    if (action === 'leave') {
      await db.communityMembership.deleteMany({ where: { channelId, userId } })
      return NextResponse.json({ ok: true })
    }

    // ── mark-read — self only ──
    if (action === 'mark-read') {
      await db.communityMembership.updateMany({
        where: { channelId, userId },
        data: { lastReadAt: new Date() },
      })
      return NextResponse.json({ ok: true })
    }

    // ── moderation — ONLY admin + instructor can remove students ──
    if (action === 'remove-member' || action === 'ban-community' || action === 'unban') {
      if (!isModerator) {
        return NextResponse.json(
          { error: 'Only admins and instructors can remove students from the community' },
          { status: 403 }
        )
      }
      const targetUserId = String(body.targetUserId || '')
      if (!targetUserId) {
        return NextResponse.json({ error: 'targetUserId is required' }, { status: 400 })
      }
      const target = await db.user.findUnique({ where: { id: targetUserId } })
      if (!target) {
        return NextResponse.json({ error: 'Target user not found' }, { status: 404 })
      }
      if (target.role === 'admin' || target.role === 'instructor') {
        return NextResponse.json({ error: 'Staff members cannot be removed from the community' }, { status: 403 })
      }
      const reason = String(body.reason || '').trim().slice(0, 300)

      if (action === 'remove-member') {
        const existing = await db.communityBan.findFirst({ where: { userId: targetUserId, channelId } })
        if (!existing) {
          await db.communityBan.create({ data: { userId: targetUserId, channelId, reason, bannedById: userId } })
        }
        const membership = await db.communityMembership.findUnique({
          where: { channelId_userId: { channelId, userId: targetUserId } },
          include: { user: { select: { id: true, name: true, role: true, avatar: true } } },
        })
        if (membership) {
          await db.communityMembership.delete({ where: { id: membership.id } })
        }
        return NextResponse.json({ ok: true, removed: membership?.user || { id: targetUserId, name: target.name } })
      }

      if (action === 'ban-community') {
        const existing = await db.communityBan.findFirst({ where: { userId: targetUserId, channelId: null } })
        if (!existing) {
          await db.communityBan.create({ data: { userId: targetUserId, channelId: null, reason, bannedById: userId } })
        }
        await db.communityMembership.deleteMany({ where: { userId: targetUserId } })
        return NextResponse.json({ ok: true })
      }

      // unban — channelId === null lifts the community-wide ban
      if (body.channelId === null) {
        await db.communityBan.deleteMany({ where: { userId: targetUserId, channelId: null } })
      } else {
        await db.communityBan.deleteMany({ where: { userId: targetUserId, channelId } })
      }
      return NextResponse.json({ ok: true })
    }

    return NextResponse.json({ error: `Unknown action: ${action}` }, { status: 400 })
  } catch (error) {
    console.error('Error in community channels POST:', error)
    const message = error instanceof Error ? error.message : 'Failed to process request'
    return NextResponse.json({ error: message }, { status: 500 })
  }
}
