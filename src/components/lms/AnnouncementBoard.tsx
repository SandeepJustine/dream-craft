'use client'

import { useState, useEffect, useCallback } from 'react'
import { useAppStore } from '@/lib/store'
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { Badge } from '@/components/ui/badge'
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogFooter,
  DialogDescription,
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
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { RichTextEditor } from '@/components/lms/RichTextEditor'
import { RichTextView } from '@/components/lms/RichTextView'
import { Switch } from '@/components/ui/switch'
import { Separator } from '@/components/ui/separator'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import { toast } from 'sonner'
import {
  Megaphone,
  Pin,
  Trash2,
  Pencil,
  Plus,
  Info,
  AlertTriangle,
  CheckCircle2,
  Calendar,
  Loader2,
} from 'lucide-react'

// ─── Types ───────────────────────────────────────────────────────────────────

interface AnnouncementAuthor {
  id: string
  name: string | null
  email: string
  role: string
  avatar: string | null
}

interface Announcement {
  id: string
  title: string
  body: string
  type: string // info | warning | success | event
  pinned: boolean
  authorId: string
  author: AnnouncementAuthor
  createdAt: string
  updatedAt: string
}

// ─── Helpers ─────────────────────────────────────────────────────────────────

/** Body length cap — rich text (with images as markdown links) needs more
 *  headroom than the old plain-text 2000-char textarea. */
const ANNOUNCEMENT_MAX_CHARS = 20000

function typeConfig(type: string) {
  switch (type) {
    case 'warning':
      return { icon: AlertTriangle, color: 'text-amber-600', bg: 'bg-amber-50 dark:bg-amber-950/30', border: 'border-amber-200 dark:border-amber-900', badge: 'bg-amber-100 text-amber-800 border-amber-200' }
    case 'success':
      return { icon: CheckCircle2, color: 'text-emerald-600', bg: 'bg-emerald-50 dark:bg-emerald-950/30', border: 'border-emerald-200 dark:border-emerald-900', badge: 'bg-emerald-100 text-emerald-800 border-emerald-200' }
    case 'event':
      return { icon: Calendar, color: 'text-sky-600', bg: 'bg-sky-50 dark:bg-sky-950/30', border: 'border-sky-200 dark:border-sky-900', badge: 'bg-sky-100 text-sky-800 border-sky-200' }
    default: // info
      return { icon: Info, color: 'text-primary', bg: 'bg-primary/5', border: 'border-primary/20', badge: 'bg-primary/10 text-primary border-primary/20' }
  }
}

function timeAgo(dateStr: string) {
  const date = new Date(dateStr)
  const now = new Date()
  const diffMs = now.getTime() - date.getTime()
  const diffMin = Math.floor(diffMs / 60000)
  const diffHr = Math.floor(diffMin / 60)
  const diffDay = Math.floor(diffHr / 24)
  if (diffMin < 1) return 'just now'
  if (diffMin < 60) return `${diffMin}m ago`
  if (diffHr < 24) return `${diffHr}h ago`
  if (diffDay < 7) return `${diffDay}d ago`
  return date.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' })
}

// ─── Component ───────────────────────────────────────────────────────────────

interface AnnouncementBoardProps {
  /**
   * When true, shows the create/edit/delete controls (admin + instructor).
   * When false (students), shows read-only announcements.
   */
  canManage?: boolean
}

export function AnnouncementBoard({ canManage = false }: AnnouncementBoardProps) {
  const { currentUser } = useAppStore()
  const [announcements, setAnnouncements] = useState<Announcement[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  // Create/edit dialog state
  const [dialogOpen, setDialogOpen] = useState(false)
  const [editingId, setEditingId] = useState<string | null>(null)
  const [formTitle, setFormTitle] = useState('')
  const [formBody, setFormBody] = useState('')
  const [formType, setFormType] = useState('info')
  const [formPinned, setFormPinned] = useState(false)
  const [saving, setSaving] = useState(false)

  // Delete confirmation state
  const [deleteTarget, setDeleteTarget] = useState<Announcement | null>(null)
  const [deleting, setDeleting] = useState(false)

  const fetchAnnouncements = useCallback(async () => {
    try {
      setLoading(true)
      setError(null)
      const res = await fetch('/api/announcements')
      if (!res.ok) throw new Error('Failed to load announcements')
      const data = await res.json()
      setAnnouncements(data)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load announcements')
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    fetchAnnouncements()
  }, [fetchAnnouncements])

  // ── Open the create dialog ──
  const openCreateDialog = () => {
    setEditingId(null)
    setFormTitle('')
    setFormBody('')
    setFormType('info')
    setFormPinned(false)
    setDialogOpen(true)
  }

  // ── Open the edit dialog (pre-filled) ──
  const openEditDialog = (a: Announcement) => {
    setEditingId(a.id)
    setFormTitle(a.title)
    setFormBody(a.body)
    setFormType(a.type)
    setFormPinned(a.pinned)
    setDialogOpen(true)
  }

  // ── Save (create or update) ──
  const handleSave = async () => {
    if (!currentUser) {
      toast.error('Please sign in again before saving this announcement')
      return
    }
    if (!formTitle.trim() || !formBody.trim()) {
      toast.error('Title and body are required')
      return
    }
    if (formBody.length > ANNOUNCEMENT_MAX_CHARS) {
      toast.error(`Announcement is too long — maximum ${ANNOUNCEMENT_MAX_CHARS.toLocaleString()} characters`)
      return
    }
    setSaving(true)
    try {
      const payload = {
        action: editingId ? 'update' : 'create',
        userId: currentUser.id,
        id: editingId || undefined,
        title: formTitle.trim(),
        body: formBody.trim(),
        type: formType,
        pinned: formPinned,
      }
      const res = await fetch('/api/announcements', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      })
      if (!res.ok) {
        const data = await res.json().catch(() => null)
        throw new Error(data?.error || `Failed to save announcement (HTTP ${res.status})`)
      }
      const data = await res.json()

      if (editingId) {
        setAnnouncements((prev) => prev.map((a) => (a.id === editingId ? data : a)))
        toast.success('Announcement updated')
      } else {
        setAnnouncements((prev) => [data, ...prev])
        toast.success('Announcement posted — students will see it on their dashboard')
      }
      setDialogOpen(false)
      setEditingId(null)
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Failed to save announcement')
    } finally {
      setSaving(false)
    }
  }

  // ── Delete ──
  const handleDelete = async () => {
    if (!deleteTarget || !currentUser) return
    setDeleting(true)
    try {
      const res = await fetch('/api/announcements', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'delete', id: deleteTarget.id, userId: currentUser.id }),
      })
      const data = await res.json()
      if (!res.ok) throw new Error(data.error || 'Failed to delete announcement')

      setAnnouncements((prev) => prev.filter((a) => a.id !== deleteTarget.id))
      toast.success('Announcement deleted')
      setDeleteTarget(null)
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Failed to delete announcement')
    } finally {
      setDeleting(false)
    }
  }

  return (
    <Card className="border-amber-200/50 bg-gradient-to-br from-amber-50/50 to-card dark:from-amber-950/20 dark:to-card">
      <CardHeader>
        <div className="flex items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-amber-100 text-amber-700 dark:bg-amber-900/40 dark:text-amber-400">
              <Megaphone className="h-5 w-5" />
            </div>
            <div>
              <CardTitle className="text-lg">Announcements</CardTitle>
              <CardDescription>
                {canManage
                  ? 'Post announcements that all students will see on their dashboard.'
                  : 'Latest news and updates from your instructors and admins.'}
              </CardDescription>
            </div>
          </div>
          {canManage && (
            <Button size="sm" onClick={openCreateDialog} className="gap-1.5 shrink-0">
              <Plus className="h-4 w-4" />
              <span className="hidden sm:inline">New Announcement</span>
              <span className="sm:hidden">New</span>
            </Button>
          )}
        </div>
      </CardHeader>
      <CardContent>
        {loading ? (
          <div className="flex items-center justify-center py-8">
            <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" />
          </div>
        ) : error ? (
          <div className="text-center py-8">
            <AlertTriangle className="h-10 w-10 text-muted-foreground/30 mx-auto mb-3" />
            <p className="text-sm text-muted-foreground mb-3">{error}</p>
            <Button variant="outline" size="sm" onClick={fetchAnnouncements}>Try Again</Button>
          </div>
        ) : announcements.length === 0 ? (
          <div className="text-center py-8">
            <Megaphone className="h-10 w-10 text-muted-foreground/30 mx-auto mb-3" />
            <p className="text-sm text-muted-foreground">
              {canManage ? 'No announcements yet. Click "New Announcement" to post one.' : 'No announcements at the moment. Check back soon!'}
            </p>
          </div>
        ) : (
          <div className="space-y-3 max-h-[400px] overflow-y-auto">
            {announcements.map((a) => {
              const config = typeConfig(a.type)
              const TypeIcon = config.icon
              return (
                <div
                  key={a.id}
                  className={`rounded-lg border ${config.border} ${config.bg} p-4`}
                >
                  <div className="flex items-start gap-3">
                    <div className={`hidden sm:block shrink-0 mt-0.5 ${config.color}`}>
                      <TypeIcon className="h-5 w-5" />
                    </div>
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center gap-2 flex-wrap mb-1">
                        {a.pinned && (
                          <Badge variant="outline" className="text-[9px] gap-1 bg-amber-100 text-amber-800 border-amber-200 dark:bg-amber-900/40 dark:text-amber-300 dark:border-amber-800">
                            <Pin className="h-2.5 w-2.5" /> Pinned
                          </Badge>
                        )}
                        <Badge variant="outline" className={`text-[9px] capitalize ${config.badge}`}>
                          {a.type}
                        </Badge>
                        <h3 className="font-semibold text-foreground text-sm sm:text-base">
                          {a.title}
                        </h3>
                      </div>
                      <RichTextView compact content={a.body} className="text-muted-foreground" />
                      <div className="flex items-center gap-2 mt-2 text-[11px] text-muted-foreground">
                        <span>Posted by {a.author.name || a.author.email}</span>
                        <span>·</span>
                        <span>{timeAgo(a.createdAt)}</span>
                        {a.updatedAt !== a.createdAt && (
                          <>
                            <span>·</span>
                            <span>(edited)</span>
                          </>
                        )}
                      </div>
                    </div>
                    {/* Manage controls (admin/instructor only) */}
                    {canManage && (
                      <div className="flex items-center gap-1 shrink-0">
                        <button
                          onClick={() => openEditDialog(a)}
                          className="p-1.5 rounded-md text-muted-foreground hover:text-primary hover:bg-primary/10 transition-colors"
                          title="Edit announcement"
                          aria-label="Edit"
                        >
                          <Pencil className="h-3.5 w-3.5" />
                        </button>
                        <button
                          onClick={() => setDeleteTarget(a)}
                          className="p-1.5 rounded-md text-muted-foreground hover:text-destructive hover:bg-destructive/10 transition-colors"
                          title="Delete announcement"
                          aria-label="Delete"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    )}
                  </div>
                </div>
              )
            })}
          </div>
        )}
      </CardContent>

      {/* Create/Edit Dialog */}
      <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
        <DialogContent className="sm:max-w-2xl max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <Megaphone className="h-5 w-5 text-amber-600" />
              {editingId ? 'Edit Announcement' : 'New Announcement'}
            </DialogTitle>
            <DialogDescription>
              {editingId
                ? 'Update the announcement. Students will see the changes immediately.'
                : 'Post an announcement that all students will see on their My Learning dashboard.'}
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-4 mt-4">
            <div className="space-y-2">
              <Label htmlFor="ann-title" className="text-sm font-medium">Title *</Label>
              <Input
                id="ann-title"
                value={formTitle}
                onChange={(e) => setFormTitle(e.target.value)}
                placeholder="e.g. New Course Available: Biblical Hermeneutics"
                maxLength={120}
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="ann-body" className="text-sm font-medium">Message *</Label>
              <RichTextEditor
                value={formBody}
                onChange={setFormBody}
                placeholder="Write your announcement… format it with the toolbar (bold, italic, headings, lists, links, images, code)."
                minHeight={160}
              />
              <p className="text-[11px] text-muted-foreground">
                Full formatting supported — bold, italic, headings, lists, links and images. <strong>Paste an HTML snippet and students see it rendered as a styled message</strong> (use the code block with language <em>HTML</em>, or paste it straight in). To show code <em>as</em> code, use a <em>Plain text</em> block. {formBody.length.toLocaleString()}/{ANNOUNCEMENT_MAX_CHARS.toLocaleString()} characters
              </p>
            </div>
            <div className="grid grid-cols-2 gap-4">
              <div className="space-y-2">
                <Label htmlFor="ann-type" className="text-sm font-medium">Type</Label>
                <Select value={formType} onValueChange={setFormType}>
                  <SelectTrigger id="ann-type">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="info">ℹ️ Info (general)</SelectItem>
                    <SelectItem value="success">✅ Success (good news)</SelectItem>
                    <SelectItem value="warning">⚠️ Warning (important)</SelectItem>
                    <SelectItem value="event">📅 Event (scheduled)</SelectItem>
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-2">
                <Label className="text-sm font-medium">Pin to top</Label>
                <div className="flex items-center gap-2 h-9">
                  <Switch
                    id="ann-pinned"
                    checked={formPinned}
                    onCheckedChange={setFormPinned}
                  />
                  <Label htmlFor="ann-pinned" className="text-xs text-muted-foreground cursor-pointer">
                    {formPinned ? 'Pinned (always at top)' : 'Not pinned'}
                  </Label>
                </div>
              </div>
            </div>
          </div>
          <Separator className="my-2" />
          <DialogFooter>
            <Button variant="outline" onClick={() => setDialogOpen(false)}>Cancel</Button>
            <Button onClick={handleSave} disabled={saving || !formTitle.trim() || !formBody.trim()}>
              {saving ? (
                <><Loader2 className="h-4 w-4 mr-2 animate-spin" />Saving...</>
              ) : (
                <>{editingId ? 'Save Changes' : 'Post Announcement'}</>
              )}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Delete Confirmation */}
      <AlertDialog open={!!deleteTarget} onOpenChange={(open) => !open && setDeleteTarget(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle className="flex items-center gap-2">
              <AlertTriangle className="h-5 w-5 text-destructive" />
              Delete Announcement
            </AlertDialogTitle>
            <AlertDialogDescription>
              Are you sure you want to delete <strong>"{deleteTarget?.title}"</strong>?
              This will remove it from all students' dashboards immediately. This action cannot be undone.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={deleting}>Cancel</AlertDialogCancel>
            <AlertDialogAction
              onClick={(e) => { e.preventDefault(); handleDelete() }}
              disabled={deleting}
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
            >
              {deleting ? (
                <><Loader2 className="h-4 w-4 mr-1.5 animate-spin" />Deleting...</>
              ) : (
                <><Trash2 className="h-4 w-4 mr-1.5" />Delete</>
              )}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </Card>
  )
}
