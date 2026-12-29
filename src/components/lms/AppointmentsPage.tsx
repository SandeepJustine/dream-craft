'use client'

import { useState, useEffect, useCallback } from 'react'
import { useAppStore } from '@/lib/store'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card'
import { Badge } from '@/components/ui/badge'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Textarea } from '@/components/ui/textarea'
import { Skeleton } from '@/components/ui/skeleton'
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar'
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogFooter,
  DialogDescription,
} from '@/components/ui/dialog'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import {
  Calendar,
  Clock,
  Plus,
  ArrowLeft,
  Loader2,
  CheckCircle,
  XCircle,
  AlertTriangle,
  Video,
  MessageSquare,
} from 'lucide-react'

interface AppointmentData {
  id: string
  studentId: string
  instructorId: string
  courseId: string | null
  title: string
  description: string | null
  scheduledAt: string
  duration: number
  status: string
  meetingUrl: string | null
  notes: string | null
  createdAt: string
  student: { id: string; name: string; email: string; avatar: string | null; role: string }
  instructor: { id: string; name: string; email: string; avatar: string | null; role: string }
}

interface InstructorOption {
  id: string
  name: string
  email: string
  avatar: string | null
}

function getInitials(name: string) {
  return name
    .split(' ')
    .map((n) => n[0])
    .join('')
    .toUpperCase()
    .slice(0, 2)
}

function formatDateTime(dateStr: string) {
  return new Date(dateStr).toLocaleDateString('en-US', {
    weekday: 'short',
    month: 'short',
    day: 'numeric',
    year: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
    hour12: true,
  })
}

function getStatusBadge(status: string) {
  switch (status) {
    case 'pending':
      return <Badge className="bg-amber-100 text-amber-800 border-amber-200 text-xs">Pending</Badge>
    case 'confirmed':
      return <Badge className="bg-emerald-100 text-emerald-800 border-emerald-200 text-xs"><CheckCircle className="h-3 w-3 mr-1" />Confirmed</Badge>
    case 'completed':
      return <Badge className="bg-emerald-100 text-emerald-800 border-emerald-200 text-xs"><CheckCircle className="h-3 w-3 mr-1" />Completed</Badge>
    case 'cancelled':
      return <Badge className="bg-red-100 text-red-800 border-red-200 text-xs"><XCircle className="h-3 w-3 mr-1" />Cancelled</Badge>
    default:
      return <Badge className="text-xs">{status}</Badge>
  }
}

export function AppointmentsPage() {
  const { currentUser, navigate } = useAppStore()
  const [appointments, setAppointments] = useState<AppointmentData[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [createDialogOpen, setCreateDialogOpen] = useState(false)
  const [submitting, setSubmitting] = useState(false)
  const [instructors, setInstructors] = useState<InstructorOption[]>([])

  // Form state
  const [formInstructorId, setFormInstructorId] = useState('')
  const [formTitle, setFormTitle] = useState('')
  const [formDescription, setFormDescription] = useState('')
  const [formScheduledAt, setFormScheduledAt] = useState('')
  const [formDuration, setFormDuration] = useState('30')
  const [formMeetingUrl, setFormMeetingUrl] = useState('')
  const [formNotes, setFormNotes] = useState('')

  const fetchAppointments = useCallback(async () => {
    if (!currentUser) return
    try {
      setLoading(true)
      setError(null)
      const res = await fetch(`/api/appointments?action=list&userId=${currentUser.id}&role=student`)
      if (!res.ok) throw new Error('Failed to fetch appointments')
      const data = await res.json()
      setAppointments(data)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load appointments')
    } finally {
      setLoading(false)
    }
  }, [currentUser])

  const fetchInstructors = useCallback(async () => {
    try {
      const res = await fetch('/api/admin/users?role=instructor')
      if (res.ok) {
        const data = await res.json()
        setInstructors(data.users || [])
      }
    } catch (err) {
      console.error('Error fetching instructors:', err)
    }
  }, [])

  useEffect(() => {
    fetchAppointments()
    fetchInstructors()
  }, [fetchAppointments, fetchInstructors])

  const handleCreate = async () => {
    if (!currentUser || !formInstructorId || !formTitle || !formScheduledAt) return
    try {
      setSubmitting(true)
      const res = await fetch('/api/appointments', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'create',
          studentId: currentUser.id,
          instructorId: formInstructorId,
          title: formTitle.trim(),
          description: formDescription.trim() || null,
          scheduledAt: formScheduledAt,
          duration: parseInt(formDuration) || 30,
          meetingUrl: formMeetingUrl.trim() || null,
          notes: formNotes.trim() || null,
        }),
      })
      if (!res.ok) {
        const data = await res.json()
        throw new Error(data.error || 'Failed to create appointment')
      }
      setFormInstructorId('')
      setFormTitle('')
      setFormDescription('')
      setFormScheduledAt('')
      setFormDuration('30')
      setFormMeetingUrl('')
      setFormNotes('')
      setCreateDialogOpen(false)
      fetchAppointments()
    } catch (err) {
      console.error(err)
    } finally {
      setSubmitting(false)
    }
  }

  const handleCancel = async (appointmentId: string) => {
    try {
      const res = await fetch('/api/appointments', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'update-status', appointmentId, status: 'cancelled' }),
      })
      if (res.ok) fetchAppointments()
    } catch (err) {
      console.error(err)
    }
  }

  if (!currentUser) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-background">
        <div className="text-center">
          <Calendar className="h-16 w-16 text-muted-foreground/30 mx-auto mb-4" />
          <h2 className="text-xl font-bold text-foreground mb-2">Sign In Required</h2>
          <p className="text-muted-foreground mb-4">Please sign in to manage appointments.</p>
          <Button className="bg-primary hover:bg-primary/90" onClick={() => navigate('login')}>
            Sign In
          </Button>
        </div>
      </div>
    )
  }

  const pending = appointments.filter(a => a.status === 'pending')
  const upcoming = appointments.filter(a => a.status === 'confirmed')
  const past = appointments.filter(a => a.status === 'completed' || a.status === 'cancelled')

  return (
    <div className="min-h-screen bg-background">
      {/* Header */}
      <div className="sticky top-0 z-10 bg-white/95 dark:bg-card/95 backdrop-blur-md border-b border-border/50 shadow-sm">
        <div className="max-w-5xl mx-auto px-4 py-3 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <Button variant="ghost" size="icon" onClick={() => navigate('dashboard')} className="shrink-0">
              <ArrowLeft className="h-5 w-5" />
            </Button>
            <div>
              <h1 className="text-lg font-bold text-foreground flex items-center gap-2">
                <Calendar className="h-5 w-5 text-primary" />
                My Appointments
              </h1>
              <p className="text-xs text-muted-foreground">Schedule & manage meetings with instructors</p>
            </div>
          </div>
          <Button className="bg-primary hover:bg-primary/90" onClick={() => setCreateDialogOpen(true)}>
            <Plus className="h-4 w-4 mr-2" />
            Book
          </Button>
        </div>
      </div>

      <div className="max-w-5xl mx-auto p-4 sm:p-6 space-y-6">
        {/* Stats */}
        <div className="grid grid-cols-3 gap-4">
          <Card className="border-border/50">
            <CardContent className="p-4 text-center">
              <p className="text-2xl font-bold text-amber-600">{pending.length}</p>
              <p className="text-xs text-muted-foreground">Pending</p>
            </CardContent>
          </Card>
          <Card className="border-border/50">
            <CardContent className="p-4 text-center">
              <p className="text-2xl font-bold text-emerald-600">{upcoming.length}</p>
              <p className="text-xs text-muted-foreground">Confirmed</p>
            </CardContent>
          </Card>
          <Card className="border-border/50">
            <CardContent className="p-4 text-center">
              <p className="text-2xl font-bold text-muted-foreground">{past.length}</p>
              <p className="text-xs text-muted-foreground">Past</p>
            </CardContent>
          </Card>
        </div>

        {loading ? (
          <div className="space-y-4">
            {Array.from({ length: 3 }).map((_, i) => (
              <Skeleton key={i} className="h-32 w-full rounded-xl" />
            ))}
          </div>
        ) : error ? (
          <div className="text-center py-12">
            <AlertTriangle className="h-12 w-12 text-muted-foreground/30 mx-auto mb-4" />
            <p className="text-muted-foreground">{error}</p>
            <Button variant="outline" className="mt-4" onClick={fetchAppointments}>Try Again</Button>
          </div>
        ) : appointments.length === 0 ? (
          <Card className="border-border/50">
            <CardContent className="p-12 text-center">
              <div className="flex h-16 w-16 items-center justify-center rounded-full bg-amber-50 mx-auto mb-4">
                <Calendar className="h-8 w-8 text-amber-400" />
              </div>
              <h3 className="text-lg font-semibold mb-1">No Appointments Yet</h3>
              <p className="text-sm text-muted-foreground max-w-sm mx-auto mb-4">
                Book an appointment with an instructor to discuss your courses, get help, or schedule a consultation.
              </p>
              <Button className="bg-primary hover:bg-primary/90" onClick={() => setCreateDialogOpen(true)}>
                <Plus className="h-4 w-4 mr-2" />
                Book Appointment
              </Button>
            </CardContent>
          </Card>
        ) : (
          <>
            {/* Upcoming Appointments */}
            {upcoming.length > 0 && (
              <div>
                <h2 className="text-sm font-semibold text-muted-foreground uppercase tracking-wider mb-3 flex items-center gap-2">
                  <CheckCircle className="h-4 w-4 text-emerald-500" />
                  Confirmed Appointments
                </h2>
                <div className="space-y-3">
                  {upcoming.map((apt) => (
                    <AppointmentCard key={apt.id} appointment={apt} onCancel={handleCancel} />
                  ))}
                </div>
              </div>
            )}

            {/* Pending Appointments */}
            {pending.length > 0 && (
              <div>
                <h2 className="text-sm font-semibold text-muted-foreground uppercase tracking-wider mb-3 flex items-center gap-2">
                  <Clock className="h-4 w-4 text-amber-500" />
                  Pending Confirmation
                </h2>
                <div className="space-y-3">
                  {pending.map((apt) => (
                    <AppointmentCard key={apt.id} appointment={apt} onCancel={handleCancel} />
                  ))}
                </div>
              </div>
            )}

            {/* Past Appointments */}
            {past.length > 0 && (
              <div>
                <h2 className="text-sm font-semibold text-muted-foreground uppercase tracking-wider mb-3">
                  Past Appointments
                </h2>
                <div className="space-y-3">
                  {past.map((apt) => (
                    <AppointmentCard key={apt.id} appointment={apt} onCancel={handleCancel} />
                  ))}
                </div>
              </div>
            )}
          </>
        )}
      </div>

      {/* Create Appointment Dialog */}
      <Dialog open={createDialogOpen} onOpenChange={setCreateDialogOpen}>
        <DialogContent className="sm:max-w-lg">
          <DialogHeader>
            <DialogTitle>Book Appointment</DialogTitle>
            <DialogDescription>Schedule a meeting with an instructor.</DialogDescription>
          </DialogHeader>
          <div className="space-y-4 mt-4">
            <div>
              <Label>Instructor *</Label>
              <Select value={formInstructorId} onValueChange={setFormInstructorId}>
                <SelectTrigger className="mt-1.5">
                  <SelectValue placeholder="Select instructor" />
                </SelectTrigger>
                <SelectContent>
                  {instructors.map((inst) => (
                    <SelectItem key={inst.id} value={inst.id}>
                      {inst.name || inst.email}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div>
              <Label htmlFor="apt-title">Title *</Label>
              <Input
                id="apt-title"
                placeholder="e.g., Course Consultation"
                value={formTitle}
                onChange={(e) => setFormTitle(e.target.value)}
                className="mt-1.5"
              />
            </div>
            <div>
              <Label htmlFor="apt-datetime">Date & Time *</Label>
              <Input
                id="apt-datetime"
                type="datetime-local"
                value={formScheduledAt}
                onChange={(e) => setFormScheduledAt(e.target.value)}
                className="mt-1.5"
              />
            </div>
            <div>
              <Label htmlFor="apt-duration">Duration (minutes)</Label>
              <Select value={formDuration} onValueChange={setFormDuration}>
                <SelectTrigger className="mt-1.5">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="15">15 minutes</SelectItem>
                  <SelectItem value="30">30 minutes</SelectItem>
                  <SelectItem value="45">45 minutes</SelectItem>
                  <SelectItem value="60">1 hour</SelectItem>
                  <SelectItem value="90">1.5 hours</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <div>
              <Label htmlFor="apt-meeting-url">Meeting Link (optional)</Label>
              <Input
                id="apt-meeting-url"
                placeholder="https://zoom.us/j/..."
                value={formMeetingUrl}
                onChange={(e) => setFormMeetingUrl(e.target.value)}
                className="mt-1.5"
              />
            </div>
            <div>
              <Label htmlFor="apt-description">Description (optional)</Label>
              <Textarea
                id="apt-description"
                placeholder="What would you like to discuss?"
                value={formDescription}
                onChange={(e) => setFormDescription(e.target.value)}
                className="mt-1.5"
                rows={2}
              />
            </div>
            <div>
              <Label htmlFor="apt-notes">Notes (optional)</Label>
              <Textarea
                id="apt-notes"
                placeholder="Any additional notes..."
                value={formNotes}
                onChange={(e) => setFormNotes(e.target.value)}
                className="mt-1.5"
                rows={2}
              />
            </div>
          </div>
          <DialogFooter className="mt-6">
            <Button variant="outline" onClick={() => setCreateDialogOpen(false)}>Cancel</Button>
            <Button
              className="bg-primary hover:bg-primary/90"
              onClick={handleCreate}
              disabled={submitting || !formInstructorId || !formTitle || !formScheduledAt}
            >
              {submitting && <Loader2 className="h-4 w-4 mr-2 animate-spin" />}
              Book Appointment
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  )
}

function AppointmentCard({ appointment, onCancel }: { appointment: AppointmentData; onCancel: (id: string) => void }) {
  const [cancelling, setCancelling] = useState(false)

  const handleCancel = async () => {
    setCancelling(true)
    await onCancel(appointment.id)
    setCancelling(false)
  }

  return (
    <Card className="border-border/50 hover:shadow-md transition-shadow">
      <CardContent className="p-4 sm:p-5">
        <div className="flex flex-col sm:flex-row sm:items-center gap-4">
          <div className="flex items-center gap-3 flex-1 min-w-0">
            <Avatar className="h-10 w-10 shrink-0">
              <AvatarImage src={appointment.instructor.avatar || undefined} />
              <AvatarFallback className="bg-emerald-100 text-emerald-700 text-xs font-semibold">
                {getInitials(appointment.instructor.name)}
              </AvatarFallback>
            </Avatar>
            <div className="min-w-0">
              <div className="flex items-center gap-2 flex-wrap">
                <h3 className="text-sm font-semibold text-foreground truncate">{appointment.title}</h3>
                {getStatusBadge(appointment.status)}
              </div>
              <p className="text-xs text-muted-foreground mt-0.5">
                with {appointment.instructor.name || 'Instructor'}
              </p>
            </div>
          </div>
          <div className="flex items-center gap-4 sm:gap-6">
            <div className="flex items-center gap-4 text-sm text-muted-foreground">
              <div className="flex items-center gap-1.5">
                <Calendar className="h-3.5 w-3.5" />
                <span className="text-xs">{formatDateTime(appointment.scheduledAt)}</span>
              </div>
              <div className="flex items-center gap-1.5">
                <Clock className="h-3.5 w-3.5" />
                <span className="text-xs">{appointment.duration} min</span>
              </div>
              {appointment.meetingUrl && (
                <a
                  href={appointment.meetingUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="flex items-center gap-1 text-xs text-primary hover:underline"
                >
                  <Video className="h-3.5 w-3.5" />
                  Join
                </a>
              )}
            </div>
            {(appointment.status === 'pending' || appointment.status === 'confirmed') && (
              <Button
                variant="ghost"
                size="sm"
                className="text-xs text-muted-foreground hover:text-destructive shrink-0"
                onClick={handleCancel}
                disabled={cancelling}
              >
                {cancelling ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <XCircle className="h-3.5 w-3.5" />}
              </Button>
            )}
          </div>
        </div>
        {appointment.description && (
          <p className="text-xs text-muted-foreground mt-2 pl-[52px]">{appointment.description}</p>
        )}
      </CardContent>
    </Card>
  )
}
