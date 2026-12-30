'use client'

/**
 * DreamCraft LMS — Community page.
 *
 * Discord-inspired, real-time community workspace:
 *  - Left:  channel sidebar (grouped by category, search, unread pills)
 *  - Center: chat column (pinned banner, messages, typing, composer)
 *  - Right: members panel (presence + staff moderation), docked ≥xl / overlay <xl
 *
 * REST contract:  /api/community/channels  +  /api/community/messages
 * Realtime:       socket.io mini-service on port 3004 (via gateway XTransformPort)
 */

import { useCallback, useEffect, useMemo, useRef, useState, type KeyboardEvent } from 'react'
import { io, Socket } from 'socket.io-client'
import { useAppStore } from '@/lib/store'
import { cn } from '@/lib/utils'
import { Button } from '@/components/ui/button'
import { Badge } from '@/components/ui/badge'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Textarea } from '@/components/ui/textarea'
import { Separator } from '@/components/ui/separator'
import { Skeleton } from '@/components/ui/skeleton'
import { Switch } from '@/components/ui/switch'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@/components/ui/alert-dialog'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover'
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip'
import { toast } from 'sonner'
import { UserAvatar } from '@/components/lms/UserAvatar'
import {
  AlertTriangle,
  ArrowDown,
  Ban,
  ChevronDown,
  Loader2,
  Lock,
  LockOpen,
  LogIn,
  Megaphone,
  MessagesSquare,
  MoreVertical,
  Pencil,
  Pin,
  PinOff,
  Plus,
  Search,
  Send,
  Settings,
  ShieldAlert,
  Smile,
  Trash2,
  Users,
  X,
} from 'lucide-react'

// ─── Types ───────────────────────────────────────────────────────────────────

type StoreUser = { id: string; name: string; email: string; avatar?: string; role?: string }

interface ChannelCreator {
  id: string
  name: string
  role: string
}

interface CommunityChannel {
  id: string
  name: string
  description: string
  category: string
  icon: string // emoji
  locked: boolean
  createdBy: ChannelCreator
  createdAt: string
  memberCount: number
  messageCount: number
  joined: boolean
  myRole: 'member' | 'moderator' | null
  lastReadAt: string | null
  unreadCount: number
  lastMessageAt: string | null
  lastMessagePreview: string | null
  bannedHere: { reason: string; at: string } | null
}

interface ChannelsResponse {
  channels: CommunityChannel[]
  bannedFromCommunity: { reason: string; at: string } | null
  canModerate: boolean
}

interface CommunityMessageUser {
  id: string
  name: string
  role: string
  avatar: string | null
  country: string | null
}

interface MessageReaction {
  id: string
  emoji: string
  userId: string
  user: { id: string; name: string }
}

interface CommunityMessage {
  id: string
  channelId: string
  body: string
  pinned: boolean
  isDeleted: boolean
  createdAt: string
  updatedAt: string
  user: CommunityMessageUser
  reactions: MessageReaction[]
}

interface ChannelDetail {
  channel: {
    id: string
    name: string
    description: string
    category: string
    icon: string
    locked: boolean
    createdBy: string
    createdAt: string
  }
  joined: boolean
  myRole: 'member' | 'moderator' | null
  canPost: boolean
  canModerate: boolean
  isChannelCreator: boolean
  memberCount: number
  messageCount: number
  pinned: CommunityMessage[]
  messages: CommunityMessage[]
  hasMore: boolean
}

interface PresenceUser {
  id: string
  name: string
  role: string
  avatar: string | null
}

interface TypingEntry {
  userId: string
  userName: string
  at: number
}

interface BannedState {
  scope: string
  reason: string
}

/** A channel member as returned by /api/community/members. */
interface ChannelMember {
  id: string
  name: string
  role: string
  avatar: string | null
  country: string | null
  channelRole: 'member' | 'moderator'
  joinedAt: string
  lastSeenAt: string
}

/** A channel/community-banned user (staff view, from /api/community/members). */
interface BannedMemberRow {
  id: string
  name: string
  avatar: string | null
  reason: string
  at: string
  scope: 'channel' | 'community'
}

// ─── Socket payload shapes ───────────────────────────────────────────────────

interface SocketMessagePayload {
  channelId: string
  message: CommunityMessage
}
interface SocketPresencePayload {
  channelId: string
  online: PresenceUser[]
}
interface SocketTypingPayload {
  channelId: string
  userId: string
  userName: string
  typing: boolean
}
interface SocketMemberJoinedPayload {
  channelId: string
  user: PresenceUser
}
interface SocketMemberRemovedPayload {
  channelId: string | null
  targetUserId: string
  targetName: string
  removedByName: string
  reason?: string
}
interface SocketYouWereRemovedPayload {
  channelId: string | null
  byName: string
  reason?: string
}
interface SocketOnlineCountPayload {
  count: number
}

// ─── Constants ───────────────────────────────────────────────────────────────

const COMMUNITY_SOCKET_URL = '/?XTransformPort=3004'
const CATEGORIES = ['General', 'Faith', 'Study', 'Support', 'Fun', 'Regional'] as const
const CUSTOM_CATEGORY = '__custom'
const DEFAULT_ICON = '💬'
const EMOJI_OPTIONS = ['💬', '🌍', '👋', '🙏', '📖', '📚', '💻', '🎉', '🎵', '✈️', '🍕', '⚽', '🎨', '🗣️', '💡', '🤝']
const QUICK_REACTIONS = ['👍', '❤️', '🙏', '😄', '🎉', '🔥', '😮', '💪']
const MAX_MESSAGE_LENGTH = 2000
const GROUP_WINDOW_MS = 5 * 60 * 1000

// ─── Helpers ─────────────────────────────────────────────────────────────────

/** Compact relative time for chat rows / sidebar activity: "now", "2m", "3h", "5d", "Mar 3". */
function timeAgo(dateStr: string): string {
  const date = new Date(dateStr)
  const diffMs = Date.now() - date.getTime()
  const diffMin = Math.floor(diffMs / 60000)
  const diffHr = Math.floor(diffMin / 60)
  const diffDay = Math.floor(diffHr / 24)
  if (diffMin < 1) return 'now'
  if (diffMin < 60) return `${diffMin}m`
  if (diffHr < 24) return `${diffHr}h`
  if (diffDay < 7) return `${diffDay}d`
  return date.toLocaleDateString('en-US', { month: 'short', day: 'numeric' })
}

/** Should message i be rendered as a compact continuation of the previous one? */
function isGroupedWith(messages: CommunityMessage[], i: number): boolean {
  if (i <= 0) return false
  const prev = messages[i - 1]
  const msg = messages[i]
  if (prev.user.id !== msg.user.id) return false
  const gap = new Date(msg.createdAt).getTime() - new Date(prev.createdAt).getTime()
  return gap >= 0 && gap <= GROUP_WINDOW_MS
}

function roleBadge(role?: string | null): { label: string; className: string } | null {
  switch (role) {
    case 'admin':
      return {
        label: 'Admin',
        className: 'bg-amber-100 text-amber-800 border-amber-200 dark:bg-amber-900/40 dark:text-amber-300 dark:border-amber-800',
      }
    case 'instructor':
      return {
        label: 'Instructor',
        className: 'bg-emerald-100 text-emerald-800 border-emerald-200 dark:bg-emerald-900/40 dark:text-emerald-300 dark:border-emerald-800',
      }
    default:
      return null
  }
}

function avatarRingClass(role?: string | null): string {
  if (role === 'admin') return 'ring-2 ring-amber-400 ring-offset-2 ring-offset-background'
  if (role === 'instructor') return 'ring-2 ring-emerald-400 ring-offset-2 ring-offset-background'
  return 'ring-1 ring-primary/20'
}

function simpleUser(u: StoreUser): PresenceUser {
  return { id: u.id, name: u.name, role: u.role || 'student', avatar: u.avatar ?? null }
}

function unreadLabel(n: number): string {
  return n > 99 ? '99+' : String(n)
}

function typingLabel(names: string[]): string | null {
  if (names.length === 0) return null
  if (names.length === 1) return `${names[0]} is typing…`
  if (names.length === 2) return `${names[0]} and ${names[1]} are typing…`
  return `${names[0]}, ${names[1]} and ${names.length - 2} more are typing…`
}

// ─── ChannelSidebar ──────────────────────────────────────────────────────────

interface ChannelSidebarProps {
  channels: CommunityChannel[]
  selectedId: string | null
  onSelect: (id: string) => void
  loading: boolean
  error: string | null
  onRetry: () => void
  onNewChannel: () => void
}

function ChannelSidebar({ channels, selectedId, onSelect, loading, error, onRetry, onNewChannel }: ChannelSidebarProps) {
  const [search, setSearch] = useState('')

  const groups = useMemo(() => {
    const q = search.trim().toLowerCase()
    const filtered = q
      ? channels.filter((c) => `${c.name} ${c.description} ${c.category}`.toLowerCase().includes(q))
      : channels
    const map = new Map<string, CommunityChannel[]>()
    for (const c of filtered) {
      const key = (c.category || 'Other').trim() || 'Other'
      const list = map.get(key) ?? []
      list.push(c)
      map.set(key, list)
    }
    return Array.from(map.entries())
      .sort((a, b) => a[0].localeCompare(b[0]))
      .map(([category, list]) => ({
        category,
        channels: [...list].sort((a, b) => a.name.localeCompare(b.name)),
      }))
  }, [channels, search])

  return (
    <div className="flex min-h-0 w-full flex-1 flex-col">
      {/* Header row */}
      <div className="flex items-center justify-between px-3 pb-2 pt-3">
        <h2 className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">Channels</h2>
        <Button
          size="sm"
          variant="outline"
          className="h-7 gap-1 px-2 text-xs"
          onClick={onNewChannel}
          aria-label="Create a new channel"
        >
          <Plus className="h-3.5 w-3.5" /> New
        </Button>
      </div>

      {/* Search */}
      <div className="px-3 pb-2">
        <div className="relative">
          <Search
            className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-muted-foreground"
            aria-hidden
          />
          <Input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search channels"
            className="h-9 pl-8 pr-7 text-xs"
            aria-label="Search channels by name, description or category"
          />
          {search && (
            <button
              onClick={() => setSearch('')}
              className="absolute right-2 top-1/2 flex h-6 w-6 -translate-y-1/2 items-center justify-center rounded-md text-muted-foreground hover:bg-muted hover:text-foreground"
              aria-label="Clear search"
            >
              <X className="h-3 w-3" />
            </button>
          )}
        </div>
      </div>

      {loading ? (
        <div className="space-y-2 px-3 pt-2">
          {[0, 1, 2, 3, 4, 5].map((i) => (
            <Skeleton key={i} className="h-11 w-full rounded-lg" />
          ))}
        </div>
      ) : error ? (
        <div className="px-3 py-6 text-center">
          <AlertTriangle className="mx-auto mb-2 h-6 w-6 text-muted-foreground/40" aria-hidden />
          <p className="mb-3 text-xs text-muted-foreground">{error}</p>
          <Button variant="outline" size="sm" onClick={onRetry}>
            Try again
          </Button>
        </div>
      ) : groups.length === 0 ? (
        <div className="px-4 py-6 text-center text-xs text-muted-foreground">
          {search ? 'No channels match your search.' : 'No channels yet — create the first one!'}
        </div>
      ) : (
        <nav className="min-h-0 flex-1 overflow-y-auto px-2 pb-3" aria-label="Channel list">
          {groups.map((g) => (
            <div key={g.category}>
              <p className="px-2 pb-1 pt-3 text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">
                {g.category}
              </p>
              <ul className="space-y-0.5">
                {g.channels.map((c) => (
                  <li key={c.id}>
                    <button
                      onClick={() => {
                        if (!c.bannedHere) onSelect(c.id)
                      }}
                      aria-disabled={c.bannedHere ? 'true' : undefined}
                      aria-current={c.id === selectedId ? 'true' : undefined}
                      className={cn(
                        'flex w-full items-start gap-2 rounded-lg border px-2.5 py-2 text-left transition-colors',
                        c.id === selectedId
                          ? 'border-primary/30 bg-primary/10 text-primary'
                          : 'border-transparent hover:bg-muted/70',
                        c.bannedHere && 'cursor-not-allowed opacity-50 hover:bg-transparent'
                      )}
                    >
                      {c.bannedHere ? (
                        <Tooltip>
                          <TooltipTrigger asChild>
                            <span className="mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center text-muted-foreground">
                              <Ban className="h-4 w-4" aria-hidden />
                            </span>
                          </TooltipTrigger>
                          <TooltipContent>
                            Removed by a moderator
                            {c.bannedHere.reason ? `: ${c.bannedHere.reason}` : ''}
                          </TooltipContent>
                        </Tooltip>
                      ) : (
                        <span className="mt-0.5 shrink-0 text-base leading-none" aria-hidden>
                          {c.icon}
                        </span>
                      )}
                      <span className="min-w-0 flex-1">
                        <span className="flex items-center gap-1.5">
                          <span className="truncate text-sm font-medium">{c.name}</span>
                          {c.locked && <Lock className="h-3 w-3 shrink-0 text-muted-foreground" aria-hidden />}
                          {c.unreadCount > 0 && (
                            <span className="ml-auto flex h-5 min-w-5 shrink-0 items-center justify-center rounded-full bg-primary px-1.5 text-[10px] font-semibold text-primary-foreground">
                              {unreadLabel(c.unreadCount)}
                            </span>
                          )}
                        </span>
                        <span className="block truncate text-[11px] text-muted-foreground">
                          {c.lastMessagePreview ?? 'No messages yet'}
                        </span>
                        <span className="block text-[10px] text-muted-foreground/80">
                          {c.memberCount} member{c.memberCount === 1 ? '' : 's'}
                          {c.lastMessageAt ? ` · ${timeAgo(c.lastMessageAt)}` : ''}
                        </span>
                      </span>
                    </button>
                  </li>
                ))}
              </ul>
            </div>
          ))}
          <p className="px-2 pb-2 pt-4 text-[10px] leading-relaxed text-muted-foreground/80">
            Be kind and encouraging. Staff members moderate all channels.
          </p>
        </nav>
      )}
    </div>
  )
}

// ─── Mobile channel chip strip (<lg) ─────────────────────────────────────────

function MobileChannelStrip({
  channels,
  selectedId,
  onSelect,
  loading,
}: {
  channels: CommunityChannel[]
  selectedId: string | null
  onSelect: (id: string) => void
  loading: boolean
}) {
  if (loading) {
    return (
      <div className="flex gap-2 overflow-hidden border-b border-border px-3 py-2 lg:hidden">
        {[0, 1, 2].map((i) => (
          <Skeleton key={i} className="h-9 w-24 rounded-full" />
        ))}
      </div>
    )
  }
  if (channels.length === 0) return null
  return (
    <div className="flex gap-2 overflow-x-auto border-b border-border px-3 py-2 lg:hidden" aria-label="Channels">
      {channels.map((c) => (
        <button
          key={c.id}
          onClick={() => {
            if (!c.bannedHere) onSelect(c.id)
          }}
          aria-disabled={c.bannedHere ? 'true' : undefined}
          aria-current={c.id === selectedId ? 'true' : undefined}
          className={cn(
            'flex min-h-[36px] shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full border px-3 py-1.5 text-xs font-medium transition-colors',
            c.id === selectedId
              ? 'border-primary bg-primary text-primary-foreground'
              : 'border-border bg-muted/40 hover:bg-muted',
            c.bannedHere && 'cursor-not-allowed opacity-50'
          )}
        >
          <span aria-hidden>{c.icon}</span>
          <span className="max-w-[120px] truncate">{c.name}</span>
          {c.locked && <Lock className="h-3 w-3" aria-hidden />}
          {c.unreadCount > 0 && (
            <span
              className={cn(
                'rounded-full px-1.5 py-0.5 text-[10px] font-semibold leading-none',
                c.id === selectedId ? 'bg-primary-foreground text-primary' : 'bg-primary text-primary-foreground'
              )}
            >
              {unreadLabel(c.unreadCount)}
            </span>
          )}
        </button>
      ))}
    </div>
  )
}

// ─── MessageRow ──────────────────────────────────────────────────────────────

interface MessageRowProps {
  message: CommunityMessage
  grouped: boolean
  currentUserId: string
  creatorId: string | null
  canModerate: boolean
  isChannelCreator: boolean
  onReact: (messageId: string, emoji: string) => void
  onTogglePin: (m: CommunityMessage) => void
  onRequestDelete: (m: CommunityMessage) => void
}

function MessageRow({
  message,
  grouped,
  currentUserId,
  creatorId,
  canModerate,
  isChannelCreator,
  onReact,
  onTogglePin,
  onRequestDelete,
}: MessageRowProps) {
  const mine = message.user.id === currentUserId
  const badge = roleBadge(message.user.role)
  const isChannelCreatorAuthor =
    creatorId !== null && message.user.id === creatorId && message.user.role === 'student'

  const canPin = !message.isDeleted && (canModerate || isChannelCreator)
  const canDelete = !message.isDeleted && (mine || canModerate || isChannelCreator)

  const reactionGroups = useMemo(() => {
    const map = new Map<string, { emoji: string; count: number; mine: boolean }>()
    for (const r of message.reactions) {
      const g = map.get(r.emoji) ?? { emoji: r.emoji, count: 0, mine: false }
      g.count += 1
      if (r.userId === currentUserId) g.mine = true
      map.set(r.emoji, g)
    }
    return Array.from(map.values())
  }, [message.reactions, currentUserId])

  return (
    <div className={cn('group relative flex gap-3', grouped ? 'mt-0.5' : 'mt-4')}>
      {grouped ? (
        <div className="w-9 shrink-0" aria-hidden />
      ) : (
        <UserAvatar
          src={message.user.avatar}
          name={message.user.name}
          className={cn('mt-0.5 h-9 w-9', avatarRingClass(message.user.role))}
        />
      )}

      <div className="min-w-0 flex-1">
        {!grouped && (
          <div className="mb-0.5 flex flex-wrap items-center gap-x-2 gap-y-0.5">
            <span className="text-sm font-semibold text-foreground">{message.user.name}</span>
            {mine && (
              <Badge variant="outline" className="px-1.5 py-0 text-[9px] text-primary">
                You
              </Badge>
            )}
            {badge && (
              <Badge variant="outline" className={cn('px-1.5 py-0 text-[9px]', badge.className)}>
                {badge.label}
              </Badge>
            )}
            {isChannelCreatorAuthor && (
              <Badge variant="outline" className="px-1.5 py-0 text-[9px] text-muted-foreground">
                Creator
              </Badge>
            )}
            <span className="text-[11px] text-muted-foreground">{timeAgo(message.createdAt)}</span>
          </div>
        )}

        {message.isDeleted ? (
          <p className="text-sm italic text-muted-foreground/80">This message was removed</p>
        ) : (
          <p
            className={cn(
              'w-fit max-w-full whitespace-pre-wrap break-words rounded-xl px-3 py-2 text-sm leading-relaxed',
              mine ? 'bg-primary/10' : 'bg-muted/70'
            )}
          >
            {message.body}
          </p>
        )}

        {/* Reactions */}
        {reactionGroups.length > 0 && (
          <div className="mt-1 flex flex-wrap items-center gap-1">
            {reactionGroups.map((g) => (
              <button
                key={g.emoji}
                onClick={() => onReact(message.id, g.emoji)}
                aria-label={`${g.emoji} reaction from ${g.count} ${g.count === 1 ? 'person' : 'people'} — click to toggle yours`}
                className={cn(
                  'flex items-center gap-1 rounded-full border px-2 py-0.5 text-xs transition-colors',
                  g.mine
                    ? 'border-primary/40 bg-primary/10 text-primary'
                    : 'border-border bg-muted text-muted-foreground hover:border-primary/30 hover:bg-primary/5'
                )}
              >
                <span aria-hidden>{g.emoji}</span>
                <span className="tabular-nums">{g.count}</span>
              </button>
            ))}
            {!message.isDeleted && (
              <Popover>
                <PopoverTrigger asChild>
                  <button
                    className="flex h-6 w-6 items-center justify-center rounded-full border border-border bg-muted text-muted-foreground transition-colors hover:border-primary/30 hover:bg-primary/5 hover:text-primary"
                    aria-label="Add a reaction"
                  >
                    <Smile className="h-3.5 w-3.5" aria-hidden />
                  </button>
                </PopoverTrigger>
                <PopoverContent className="w-auto p-1.5" side="top">
                  <div className="grid grid-cols-4 gap-0.5">
                    {QUICK_REACTIONS.map((e) => (
                      <button
                        key={e}
                        onClick={() => onReact(message.id, e)}
                        className="flex h-9 w-9 items-center justify-center rounded-md text-lg transition-colors hover:bg-muted"
                        aria-label={`React with ${e}`}
                      >
                        {e}
                      </button>
                    ))}
                  </div>
                </PopoverContent>
              </Popover>
            )}
          </div>
        )}
      </div>

      {/* Hover action toolbar (desktop) */}
      {!message.isDeleted && (
        <div className="absolute -top-2.5 right-2 z-10 hidden items-center gap-0.5 rounded-full border border-border bg-background p-0.5 opacity-0 shadow-sm transition-opacity duration-150 focus-within:opacity-100 group-hover:opacity-100 sm:flex">
          <Popover>
            <PopoverTrigger asChild>
              <button
                className="flex h-7 w-7 items-center justify-center rounded-full text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
                aria-label="Add a reaction"
              >
                <Smile className="h-3.5 w-3.5" aria-hidden />
              </button>
            </PopoverTrigger>
            <PopoverContent className="w-auto p-1.5" side="top">
              <div className="grid grid-cols-4 gap-0.5">
                {QUICK_REACTIONS.map((e) => (
                  <button
                    key={e}
                    onClick={() => onReact(message.id, e)}
                    className="flex h-9 w-9 items-center justify-center rounded-md text-lg transition-colors hover:bg-muted"
                    aria-label={`React with ${e}`}
                  >
                    {e}
                  </button>
                ))}
              </div>
            </PopoverContent>
          </Popover>
          {canPin && (
            <button
              onClick={() => onTogglePin(message)}
              className="flex h-7 w-7 items-center justify-center rounded-full text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
              aria-label={message.pinned ? 'Unpin this message' : 'Pin this message'}
            >
              {message.pinned ? <PinOff className="h-3.5 w-3.5" aria-hidden /> : <Pin className="h-3.5 w-3.5" aria-hidden />}
            </button>
          )}
          {canDelete && (
            <button
              onClick={() => onRequestDelete(message)}
              className="flex h-7 w-7 items-center justify-center rounded-full text-muted-foreground transition-colors hover:bg-destructive/10 hover:text-destructive"
              aria-label="Delete this message"
            >
              <Trash2 className="h-3.5 w-3.5" aria-hidden />
            </button>
          )}
        </div>
      )}
    </div>
  )
}

// ─── ChatColumn ──────────────────────────────────────────────────────────────

interface ChatColumnProps {
  currentUser: StoreUser
  channel: CommunityChannel | null
  detail: ChannelDetail | null
  messages: CommunityMessage[]
  loading: boolean
  error: string | null
  banned: BannedState | null
  hasMore: boolean
  loadingMore: boolean
  onLoadMore: () => void
  onRetry: () => void
  composer: string
  onComposerChange: (v: string) => void
  onSend: () => void
  sending: boolean
  onReact: (messageId: string, emoji: string) => void
  onTogglePin: (m: CommunityMessage) => void
  onRequestDelete: (m: CommunityMessage) => void
  onJoin: () => void
  onLeave: () => void
  joinPending: boolean
  onEditChannel: () => void
  onToggleLock: () => void
  onDeleteChannel: () => void
  canModerateGlobal: boolean
  typingNames: string[]
  onlineCount: number
  membersOpen: boolean
  onToggleMembers: () => void
}

function ChatColumn({
  currentUser,
  channel,
  detail,
  messages,
  loading,
  error,
  banned,
  hasMore,
  loadingMore,
  onLoadMore,
  onRetry,
  composer,
  onComposerChange,
  onSend,
  sending,
  onReact,
  onTogglePin,
  onRequestDelete,
  onJoin,
  onLeave,
  joinPending,
  onEditChannel,
  onToggleLock,
  onDeleteChannel,
  canModerateGlobal,
  typingNames,
  onlineCount,
  membersOpen,
  onToggleMembers,
}: ChatColumnProps) {
  const [pinnedOpen, setPinnedOpen] = useState(false)
  const [showNewPill, setShowNewPill] = useState(false)
  const scrollRef = useRef<HTMLDivElement | null>(null)
  const textareaRef = useRef<HTMLTextAreaElement | null>(null)
  const atBottomRef = useRef(true)
  const preserveScrollRef = useRef<{ prevHeight: number; prevTop: number } | null>(null)
  const prevChannelIdRef = useRef<string | null>(null)
  const prevMsgCountRef = useRef(0)

  const channelName = channel?.name ?? 'channel'
  const channelIcon = channel?.icon ?? '#'
  const joined = detail ? detail.joined : (channel?.joined ?? false)
  const locked = detail ? detail.channel.locked : (channel?.locked ?? false)
  const canModerateHere = detail ? detail.canModerate : canModerateGlobal
  const isCreatorHere = detail
    ? detail.isChannelCreator
    : (channel?.createdBy?.id === currentUser.id)
  const canPost = detail ? detail.canPost : true
  const memberCount = detail?.memberCount ?? channel?.memberCount ?? 0
  const pinned = detail?.pinned ?? []
  const creatorId = detail?.channel.createdBy ?? channel?.createdBy?.id ?? null
  const canManage = isCreatorHere || canModerateHere

  // Auto-grow the composer textarea (cap ≈ 4 rows).
  useEffect(() => {
    const el = textareaRef.current
    if (!el) return
    el.style.height = 'auto'
    el.style.height = `${Math.min(el.scrollHeight, 104)}px`
  }, [composer])

  // Instant jump to bottom when a different channel is opened.
  useEffect(() => {
    const chId = detail?.channel.id ?? channel?.id ?? null
    if (prevChannelIdRef.current !== chId) {
      prevChannelIdRef.current = chId
      atBottomRef.current = true
      const t = window.setTimeout(() => {
        setShowNewPill(false)
        setPinnedOpen(false)
        const el = scrollRef.current
        if (el) el.scrollTop = el.scrollHeight
      }, 0)
      return () => window.clearTimeout(t)
    }
  }, [detail?.channel.id, channel?.id])

  // Follow new messages only when already near the bottom.
  useEffect(() => {
    const count = messages.length
    if (count > prevMsgCountRef.current && atBottomRef.current) {
      const el = scrollRef.current
      if (el) el.scrollTop = el.scrollHeight
    }
    prevMsgCountRef.current = count
  }, [messages.length])

  // Keep the viewport anchored to the same message after "load earlier".
  useEffect(() => {
    if (loadingMore) return
    const p = preserveScrollRef.current
    if (!p) return
    preserveScrollRef.current = null
    requestAnimationFrame(() => {
      const el = scrollRef.current
      if (el) el.scrollTop = p.prevTop + (el.scrollHeight - p.prevHeight)
    })
  }, [loadingMore, messages.length])

  const handleScroll = useCallback(() => {
    const el = scrollRef.current
    if (!el) return
    const nearBottom = el.scrollHeight - el.scrollTop - el.clientHeight < 120
    atBottomRef.current = nearBottom
    setShowNewPill(!nearBottom)
  }, [])

  const handleLoadMoreClick = useCallback(() => {
    const el = scrollRef.current
    if (el) preserveScrollRef.current = { prevHeight: el.scrollHeight, prevTop: el.scrollTop }
    onLoadMore()
  }, [onLoadMore])

  const jumpToBottom = useCallback(() => {
    const el = scrollRef.current
    if (el) el.scrollTo({ top: el.scrollHeight, behavior: 'smooth' })
  }, [])

  const handleComposerKeyDown = (e: KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault()
      onSend()
    }
  }

  // ── Removed-by-moderator state (403 banned) ──
  if (banned) {
    return (
      <div className="flex min-h-0 flex-1 flex-col">
        <div className="flex min-h-0 flex-1 items-center justify-center p-6">
          <div className="max-w-md rounded-xl border border-destructive/30 bg-destructive/5 p-6 text-center">
            <div className="mx-auto mb-3 flex h-12 w-12 items-center justify-center rounded-full bg-destructive/10 text-destructive">
              <Ban className="h-6 w-6" aria-hidden />
            </div>
            <h3 className="font-semibold text-destructive">Removed by a moderator</h3>
            <p className="mt-1 text-sm text-muted-foreground">
              {banned.reason || 'You no longer have access to this channel.'}
            </p>
            <p className="mt-3 text-xs text-muted-foreground">
              If you believe this was a mistake, please contact a staff member to appeal.
            </p>
            <Button variant="outline" size="sm" className="mt-4" onClick={onRetry}>
              Try again
            </Button>
          </div>
        </div>
      </div>
    )
  }

  // ── No channel selected ──
  if (!channel && !loading) {
    return (
      <div className="flex min-h-0 flex-1 flex-col items-center justify-center p-8 text-center">
        <div className="mb-4 flex h-14 w-14 items-center justify-center rounded-full bg-primary/10 text-primary">
          <MessagesSquare className="h-7 w-7" aria-hidden />
        </div>
        <h3 className="font-semibold">Welcome to the community</h3>
        <p className="mt-1 max-w-sm text-sm text-muted-foreground">
          Pick a channel to start chatting in real time, or create your own channel for your region or study group.
        </p>
      </div>
    )
  }

  const typingText = typingLabel(typingNames)

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      {/* ── Channel header ── */}
      <div className="flex items-center gap-2.5 border-b border-border px-3 py-2.5 sm:px-4">
        <span
          className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-muted text-lg"
          aria-hidden
        >
          {channelIcon}
        </span>
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-2">
            <h2 className="truncate text-sm font-semibold sm:text-base">{channel?.name ?? 'Channel'}</h2>
            {locked && <Lock className="h-3.5 w-3.5 shrink-0 text-muted-foreground" aria-hidden />}
          </div>
          <p className="truncate text-xs text-muted-foreground">{channel?.description}</p>
        </div>

        {/* member + online counts with info tooltip */}
        <Tooltip>
          <TooltipTrigger asChild>
            <div className="hidden cursor-default items-center gap-3 rounded-md px-2 py-1 text-xs text-muted-foreground sm:flex">
              <span className="flex items-center gap-1">
                <Users className="h-3.5 w-3.5" aria-hidden />
                {memberCount}
              </span>
              <span className="flex items-center gap-1">
                <span className="h-2 w-2 rounded-full bg-emerald-500" aria-hidden />
                {onlineCount}
              </span>
            </div>
          </TooltipTrigger>
          <TooltipContent>
            {memberCount} members · {onlineCount} online in this channel
          </TooltipContent>
        </Tooltip>

        {/* Join / Joined + management */}
        {!joined ? (
          <>
            <Button
              size="sm"
              className="shrink-0 gap-1.5"
              onClick={onJoin}
              disabled={joinPending}
              aria-label={`Join ${channelName}`}
            >
              {joinPending ? <Loader2 className="h-4 w-4 animate-spin" aria-hidden /> : <LogIn className="h-4 w-4" aria-hidden />}
              Join
            </Button>
            {canManage && (
              <DropdownMenu>
                <DropdownMenuTrigger asChild>
                  <Button variant="ghost" size="icon" className="h-9 w-9 shrink-0" aria-label="Channel settings">
                    <Settings className="h-4 w-4" aria-hidden />
                  </Button>
                </DropdownMenuTrigger>
                <DropdownMenuContent align="end" className="w-52">
                  <DropdownMenuItem onClick={onEditChannel}>
                    <Pencil className="mr-2 h-4 w-4" aria-hidden />
                    Edit channel
                  </DropdownMenuItem>
                  {canModerateHere && (
                    <DropdownMenuItem onClick={onToggleLock}>
                      {locked ? (
                        <>
                          <LockOpen className="mr-2 h-4 w-4" aria-hidden /> Unlock channel
                        </>
                      ) : (
                        <>
                          <Lock className="mr-2 h-4 w-4" aria-hidden /> Lock channel
                        </>
                      )}
                    </DropdownMenuItem>
                  )}
                  <DropdownMenuSeparator />
                  <DropdownMenuItem
                    className="text-destructive focus:text-destructive"
                    onClick={onDeleteChannel}
                  >
                    <Trash2 className="mr-2 h-4 w-4" aria-hidden />
                    Delete channel
                  </DropdownMenuItem>
                </DropdownMenuContent>
              </DropdownMenu>
            )}
          </>
        ) : (
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button variant="outline" size="sm" className="shrink-0 gap-1.5">
                Joined
                <ChevronDown className="h-3.5 w-3.5" aria-hidden />
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end" className="w-52">
              <DropdownMenuItem onClick={onLeave}>
                <LogIn className="mr-2 h-4 w-4 rotate-180" aria-hidden />
                Leave channel
              </DropdownMenuItem>
              {canManage && (
                <>
                  <DropdownMenuSeparator />
                  <DropdownMenuItem onClick={onEditChannel}>
                    <Pencil className="mr-2 h-4 w-4" aria-hidden />
                    Edit channel
                  </DropdownMenuItem>
                  {canModerateHere && (
                    <DropdownMenuItem onClick={onToggleLock}>
                      {locked ? (
                        <>
                          <LockOpen className="mr-2 h-4 w-4" aria-hidden /> Unlock channel
                        </>
                      ) : (
                        <>
                          <Lock className="mr-2 h-4 w-4" aria-hidden /> Lock channel
                        </>
                      )}
                    </DropdownMenuItem>
                  )}
                  <DropdownMenuItem
                    className="text-destructive focus:text-destructive"
                    onClick={onDeleteChannel}
                  >
                    <Trash2 className="mr-2 h-4 w-4" aria-hidden />
                    Delete channel
                  </DropdownMenuItem>
                </>
              )}
            </DropdownMenuContent>
          </DropdownMenu>
        )}

        {/* Members panel toggle (<xl) */}
        <Button
          variant="ghost"
          size="icon"
          className="h-9 w-9 shrink-0 xl:hidden"
          onClick={onToggleMembers}
          aria-label={membersOpen ? 'Hide members panel' : 'Show members panel'}
        >
          <Users className="h-4 w-4" aria-hidden />
        </Button>
      </div>

      {/* ── Pinned banner ── */}
      {pinned.length > 0 && (
        <div className="border-b border-amber-200/60 bg-amber-50/70 dark:border-amber-900 dark:bg-amber-950/20">
          <button
            onClick={() => setPinnedOpen((o) => !o)}
            className="flex w-full items-center gap-2 px-4 py-1.5 text-xs font-medium text-amber-700 transition-colors hover:text-amber-800 dark:text-amber-400 dark:hover:text-amber-300"
            aria-expanded={pinnedOpen}
          >
            <Pin className="h-3.5 w-3.5 shrink-0" aria-hidden />
            <span>
              {pinned.length} pinned message{pinned.length === 1 ? '' : 's'}
            </span>
            <ChevronDown
              className={cn('ml-auto h-3.5 w-3.5 transition-transform', pinnedOpen && 'rotate-180')}
              aria-hidden
            />
          </button>
          {pinnedOpen && (
            <div className="max-h-40 space-y-1.5 overflow-y-auto px-4 pb-2">
              {pinned.map((p) => (
                <div key={p.id} className="flex items-start gap-2 text-xs">
                  <Pin className="mt-0.5 h-3 w-3 shrink-0 text-amber-600 dark:text-amber-500" aria-hidden />
                  <p className="min-w-0 flex-1">
                    <span className="font-medium">{p.user.name}</span>{' '}
                    <span className={cn(p.isDeleted ? 'italic text-muted-foreground' : 'text-muted-foreground')}>
                      {p.isDeleted ? 'This message was removed' : p.body}
                    </span>
                  </p>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* ── Messages area ── */}
      {loading ? (
        <div className="min-h-0 flex-1 space-y-4 overflow-hidden px-4 py-4">
          {[0, 1, 2, 3].map((i) => (
            <div key={i} className="flex gap-3">
              <Skeleton className="h-9 w-9 rounded-full" />
              <div className="flex-1 space-y-2">
                <Skeleton className="h-3 w-28" />
                <Skeleton className={cn('h-12', i % 2 ? 'w-2/3' : 'w-1/2')} />
              </div>
            </div>
          ))}
        </div>
      ) : error ? (
        <div className="flex min-h-0 flex-1 flex-col items-center justify-center p-6 text-center">
          <AlertTriangle className="mb-3 h-8 w-8 text-muted-foreground/40" aria-hidden />
          <p className="mb-3 text-sm text-muted-foreground">{error}</p>
          <Button variant="outline" size="sm" onClick={onRetry}>
            Try again
          </Button>
        </div>
      ) : (
        <div
          ref={scrollRef}
          onScroll={handleScroll}
          className="min-h-0 flex-1 overflow-y-auto px-3 py-4 sm:px-4"
          role="log"
          aria-label={`Messages in ${channelName}`}
          aria-live="polite"
        >
          {hasMore ? (
            <div className="flex justify-center pb-3">
              <Button variant="ghost" size="sm" onClick={handleLoadMoreClick} disabled={loadingMore}>
                {loadingMore && <Loader2 className="mr-2 h-3.5 w-3.5 animate-spin" aria-hidden />}
                Load earlier messages
              </Button>
            </div>
          ) : messages.length > 0 ? (
            <p className="pb-4 text-center text-[11px] text-muted-foreground">
              This is the beginning of #{channelName}
            </p>
          ) : null}

          {messages.length === 0 ? (
            <div className="flex h-full flex-col items-center justify-center py-10 text-center">
              <span className="text-3xl" aria-hidden>
                {channelIcon}
              </span>
              <p className="mt-3 text-sm font-medium">No messages yet</p>
              <p className="mt-1 max-w-xs text-xs text-muted-foreground">
                Be the first to say hello and welcome everyone to #{channelName}.
              </p>
            </div>
          ) : (
            messages.map((m, i) => (
              <MessageRow
                key={m.id}
                message={m}
                grouped={isGroupedWith(messages, i)}
                currentUserId={currentUser.id}
                creatorId={creatorId}
                canModerate={canModerateHere}
                isChannelCreator={isCreatorHere}
                onReact={onReact}
                onTogglePin={onTogglePin}
                onRequestDelete={onRequestDelete}
              />
            ))
          )}
          <div aria-hidden />
        </div>
      )}

      {/* ── Typing indicator ── */}
      {typingText && !loading && !error && !banned && (
        <div className="flex items-center gap-1.5 px-4 pb-1 text-xs text-muted-foreground">
          <span className="flex gap-0.5" aria-hidden>
            <span className="h-1.5 w-1.5 animate-bounce rounded-full bg-muted-foreground/60" />
            <span className="h-1.5 w-1.5 animate-bounce rounded-full bg-muted-foreground/60 [animation-delay:150ms]" />
            <span className="h-1.5 w-1.5 animate-bounce rounded-full bg-muted-foreground/60 [animation-delay:300ms]" />
          </span>
          {typingText}
        </div>
      )}

      {/* ── Composer / panels ── */}
      {!loading && !error && !joined && (
        <div className="border-t border-border bg-muted/30 p-4 text-center">
          <p className="mb-3 text-sm text-muted-foreground">
            Join <span className="font-medium text-foreground">#{channelName}</span> to join the conversation.
          </p>
          <Button onClick={onJoin} disabled={joinPending} className="min-h-[44px] gap-2 px-6">
            {joinPending ? (
              <Loader2 className="h-4 w-4 animate-spin" aria-hidden />
            ) : (
              <LogIn className="h-4 w-4" aria-hidden />
            )}
            Join channel
          </Button>
        </div>
      )}

      {!loading && !error && joined && locked && !canModerateHere && (
        <div className="border-t border-border bg-muted/40 px-4 py-3.5 text-center text-sm text-muted-foreground">
          This channel is locked 🔒 — only staff can post
        </div>
      )}

      {!loading && !error && joined && (!locked || canModerateHere) && !canPost && (
        <div className="border-t border-border bg-muted/40 px-4 py-3.5 text-center text-sm text-muted-foreground">
          You can read this channel, but posting is currently unavailable.
        </div>
      )}

      {!loading && !error && joined && (!locked || canModerateHere) && canPost && (
        <div className="border-t border-border px-3 py-3 sm:px-4">
          {composer.length > 1600 && (
            <div
              className={cn(
                'mb-1 text-right text-[11px] tabular-nums',
                composer.length >= MAX_MESSAGE_LENGTH ? 'font-semibold text-destructive' : 'text-muted-foreground'
              )}
            >
              {composer.length}/{MAX_MESSAGE_LENGTH}
            </div>
          )}
          <div className="flex items-end gap-2">
            <Textarea
              ref={textareaRef}
              value={composer}
              onChange={(e) => onComposerChange(e.target.value)}
              onKeyDown={handleComposerKeyDown}
              placeholder={`Message #${channelName}`}
              rows={1}
              maxLength={MAX_MESSAGE_LENGTH}
              className="min-h-[44px] max-h-[104px] resize-none"
              aria-label={`Message ${channelName}`}
            />
            <Button
              size="icon"
              className="h-11 w-11 shrink-0"
              onClick={onSend}
              disabled={!composer.trim() || sending || composer.length > MAX_MESSAGE_LENGTH}
              aria-label="Send message"
            >
              {sending ? (
                <Loader2 className="h-4 w-4 animate-spin" aria-hidden />
              ) : (
                <Send className="h-4 w-4" aria-hidden />
              )}
            </Button>
          </div>
          <p className="mt-1.5 text-[10px] text-muted-foreground">Enter to send · Shift+Enter for a new line</p>
        </div>
      )}

      {/* ── Floating "new messages" pill ── */}
      {showNewPill && messages.length > 0 && (
        <button
          onClick={jumpToBottom}
          className="absolute bottom-28 left-1/2 z-10 flex -translate-x-1/2 items-center gap-1.5 rounded-full bg-primary px-3.5 py-2 text-xs font-medium text-primary-foreground shadow-lg transition-colors hover:bg-primary/90"
          aria-label="Jump to the latest messages"
        >
          <ArrowDown className="h-3.5 w-3.5" aria-hidden />
          New messages
        </button>
      )}
    </div>
  )
}

// ─── MembersPanel ────────────────────────────────────────────────────────────

interface MembersPanelProps {
  variant: 'docked' | 'overlay'
  online: PresenceUser[]
  members: ChannelMember[]
  banned: BannedMemberRow[]
  membersLoading: boolean
  realtime: boolean
  memberCount: number
  canModerate: boolean
  currentUserId: string
  onClose?: () => void
  onRemove: (target: { id: string; name: string }, scope: 'channel' | 'community') => void
  onUnban: (target: { id: string; name: string }, scope: 'channel' | 'community') => void
}

function MembersPanel({
  variant,
  online,
  members,
  banned,
  membersLoading,
  realtime,
  memberCount,
  canModerate,
  currentUserId,
  onClose,
  onRemove,
  onUnban,
}: MembersPanelProps) {
  const onlineIds = useMemo(() => new Set(online.map((u) => u.id)), [online])
  return (
    <div
      className={cn(
        'flex min-h-0 w-full flex-col',
        variant === 'docked' ? 'flex-1' : 'absolute inset-y-0 right-0 z-20 w-72 border-l border-border bg-background shadow-xl xl:hidden'
      )}
      role={variant === 'overlay' ? 'dialog' : undefined}
      aria-label="Channel members"
    >
      <div className="flex items-center justify-between border-b border-border px-4 py-2.5">
        <h3 className="text-sm font-semibold">
          Members — {memberCount}
        </h3>
        {variant === 'overlay' && (
          <Button variant="ghost" size="icon" className="h-8 w-8" onClick={onClose} aria-label="Close members panel">
            <X className="h-4 w-4" aria-hidden />
          </Button>
        )}
      </div>

      <div className="min-h-0 flex-1 space-y-4 overflow-y-auto p-3">
        <div>
          <p className="mb-2 flex items-center gap-1.5 px-1 text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">
            <span
              className={cn('h-2 w-2 rounded-full', realtime && online.length > 0 ? 'bg-emerald-500' : 'bg-muted-foreground/50')}
              aria-hidden
            />
            {realtime ? `Online now — ${online.length}` : 'All members'}
          </p>
          {membersLoading && members.length === 0 ? (
            <div className="space-y-2 px-1">
              {[0, 1, 2, 3].map((i) => (
                <Skeleton key={i} className="h-8 w-full rounded-lg" />
              ))}
            </div>
          ) : members.length === 0 ? (
            <p className="px-1 text-xs text-muted-foreground">
              Nobody here yet — be the first to say hello.
            </p>
          ) : (
            <ul className="space-y-1">
              {members.map((m) => {
                const badge = roleBadge(m.role)
                const isOnline = onlineIds.has(m.id)
                return (
                  <li key={m.id} className="group flex items-center gap-2 rounded-lg px-2 py-1.5 hover:bg-muted/60">
                    <div className="relative shrink-0">
                      <UserAvatar
                        src={m.avatar}
                        name={m.name}
                        className={cn('h-8 w-8', avatarRingClass(m.role))}
                      />
                      {isOnline && (
                        <span
                          className="absolute -bottom-0.5 -right-0.5 h-2.5 w-2.5 rounded-full border-2 border-background bg-emerald-500"
                          aria-label="Online"
                        />
                      )}
                    </div>
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-sm font-medium">
                        {m.name}
                        {m.id === currentUserId && <span className="text-muted-foreground"> (you)</span>}
                      </p>
                      <div className="flex flex-wrap items-center gap-1">
                        {badge && (
                          <Badge variant="outline" className={cn('px-1 py-0 text-[9px]', badge.className)}>
                            {badge.label}
                          </Badge>
                        )}
                        {m.channelRole === 'moderator' && badge?.label !== 'Admin' && badge?.label !== 'Instructor' && (
                          <Badge variant="outline" className="px-1 py-0 text-[9px]">
                            Channel host
                          </Badge>
                        )}
                        {!realtime && (
                          <span className="text-[10px] text-muted-foreground">active {timeAgo(m.lastSeenAt)}</span>
                        )}
                      </div>
                    </div>
                    {canModerate && m.id !== currentUserId && m.role !== 'admin' && m.role !== 'instructor' && (
                      <DropdownMenu>
                        <DropdownMenuTrigger asChild>
                          <Button
                            variant="ghost"
                            size="icon"
                            className="h-7 w-7 shrink-0 opacity-0 transition-opacity focus:opacity-100 group-hover:opacity-100"
                            aria-label={`Moderation options for ${m.name}`}
                          >
                            <MoreVertical className="h-3.5 w-3.5" aria-hidden />
                          </Button>
                        </DropdownMenuTrigger>
                        <DropdownMenuContent align="end" className="w-48">
                          <DropdownMenuItem onClick={() => onRemove({ id: m.id, name: m.name }, 'channel')}>
                            Remove from channel
                          </DropdownMenuItem>
                          <DropdownMenuItem
                            className="text-destructive focus:text-destructive"
                            onClick={() => onRemove({ id: m.id, name: m.name }, 'community')}
                          >
                            Remove from community
                          </DropdownMenuItem>
                        </DropdownMenuContent>
                      </DropdownMenu>
                    )}
                  </li>
                )
              })}
            </ul>
          )}
        </div>

        {canModerate && banned.length > 0 && (
          <>
            <Separator />
            <div>
              <p className="mb-2 flex items-center gap-1.5 px-1 text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">
                <Ban className="h-3 w-3" aria-hidden />
                Removed — {banned.length}
              </p>
              <ul className="space-y-1">
                {banned.map((b) => (
                  <li key={b.id} className="flex items-center gap-2 rounded-lg px-2 py-1.5">
                    <UserAvatar src={b.avatar} name={b.name} className="h-8 w-8 opacity-60" />
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-sm font-medium">{b.name}</p>
                      <p className="truncate text-[11px] text-muted-foreground">
                        {b.scope === 'community' ? 'Whole community' : 'This channel'}
                        {b.reason ? ` — ${b.reason}` : ''}
                      </p>
                    </div>
                    <Button
                      variant="outline"
                      size="sm"
                      className="h-7 shrink-0 px-2 text-[11px]"
                      onClick={() => onUnban({ id: b.id, name: b.name }, b.scope)}
                    >
                      Restore
                    </Button>
                  </li>
                ))}
              </ul>
            </div>
          </>
        )}

        <Separator />

        <p className="px-1 text-xs text-muted-foreground">
          {memberCount} member{memberCount === 1 ? '' : 's'} in this channel in total.
          {realtime
            ? ' Green dots are live presence.'
            : ' Activity times come from the last visit.'}
        </p>
      </div>
    </div>
  )
}

// ─── NewChannelDialog ────────────────────────────────────────────────────────

interface NewChannelInput {
  name: string
  description: string
  category: string
  icon: string
}

function NewChannelDialog({
  open,
  onOpenChange,
  onCreate,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
  onCreate: (input: NewChannelInput) => Promise<void>
}) {
  const [name, setName] = useState('')
  const [description, setDescription] = useState('')
  const [category, setCategory] = useState<string>(CATEGORIES[0])
  const [customCategory, setCustomCategory] = useState('')
  const [icon, setIcon] = useState(DEFAULT_ICON)
  const [errors, setErrors] = useState<Record<string, string>>({})
  const [submitError, setSubmitError] = useState<string | null>(null)
  const [creating, setCreating] = useState(false)

  useEffect(() => {
    if (open) {
      setName('')
      setDescription('')
      setCategory(CATEGORIES[0])
      setCustomCategory('')
      setIcon(DEFAULT_ICON)
      setErrors({})
      setSubmitError(null)
      setCreating(false)
    }
  }, [open])

  const submit = async () => {
    setSubmitError(null)
    const errs: Record<string, string> = {}
    const n = name.trim()
    if (n.length < 2 || n.length > 60) errs.name = 'Channel name must be 2–60 characters.'
    const d = description.trim()
    if (!d) errs.description = 'Please add a short description.'
    else if (d.length > 300) errs.description = 'Keep the description under 300 characters.'
    const cat = category === CUSTOM_CATEGORY ? customCategory.trim() : category
    if (!cat) errs.category = 'Choose a category or type your own.'
    const ic = icon.trim() || DEFAULT_ICON
    if (Object.keys(errs).length > 0) {
      setErrors(errs)
      return
    }
    setErrors({})
    setCreating(true)
    try {
      await onCreate({ name: n, description: d, category: cat, icon: ic })
      onOpenChange(false)
    } catch (err) {
      setSubmitError(err instanceof Error ? err.message : 'Failed to create channel')
    } finally {
      setCreating(false)
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-lg">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <Plus className="h-5 w-5 text-primary" aria-hidden />
            New channel
          </DialogTitle>
          <DialogDescription>
            Create a space for your region, study group or favourite topic. Up to 10 channels can exist at once.
          </DialogDescription>
        </DialogHeader>

        <div className="mt-2 space-y-4">
          <div className="space-y-2">
            <Label htmlFor="nc-name">Channel name *</Label>
            <Input
              id="nc-name"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="e.g. Kenya Study Group"
              maxLength={60}
              aria-invalid={!!errors.name}
            />
            {errors.name && <p className="text-xs text-destructive">{errors.name}</p>}
          </div>

          <div className="space-y-2">
            <Label htmlFor="nc-desc">Description *</Label>
            <Textarea
              id="nc-desc"
              value={description}
              onChange={(e) => setDescription(e.target.value.slice(0, 300))}
              placeholder="What is this channel about?"
              rows={3}
              aria-invalid={!!errors.description}
            />
            <p className="text-right text-[11px] text-muted-foreground tabular-nums">{description.length}/300</p>
            {errors.description && <p className="text-xs text-destructive">{errors.description}</p>}
          </div>

          <div className="space-y-2">
            <Label htmlFor="nc-category">Category *</Label>
            <Select
              value={category}
              onValueChange={(v) => {
                setCategory(v)
                setErrors((p) => ({ ...p, category: '' }))
              }}
            >
              <SelectTrigger id="nc-category" className="w-full">
                <SelectValue placeholder="Category" />
              </SelectTrigger>
              <SelectContent>
                {CATEGORIES.map((c) => (
                  <SelectItem key={c} value={c}>
                    {c}
                  </SelectItem>
                ))}
                <SelectItem value={CUSTOM_CATEGORY}>Other…</SelectItem>
              </SelectContent>
            </Select>
            {category === CUSTOM_CATEGORY && (
              <Input
                value={customCategory}
                onChange={(e) => setCustomCategory(e.target.value)}
                placeholder="Type a custom category, e.g. Music"
                className="mt-2"
                aria-label="Custom category"
              />
            )}
            {errors.category && <p className="text-xs text-destructive">{errors.category}</p>}
          </div>

          <div className="space-y-2">
            <Label>Channel icon</Label>
            <div className="flex flex-wrap gap-1.5">
              {EMOJI_OPTIONS.map((e) => (
                <button
                  key={e}
                  type="button"
                  onClick={() => setIcon(e)}
                  aria-label={`Use ${e} as the channel icon`}
                  aria-pressed={icon === e}
                  className={cn(
                    'flex h-10 w-10 items-center justify-center rounded-lg border text-xl transition-colors',
                    icon === e ? 'border-primary bg-primary/10' : 'border-border hover:bg-muted'
                  )}
                >
                  {e}
                </button>
              ))}
            </div>
            <Input
              value={icon}
              onChange={(e) => setIcon(e.target.value.slice(0, 8))}
              placeholder="Or paste any emoji"
              className="h-9"
              aria-label="Custom emoji icon"
            />
          </div>

          {submitError && (
            <div className="flex items-start gap-2 rounded-lg border border-destructive/30 bg-destructive/5 p-3 text-sm text-destructive">
              <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden />
              {submitError}
            </div>
          )}
        </div>

        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)} disabled={creating}>
            Cancel
          </Button>
          <Button onClick={submit} disabled={creating || !name.trim()}>
            {creating && <Loader2 className="mr-2 h-4 w-4 animate-spin" aria-hidden />}
            Create channel
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}

// ─── EditChannelDialog ───────────────────────────────────────────────────────

function EditChannelDialog({
  open,
  onOpenChange,
  channel,
  canModerate,
  onSave,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
  channel: CommunityChannel | null
  canModerate: boolean
  onSave: (input: NewChannelInput & { locked?: boolean }) => Promise<void>
}) {
  const [name, setName] = useState('')
  const [description, setDescription] = useState('')
  const [category, setCategory] = useState<string>(CATEGORIES[0])
  const [customCategory, setCustomCategory] = useState('')
  const [icon, setIcon] = useState(DEFAULT_ICON)
  const [locked, setLocked] = useState(false)
  const [errors, setErrors] = useState<Record<string, string>>({})
  const [submitError, setSubmitError] = useState<string | null>(null)
  const [saving, setSaving] = useState(false)

  useEffect(() => {
    if (open && channel) {
      setName(channel.name)
      setDescription(channel.description)
      const known = (CATEGORIES as readonly string[]).includes(channel.category)
      setCategory(known ? channel.category : CUSTOM_CATEGORY)
      setCustomCategory(known ? '' : channel.category)
      setIcon(channel.icon || DEFAULT_ICON)
      setLocked(channel.locked)
      setErrors({})
      setSubmitError(null)
      setSaving(false)
    }
  }, [open, channel])

  const submit = async () => {
    if (!channel) return
    setSubmitError(null)
    const errs: Record<string, string> = {}
    const n = name.trim()
    if (n.length < 2 || n.length > 60) errs.name = 'Channel name must be 2–60 characters.'
    const d = description.trim()
    if (!d) errs.description = 'Please add a short description.'
    else if (d.length > 300) errs.description = 'Keep the description under 300 characters.'
    const cat = category === CUSTOM_CATEGORY ? customCategory.trim() : category
    if (!cat) errs.category = 'Choose a category or type your own.'
    const ic = icon.trim() || DEFAULT_ICON
    if (Object.keys(errs).length > 0) {
      setErrors(errs)
      return
    }
    setErrors({})
    setSaving(true)
    try {
      await onSave({ name: n, description: d, category: cat, icon: ic, locked })
      onOpenChange(false)
    } catch (err) {
      setSubmitError(err instanceof Error ? err.message : 'Failed to update channel')
    } finally {
      setSaving(false)
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-lg">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <Settings className="h-5 w-5 text-primary" aria-hidden />
            Edit channel
          </DialogTitle>
          <DialogDescription>
            Update the public details of #{channel?.name}. Members see the changes immediately.
          </DialogDescription>
        </DialogHeader>

        <div className="mt-2 space-y-4">
          <div className="space-y-2">
            <Label htmlFor="ec-name">Channel name *</Label>
            <Input
              id="ec-name"
              value={name}
              onChange={(e) => setName(e.target.value)}
              maxLength={60}
              aria-invalid={!!errors.name}
            />
            {errors.name && <p className="text-xs text-destructive">{errors.name}</p>}
          </div>

          <div className="space-y-2">
            <Label htmlFor="ec-desc">Description *</Label>
            <Textarea
              id="ec-desc"
              value={description}
              onChange={(e) => setDescription(e.target.value.slice(0, 300))}
              rows={3}
              aria-invalid={!!errors.description}
            />
            <p className="text-right text-[11px] text-muted-foreground tabular-nums">{description.length}/300</p>
            {errors.description && <p className="text-xs text-destructive">{errors.description}</p>}
          </div>

          <div className="space-y-2">
            <Label htmlFor="ec-category">Category *</Label>
            <Select
              value={category}
              onValueChange={(v) => {
                setCategory(v)
                setErrors((p) => ({ ...p, category: '' }))
              }}
            >
              <SelectTrigger id="ec-category" className="w-full">
                <SelectValue placeholder="Category" />
              </SelectTrigger>
              <SelectContent>
                {CATEGORIES.map((c) => (
                  <SelectItem key={c} value={c}>
                    {c}
                  </SelectItem>
                ))}
                <SelectItem value={CUSTOM_CATEGORY}>Other…</SelectItem>
              </SelectContent>
            </Select>
            {category === CUSTOM_CATEGORY && (
              <Input
                value={customCategory}
                onChange={(e) => setCustomCategory(e.target.value)}
                placeholder="Custom category"
                className="mt-2"
                aria-label="Custom category"
              />
            )}
            {errors.category && <p className="text-xs text-destructive">{errors.category}</p>}
          </div>

          <div className="space-y-2">
            <Label>Channel icon</Label>
            <div className="flex flex-wrap gap-1.5">
              {EMOJI_OPTIONS.map((e) => (
                <button
                  key={e}
                  type="button"
                  onClick={() => setIcon(e)}
                  aria-label={`Use ${e} as the channel icon`}
                  aria-pressed={icon === e}
                  className={cn(
                    'flex h-10 w-10 items-center justify-center rounded-lg border text-xl transition-colors',
                    icon === e ? 'border-primary bg-primary/10' : 'border-border hover:bg-muted'
                  )}
                >
                  {e}
                </button>
              ))}
            </div>
            <Input
              value={icon}
              onChange={(e) => setIcon(e.target.value.slice(0, 8))}
              placeholder="Or paste any emoji"
              className="h-9"
              aria-label="Custom emoji icon"
            />
          </div>

          {canModerate && (
            <div className="flex items-center gap-3 rounded-lg border border-border bg-muted/30 p-3">
              <Switch id="ec-locked" checked={locked} onCheckedChange={setLocked} />
              <div>
                <Label htmlFor="ec-locked" className="cursor-pointer text-sm font-medium">
                  Lock channel
                </Label>
                <p className="text-xs text-muted-foreground">Locked channels are read-only for students.</p>
              </div>
            </div>
          )}

          {submitError && (
            <div className="flex items-start gap-2 rounded-lg border border-destructive/30 bg-destructive/5 p-3 text-sm text-destructive">
              <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden />
              {submitError}
            </div>
          )}
        </div>

        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)} disabled={saving}>
            Cancel
          </Button>
          <Button onClick={submit} disabled={saving || !name.trim()}>
            {saving && <Loader2 className="mr-2 h-4 w-4 animate-spin" aria-hidden />}
            Save changes
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}

// ─── RemoveMemberDialog ──────────────────────────────────────────────────────

function RemoveMemberDialog({
  target,
  channelName,
  pending,
  onClose,
  onConfirm,
}: {
  target: { id: string; name: string; scope: 'channel' | 'community' } | null
  channelName: string
  pending: boolean
  onClose: () => void
  onConfirm: (reason: string) => void
}) {
  const [reason, setReason] = useState('')
  const [prevTarget, setPrevTarget] = useState(target)
  // Render-phase reset: clear the reason whenever a new target is picked
  // (preferred over a setState-in-effect, which React lint rules forbid).
  if (prevTarget !== target) {
    setPrevTarget(target)
    setReason('')
  }

  const scope = target?.scope ?? 'channel'

  return (
    <AlertDialog open={!!target} onOpenChange={(o) => !o && onClose()}>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle className="flex items-center gap-2">
            <ShieldAlert className="h-5 w-5 text-destructive" aria-hidden />
            {scope === 'channel' ? 'Remove from channel' : 'Remove from community'}
          </AlertDialogTitle>
          <AlertDialogDescription>
            {scope === 'channel'
              ? `${target?.name ?? 'This member'} will be removed from #${channelName} and banned from rejoining it.`
              : `${target?.name ?? 'This member'} will be removed from ALL channels and banned from the whole community.`}{' '}
            Only admins and instructors can do this.
          </AlertDialogDescription>
        </AlertDialogHeader>
        <div className="space-y-2">
          <Label htmlFor="remove-reason">Reason (shared with the moderation record)</Label>
          <Textarea
            id="remove-reason"
            value={reason}
            onChange={(e) => setReason(e.target.value.slice(0, 300))}
            placeholder="e.g. Repeated spam in chat"
            rows={3}
          />
        </div>
        <AlertDialogFooter>
          <AlertDialogCancel disabled={pending}>Cancel</AlertDialogCancel>
          <AlertDialogAction
            onClick={(e) => {
              e.preventDefault()
              onConfirm(reason.trim())
            }}
            disabled={pending}
            className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
          >
            {pending && <Loader2 className="mr-1.5 h-4 w-4 animate-spin" aria-hidden />}
            {scope === 'channel' ? 'Remove from channel' : 'Remove from community'}
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  )
}

// ─── Main Component ──────────────────────────────────────────────────────────

export function CommunityPage() {
  const { currentUser, navigate } = useAppStore()
  const user = currentUser

  // ── Channels list ──
  const [channels, setChannels] = useState<CommunityChannel[]>([])
  const [channelsLoading, setChannelsLoading] = useState(true)
  const [channelsError, setChannelsError] = useState<string | null>(null)
  const [bannedFromCommunity, setBannedFromCommunity] = useState<{ reason: string; at: string } | null>(null)
  const [canModerateGlobal, setCanModerateGlobal] = useState(false)

  // ── Selected channel + chat ──
  const [selectedChannelId, setSelectedChannelId] = useState<string | null>(null)
  const [detail, setDetail] = useState<ChannelDetail | null>(null)
  const [messages, setMessages] = useState<CommunityMessage[]>([])
  const [messagesLoading, setMessagesLoading] = useState(false)
  const [messagesError, setMessagesError] = useState<string | null>(null)
  const [chatBanned, setChatBanned] = useState<BannedState | null>(null)
  const [hasMore, setHasMore] = useState(false)
  const [loadingMore, setLoadingMore] = useState(false)

  // ── Presence / realtime ──
  const [onlineUsers, setOnlineUsers] = useState<PresenceUser[]>([])
  const [onlineCount, setOnlineCount] = useState(0)
  const [typing, setTyping] = useState<TypingEntry[]>([])
  const [socketConnected, setSocketConnected] = useState(false)

  // ── Member roster (REST — works without the realtime socket) ──
  const [channelMembers, setChannelMembers] = useState<ChannelMember[]>([])
  const [bannedMembers, setBannedMembers] = useState<BannedMemberRow[]>([])
  const [membersLoading, setMembersLoading] = useState(false)

  // ── Composer ──
  const [composer, setComposer] = useState('')
  const [sending, setSending] = useState(false)
  const [joinPending, setJoinPending] = useState(false)

  // ── Dialogs / moderation ──
  const [newChannelOpen, setNewChannelOpen] = useState(false)
  const [editChannelOpen, setEditChannelOpen] = useState(false)
  const [deleteChannelOpen, setDeleteChannelOpen] = useState(false)
  const [deleteMsgTarget, setDeleteMsgTarget] = useState<CommunityMessage | null>(null)
  const [removeTarget, setRemoveTarget] = useState<{ id: string; name: string; scope: 'channel' | 'community' } | null>(null)
  const [removePending, setRemovePending] = useState(false)
  const [membersOpen, setMembersOpen] = useState(false)

  // ── Refs (latest values for socket handlers / async callbacks) ──
  const userRef = useRef<StoreUser | null>(user)
  const socketRef = useRef<Socket | null>(null)
  const selectedChannelIdRef = useRef<string | null>(null)
  const channelsRef = useRef<CommunityChannel[]>([])
  const messagesRef = useRef<CommunityMessage[]>([])
  const detailRef = useRef<ChannelDetail | null>(null)
  const typingActiveRef = useRef(false)
  const typingStopRef = useRef<number | null>(null)
  const markReadAtRef = useRef<Map<string, number>>(new Map())
  const channelsRefreshTimerRef = useRef<number | null>(null)

  useEffect(() => {
    userRef.current = user
  }, [user])
  useEffect(() => {
    selectedChannelIdRef.current = selectedChannelId
  }, [selectedChannelId])
  useEffect(() => {
    channelsRef.current = channels
  }, [channels])
  useEffect(() => {
    messagesRef.current = messages
  }, [messages])
  useEffect(() => {
    detailRef.current = detail
  }, [detail])

  // ── Fetchers ──

  const fetchChannels = useCallback(async (opts?: { silent?: boolean }) => {
    const u = userRef.current
    if (!u) return
    if (!opts?.silent) setChannelsLoading(true)
    try {
      const res = await fetch(`/api/community/channels?userId=${encodeURIComponent(u.id)}`)
      const data = (await res.json()) as ChannelsResponse & { error?: string }
      if (!res.ok) throw new Error(data.error || 'Failed to load channels')
      setChannels(Array.isArray(data.channels) ? data.channels : [])
      setBannedFromCommunity(data.bannedFromCommunity ?? null)
      setCanModerateGlobal(!!data.canModerate)
      setChannelsError(null)
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Failed to load channels'
      if (opts?.silent) {
        toast.error(msg)
      } else {
        setChannelsError(msg)
      }
    } finally {
      if (!opts?.silent) setChannelsLoading(false)
    }
  }, [])

  const scheduleChannelsRefresh = useCallback(() => {
    if (channelsRefreshTimerRef.current) window.clearTimeout(channelsRefreshTimerRef.current)
    channelsRefreshTimerRef.current = window.setTimeout(() => {
      void fetchChannels({ silent: true })
    }, 400)
  }, [fetchChannels])

  const markRead = useCallback(async (channelId: string) => {
    const u = userRef.current
    if (!u) return
    const now = Date.now()
    const last = markReadAtRef.current.get(channelId) ?? 0
    if (now - last < 1500) return
    markReadAtRef.current.set(channelId, now)
    try {
      const res = await fetch('/api/community/channels', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'mark-read', userId: u.id, channelId }),
      })
      if (res.ok) {
        setChannels((prev) =>
          prev.map((c) => (c.id === channelId ? { ...c, unreadCount: 0 } : c))
        )
      }
    } catch {
      // silent — unread state is cosmetic
    }
  }, [])

  const bumpUnread = useCallback((channelId: string) => {
    setChannels((prev) =>
      prev.map((c) => (c.id === channelId ? { ...c, unreadCount: c.unreadCount + 1 } : c))
    )
  }, [])

  /** Replace a message (by id) in the visible list AND in the pinned list. */
  const applyMessageUpdate = useCallback((m: CommunityMessage) => {
    setMessages((prev) => prev.map((x) => (x.id === m.id ? m : x)))
    setDetail((prev) => {
      if (!prev) return prev
      const exists = prev.pinned.some((p) => p.id === m.id)
      let pinned = prev.pinned
      if (m.pinned && !exists) pinned = [...pinned, m]
      if (!m.pinned) pinned = pinned.filter((p) => p.id !== m.id)
      pinned = pinned.map((p) => (p.id === m.id ? m : p))
      return { ...prev, pinned }
    })
  }, [])

  const clearSelection = useCallback(() => {
    setSelectedChannelId(null)
    selectedChannelIdRef.current = null
    setDetail(null)
    setMessages([])
    setChatBanned(null)
    setMessagesError(null)
    setComposer('')
    setChannelMembers([])
    setBannedMembers([])
  }, [])

  // ── Member roster fetcher (REST, works with or without realtime) ──
  const fetchMembers = useCallback(async (channelId: string, opts?: { silent?: boolean }) => {
    const u = userRef.current
    if (!u || !channelId) return
    if (!opts?.silent) setMembersLoading(true)
    try {
      const res = await fetch(
        `/api/community/members?userId=${encodeURIComponent(u.id)}&channelId=${encodeURIComponent(channelId)}`
      )
      const data = (await res.json()) as {
        members?: ChannelMember[]
        banned?: BannedMemberRow[]
        error?: string
      }
      if (!res.ok) throw new Error(data.error || 'Failed to load members')
      if (selectedChannelIdRef.current === channelId) {
        setChannelMembers(Array.isArray(data.members) ? data.members : [])
        setBannedMembers(Array.isArray(data.banned) ? data.banned : [])
      }
    } catch (err) {
      if (!opts?.silent) console.error('Failed to load members:', err)
    } finally {
      if (!opts?.silent) setMembersLoading(false)
    }
  }, [])

  // ── Silent in-place refresh of the open channel's newest messages ──
  // Used by the polling fallback when the realtime socket is unavailable
  // (e.g. on the deployed site, where the mini-service is not running).
  const refreshCurrentChannel = useCallback(
    async (channelId: string) => {
      const u = userRef.current
      if (!u || selectedChannelIdRef.current !== channelId) return
      try {
        const res = await fetch(
          `/api/community/messages?userId=${encodeURIComponent(u.id)}&channelId=${encodeURIComponent(channelId)}&limit=80`
        )
        const data = (await res.json()) as {
          messages?: CommunityMessage[]
          banned?: boolean
          scope?: string
          reason?: string
          error?: string
        }
        if (!res.ok) {
          if (data.banned) {
            setChatBanned({ scope: data.scope || 'channel', reason: data.reason || data.error || 'Removed by a moderator' })
            clearSelection()
            void fetchChannels({ silent: true })
          }
          return
        }
        const fresh = Array.isArray(data.messages) ? data.messages : []
        if (selectedChannelIdRef.current !== channelId) return
        setMessages((prev) => {
          const ids = new Set(prev.map((m) => m.id))
          const added = fresh.filter((m) => !ids.has(m.id))
          if (added.length === 0) return prev
          return [...prev, ...added].sort(
            (a, b) => new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime()
          )
        })
        void markRead(channelId)
      } catch {
        // transient network hiccup — the next tick retries
      }
    },
    [clearSelection, fetchChannels, markRead]
  )

  // ── Open a channel (fetch messages, join socket room, mark read) ──

  const openChannel = useCallback(
    async (channelId: string) => {
      const u = userRef.current
      if (!u) return
      const prevId = selectedChannelIdRef.current

      // Stop typing indicator for the old channel.
      if (typingStopRef.current) {
        window.clearTimeout(typingStopRef.current)
        typingStopRef.current = null
      }
      if (typingActiveRef.current) {
        typingActiveRef.current = false
        if (prevId) socketRef.current?.emit('community:typing', { channelId: prevId, typing: false })
      }
      if (prevId && prevId !== channelId) {
        socketRef.current?.emit('community:leave', { channelId: prevId })
      }

      setSelectedChannelId(channelId)
      selectedChannelIdRef.current = channelId
      setDetail(null)
      setMessages([])
      setMessagesError(null)
      setChatBanned(null)
      setMessagesLoading(true)
      setOnlineUsers([])
      setComposer('')

      try {
        const res = await fetch(
          `/api/community/messages?userId=${encodeURIComponent(u.id)}&channelId=${encodeURIComponent(channelId)}&limit=80`
        )
        const data = (await res.json()) as ChannelDetail & {
          error?: string
          banned?: boolean
          scope?: string
          reason?: string
        }
        if (!res.ok) {
          if (data.banned) {
            setChatBanned({ scope: data.scope || 'channel', reason: data.reason || data.error || 'Removed by a moderator' })
            setDetail(null)
            setMessages([])
            void fetchChannels({ silent: true })
            return
          }
          throw new Error(data.error || 'Failed to load messages')
        }

        setDetail(data)
        setHasMore(!!data.hasMore)
        const fetched: CommunityMessage[] = Array.isArray(data.messages) ? data.messages : []
        setMessages((prev) => {
          if (prev.length === 0) return fetched
          // Merge any socket messages that arrived while the fetch was in flight.
          const ids = new Set(fetched.map((m) => m.id))
          const extra = prev.filter((m) => !ids.has(m.id))
          if (extra.length === 0) return fetched
          return [...fetched, ...extra].sort(
            (a, b) => new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime()
          )
        })

        socketRef.current?.emit('community:join', {
          channelId,
          user: simpleUser(u),
        })
        void markRead(channelId)
        void fetchMembers(channelId)
      } catch (err) {
        setMessagesError(err instanceof Error ? err.message : 'Failed to load messages')
      } finally {
        setMessagesLoading(false)
      }
    },
    [fetchChannels, markRead, fetchMembers]
  )

  // ── Actions ──

  const handleSelectChannel = useCallback(
    (id: string) => {
      if (id === selectedChannelIdRef.current) return
      void openChannel(id)
    },
    [openChannel]
  )

  const stopTyping = useCallback(() => {
    if (typingStopRef.current) {
      window.clearTimeout(typingStopRef.current)
      typingStopRef.current = null
    }
    if (typingActiveRef.current) {
      typingActiveRef.current = false
      const chId = selectedChannelIdRef.current
      if (chId) socketRef.current?.emit('community:typing', { channelId: chId, typing: false })
    }
  }, [])

  const handleComposerChange = useCallback(
    (v: string) => {
      setComposer(v)
      const u = userRef.current
      if (!u || !v.trim()) return
      if (!typingActiveRef.current) {
        typingActiveRef.current = true
        const chId = selectedChannelIdRef.current
        if (chId) socketRef.current?.emit('community:typing', { channelId: chId, typing: true })
      }
      if (typingStopRef.current) window.clearTimeout(typingStopRef.current)
      typingStopRef.current = window.setTimeout(() => stopTyping(), 2500)
    },
    [stopTyping]
  )

  const handleSend = useCallback(async () => {
    const u = userRef.current
    const chId = selectedChannelIdRef.current
    const body = composer.trim()
    if (!u || !chId || !body || sending) return
    if (body.length > MAX_MESSAGE_LENGTH) {
      toast.error('Message is too long — maximum 2000 characters.')
      return
    }

    const temp: CommunityMessage = {
      id: `temp-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
      channelId: chId,
      body,
      pinned: false,
      isDeleted: false,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
      user: { id: u.id, name: u.name, role: u.role || 'student', avatar: u.avatar ?? null, country: null },
      reactions: [],
    }
    setMessages((prev) => [...prev, temp])
    setComposer('')
    stopTyping()
    setSending(true)

    try {
      const res = await fetch('/api/community/messages', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'send', userId: u.id, channelId: chId, body }),
      })
      const data = (await res.json()) as CommunityMessage & { error?: string; needsJoin?: boolean }
      if (!res.ok) {
        setMessages((prev) => prev.filter((m) => m.id !== temp.id))
        setComposer(body)
        if (data.needsJoin) {
          toast.error(data.error || 'Join this channel to post.')
          void openChannel(chId)
          return
        }
        throw new Error(data.error || 'Failed to send message')
      }
      // Replace the optimistic message with the saved one (socket echo is deduped by id).
      setMessages((prev) => prev.map((m) => (m.id === temp.id ? data : m)))
      socketRef.current?.emit('community:message', { channelId: chId, message: data })
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Failed to send message')
    } finally {
      setSending(false)
    }
  }, [composer, sending, openChannel, stopTyping])

  const handleReact = useCallback(
    async (messageId: string, emoji: string) => {
      const u = userRef.current
      if (!u) return
      try {
        const res = await fetch('/api/community/messages', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ action: 'react', userId: u.id, messageId, emoji }),
        })
        const data = (await res.json()) as { messageId: string; reactions: MessageReaction[]; error?: string }
        if (!res.ok) throw new Error(data.error || 'Failed to react')
        const existing =
          messagesRef.current.find((m) => m.id === messageId) ??
          detailRef.current?.pinned.find((p) => p.id === messageId)
        if (!existing) return
        const updated: CommunityMessage = { ...existing, reactions: data.reactions }
        applyMessageUpdate(updated)
        socketRef.current?.emit('community:message-updated', { channelId: updated.channelId, message: updated })
      } catch (err) {
        toast.error(err instanceof Error ? err.message : 'Failed to react')
      }
    },
    [applyMessageUpdate]
  )

  const handleTogglePin = useCallback(
    async (m: CommunityMessage) => {
      const u = userRef.current
      if (!u) return
      try {
        const res = await fetch('/api/community/messages', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ action: 'pin', userId: u.id, messageId: m.id }),
        })
        const data = (await res.json()) as CommunityMessage & { error?: string }
        if (!res.ok) throw new Error(data.error || 'Failed to pin message')
        applyMessageUpdate(data)
        socketRef.current?.emit('community:message-updated', { channelId: data.channelId, message: data })
        toast.success(data.pinned ? 'Message pinned for everyone.' : 'Message unpinned.')
      } catch (err) {
        toast.error(err instanceof Error ? err.message : 'Failed to pin message')
      }
    },
    [applyMessageUpdate]
  )

  const handleDeleteMessage = useCallback(
    async (m: CommunityMessage) => {
      const u = userRef.current
      if (!u) return
      try {
        const res = await fetch('/api/community/messages', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ action: 'delete', userId: u.id, messageId: m.id }),
        })
        const data = (await res.json()) as CommunityMessage & { error?: string }
        if (!res.ok) throw new Error(data.error || 'Failed to delete message')
        applyMessageUpdate(data)
        socketRef.current?.emit('community:message-updated', { channelId: data.channelId, message: data })
        toast.success('Message removed.')
      } catch (err) {
        toast.error(err instanceof Error ? err.message : 'Failed to delete message')
      }
    },
    [applyMessageUpdate]
  )

  const handleRequestDelete = useCallback(
    (m: CommunityMessage) => {
      const u = userRef.current
      if (!u) return
      if (m.user.id === u.id) {
        void handleDeleteMessage(m)
      } else {
        setDeleteMsgTarget(m)
      }
    },
    [handleDeleteMessage]
  )

  const handleJoinChannel = useCallback(async () => {
    const u = userRef.current
    const chId = selectedChannelIdRef.current
    if (!u || !chId) return
    setJoinPending(true)
    try {
      const res = await fetch('/api/community/channels', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'join', userId: u.id, channelId: chId }),
      })
      const data = (await res.json()) as { error?: string; banned?: boolean }
      if (!res.ok) {
        if (data.banned) {
          setChatBanned({ scope: 'channel', reason: data.error || 'Removed by a moderator' })
          void fetchChannels({ silent: true })
          return
        }
        throw new Error(data.error || 'Failed to join channel')
      }
      const chName = detailRef.current?.channel.name ?? channelsRef.current.find((c) => c.id === chId)?.name ?? 'channel'
      toast.success(`Welcome to #${chName}!`)
      socketRef.current?.emit('community:member-joined', { channelId: chId, user: simpleUser(u) })
      await fetchChannels({ silent: true })
      await openChannel(chId)
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Failed to join channel')
    } finally {
      setJoinPending(false)
    }
  }, [fetchChannels, openChannel])

  const handleLeaveChannel = useCallback(async () => {
    const u = userRef.current
    const chId = selectedChannelIdRef.current
    if (!u || !chId) return
    try {
      const res = await fetch('/api/community/channels', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'leave', userId: u.id, channelId: chId }),
      })
      const data = (await res.json()) as { ok?: boolean; error?: string }
      if (!res.ok) throw new Error(data.error || 'Failed to leave channel')
      const chName = detailRef.current?.channel.name ?? channelsRef.current.find((c) => c.id === chId)?.name ?? 'channel'
      toast.success(`You left #${chName}.`)
      socketRef.current?.emit('community:leave', { channelId: chId })
      await fetchChannels({ silent: true })
      await openChannel(chId)
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Failed to leave channel')
    }
  }, [fetchChannels, openChannel])

  const handleCreateChannel = useCallback(
    async (input: NewChannelInput) => {
      const u = userRef.current
      if (!u) throw new Error('Please sign in first.')
      const res = await fetch('/api/community/channels', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'create', userId: u.id, ...input }),
      })
      const data = (await res.json()) as CommunityChannel & { error?: string }
      if (!res.ok) throw new Error(data.error || 'Failed to create channel')
      toast.success(`Channel #${data.name} created — say hello!`)
      socketRef.current?.emit('community:channels-changed', {})
      await fetchChannels({ silent: true })
      await openChannel(data.id)
    },
    [fetchChannels, openChannel]
  )

  const handleUpdateChannel = useCallback(
    async (input: NewChannelInput & { locked?: boolean }) => {
      const u = userRef.current
      const chId = selectedChannelIdRef.current
      if (!u || !chId) throw new Error('No channel selected.')
      const res = await fetch('/api/community/channels', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'update', userId: u.id, channelId: chId, ...input }),
      })
      const data = (await res.json()) as CommunityChannel & { error?: string }
      if (!res.ok) throw new Error(data.error || 'Failed to update channel')
      toast.success('Channel updated.')
      socketRef.current?.emit('community:channels-changed', {})
      await fetchChannels({ silent: true })
      if (selectedChannelIdRef.current === chId) await openChannel(chId)
    },
    [fetchChannels, openChannel]
  )

  const handleToggleLock = useCallback(async () => {
    const u = userRef.current
    const ch = channelsRef.current.find((c) => c.id === selectedChannelIdRef.current)
    if (!u || !ch) return
    try {
      const res = await fetch('/api/community/channels', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'update', userId: u.id, channelId: ch.id, locked: !ch.locked }),
      })
      const data = (await res.json()) as CommunityChannel & { error?: string }
      if (!res.ok) throw new Error(data.error || 'Failed to update channel')
      toast.success(!ch.locked ? 'Channel locked — only staff can post.' : 'Channel unlocked.')
      socketRef.current?.emit('community:channels-changed', {})
      await fetchChannels({ silent: true })
      if (selectedChannelIdRef.current === ch.id) await openChannel(ch.id)
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Failed to update channel')
    }
  }, [fetchChannels, openChannel])

  const handleDeleteChannel = useCallback(async () => {
    const u = userRef.current
    const chId = selectedChannelIdRef.current
    if (!u || !chId) return
    try {
      const res = await fetch('/api/community/channels', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'delete', userId: u.id, channelId: chId }),
      })
      const data = (await res.json()) as { ok?: boolean; error?: string }
      if (!res.ok) throw new Error(data.error || 'Failed to delete channel')
      toast.success('Channel deleted.')
      socketRef.current?.emit('community:leave', { channelId: chId })
      socketRef.current?.emit('community:channels-changed', {})
      clearSelection()
      await fetchChannels({ silent: true })
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Failed to delete channel')
    }
  }, [clearSelection, fetchChannels])

  const openRemoveDialog = useCallback(
    (target: { id: string; name: string }, scope: 'channel' | 'community') => {
      setRemoveTarget({ ...target, scope })
    },
    []
  )

  const handleRemoveMember = useCallback(
    async (targetUserId: string, targetName: string, scope: 'channel' | 'community', reason: string) => {
      const u = userRef.current
      const chId = selectedChannelIdRef.current
      if (!u) return
      setRemovePending(true)
      try {
        const payload =
          scope === 'channel'
            ? { action: 'remove-member', userId: u.id, channelId: chId, targetUserId, reason }
            : { action: 'ban-community', userId: u.id, targetUserId, reason }
        const res = await fetch('/api/community/channels', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(payload),
        })
        const data = (await res.json()) as { ok?: boolean; error?: string }
        if (!res.ok) throw new Error(data.error || 'Failed to remove member')
        toast.success(
          `${targetName} was removed ${scope === 'channel' ? 'from this channel' : 'from the community'}.`
        )
        socketRef.current?.emit('community:member-removed', {
          channelId: chId,
          targetUserId,
          targetName,
          removedByName: u.name,
          reason,
        })
        setRemoveTarget(null)
        await fetchChannels({ silent: true })
        const curChId = selectedChannelIdRef.current
        if (curChId) void fetchMembers(curChId, { silent: true })
        if (scope === 'channel' && chId && selectedChannelIdRef.current === chId) await openChannel(chId)
      } catch (err) {
        toast.error(err instanceof Error ? err.message : 'Failed to remove member')
      } finally {
        setRemovePending(false)
      }
    },
    [fetchChannels, openChannel, fetchMembers]
  )

  // Restore a banned member so they can rejoin (staff only). Community-wide
  // bans are lifted with channelId: null per the API contract.
  const handleUnbanMember = useCallback(
    async (target: { id: string; name: string }, scope: 'channel' | 'community') => {
      const u = userRef.current
      if (!u) return
      try {
        const res = await fetch('/api/community/channels', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            action: 'unban',
            userId: u.id,
            targetUserId: target.id,
            channelId: scope === 'channel' ? selectedChannelIdRef.current : null,
          }),
        })
        const data = (await res.json()) as { ok?: boolean; error?: string }
        if (!res.ok) throw new Error(data.error || 'Failed to restore member')
        const chName = detailRef.current?.channel.name ?? 'the community'
        toast.success(
          scope === 'community'
            ? `${target.name} can rejoin the community again.`
            : `${target.name} can rejoin #${chName} again.`
        )
        const chId = selectedChannelIdRef.current
        if (chId) await fetchMembers(chId, { silent: true })
        await fetchChannels({ silent: true })
      } catch (err) {
        toast.error(err instanceof Error ? err.message : 'Failed to restore member')
      }
    },
    [fetchMembers, fetchChannels]
  )

  // ── Effects ──

  // Initial + user-change channels fetch.
  useEffect(() => {
    if (!user) return
    void fetchChannels()
  }, [user, fetchChannels])

  // Realtime socket — one connection per signed-in user.
  useEffect(() => {
    if (!user) return
    const me = simpleUser(user)
    const socket = io(COMMUNITY_SOCKET_URL, {
      transports: ['websocket', 'polling'],
      reconnection: true,
      reconnectionAttempts: 10,
    })
    socketRef.current = socket

    socket.on('connect', () => {
      setSocketConnected(true)
      socket.emit('community:hello', { user: me })
      const chId = selectedChannelIdRef.current
      if (chId) socket.emit('community:join', { channelId: chId, user: me })
    })
    socket.on('connect_error', () => setSocketConnected(false))
    socket.on('disconnect', () => setSocketConnected(false))

    // New message → append (deduped) or bump unread.
    socket.on('community:message', (data: SocketMessagePayload) => {
      const current = selectedChannelIdRef.current
      if (data.channelId === current) {
        setMessages((prev) => (prev.some((m) => m.id === data.message.id) ? prev : [...prev, data.message]))
        if (typeof document !== 'undefined' && document.hasFocus()) {
          void markRead(data.channelId)
        } else {
          bumpUnread(data.channelId)
        }
      } else {
        bumpUnread(data.channelId)
      }
    })

    // Reactions / pins / deletes arriving from other clients.
    socket.on('community:message-updated', (data: SocketMessagePayload) => {
      if (data.channelId !== selectedChannelIdRef.current) return
      applyMessageUpdate(data.message)
    })

    // Presence for the open channel.
    socket.on('community:presence', (data: SocketPresencePayload) => {
      if (data.channelId === selectedChannelIdRef.current) {
        setOnlineUsers(Array.isArray(data.online) ? data.online : [])
      }
    })

    // Community-wide online count.
    socket.on('community:online-count', (data: SocketOnlineCountPayload) => {
      setOnlineCount(typeof data.count === 'number' ? data.count : 0)
    })

    // Typing indicators.
    socket.on('community:typing', (data: SocketTypingPayload) => {
      if (data.userId === userRef.current?.id) return
      if (data.channelId !== selectedChannelIdRef.current) return
      setTyping((prev) => {
        const others = prev.filter((t) => t.userId !== data.userId)
        if (!data.typing) return others
        return [...others, { userId: data.userId, userName: data.userName || 'Someone', at: Date.now() }]
      })
    })

    // Member joined a channel I'm in.
    socket.on('community:member-joined', (data: SocketMemberJoinedPayload) => {
      if (data.user?.id === userRef.current?.id) return
      const ch = channelsRef.current.find((c) => c.id === data.channelId)
      toast(`${data.user?.name || 'Someone'} joined #${ch?.name ?? 'a channel'}`)
      scheduleChannelsRefresh()
    })

    // Someone (possibly me) was removed by a moderator.
    socket.on('community:member-removed', (data: SocketMemberRemovedPayload) => {
      if (data.removedByName === userRef.current?.name) return // echo of our own emit
      if (data.targetUserId === userRef.current?.id) {
        toast.error(
          `${data.removedByName || 'A moderator'} removed you ${data.channelId ? 'from a channel' : 'from the community'}${data.reason ? ` — ${data.reason}` : ''}`
        )
        void fetchChannels({ silent: true })
        if (data.channelId && data.channelId === selectedChannelIdRef.current) clearSelection()
        return
      }
      toast(`${data.targetName} was removed by ${data.removedByName}${data.reason ? ` — ${data.reason}` : ''}`)
      scheduleChannelsRefresh()
    })

    // I was removed from a specific channel.
    socket.on('community:you-were-removed', (data: SocketYouWereRemovedPayload) => {
      const chName = data.channelId
        ? (channelsRef.current.find((c) => c.id === data.channelId)?.name ?? 'a channel')
        : 'a channel'
      toast.error(
        `You were removed from #${chName} by ${data.byName || 'a moderator'}${data.reason ? ` — ${data.reason}` : ''}`
      )
      if (!data.channelId || data.channelId === selectedChannelIdRef.current) clearSelection()
      void fetchChannels({ silent: true })
    })

    // Channels created/updated/deleted/unbanned elsewhere.
    socket.on('community:channels-changed', () => {
      scheduleChannelsRefresh()
    })

    return () => {
      const chId = selectedChannelIdRef.current
      if (chId) socket.emit('community:leave', { channelId: chId })
      socket.disconnect()
      socketRef.current = null
      setSocketConnected(false)
    }
  }, [user, fetchChannels, scheduleChannelsRefresh, markRead, bumpUnread, applyMessageUpdate, clearSelection])

  // Mark the open channel read when the window regains focus.
  useEffect(() => {
    const onFocus = () => {
      const id = selectedChannelIdRef.current
      if (id) void markRead(id)
    }
    window.addEventListener('focus', onFocus)
    return () => window.removeEventListener('focus', onFocus)
  }, [markRead])

  // Expire stale typing indicators.
  useEffect(() => {
    const t = window.setInterval(() => {
      setTyping((prev) => (prev.length > 0 ? prev.filter((e) => Date.now() - e.at < 4000) : prev))
    }, 1000)
    return () => window.clearInterval(t)
  }, [])

  // Polling fallback — on the deployed site the realtime mini-service is not
  // running, so keep the open channel fresh over REST while the tab is visible.
  useEffect(() => {
    if (!user || socketConnected) return
    const poll = window.setInterval(() => {
      const chId = selectedChannelIdRef.current
      if (chId && typeof document !== 'undefined' && !document.hidden) {
        void refreshCurrentChannel(chId)
      }
    }, 5000)
    const roster = window.setInterval(() => {
      const chId = selectedChannelIdRef.current
      if (chId && typeof document !== 'undefined' && !document.hidden) {
        void fetchMembers(chId, { silent: true })
        void fetchChannels({ silent: true })
      }
    }, 30000)
    return () => {
      window.clearInterval(poll)
      window.clearInterval(roster)
    }
  }, [user, socketConnected, refreshCurrentChannel, fetchMembers, fetchChannels])

  // Clear timers on unmount.
  useEffect(() => {
    return () => {
      if (channelsRefreshTimerRef.current) window.clearTimeout(channelsRefreshTimerRef.current)
      if (typingStopRef.current) window.clearTimeout(typingStopRef.current)
    }
  }, [])

  // Auto-select a sensible first channel on initial load (skipped when banned from community).
  useEffect(() => {
    if (channelsLoading || channels.length === 0 || selectedChannelIdRef.current) return
    if (bannedFromCommunity) return
    const first =
      channels.find((c) => c.unreadCount > 0 && !c.bannedHere) ?? channels.find((c) => !c.bannedHere)
    if (first) void openChannel(first.id)
  }, [channels, channelsLoading, bannedFromCommunity, openChannel])

  // If the selected channel disappears (deleted elsewhere), clear the selection.
  useEffect(() => {
    if (channelsLoading || channels.length === 0) return
    if (selectedChannelId && !channels.some((c) => c.id === selectedChannelId)) {
      clearSelection()
    }
  }, [channels, channelsLoading, selectedChannelId, clearSelection])

  // ── Load earlier messages (paginated history) ──
  const loadMoreMessages = useCallback(async () => {
    const u = userRef.current
    const chId = selectedChannelIdRef.current
    const oldest = messagesRef.current[0]?.createdAt ?? ''
    if (!u || !chId || loadingMore || !hasMore || !oldest) return
    setLoadingMore(true)
    try {
      const res = await fetch(
        `/api/community/messages?userId=${encodeURIComponent(u.id)}&channelId=${encodeURIComponent(chId)}&limit=80&before=${encodeURIComponent(oldest)}`
      )
      const data = (await res.json()) as { messages?: CommunityMessage[]; hasMore?: boolean; error?: string }
      if (!res.ok) throw new Error(data.error || 'Failed to load earlier messages')
      const older = Array.isArray(data.messages) ? data.messages : []
      setMessages((prev) => {
        const ids = new Set(prev.map((m) => m.id))
        return [...older.filter((m) => !ids.has(m.id)), ...prev]
      })
      setHasMore(!!data.hasMore)
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Failed to load earlier messages')
    } finally {
      setLoadingMore(false)
    }
  }, [loadingMore, hasMore])

  // ── Derived ──
  const selectedChannel = useMemo(
    () => channels.find((c) => c.id === selectedChannelId) ?? null,
    [channels, selectedChannelId]
  )
  const typingNames = useMemo(() => typing.map((t) => t.userName), [typing])
  const messagesRetry = useCallback(() => {
    const id = selectedChannelIdRef.current
    if (id) void openChannel(id)
  }, [openChannel])

  // ── Guest state ──
  if (!user) {
    return (
      <div className="w-full px-3 py-8 sm:px-6">
        <div className="mx-auto max-w-md rounded-xl border border-border bg-background p-8 text-center shadow-sm">
          <div className="mx-auto mb-4 flex h-14 w-14 items-center justify-center rounded-full bg-primary/10 text-primary">
            <Users className="h-7 w-7" aria-hidden />
          </div>
          <h2 className="text-lg font-semibold">Community</h2>
          <p className="mt-2 text-sm text-muted-foreground">
            Sign in to join the community — chat in real time with students across the globe, share prayer
            requests and study tips, and meet learners from every region.
          </p>
          <Button className="mt-5 gap-2" onClick={() => navigate('login')}>
            <LogIn className="h-4 w-4" aria-hidden />
            Sign in to join
          </Button>
        </div>
      </div>
    )
  }

  // ── Full workspace ──
  return (
    <div className="w-full px-2 py-3 sm:px-4 sm:py-4">
      <div
        className="mx-auto flex h-[calc(100vh-180px)] min-h-[560px] w-full max-w-[1600px] flex-col overflow-hidden rounded-xl border border-border bg-background shadow-sm"
        aria-label="DreamCraft community"
      >
        {/* Community header bar */}
        <header className="flex items-center justify-between gap-3 border-b border-border bg-muted/30 px-3 py-2.5 sm:px-4">
          <div className="flex min-w-0 items-center gap-3">
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-primary text-primary-foreground">
              <Megaphone className="h-4 w-4" aria-hidden />
            </div>
            <div className="min-w-0">
              <h1 className="truncate text-sm font-bold leading-tight sm:text-base">Community</h1>
              <p className="hidden truncate text-[11px] leading-tight text-muted-foreground sm:block">
                Students across the globe — chat in real time
              </p>
            </div>
          </div>
          <div className="flex shrink-0 items-center gap-2">
            {canModerateGlobal && (
              <Badge
                variant="outline"
                className="border-amber-200 bg-amber-100 text-amber-800 dark:border-amber-800 dark:bg-amber-900/40 dark:text-amber-300"
              >
                Moderator
              </Badge>
            )}
            <Tooltip>
              <TooltipTrigger asChild>
                <span
                  className={cn(
                    'flex cursor-default items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs font-medium',
                    socketConnected
                      ? 'border-emerald-200 bg-emerald-50 text-emerald-700 dark:border-emerald-900 dark:bg-emerald-950/40 dark:text-emerald-400'
                      : 'border-border bg-muted text-muted-foreground'
                  )}
                >
                  <span
                    className={cn('h-2 w-2 rounded-full', socketConnected ? 'bg-emerald-500' : 'animate-pulse bg-muted-foreground/50')}
                    aria-hidden
                  />
                  {onlineCount} online
                </span>
              </TooltipTrigger>
              <TooltipContent>
                {socketConnected ? 'Realtime connected' : 'Live sync (updates every few seconds)'}
              </TooltipContent>
            </Tooltip>
          </div>
        </header>

        {/* Community-wide ban banner */}
        {bannedFromCommunity && (
          <div className="flex items-center gap-2 border-b border-destructive/30 bg-destructive/10 px-4 py-2.5 text-sm text-destructive">
            <Ban className="h-4 w-4 shrink-0" aria-hidden />
            <span>
              You were removed from the community by a moderator
              {bannedFromCommunity.reason ? ` — ${bannedFromCommunity.reason}` : ''}
            </span>
          </div>
        )}

        {/* Workspace body */}
        <div className="flex min-h-0 flex-1">
          {/* Sidebar (≥lg) */}
          <aside className="hidden min-h-0 w-64 shrink-0 border-r border-border lg:flex lg:flex-col xl:w-72">
            <ChannelSidebar
              channels={channels}
              selectedId={selectedChannelId}
              onSelect={handleSelectChannel}
              loading={channelsLoading}
              error={channelsError}
              onRetry={() => void fetchChannels()}
              onNewChannel={() => setNewChannelOpen(true)}
            />
          </aside>

          {/* Chat column */}
          <section className="relative flex min-h-0 min-w-0 flex-1 flex-col">
            <MobileChannelStrip
              channels={channels}
              selectedId={selectedChannelId}
              onSelect={handleSelectChannel}
              loading={channelsLoading}
            />
            <ChatColumn
              currentUser={user}
              channel={selectedChannel}
              detail={detail}
              messages={messages}
              loading={messagesLoading}
              error={messagesError}
              banned={chatBanned}
              hasMore={hasMore}
              loadingMore={loadingMore}
              onLoadMore={() => void loadMoreMessages()}
              onRetry={messagesRetry}
              composer={composer}
              onComposerChange={handleComposerChange}
              onSend={() => void handleSend()}
              sending={sending}
              onReact={(id, emoji) => void handleReact(id, emoji)}
              onTogglePin={(m) => void handleTogglePin(m)}
              onRequestDelete={handleRequestDelete}
              onJoin={() => void handleJoinChannel()}
              onLeave={() => void handleLeaveChannel()}
              joinPending={joinPending}
              onEditChannel={() => setEditChannelOpen(true)}
              onToggleLock={() => void handleToggleLock()}
              onDeleteChannel={() => setDeleteChannelOpen(true)}
              canModerateGlobal={canModerateGlobal}
              typingNames={typingNames}
              onlineCount={onlineCount}
              membersOpen={membersOpen}
              onToggleMembers={() => setMembersOpen((o) => !o)}
            />
            {/* Members overlay (<xl) */}
            {membersOpen && (
              <MembersPanel
                variant="overlay"
                online={onlineUsers}
                members={channelMembers}
                banned={bannedMembers}
                membersLoading={membersLoading}
                realtime={socketConnected}
                memberCount={detail?.memberCount ?? selectedChannel?.memberCount ?? 0}
                canModerate={canModerateGlobal}
                currentUserId={user.id}
                onClose={() => setMembersOpen(false)}
                onRemove={openRemoveDialog}
                onUnban={handleUnbanMember}
              />
            )}
          </section>

          {/* Members panel (≥xl) */}
          <aside className="hidden min-h-0 w-60 shrink-0 border-l border-border xl:flex xl:flex-col">
            <MembersPanel
              variant="docked"
              online={onlineUsers}
              members={channelMembers}
              banned={bannedMembers}
              membersLoading={membersLoading}
              realtime={socketConnected}
              memberCount={detail?.memberCount ?? selectedChannel?.memberCount ?? 0}
              canModerate={canModerateGlobal}
              currentUserId={user.id}
              onRemove={openRemoveDialog}
              onUnban={handleUnbanMember}
            />
          </aside>
        </div>
      </div>

      {/* ── Dialogs ── */}
      <NewChannelDialog
        open={newChannelOpen}
        onOpenChange={setNewChannelOpen}
        onCreate={handleCreateChannel}
      />
      <EditChannelDialog
        open={editChannelOpen}
        onOpenChange={setEditChannelOpen}
        channel={selectedChannel}
        canModerate={canModerateGlobal}
        onSave={handleUpdateChannel}
      />
      <RemoveMemberDialog
        target={removeTarget}
        channelName={detail?.channel.name ?? selectedChannel?.name ?? 'this channel'}
        pending={removePending}
        onClose={() => setRemoveTarget(null)}
        onConfirm={(reason) => {
          if (removeTarget) void handleRemoveMember(removeTarget.id, removeTarget.name, removeTarget.scope, reason)
        }}
      />

      {/* Delete channel confirmation */}
      <AlertDialog open={deleteChannelOpen} onOpenChange={setDeleteChannelOpen}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle className="flex items-center gap-2">
              <AlertTriangle className="h-5 w-5 text-destructive" aria-hidden />
              Delete channel
            </AlertDialogTitle>
            <AlertDialogDescription>
              Are you sure you want to delete <strong>#{selectedChannel?.name ?? 'this channel'}</strong>? All
              messages will be hidden and members will lose access. This action cannot be undone.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction
              onClick={(e) => {
                e.preventDefault()
                setDeleteChannelOpen(false)
                void handleDeleteChannel()
              }}
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
            >
              <Trash2 className="mr-1.5 h-4 w-4" aria-hidden />
              Delete channel
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      {/* Delete message confirmation (someone else's message) */}
      <AlertDialog open={!!deleteMsgTarget} onOpenChange={(o) => !o && setDeleteMsgTarget(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle className="flex items-center gap-2">
              <AlertTriangle className="h-5 w-5 text-destructive" aria-hidden />
              Delete message
            </AlertDialogTitle>
            <AlertDialogDescription>
              Remove this message from {deleteMsgTarget?.user?.name ?? 'this member'}? The original text will be
              replaced with a removal notice visible to everyone.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction
              onClick={(e) => {
                e.preventDefault()
                const t = deleteMsgTarget
                setDeleteMsgTarget(null)
                if (t) void handleDeleteMessage(t)
              }}
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
            >
              <Trash2 className="mr-1.5 h-4 w-4" aria-hidden />
              Delete message
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  )
}

export default CommunityPage
