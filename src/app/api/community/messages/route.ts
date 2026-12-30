import { NextRequest, NextResponse } from 'next/server'
import { db } from '@/lib/db'

// ─── Community messages ──────────────────────────────────────────────────────
// GET  ?userId&channelId[&before][&limit] → channel context + message history
// POST actions: send | react | pin | delete
//
// Permission model:
//   read … every signed-in, non-banned user (channels are public)
//   send … members only, channel not locked (staff can post in locked channels)
//   react … every signed-in, non-banned user
//   pin / delete … author, channel creator, or admin/instructor

const MAX_BODY = 2000
const QUICK_EMOJIS = ['👍', '❤️', '🙏', '😄', '🎉', '🔥', '😮', '💪']

/** Flood guard — max 20 messages per minute per user (in-memory, per server). */
const flood = new Map<string, number[]>()
function isFlooding(userId: string): boolean {
  const now = Date.now()
  const stamps = (flood.get(userId) || []).filter((t) => now - t < 60_000)
  stamps.push(now)
  flood.set(userId, stamps)
  return stamps.length > 20
}

const messageInclude = {
  user: { select: { id: true, name: true, role: true, avatar: true, country: true } },
  reactions: { include: { user: { select: { id: true, name: true } } }, orderBy: { createdAt: 'asc' as const } },
}

async function moderationContext(userId: string, channelId: string) {
  const [user, channel] = await Promise.all([
    db.user.findUnique({ where: { id: userId } }),
    db.communityChannel.findUnique({ where: { id: channelId } }),
  ])
  if (!user) return { error: 'User not found', status: 404 as const }
  if (!channel) return { error: 'Channel not found', status: 404 as const }
  const isModerator = user.role === 'admin' || user.role === 'instructor'
  const isChannelCreator = channel.createdById === userId
  return { user, channel, isModerator, isChannelCreator }
}

async function banState(userId: string, channelId: string) {
  const communityBan = await db.communityBan.findFirst({ where: { userId, channelId: null } })
  if (communityBan) {
    return {
      banned: true,
      scope: 'community' as const,
      reason: communityBan.reason,
      bannedById: communityBan.bannedById,
    }
  }
  const channelBan = await db.communityBan.findFirst({ where: { userId, channelId } })
  if (channelBan) {
    return {
      banned: true,
      scope: 'channel' as const,
      reason: channelBan.reason,
      bannedById: channelBan.bannedById,
    }
  }
  return { banned: false as const }
}

// ─── GET /api/community/messages?userId=…&channelId=… ────────────────────────
export async function GET(request: NextRequest) {
  try {
    const sp = request.nextUrl.searchParams
    const userId = sp.get('userId') || ''
    const channelId = sp.get('channelId') || ''
    const limit = Math.min(parseInt(sp.get('limit') || '80', 10) || 80, 200)
    const before = sp.get('before') // ISO date cursor for "load older"

    if (!userId || !channelId) {
      return NextResponse.json({ error: 'userId and channelId are required' }, { status: 400 })
    }

    const ctx = await moderationContext(userId, channelId)
    if ('error' in ctx) {
      return NextResponse.json({ error: ctx.error }, { status: ctx.status })
    }
    const { user, channel, isModerator, isChannelCreator } = ctx

    const ban = await banState(userId, channelId)
    if (ban.banned) {
      return NextResponse.json(
        {
          error:
            ban.scope === 'community'
              ? `You are removed from the community${ban.reason ? ` — ${ban.reason}` : ''}`
              : `You were removed from this channel${ban.reason ? ` — ${ban.reason}` : ''}`,
          banned: true,
          scope: ban.scope,
          reason: ban.reason,
        },
        { status: 403 }
      )
    }

    const [membership, messageCount, pinned] = await Promise.all([
      db.communityMembership.findUnique({
        where: { channelId_userId: { channelId, userId } },
      }),
      db.communityMessage.count({ where: { channelId, isDeleted: false } }),
      db.communityMessage.findMany({
        where: { channelId, pinned: true, isDeleted: false },
        include: messageInclude,
        orderBy: { createdAt: 'desc' },
        take: 5,
      }),
    ])

    const messages = await db.communityMessage.findMany({
      where: { channelId, ...(before ? { createdAt: { lt: new Date(before) } } : {}) },
      include: messageInclude,
      orderBy: { createdAt: 'desc' },
      take: limit,
    })

    return NextResponse.json({
      channel: {
        id: channel.id,
        name: channel.name,
        description: channel.description,
        category: channel.category,
        icon: channel.icon,
        locked: channel.locked,
        createdBy: channel.createdById,
        createdAt: channel.createdAt,
      },
      joined: !!membership,
      myRole: membership?.role || null,
      canPost: !!membership && (!channel.locked || isModerator),
      canModerate: isModerator,
      isChannelCreator,
      memberCount: await db.communityMembership.count({ where: { channelId } }),
      messageCount,
      pinned,
      messages: messages.reverse(), // oldest → newest for direct rendering
      hasMore: messages.length === limit,
    })
  } catch (error) {
    console.error('Error fetching community messages:', error)
    return NextResponse.json({ error: 'Failed to fetch community messages' }, { status: 500 })
  }
}

// ─── POST /api/community/messages ────────────────────────────────────────────
export async function POST(request: NextRequest) {
  try {
    const body = await request.json()
    const { action, userId } = body
    if (!userId) {
      return NextResponse.json({ error: 'userId is required' }, { status: 400 })
    }

    // ── send ──
    if (action === 'send') {
      const channelId = String(body.channelId || '')
      const text = String(body.body || '').trim()
      if (!channelId || !text) {
        return NextResponse.json({ error: 'channelId and body are required' }, { status: 400 })
      }
      if (text.length > MAX_BODY) {
        return NextResponse.json({ error: `Message is too long — max ${MAX_BODY} characters` }, { status: 400 })
      }
      if (isFlooding(userId)) {
        return NextResponse.json({ error: 'You are sending messages too quickly — take a breath 🙂' }, { status: 429 })
      }

      const ctx = await moderationContext(userId, channelId)
      if ('error' in ctx) {
        return NextResponse.json({ error: ctx.error }, { status: ctx.status })
      }
      const { channel, isModerator } = ctx

      const ban = await banState(userId, channelId)
      if (ban.banned) {
        return NextResponse.json(
          {
            error:
              ban.scope === 'community'
                ? `You are removed from the community${ban.reason ? ` — ${ban.reason}` : ''}`
                : `You were removed from this channel${ban.reason ? ` — ${ban.reason}` : ''}`,
            banned: true,
            scope: ban.scope,
            reason: ban.reason,
          },
          { status: 403 }
        )
      }

      const membership = await db.communityMembership.findUnique({
        where: { channelId_userId: { channelId, userId } },
      })
      if (!membership) {
        return NextResponse.json({ error: 'Join the channel before posting', needsJoin: true }, { status: 403 })
      }
      if (channel.locked && !isModerator) {
        return NextResponse.json({ error: 'This channel is locked — only staff can post right now' }, { status: 403 })
      }

      const message = await db.communityMessage.create({
        data: { channelId, userId, body: text },
        include: messageInclude,
      })
      await db.communityMembership.update({
        where: { id: membership.id },
        data: { lastReadAt: new Date() },
      })
      return NextResponse.json(message, { status: 201 })
    }

    // ── react (toggle) ──
    if (action === 'react') {
      const messageId = String(body.messageId || '')
      const emoji = String(body.emoji || '').slice(0, 8)
      if (!messageId || !emoji) {
        return NextResponse.json({ error: 'messageId and emoji are required' }, { status: 400 })
      }
      const message = await db.communityMessage.findUnique({ where: { id: messageId } })
      if (!message) {
        return NextResponse.json({ error: 'Message not found' }, { status: 404 })
      }
      const ban = await banState(userId, message.channelId)
      if (ban.banned) {
        return NextResponse.json({ error: 'You were removed from the community', banned: true }, { status: 403 })
      }
      const existing = await db.communityReaction.findUnique({
        where: { messageId_userId_emoji: { messageId, userId, emoji } },
      })
      if (existing) {
        await db.communityReaction.delete({ where: { id: existing.id } })
      } else {
        await db.communityReaction.create({ data: { messageId, userId, emoji } })
      }
      const reactions = await db.communityReaction.findMany({
        where: { messageId },
        include: { user: { select: { id: true, name: true } } },
        orderBy: { createdAt: 'asc' },
      })
      return NextResponse.json({ messageId, reactions })
    }

    // ── pin (toggle) — author is NOT enough; creator/staff only ──
    if (action === 'pin') {
      const messageId = String(body.messageId || '')
      const message = await db.communityMessage.findUnique({ where: { id: messageId } })
      if (!message) {
        return NextResponse.json({ error: 'Message not found' }, { status: 404 })
      }
      const ctx = await moderationContext(userId, message.channelId)
      if ('error' in ctx) {
        return NextResponse.json({ error: ctx.error }, { status: ctx.status })
      }
      if (!ctx.isModerator && !ctx.isChannelCreator) {
        return NextResponse.json({ error: 'Only channel creators, admins or instructors can pin messages' }, { status: 403 })
      }
      if (!message.pinned) {
        const pinnedCount = await db.communityMessage.count({ where: { channelId: message.channelId, pinned: true } })
        if (pinnedCount >= 5) {
          return NextResponse.json({ error: 'Maximum 5 pinned messages per channel — unpin one first' }, { status: 400 })
        }
      }
      const updated = await db.communityMessage.update({
        where: { id: messageId },
        data: { pinned: !message.pinned },
        include: messageInclude,
      })
      return NextResponse.json(updated)
    }

    // ── delete (soft) — own messages, channel creator, or staff ──
    if (action === 'delete') {
      const messageId = String(body.messageId || '')
      const message = await db.communityMessage.findUnique({ where: { id: messageId } })
      if (!message) {
        return NextResponse.json({ error: 'Message not found' }, { status: 404 })
      }
      const ctx = await moderationContext(userId, message.channelId)
      if ('error' in ctx) {
        return NextResponse.json({ error: ctx.error }, { status: ctx.status })
      }
      const isAuthor = message.userId === userId
      if (!isAuthor && !ctx.isModerator && !ctx.isChannelCreator) {
        return NextResponse.json({ error: 'You can only delete your own messages' }, { status: 403 })
      }
      const updated = await db.communityMessage.update({
        where: { id: messageId },
        data: { isDeleted: true, deletedBy: isAuthor && message.userId === userId ? null : userId, body: '', pinned: false },
        include: messageInclude,
      })
      return NextResponse.json(updated)
    }

    return NextResponse.json({ error: `Unknown action: ${action}` }, { status: 400 })
  } catch (error) {
    console.error('Error in community messages POST:', error)
    const message = error instanceof Error ? error.message : 'Failed to process request'
    return NextResponse.json({ error: message }, { status: 500 })
  }
}
