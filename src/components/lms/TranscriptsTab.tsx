'use client'

import { useState, useEffect, useCallback } from 'react'
import { Card, CardContent } from '@/components/ui/card'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { ScrollText, Download, ExternalLink, Sparkles, RefreshCw } from 'lucide-react'

// ─── Transcripts tab — one official PDF transcript per completed course ──────
// Transcripts appear here AUTOMATICALLY the moment a course is completed.
// Each transcript is a beautiful branded A4 PDF (DreamCraft logo watermark,
// maroon/gold design) listing every module with its grades, generated live
// from verified course records by /api/transcripts/pdf.

interface TranscriptEntry {
  enrollmentId: string
  courseId: string
  courseTitle: string
  category: string
  level: string
  duration: string
  instructor: string
  completedAt: string | null
  finalGrade: number
  letterGrade: string
  certificateNumber: string | null
  certificateType: string | null
  modulesCount: number
}

const certLabel = (type: string | null): string => {
  if (type === 'degree') return 'Degree'
  if (type === 'diploma') return 'Diploma'
  if (type === 'life_coaching') return 'Life Coaching Certificate'
  return 'Certificate of Completion'
}

const letterTone = (letter: string): string => {
  if (letter.startsWith('A')) return 'bg-emerald-100 text-emerald-800'
  if (letter.startsWith('B')) return 'bg-amber-100 text-amber-800'
  if (letter.startsWith('C')) return 'bg-orange-100 text-orange-800'
  if (letter.startsWith('D')) return 'bg-yellow-100 text-yellow-800'
  return 'bg-red-100 text-red-800'
}

export function TranscriptsTab({ userId }: { userId: string }) {
  const [transcripts, setTranscripts] = useState<TranscriptEntry[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState(false)

  const load = useCallback(async () => {
    setLoading(true)
    setError(false)
    try {
      const res = await fetch(`/api/transcripts?userId=${userId}`)
      if (!res.ok) throw new Error('failed')
      const data = await res.json()
      setTranscripts(data.transcripts || [])
    } catch {
      setError(true)
    } finally {
      setLoading(false)
    }
  }, [userId])

  useEffect(() => {
    load()
  }, [load])

  if (loading) {
    return (
      <div className="grid gap-4 md:grid-cols-2">
        {[0, 1].map((i) => (
          <Card key={i} className="border-border/50">
            <CardContent className="p-6">
              <div className="mb-3 h-5 w-2/3 animate-pulse rounded bg-muted" />
              <div className="mb-2 h-4 w-1/2 animate-pulse rounded bg-muted/70" />
              <div className="mb-6 h-4 w-1/3 animate-pulse rounded bg-muted/70" />
              <div className="h-10 w-full animate-pulse rounded bg-muted/60" />
            </CardContent>
          </Card>
        ))}
      </div>
    )
  }

  if (error) {
    return (
      <Card className="border-border/50">
        <CardContent className="p-10 text-center">
          <ScrollText className="mx-auto mb-4 h-12 w-12 text-muted-foreground/40" />
          <h3 className="mb-2 text-lg font-bold text-foreground">Could not load your transcripts</h3>
          <p className="mb-6 text-sm text-muted-foreground">Something went wrong. Please try again.</p>
          <Button onClick={load} variant="outline" className="gap-2">
            <RefreshCw className="h-4 w-4" /> Retry
          </Button>
        </CardContent>
      </Card>
    )
  }

  if (transcripts.length === 0) {
    return (
      <Card className="border-border/50">
        <CardContent className="p-10 text-center">
          <ScrollText className="mx-auto mb-4 h-12 w-12 text-muted-foreground/40" />
          <h3 className="mb-2 text-lg font-bold text-foreground">No Transcripts Yet</h3>
          <p className="mx-auto mb-6 max-w-md text-sm text-muted-foreground">
            Your official transcript is generated automatically as soon as you finish a
            course — complete every lesson and pass each quiz, and it will appear here
            with your modules, grades and final grade.
          </p>
        </CardContent>
      </Card>
    )
  }

  return (
    <div className="space-y-6">
      <p className="flex items-center gap-2 text-sm text-muted-foreground">
        <Sparkles className="h-4 w-4 text-accent" />
        Every transcript below was generated automatically when you completed the course.
      </p>
      <div className="grid gap-4 md:grid-cols-2">
        {transcripts.map((t) => (
          <Card key={t.enrollmentId} className="overflow-hidden border-border/50 transition hover:border-accent/60">
            {/* Brand strip */}
            <div className="h-1.5 w-full bg-gradient-to-r from-primary via-accent to-primary" />
            <CardContent className="p-5 sm:p-6">
              <div className="mb-1 flex items-start justify-between gap-3">
                <h3 className="text-base font-bold leading-snug text-foreground">{t.courseTitle}</h3>
                <Badge className={`${letterTone(t.letterGrade)} shrink-0 text-sm font-bold`}>{t.letterGrade}</Badge>
              </div>
              <p className="mb-4 text-xs text-muted-foreground">
                {t.category} · {t.level} · {t.modulesCount} module{t.modulesCount === 1 ? '' : 's'} · {t.instructor}
              </p>

              <dl className="mb-5 grid grid-cols-2 gap-x-4 gap-y-2.5 text-sm">
                <div>
                  <dt className="text-[10px] uppercase tracking-wide text-muted-foreground">Final grade</dt>
                  <dd className="font-bold text-foreground">{(t.finalGrade ?? 0).toFixed(1)}%</dd>
                </div>
                <div>
                  <dt className="text-[10px] uppercase tracking-wide text-muted-foreground">Completed</dt>
                  <dd className="font-medium text-foreground">
                    {t.completedAt
                      ? new Date(t.completedAt).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' })
                      : '—'}
                  </dd>
                </div>
                <div className="col-span-2">
                  <dt className="text-[10px] uppercase tracking-wide text-muted-foreground">Award</dt>
                  <dd className="font-medium text-foreground">
                    {certLabel(t.certificateType)}
                    {t.certificateNumber ? ` · № ${t.certificateNumber}` : ''}
                  </dd>
                </div>
              </dl>

              <div className="flex flex-col gap-2 sm:flex-row">
                <Button
                  className="flex-1 gap-2 bg-primary hover:bg-primary/90"
                  onClick={() =>
                    window.open(`/api/transcripts/pdf?userId=${userId}&courseId=${t.courseId}`, '_blank')
                  }
                >
                  <ExternalLink className="h-4 w-4" /> View Transcript (PDF)
                </Button>
                <Button
                  variant="outline"
                  className="flex-1 gap-2 border-accent/60 text-primary hover:bg-accent/15"
                  onClick={() =>
                    window.open(`/api/transcripts/pdf?userId=${userId}&courseId=${t.courseId}&download=1`, '_blank')
                  }
                >
                  <Download className="h-4 w-4" /> Download
                </Button>
              </div>
            </CardContent>
          </Card>
        ))}
      </div>
    </div>
  )
}
