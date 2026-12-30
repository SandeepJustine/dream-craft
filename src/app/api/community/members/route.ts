import { NextRequest, NextResponse } from 'next/server'
import { db } from '@/lib/db'

// ─── GET /api/community/members?userId=…&channelId=… ─────────────────────────
// Full member roster for a channel so the members panel works even when the
// realtime socket (mini-service) is unavailable — e.g. on the deployed site.
//
// Response:
//   members[]    — id, name, role (platform role), avatar, country, channelRole,
//                  joinedAt, lastSeenAt (membership lastReadAt, used as a soft
//                  "recently active" signal), online (presence injected by the
//                  UI when the socket is live)
//   banned[]     — banned users visible to admin/instructor: channel bans for
//                  this channel PLUS community-wide bans (scope: 'community')
//   canModerate  — true for admin/instructor
export async function GET(request: NextRequest) {
  try {
    const sp = request.nextUrl.searchParams
    const userId = sp.get('userId') || ''
    const channelId = sp.get('channelId') || ''

    if (!userId || !channelId) {
      return NextResponse.json({ error: 'userId and channelId are required' }, { status: 400 })
    }

    const requester = await db.user.findUnique({ where: { id: userId } })
    if (!requester) {
      return NextResponse.json({ error: 'User not found' }, { status: 404 })
    }

    const channel = await db.communityChannel.findUnique({ where: { id: channelId } })
    if (!channel) {
      return NextResponse.json({ error: 'Channel not found' }, { status: 404 })
    }

    const isModerator = requester.role === 'admin' || requester.role === 'instructor'

    const communityBan = await db.communityBan.findFirst({ where: { userId, channelId: null } })
    if (communityBan) {
      return NextResponse.json(
        { error: `You are removed from the community${communityBan.reason ? ` — ${communityBan.reason}` : ''}`, banned: true },
        { status: 403 }
      )
    }

    const memberships = await db.communityMembership.findMany({
      where: { channelId },
      include: {
        user: {
          select: { id: true, name: true, role: true, avatar: true, country: true },
        },
      },
      orderBy: { joinedAt: 'asc' },
    })

    const staffRank = (role: string) => (role === 'admin' ? 0 : role === 'instructor' ? 1 : 2)
    const members = memberships
      .map((m) => ({
        id: m.user.id,
        name: m.user.name || 'Member',
        role: m.user.role,
        avatar: m.user.avatar,
        country: m.user.country,
        channelRole: m.role as 'member' | 'moderator',
        joinedAt: m.joinedAt,
        lastSeenAt: m.lastReadAt,
      }))
      .sort((a, b) => {
        const r = staffRank(a.role) - staffRank(b.role)
        if (r !== 0) return r
        if (a.channelRole !== b.channelRole) return a.channelRole === 'moderator' ? -1 : 1
        return new Date(a.joinedAt).getTime() - new Date(b.joinedAt).getTime()
      })

    let banned: {
      id: string
      name: string
      avatar: string | null
      reason: string
      at: Date
      scope: 'channel' | 'community'
    }[] = []

    if (isModerator) {
      const bans = await db.communityBan.findMany({
        where: { OR: [{ channelId }, { channelId: null }] },
        include: { user: { select: { id: true, name: true, avatar: true } } },
        orderBy: { createdAt: 'desc' },
      })
      const seen = new Set<string>()
      banned = bans
        .filter((b) => {
          if (seen.has(b.userId)) return false
          seen.add(b.userId)
          return true
        })
        .map((b) => ({
          id: b.user.id,
          name: b.user.name || 'Member',
          avatar: b.user.avatar,
          reason: b.reason,
          at: b.createdAt,
          scope: b.channelId ? ('channel' as const) : ('community' as const),
        }))
    }

    return NextResponse.json({
      members,
      banned,
      canModerate: isModerator,
      isChannelCreator: channel.createdById === userId,
    })
  } catch (error) {
    console.error('Error fetching community members:', error)
    return NextResponse.json({ error: 'Failed to fetch channel members' }, { status: 500 })
  }
}
