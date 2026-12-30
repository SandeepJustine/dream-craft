'use client'

import { useState, useEffect, useCallback } from 'react'
import { Card, CardContent } from '@/components/ui/card'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import {
  FileQuestion,
  GraduationCap,
  FileText,
  ClipboardList,
  RefreshCw,
  ChevronRight,
  Award,
  TrendingUp,
} from 'lucide-react'
import { getGradeLabel } from '@/lib/grading'

// ─── Grade Book tab — the student's official record for every course ─────────
// Mirrors the classic grade book layout: every quiz, FINAL EXAM and assignment
// with its calculated weight, best grade, range, percentage, letter grade and
// feedback, grouped under each course with a Course total row. Data is
// recomputed live by /api/gradebook on every tab open — it updates itself the
// moment the student finishes a quiz or final exam.

interface GradebookItem {
  id: string
  name: string
  type: 'quiz' | 'final_exam' | 'assignment'
  moduleTitle: string
  maxPoints: number
  bestScore: number | null
  attempts: number
  percentage: number | null
  letter: string | null
  weightPct: number
  graded: boolean
  feedback: string | null
}

interface ModuleGradeSummary {
  moduleId: string
  moduleTitle: string
  percentage: number | null
  letter: string | null
  items: GradebookItem[]
}

interface CourseGradebook {
  enrollmentId: string
  courseId: string
  title: string
  instructor: string
  status: string
  progress: number
  completedAt: string | null
  quizShare: number
  assignmentShare: number
  modules: ModuleGradeSummary[]
  gradedWeightPct: number
  runningTotal: { percentage: number; letter: string } | null
  finalGrade: {
    percentage: number
    letter: string
    completedAt: string | null
    certificateNumber: string | null
  } | null
}

const letterTone = (letter: string | null | undefined): string => {
  if (!letter) return 'bg-muted text-muted-foreground'
  if (letter.startsWith('A')) return 'bg-emerald-100 text-emerald-800'
  if (letter.startsWith('B')) return 'bg-amber-100 text-amber-800'
  if (letter.startsWith('C')) return 'bg-orange-100 text-orange-800'
  if (letter.startsWith('D')) return 'bg-yellow-100 text-yellow-800'
  return 'bg-red-100 text-red-800'
}

function ItemIcon({ type }: { type: GradebookItem['type'] }) {
  if (type === 'final_exam') {
    return (
      <span className="flex h-6 w-6 items-center justify-center rounded-md bg-primary/10 text-primary">
        <GraduationCap className="h-3.5 w-3.5" />
      </span>
    )
  }
  if (type === 'assignment') {
    return (
      <span className="flex h-6 w-6 items-center justify-center rounded-md bg-sky-100 text-sky-700">
        <FileText className="h-3.5 w-3.5" />
      </span>
    )
  }
  return (
    <span className="flex h-6 w-6 items-center justify-center rounded-md bg-accent/25 text-accent">
      <FileQuestion className="h-3.5 w-3.5" />
    </span>
  )
}

function GradeBookRow({ item }: { item: GradebookItem }) {
  return (
    <div className="flex items-center gap-3 border-t border-border/50 px-3 py-2.5 sm:px-4">
      <ItemIcon type={item.type} />
      <div className="min-w-0 flex-1">
        <div className="flex flex-wrap items-center gap-2">
          <span className="truncate text-sm font-medium text-foreground">{item.name}</span>
          {item.type === 'final_exam' && (
            <Badge className="bg-primary text-primary-foreground text-[10px] uppercase tracking-wide">Final Exam</Badge>
          )}
          {item.type === 'assignment' && (
            <Badge className="bg-sky-100 text-sky-800 text-[10px] uppercase tracking-wide">Assignment</Badge>
          )}
          {item.type === 'quiz' && (
            <Badge className="bg-accent/20 text-accent text-[10px] uppercase tracking-wide">Quiz</Badge>
          )}
        </div>
        <p className="mt-0.5 truncate text-xs text-muted-foreground">
          {item.feedback || (item.graded ? 'Graded' : 'Not attempted yet')}
        </p>
      </div>
      {/* Weight */}
      <div className="hidden w-16 text-right sm:block">
        <p className="text-sm text-foreground">{item.weightPct > 0 ? `${item.weightPct}%` : '—'}</p>
        <p className="text-[10px] uppercase text-muted-foreground">Weight</p>
      </div>
      {/* Grade */}
      <div className="w-20 text-right">
        <p className="text-sm font-medium text-foreground">
          {item.graded && item.bestScore !== null ? `${item.bestScore}/${item.maxPoints}` : '—'}
        </p>
        <p className="text-[10px] uppercase text-muted-foreground">Grade</p>
      </div>
      {/* Range */}
      <div className="hidden w-16 text-right md:block">
        <p className="text-sm text-muted-foreground">0–{item.maxPoints}</p>
        <p className="text-[10px] uppercase text-muted-foreground">Range</p>
      </div>
      {/* Percentage */}
      <div className="w-16 text-right">
        <p className="text-sm text-foreground">{item.percentage !== null ? `${item.percentage.toFixed(1)}%` : '—'}</p>
        <p className="text-[10px] uppercase text-muted-foreground">Percent</p>
      </div>
      {/* Letter */}
      <div className="w-14 text-right">
        {item.letter ? (
          <Badge className={`${letterTone(item.letter)} text-xs font-bold`}>{item.letter}</Badge>
        ) : (
          <span className="text-sm text-muted-foreground">—</span>
        )}
        <p className="mt-0.5 text-[10px] uppercase text-muted-foreground">Letter</p>
      </div>
    </div>
  )
}

export function GradeBookTab({ userId }: { userId: string }) {
  const [courses, setCourses] = useState<CourseGradebook[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState(false)
  const [expanded, setExpanded] = useState<Record<string, boolean>>({})

  const load = useCallback(async () => {
    setLoading(true)
    setError(false)
    try {
      const res = await fetch(`/api/gradebook?userId=${userId}`)
      if (!res.ok) throw new Error('failed')
      const data = await res.json()
      setCourses(data.courses || [])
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
      <div className="space-y-4">
        {[0, 1, 2].map((i) => (
          <Card key={i} className="border-border/50">
            <CardContent className="p-6">
              <div className="mb-4 h-5 w-1/3 animate-pulse rounded bg-muted" />
              <div className="space-y-2.5">
                {[0, 1, 2, 3].map((j) => (
                  <div key={j} className="h-9 animate-pulse rounded bg-muted/60" />
                ))}
              </div>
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
          <ClipboardList className="mx-auto mb-4 h-12 w-12 text-muted-foreground/40" />
          <h3 className="mb-2 text-lg font-bold text-foreground">Could not load your grade book</h3>
          <p className="mb-6 text-sm text-muted-foreground">Something went wrong. Please try again.</p>
          <Button onClick={load} variant="outline" className="gap-2">
            <RefreshCw className="h-4 w-4" /> Retry
          </Button>
        </CardContent>
      </Card>
    )
  }

  if (courses.length === 0) {
    return (
      <Card className="border-border/50">
        <CardContent className="p-10 text-center">
          <ClipboardList className="mx-auto mb-4 h-12 w-12 text-muted-foreground/40" />
          <h3 className="mb-2 text-lg font-bold text-foreground">Your Grade Book Awaits</h3>
          <p className="mx-auto mb-6 max-w-md text-sm text-muted-foreground">
            Enroll in a course and your grades will appear here automatically — every quiz,
            final exam and assignment, updated the moment you finish it.
          </p>
        </CardContent>
      </Card>
    )
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="flex items-center gap-2 text-sm text-muted-foreground">
          <TrendingUp className="h-4 w-4 text-accent" />
          Grades update automatically as you finish each quiz and final exam.
        </p>
        <Button variant="outline" size="sm" onClick={load} className="gap-2">
          <RefreshCw className="h-3.5 w-3.5" /> Refresh
        </Button>
      </div>

      {courses.map((course) => {
        const isExpanded = expanded[course.courseId] ?? true
        return (
          <Card key={course.enrollmentId} className="overflow-hidden border-border/50">
            {/* Course header */}
            <div className="flex flex-wrap items-center gap-3 border-b border-border/60 bg-muted/40 px-4 py-3.5 sm:px-5">
              <button
                className="flex h-7 w-7 shrink-0 items-center justify-center rounded-md border border-border bg-background text-muted-foreground transition hover:bg-accent/20"
                onClick={() => setExpanded((prev) => ({ ...prev, [course.courseId]: !isExpanded }))}
                aria-label={isExpanded ? 'Collapse course' : 'Expand course'}
                aria-expanded={isExpanded}
              >
                <ChevronRight className={`h-4 w-4 transition-transform ${isExpanded ? 'rotate-90' : ''}`} />
              </button>
              <div className="min-w-0 flex-1">
                <h3 className="truncate text-base font-bold text-foreground">{course.title}</h3>
                <p className="truncate text-xs text-muted-foreground">
                  {course.instructor} · {course.progress >= 100 || course.finalGrade ? 'Course completed' : `${Math.round(course.progress)}% complete`}
                </p>
              </div>
              {course.finalGrade ? (
                <Badge className={`${letterTone(course.finalGrade.letter)} text-sm font-bold`}>
                  Final Grade: {course.finalGrade.percentage.toFixed(1)}% · {course.finalGrade.letter}
                </Badge>
              ) : course.runningTotal ? (
                <Badge className="bg-accent/20 text-accent text-sm font-bold">
                  Running Total: {course.runningTotal.percentage.toFixed(1)}% · {course.runningTotal.letter}
                </Badge>
              ) : (
                <Badge variant="outline" className="text-muted-foreground">No grades yet</Badge>
              )}
            </div>

            {/* Final grade banner for completed courses */}
            {course.finalGrade && isExpanded && (
              <div className="flex flex-wrap items-center gap-3 border-b border-accent/40 bg-accent/10 px-4 py-3 sm:px-5">
                <Award className="h-5 w-5 shrink-0 text-accent" />
                <div className="min-w-0 flex-1">
                  <p className="text-sm font-bold text-foreground">
                    Course completed — final grade {course.finalGrade.percentage.toFixed(1)}% ({course.finalGrade.letter} ·{' '}
                    {getGradeLabel(course.finalGrade.letter)})
                  </p>
                  {course.finalGrade.certificateNumber && (
                    <p className="text-xs text-muted-foreground">Certificate № {course.finalGrade.certificateNumber}</p>
                  )}
                </div>
                <Badge className="bg-primary text-primary-foreground text-xs">Official final grade</Badge>
              </div>
            )}

            {isExpanded && (
              <>
                {/* Column legend for narrow screens */}
                <div className="flex flex-wrap gap-x-4 gap-y-1 border-b border-border/50 px-4 pt-2 text-[10px] uppercase tracking-wide text-muted-foreground sm:hidden">
                  <span>Weight</span><span>Grade</span><span>Percent</span><span>Letter</span>
                </div>
                {/* Module groups */}
                {course.modules.map((mod) => (
                  <div key={mod.moduleId}>
                    <div className="flex items-center justify-between border-b border-border/50 bg-accent/10 px-3 py-1.5 sm:px-4">
                      <p className="truncate text-xs font-bold uppercase tracking-wide text-primary">
                        {mod.moduleTitle}
                      </p>
                      {mod.percentage !== null && (
                        <p className="shrink-0 text-xs font-bold text-primary">
                          Module: {mod.percentage.toFixed(1)}% ({mod.letter})
                        </p>
                      )}
                    </div>
                    {mod.items.map((item) => (
                      <GradeBookRow key={`${item.type}-${item.id}`} item={item} />
                    ))}
                  </div>
                ))}
                {/* Course total */}
                <div className="flex items-center justify-between bg-primary px-4 py-3 text-primary-foreground">
                  <p className="text-sm font-bold uppercase tracking-wide">Course total</p>
                  <div className="flex items-center gap-4 text-right">
                    <p className="text-sm">
                      {course.finalGrade
                        ? `Weighted final: ${course.finalGrade.percentage.toFixed(1)}%`
                        : course.runningTotal
                          ? `Graded so far (${course.gradedWeightPct}% of course weight): ${course.runningTotal.percentage.toFixed(1)}%`
                          : 'Awaiting first grade'}
                    </p>
                    <Badge className={`${letterTone(course.finalGrade?.letter ?? course.runningTotal?.letter)} text-sm font-bold`}>
                      {course.finalGrade?.letter ?? course.runningTotal?.letter ?? '—'}
                    </Badge>
                  </div>
                </div>
              </>
            )}
          </Card>
        )
      })}
    </div>
  )
}
