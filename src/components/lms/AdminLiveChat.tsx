'use client'

import { useCallback, useEffect, useRef, useState } from 'react'
import { useAppStore } from '@/lib/store'
import { toast } from 'sonner'
import {
  MessageSquare,
  Send,
  UserCheck,
  XCircle,
  Clock,
  Loader2,
  RefreshCw,
  CheckCircle2,
  Inbox,
  MessagesSquare,
} from 'lucide-react'

import { cn } from '@/lib/utils'
import {
  Card,
  CardContent,
  CardHeader,
  CardTitle,
} from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { Badge } from '@/components/ui/badge'
import { Textarea } from '@/components/ui/textarea'
import { Label } from '@/components/ui/label'
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar'
import { Separator } from '@/components/ui/separator'
import { Skeleton } from '@/components/ui/skeleton'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'

/* ------------------------------------------------------------------ */
/* Types                                                               */
/* ------------------------------------------------------------------ */

interface LiveChatMessage {
  id: string
  sessionId: string
  senderType: 'visitor' | 'admin' | 'instructor'
  senderId: string | null
  content: string
  createdAt: string
}

type SessionStatus = 'waiting' | 'active' | 'closed'

interface LiveChatSession {
  id: string
  visitorName: string
  visitorEmail: string | null
  status: SessionStatus
  assignedToId: string | null
  createdAt: string
  updatedAt: string
  messages: LiveChatMessage[]
  assignedTo: {
    id: string
    name: string | null
    email: string
    avatar: string | null
  } | null
}

interface Instructor {
  id: string
  name: string | null
  email: string
  avatar: string | null
}

interface ChatStats {
  total: number
  waiting: number
  active: number
  closed: number
  visitorMessages: number
}

interface ApiUser {
  id: string
  name: string | null
  email: string
  avatar: string | null
  role?: string
}

/* ------------------------------------------------------------------ */
/* Helpers                                                             */
/* ------------------------------------------------------------------ */

function formatRelativeTime(dateStr: string): string {
  const date = new Date(dateStr)
  const diffMs = Date.now() - date.getTime()
  const sec = Math.floor(diffMs / 1000)
  if (sec < 45) return 'just now'
  const min = Math.floor(sec / 60)
  if (min < 60) return `${min}m ago`
  const hr = Math.floor(min / 60)
  if (hr < 24) return `${hr}h ago`
  const day = Math.floor(hr / 24)
  if (day < 7) return `${day}d ago`
  return date.toLocaleDateString([], { month: 'short', day: 'numeric' })
}

function formatClockTime(dateStr: string): string {
  return new Date(dateStr).toLocaleTimeString([], {
    hour: '2-digit',
    minute: '2-digit',
  })
}

function getInitials(name: string | null, fallback = 'V'): string {
  if (!name) return fallback
  const parts = name.trim().split(/\s+/)
  if (parts.length === 0 || !parts[0]) return fallback
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase()
  return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase()
}

function StatusBadge({ status }: { status: SessionStatus }) {
  if (status === 'waiting') {
    return (
      <Badge className="border-transparent bg-amber-100 text-amber-800 dark:bg-amber-900/40 dark:text-amber-200">
        <Clock className="size-3" />
        Waiting
      </Badge>
    )
  }
  if (status === 'active') {
    return (
      <Badge className="border-transparent bg-emerald-100 text-emerald-800 dark:bg-emerald-900/40 dark:text-emerald-200">
        <span className="size-1.5 rounded-full bg-emerald-500" />
        Active
      </Badge>
    )
  }
  return (
    <Badge variant="secondary" className="text-muted-foreground">
      <CheckCircle2 className="size-3" />
      Closed
    </Badge>
  )
}

/* ------------------------------------------------------------------ */
/* Stat card                                                           */
/* ------------------------------------------------------------------ */

function StatCard({
  label,
  value,
  icon: Icon,
  tone,
  loading,
}: {
  label: string
  value: number
  icon: React.ComponentType<{ className?: string }>
  tone: 'total' | 'waiting' | 'active' | 'closed'
  loading: boolean
}) {
  const toneClasses: Record<typeof tone, string> = {
    total: 'bg-primary/10 text-primary',
    waiting: 'bg-amber-100 text-amber-700 dark:bg-amber-900/40 dark:text-amber-300',
    active: 'bg-emerald-100 text-emerald-700 dark:bg-emerald-900/40 dark:text-emerald-300',
    closed: 'bg-muted text-muted-foreground',
  }
  return (
    <div className="flex items-center gap-3 rounded-lg border bg-card p-3">
      <div className={cn('flex size-9 shrink-0 items-center justify-center rounded-md', toneClasses[tone])}>
        <Icon className="size-4" />
      </div>
      <div className="min-w-0">
        <p className="text-xs text-muted-foreground">{label}</p>
        {loading ? (
          <Skeleton className="mt-1 h-5 w-8" />
        ) : (
          <p className="text-lg font-semibold leading-none">{value}</p>
        )}
      </div>
    </div>
  )
}

/* ------------------------------------------------------------------ */
/* Session list item                                                   */
/* ------------------------------------------------------------------ */

function SessionListItem({
  session,
  selected,
  onSelect,
}: {
  session: LiveChatSession
  selected: boolean
  onSelect: (id: string) => void
}) {
  const lastMsg = session.messages[session.messages.length - 1]
  const preview = lastMsg
    ? `${lastMsg.senderType === 'visitor' ? '' : 'You: '}${lastMsg.content}`
    : 'No messages yet'

  return (
    <button
      type="button"
      onClick={() => onSelect(session.id)}
      aria-current={selected ? 'true' : undefined}
      className={cn(
        'flex w-full flex-col gap-1 rounded-lg border p-3 text-left transition-colors',
        'hover:bg-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring',
        selected
          ? 'border-primary bg-primary/5 ring-1 ring-primary/30'
          : 'border-border bg-card'
      )}
    >
      <div className="flex items-center justify-between gap-2">
        <span className="truncate font-medium text-sm">{session.visitorName}</span>
        <span className="shrink-0 text-[11px] text-muted-foreground">
          {formatRelativeTime(session.updatedAt || session.createdAt)}
        </span>
      </div>
      <div className="flex items-center justify-between gap-2">
        <span className="truncate text-xs text-muted-foreground">{preview}</span>
        <StatusBadge status={session.status} />
      </div>
    </button>
  )
}

/* ------------------------------------------------------------------ */
/* Message bubble                                                      */
/* ------------------------------------------------------------------ */

function MessageBubble({
  message,
  isStaff,
  senderLabel,
}: {
  message: LiveChatMessage
  isStaff: boolean
  senderLabel: string
}) {
  return (
    <div className={cn('flex', isStaff ? 'justify-end' : 'justify-start')}>
      <div
        className={cn(
          'max-w-[80%] rounded-2xl px-3 py-2 text-sm shadow-sm',
          isStaff
            ? 'rounded-br-md bg-primary text-primary-foreground'
            : 'rounded-bl-md bg-amber-100 text-amber-900 dark:bg-amber-900/40 dark:text-amber-100'
        )}
      >
        {isStaff && (
          <p className="mb-0.5 text-[10px] font-semibold opacity-80">{senderLabel}</p>
        )}
        <p className="break-words leading-relaxed whitespace-pre-wrap">{message.content}</p>
        <p
          className={cn(
            'mt-1 text-[10px]',
            isStaff ? 'text-primary-foreground/70' : 'text-amber-700 dark:text-amber-300/80'
          )}
        >
          {formatClockTime(message.createdAt)}
        </p>
      </div>
    </div>
  )
}

/* ------------------------------------------------------------------ */
/* Main component                                                      */
/* ------------------------------------------------------------------ */

export function AdminLiveChat() {
  const currentUser = useAppStore((s) => s.currentUser)

  const [sessions, setSessions] = useState<LiveChatSession[]>([])
  const [stats, setStats] = useState<ChatStats | null>(null)
  const [instructors, setInstructors] = useState<Instructor[]>([])

  const [selectedId, setSelectedId] = useState<string | null>(null)
  const [selectedSession, setSelectedSession] = useState<LiveChatSession | null>(null)

  const [loadingList, setLoadingList] = useState(true)
  const [loadingDetail, setLoadingDetail] = useState(false)
  const [loadingInstructors, setLoadingInstructors] = useState(true)

  const [reply, setReply] = useState('')
  const [sending, setSending] = useState(false)
  const [assigning, setAssigning] = useState(false)
  const [closing, setClosing] = useState(false)
  const [refreshing, setRefreshing] = useState(false)

  const sendingRef = useRef(false)
  const selectedIdRef = useRef<string | null>(null)
  selectedIdRef.current = selectedId

  const messagesEndRef = useRef<HTMLDivElement>(null)
  const replyRef = useRef<HTMLTextAreaElement>(null)

  /* ---------------- instructors ---------------- */
  useEffect(() => {
    let cancelled = false
    async function loadInstructors() {
      setLoadingInstructors(true)
      try {
        let list: Instructor[] = []
        try {
          const res = await fetch('/api/users?role=instructor')
          if (res.ok) {
            const data = await res.json()
            list = ((data.users as ApiUser[]) ?? []).map((u) => ({
              id: u.id,
              name: u.name,
              email: u.email,
              avatar: u.avatar,
            }))
          }
        } catch {
          list = []
        }

        // Fallback: fetch all users and filter by role
        if (list.length === 0) {
          try {
            const res2 = await fetch('/api/users')
            if (res2.ok) {
              const data2 = await res2.json()
              list = ((data2.users as ApiUser[]) ?? [])
                .filter((u) => u.role === 'instructor')
                .map((u) => ({
                  id: u.id,
                  name: u.name,
                  email: u.email,
                  avatar: u.avatar,
                }))
            }
          } catch {
            list = []
          }
        }

        if (!cancelled) setInstructors(list)
      } finally {
        if (!cancelled) setLoadingInstructors(false)
      }
    }
    loadInstructors()
    return () => {
      cancelled = true
    }
  }, [])

  /* ---------------- fetch list + stats ---------------- */
  const fetchListAndStats = useCallback(async () => {
    try {
      const [listRes, statsRes] = await Promise.all([
        fetch('/api/live-chat?action=list'),
        fetch('/api/live-chat?action=stats'),
      ])
      if (listRes.ok) {
        const data = await listRes.json()
        const next = (data.sessions as LiveChatSession[]) ?? []
        setSessions(next)
      }
      if (statsRes.ok) {
        const data = await statsRes.json()
        setStats(data.stats as ChatStats)
      }
    } catch {
      // keep previous data on network failure
    } finally {
      setLoadingList(false)
    }
  }, [])

  /* ---------------- fetch selected detail ---------------- */
  const fetchSelected = useCallback(async () => {
    const id = selectedIdRef.current
    if (!id) return
    try {
      const res = await fetch(`/api/live-chat?action=messages&sessionId=${id}`)
      if (res.ok) {
        const data = await res.json()
        if (data.session && selectedIdRef.current === id) {
          setSelectedSession(data.session as LiveChatSession)
        }
      }
    } catch {
      // ignore transient errors
    } finally {
      setLoadingDetail(false)
    }
  }, [])

  /* ---------------- initial load ---------------- */
  useEffect(() => {
    fetchListAndStats()
  }, [fetchListAndStats])

  /* ---------------- load detail on selection change ---------------- */
  useEffect(() => {
    if (!selectedId) {
      setSelectedSession(null)
      return
    }
    setLoadingDetail(true)
    fetchSelected()
  }, [selectedId, fetchSelected])

  /* ---------------- auto-refresh every 4s, paused while sending ---------------- */
  useEffect(() => {
    const interval = setInterval(() => {
      if (sendingRef.current) return
      fetchListAndStats()
      if (selectedIdRef.current) fetchSelected()
    }, 4000)
    return () => clearInterval(interval)
  }, [fetchListAndStats, fetchSelected])

  /* ---------------- auto-scroll to newest message ---------------- */
  const messageCount = selectedSession?.messages.length ?? 0
  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' })
  }, [messageCount])

  /* ---------------- handlers ---------------- */
  const handleSelectSession = (id: string) => {
    if (id === selectedId) return
    setSelectedId(id)
    setReply('')
  }

  const handleManualRefresh = async () => {
    setRefreshing(true)
    await Promise.all([fetchListAndStats(), fetchSelected()])
    setRefreshing(false)
  }

  const handleSend = async () => {
    const content = reply.trim()
    if (!content || !selectedId || !currentUser) return
    sendingRef.current = true
    setSending(true)
    try {
      const res = await fetch('/api/live-chat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'send-message',
          sessionId: selectedId,
          senderType: 'admin',
          senderId: currentUser.id,
          content,
        }),
      })
      if (!res.ok) {
        const data = (await res.json().catch(() => ({}))) as { error?: string }
        throw new Error(data.error || 'Failed to send message')
      }
      setReply('')
      await fetchSelected()
      await fetchListAndStats()
      toast.success('Message sent')
      replyRef.current?.focus()
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Failed to send message')
    } finally {
      sendingRef.current = false
      setSending(false)
    }
  }

  const handleAssign = async (instructorId: string) => {
    if (!selectedId || !instructorId) return
    setAssigning(true)
    try {
      const res = await fetch('/api/live-chat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'assign',
          sessionId: selectedId,
          assignedToId: instructorId,
        }),
      })
      if (!res.ok) {
        const data = (await res.json().catch(() => ({}))) as { error?: string }
        throw new Error(data.error || 'Failed to assign instructor')
      }
      toast.success('Instructor assigned')
      await fetchSelected()
      await fetchListAndStats()
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Failed to assign instructor')
    } finally {
      setAssigning(false)
    }
  }

  const handleClose = async () => {
    if (!selectedId) return
    if (
      !window.confirm(
        'Close this chat session? The visitor will no longer be able to send messages in it.'
      )
    ) {
      return
    }
    setClosing(true)
    try {
      const res = await fetch('/api/live-chat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'close', sessionId: selectedId }),
      })
      if (!res.ok) {
        const data = (await res.json().catch(() => ({}))) as { error?: string }
        throw new Error(data.error || 'Failed to close session')
      }
      toast.success('Session closed')
      await fetchSelected()
      await fetchListAndStats()
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Failed to close session')
    } finally {
      setClosing(false)
    }
  }

  const handleReplyKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault()
      handleSend()
    }
  }

  /* ---------------- derived ---------------- */
  const isClosed = selectedSession?.status === 'closed'
  const currentAssignedId = selectedSession?.assignedTo?.id ?? ''
  const senderLabelFor = (msg: LiveChatMessage): string => {
    if (msg.senderType === 'admin') return 'You'
    if (msg.senderType === 'instructor') {
      if (msg.senderId) {
        const inst = instructors.find((i) => i.id === msg.senderId)
        if (inst?.name) return inst.name
        const assigned = selectedSession?.assignedTo
        if (assigned?.id === msg.senderId && assigned.name) return assigned.name
      }
      return 'Instructor'
    }
    return selectedSession?.visitorName ?? 'Visitor'
  }

  /* ------------------------------------------------------------------ */
  /* Render                                                              */
  /* ------------------------------------------------------------------ */

  if (!currentUser) {
    return (
      <Card>
        <CardContent className="flex flex-col items-center justify-center gap-3 py-16 text-center">
          <div className="flex size-12 items-center justify-center rounded-full bg-muted">
            <MessageSquare className="size-6 text-muted-foreground" />
          </div>
          <p className="text-sm text-muted-foreground">
            Please sign in as an admin to manage live chat sessions.
          </p>
        </CardContent>
      </Card>
    )
  }

  return (
    <div className="grid gap-4 lg:grid-cols-3">
      {/* ---------------- LEFT COLUMN: stats + sessions ---------------- */}
      <div className="flex flex-col gap-4 lg:col-span-1">
        {/* Stats */}
        <div className="grid grid-cols-2 gap-3">
          <StatCard
            label="Total"
            value={stats?.total ?? 0}
            icon={MessagesSquare}
            tone="total"
            loading={loadingList && !stats}
          />
          <StatCard
            label="Waiting"
            value={stats?.waiting ?? 0}
            icon={Clock}
            tone="waiting"
            loading={loadingList && !stats}
          />
          <StatCard
            label="Active"
            value={stats?.active ?? 0}
            icon={MessageSquare}
            tone="active"
            loading={loadingList && !stats}
          />
          <StatCard
            label="Closed"
            value={stats?.closed ?? 0}
            icon={CheckCircle2}
            tone="closed"
            loading={loadingList && !stats}
          />
        </div>

        {/* Session list */}
        <Card className="gap-0 py-0">
          <CardHeader className="border-b py-4">
            <div className="flex items-center justify-between gap-2">
              <CardTitle className="flex items-center gap-2 text-base">
                <Inbox className="size-4" />
                Conversations
              </CardTitle>
              <Button
                variant="ghost"
                size="icon"
                className="size-8"
                onClick={handleManualRefresh}
                disabled={refreshing}
                aria-label="Refresh conversations"
              >
                <RefreshCw className={cn('size-4', refreshing && 'animate-spin')} />
              </Button>
            </div>
          </CardHeader>
          <CardContent className="p-3">
            {loadingList && sessions.length === 0 ? (
              <div className="space-y-2">
                {Array.from({ length: 4 }).map((_, i) => (
                  <div key={i} className="rounded-lg border p-3">
                    <Skeleton className="h-4 w-2/3" />
                    <Skeleton className="mt-2 h-3 w-full" />
                  </div>
                ))}
              </div>
            ) : sessions.length === 0 ? (
              <div className="flex flex-col items-center justify-center gap-2 py-10 text-center">
                <div className="flex size-10 items-center justify-center rounded-full bg-muted">
                  <Inbox className="size-5 text-muted-foreground" />
                </div>
                <p className="text-sm text-muted-foreground">No chat sessions yet</p>
                <p className="text-xs text-muted-foreground">
                  New visitor conversations will appear here automatically.
                </p>
              </div>
            ) : (
              <div className="max-h-48 space-y-2 overflow-y-auto pr-1 lg:max-h-[70vh]">
                {sessions.map((s) => (
                  <SessionListItem
                    key={s.id}
                    session={s}
                    selected={s.id === selectedId}
                    onSelect={handleSelectSession}
                  />
                ))}
              </div>
            )}
          </CardContent>
        </Card>
      </div>

      {/* ---------------- RIGHT COLUMN: detail ---------------- */}
      <div className="lg:col-span-2">
        <Card className="flex h-full flex-col gap-0 py-0">
          {!selectedId || !selectedSession ? (
            <CardContent className="flex flex-1 flex-col items-center justify-center gap-3 py-20 text-center">
              <div className="flex size-14 items-center justify-center rounded-full bg-muted">
                <MessageSquare className="size-7 text-muted-foreground" />
              </div>
              <p className="text-sm font-medium">Select a conversation</p>
              <p className="max-w-xs text-xs text-muted-foreground">
                {loadingDetail
                  ? 'Loading conversation…'
                  : 'Choose a chat session from the list to view its messages and reply to the visitor.'}
              </p>
              {loadingDetail && <Loader2 className="size-4 animate-spin text-muted-foreground" />}
            </CardContent>
          ) : (
            <>
              {/* Header */}
              <CardHeader className="border-b py-4">
                <div className="flex flex-col gap-3">
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div className="flex items-center gap-3">
                      <Avatar className="size-10">
                        <AvatarImage src={selectedSession.assignedTo?.avatar ?? undefined} alt="" />
                        <AvatarFallback>
                          {getInitials(selectedSession.visitorName)}
                        </AvatarFallback>
                      </Avatar>
                      <div className="min-w-0">
                        <div className="flex items-center gap-2">
                          <p className="truncate font-semibold">{selectedSession.visitorName}</p>
                          <StatusBadge status={selectedSession.status} />
                        </div>
                        <p className="truncate text-xs text-muted-foreground">
                          {selectedSession.visitorEmail ?? 'No email provided'}
                          {' · '}
                          Started {formatRelativeTime(selectedSession.createdAt)}
                        </p>
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-2">
                      {/* Assign instructor */}
                      <div className="flex flex-col gap-1">
                        <Label htmlFor="assign-instructor" className="sr-only">
                          Assign instructor
                        </Label>
                        <Select
                          value={currentAssignedId}
                          onValueChange={handleAssign}
                          disabled={assigning || isClosed || loadingInstructors}
                        >
                          <SelectTrigger
                            id="assign-instructor"
                            className="h-9 w-44"
                            aria-label="Assign instructor"
                          >
                            <SelectValue placeholder="Assign instructor">
                              {selectedSession.assignedTo
                                ? selectedSession.assignedTo.name ||
                                  selectedSession.assignedTo.email
                                : 'Assign instructor'}
                            </SelectValue>
                          </SelectTrigger>
                          <SelectContent>
                            {loadingInstructors ? (
                              <SelectItem value="__loading" disabled>
                                Loading…
                              </SelectItem>
                            ) : instructors.length === 0 ? (
                              <SelectItem value="__none" disabled>
                                No instructors available
                              </SelectItem>
                            ) : (
                              instructors.map((inst) => (
                                <SelectItem key={inst.id} value={inst.id}>
                                  <span className="flex items-center gap-2">
                                    <UserCheck className="size-3.5" />
                                    {inst.name || inst.email}
                                  </span>
                                </SelectItem>
                              ))
                            )}
                          </SelectContent>
                        </Select>
                      </div>

                      {/* Close session */}
                      <Button
                        variant="outline"
                        size="sm"
                        onClick={handleClose}
                        disabled={closing || isClosed}
                        className="h-9"
                      >
                        {closing ? (
                          <Loader2 className="size-4 animate-spin" />
                        ) : (
                          <XCircle className="size-4" />
                        )}
                        {isClosed ? 'Closed' : 'Close'}
                      </Button>
                    </div>
                  </div>

                  {selectedSession.assignedTo && (
                    <div className="flex items-center gap-1.5 text-xs text-muted-foreground">
                      <UserCheck className="size-3.5" />
                      Assigned to{' '}
                      <span className="font-medium text-foreground">
                        {selectedSession.assignedTo.name || selectedSession.assignedTo.email}
                      </span>
                    </div>
                  )}
                </div>
              </CardHeader>

              {/* Messages */}
              <div className="min-h-0 flex-1">
                <div className="flex max-h-[55vh] min-h-[300px] flex-col gap-3 overflow-y-auto p-4">
                  {loadingDetail ? (
                    <div className="space-y-3">
                      {Array.from({ length: 4 }).map((_, i) => (
                        <div
                          key={i}
                          className={cn(
                            'flex',
                            i % 2 === 0 ? 'justify-start' : 'justify-end'
                          )}
                        >
                          <Skeleton className="h-12 w-1/2 rounded-2xl" />
                        </div>
                      ))}
                    </div>
                  ) : selectedSession.messages.length === 0 ? (
                    <div className="flex flex-1 flex-col items-center justify-center gap-2 py-10 text-center">
                      <div className="flex size-10 items-center justify-center rounded-full bg-muted">
                        <MessageSquare className="size-5 text-muted-foreground" />
                      </div>
                      <p className="text-sm text-muted-foreground">
                        No messages in this conversation yet.
                      </p>
                      <p className="text-xs text-muted-foreground">
                        Send the first reply below to start the conversation.
                      </p>
                    </div>
                  ) : (
                    <>
                      {selectedSession.messages.map((msg) => {
                        const isStaff = msg.senderType === 'admin' || msg.senderType === 'instructor'
                        return (
                          <MessageBubble
                            key={msg.id}
                            message={msg}
                            isStaff={isStaff}
                            senderLabel={senderLabelFor(msg)}
                          />
                        )
                      })}
                      <div ref={messagesEndRef} />
                    </>
                  )}
                </div>
              </div>

              <Separator />

              {/* Reply input */}
              <div className="p-3">
                {isClosed ? (
                  <div className="flex items-center justify-center gap-2 rounded-md border border-dashed bg-muted/40 py-4 text-sm text-muted-foreground">
                    <XCircle className="size-4" />
                    This conversation is closed. Reopen it via the status actions to reply again.
                  </div>
                ) : (
                  <div className="flex flex-col gap-2 sm:flex-row sm:items-end">
                    <div className="flex-1">
                      <Label htmlFor="admin-reply" className="sr-only">
                        Reply to visitor
                      </Label>
                      <Textarea
                        ref={replyRef}
                        id="admin-reply"
                        rows={2}
                        placeholder="Type your reply…  (Enter to send, Shift+Enter for newline)"
                        value={reply}
                        onChange={(e) => setReply(e.target.value)}
                        onKeyDown={handleReplyKeyDown}
                        disabled={sending}
                        className="resize-none"
                      />
                    </div>
                    <Button
                      type="button"
                      onClick={handleSend}
                      disabled={sending || !reply.trim()}
                      className="h-10 shrink-0 sm:w-auto"
                    >
                      {sending ? (
                        <Loader2 className="size-4 animate-spin" />
                      ) : (
                        <Send className="size-4" />
                      )}
                      <span className="sm:hidden">Send</span>
                      <span className="hidden sm:inline">{sending ? 'Sending…' : 'Send'}</span>
                    </Button>
                  </div>
                )}
              </div>
            </>
          )}
        </Card>
      </div>
    </div>
  )
}
