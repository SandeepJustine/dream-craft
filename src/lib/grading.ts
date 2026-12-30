import { db } from '@/lib/db'

// ─── DreamCraft Christian Institute — official grading system ────────────────
// International 13-tier scale with DreamCraft grade labels (consistent with
// the letter grade shown on certificates and final exams).

export function calculateLetterGrade(score: number): string {
  if (score >= 97) return 'A+'
  if (score >= 93) return 'A'
  if (score >= 90) return 'A-'
  if (score >= 87) return 'B+'
  if (score >= 83) return 'B'
  if (score >= 80) return 'B-'
  if (score >= 77) return 'C+'
  if (score >= 73) return 'C'
  if (score >= 70) return 'C-'
  if (score >= 67) return 'D+'
  if (score >= 63) return 'D'
  if (score >= 60) return 'D-'
  return 'F'
}

export function getGradeColor(grade: string): string {
  if (grade.startsWith('A')) return 'text-emerald-600'
  if (grade.startsWith('B')) return 'text-blue-600'
  if (grade.startsWith('C')) return 'text-amber-600'
  if (grade.startsWith('D')) return 'text-orange-600'
  return 'text-red-600'
}

export function getGradeBgColor(grade: string): string {
  if (grade.startsWith('A')) return 'bg-emerald-100 text-emerald-700'
  if (grade.startsWith('B')) return 'bg-blue-100 text-blue-700'
  if (grade.startsWith('C')) return 'bg-amber-100 text-amber-700'
  if (grade.startsWith('D')) return 'bg-orange-100 text-orange-700'
  return 'bg-red-100 text-red-700'
}

export function getGradeLabel(grade: string): string {
  if (grade.startsWith('A')) return 'Distinction'
  if (grade.startsWith('B')) return 'Merit'
  if (grade.startsWith('C')) return 'Pass'
  if (grade.startsWith('D')) return 'Conditional Pass'
  return 'Fail'
}

export const GRADE_SCALE = [
  { grade: 'A+', range: '97-100%', label: 'Distinction' },
  { grade: 'A', range: '93-96%', label: 'Distinction' },
  { grade: 'A-', range: '90-92%', label: 'Distinction' },
  { grade: 'B+', range: '87-89%', label: 'Merit' },
  { grade: 'B', range: '83-86%', label: 'Merit' },
  { grade: 'B-', range: '80-82%', label: 'Merit' },
  { grade: 'C+', range: '77-79%', label: 'Pass' },
  { grade: 'C', range: '73-76%', label: 'Pass' },
  { grade: 'C-', range: '70-72%', label: 'Pass' },
  { grade: 'D+', range: '67-69%', label: 'Conditional Pass' },
  { grade: 'D', range: '63-66%', label: 'Conditional Pass' },
  { grade: 'D-', range: '60-62%', label: 'Conditional Pass' },
  { grade: 'F', range: 'Below 60%', label: 'Fail' },
] as const

/**
 * Course grading weights (identical to the final-grade calculation used at
 * completion): when the course has assignments the split is 60% quizzes /
 * 40% assignments; otherwise quizzes count 100%. Every quiz and assignment
 * contributes proportionally to its maximum point value.
 */

// ─── Gradebook computation (shared by /api/gradebook + transcripts) ─────────

export interface GradebookItem {
  id: string
  name: string
  type: 'quiz' | 'final_exam' | 'assignment'
  moduleId: string
  moduleTitle: string
  moduleOrder: number
  order: number
  maxPoints: number
  bestScore: number | null // raw earned points of the best attempt
  attempts: number
  percentage: number | null
  letter: string | null
  weightPct: number // calculated weight within the course (e.g. 7.5)
  graded: boolean
  feedback: string | null
}

export interface ModuleGradeSummary {
  moduleId: string
  moduleTitle: string
  moduleOrder: number
  percentage: number | null
  letter: string | null
  gradedItems: number
  totalItems: number
  items: GradebookItem[]
}

export interface CourseGradebook {
  enrollmentId: string
  courseId: string
  title: string
  category: string
  instructor: string
  status: string
  progress: number
  completedAt: string | null
  quizShare: number // 60 or 100
  assignmentShare: number // 40 or 0
  modules: ModuleGradeSummary[]
  items: GradebookItem[]
  gradedWeightPct: number
  runningTotal: { percentage: number; letter: string } | null
  finalGrade: {
    percentage: number
    letter: string
    completedAt: string | null
    certificateNumber: string | null
  } | null
}

interface QuizLike {
  id: string
  title: string
  isFinalExam: boolean
  moduleId: string
  order: number
  module: { title: string; order: number }
  questions: { points: number }[]
}

interface AttemptLike {
  quizId: string
  score: number
  maxScore: number
  passed: boolean
  completedAt: Date | null
}

interface AssignmentLike {
  id: string
  title: string
  moduleId: string
  maxScore: number
  order: number
  module: { title: string; order: number }
}

interface SubmissionLike {
  assignmentId: string
  score: number | null
  feedback: string | null
  status: string
}

function round2(value: number): number {
  return Math.round(value * 100) / 100
}

/**
 * Build the full gradebook for one enrollment from pre-fetched relations.
 * Items are grouped per module and also returned flattened (module order).
 * Weights follow the 60/40 (or 100/0) course grading rule, distributed by
 * each item's maximum point value.
 */
export function buildCourseGradebook(input: {
  enrollment: {
    id: string
    status: string
    progress: number
    overallGrade: number
    letterGrade: string | null
    completedAt: Date | null
  }
  course: {
    id: string
    title: string
    category: string
    instructor: string
    certificateEnabled: boolean
  }
  quizzes: QuizLike[]
  attempts: AttemptLike[]
  assignments: AssignmentLike[]
  submissions: SubmissionLike[]
  certificate: { certificateNumber: string } | null
}): CourseGradebook {
  const { enrollment, course, quizzes, attempts, assignments, submissions, certificate } = input

  const totalQuizMax = quizzes.reduce((sum, q) => sum + q.questions.reduce((s, qq) => s + qq.points, 0), 0)
  const totalAssignMax = assignments.reduce((sum, a) => sum + (a.maxScore || 0), 0)
  const hasAssignments = assignments.length > 0 && totalAssignMax > 0
  const quizShare = hasAssignments ? 60 : 100
  const assignmentShare = hasAssignments ? 40 : 0

  // Best attempt per quiz = highest percentage among completed attempts.
  // The quiz submit API stores `score` as a PERCENTAGE (0–100) and `maxScore`
  // as the quiz's raw point total — so normalize every best score onto the
  // quiz's own point scale (score% × quizMax) to keep Grade / Range / module
  // aggregates consistent (legacy rows with maxScore=100 behave identically).
  const quizMaxById = new Map(quizzes.map((q) => [q.id, q.questions.reduce((s, qq) => s + qq.points, 0) as number]))
  const bestByQuiz = new Map<string, { score: number; maxScore: number }>()
  const attemptsByQuiz = new Map<string, number>()
  for (const a of attempts) {
    if (a.completedAt === null) continue
    attemptsByQuiz.set(a.quizId, (attemptsByQuiz.get(a.quizId) || 0) + 1)
    const pct = Math.max(0, Math.min(100, a.score))
    const quizMax = quizMaxById.get(a.quizId)
    const normScore = (pct / 100) * (quizMax ?? a.maxScore)
    const prev = bestByQuiz.get(a.quizId)
    if (!prev || pct > (prev.score / prev.maxScore) * 100) {
      bestByQuiz.set(a.quizId, { score: round2(normScore), maxScore: quizMax ?? a.maxScore })
    }
  }

  const submissionByAssignment = new Map(submissions.map((s) => [s.assignmentId, s]))

  const buildItem = (
    kind: 'quiz' | 'final_exam' | 'assignment',
    base: { id: string; name: string; moduleId: string; moduleTitle: string; moduleOrder: number; order: number; maxPoints: number },
    best: { score: number; maxScore: number } | null,
    attemptCount: number,
    feedback: string | null
  ): GradebookItem => {
    const graded = best !== null && best.maxScore > 0
    const percentage = graded ? round2((best!.score / best!.maxScore) * 100) : null
    const weightPct =
      kind === 'assignment'
        ? totalAssignMax > 0
          ? round2((base.maxPoints / totalAssignMax) * assignmentShare)
          : 0
        : totalQuizMax > 0
          ? round2((base.maxPoints / totalQuizMax) * quizShare)
          : 0
    return {
      ...base,
      type: kind,
      bestScore: best ? best.score : null,
      attempts: attemptCount,
      percentage,
      letter: graded ? calculateLetterGrade(percentage!) : null,
      weightPct,
      graded,
      feedback,
    }
  }

  const items: GradebookItem[] = []

  for (const quiz of quizzes) {
    const maxPoints = quiz.questions.reduce((s, qq) => s + qq.points, 0)
    const best = bestByQuiz.get(quiz.id)
    const attemptCount = attemptsByQuiz.get(quiz.id) || 0
    items.push(
      buildItem(
        quiz.isFinalExam ? 'final_exam' : 'quiz',
        {
          id: quiz.id,
          name: quiz.title,
          moduleId: quiz.moduleId,
          moduleTitle: quiz.module.title,
          moduleOrder: quiz.module.order,
          order: quiz.order,
          maxPoints,
        },
        best ?? null,
        attemptCount,
        best
          ? `Best of ${attemptCount} attempt${attemptCount > 1 ? 's' : ''}${best.maxScore > 0 && best.score / best.maxScore >= 0.7 ? ' · Passed' : ''}`
          : null
      )
    )
  }

  for (const assignment of assignments) {
    const submission = submissionByAssignment.get(assignment.id)
    const gradedScore = submission && submission.score !== null ? { score: submission.score, maxScore: assignment.maxScore || 100 } : null
    const feedback = submission
      ? submission.feedback?.trim()
        ? submission.feedback.trim()
        : submission.score !== null
          ? 'Graded'
          : 'Submitted — awaiting grade'
      : 'Not submitted'
    items.push(
      buildItem(
        'assignment',
        {
          id: assignment.id,
          name: assignment.title,
          moduleId: assignment.moduleId,
          moduleTitle: assignment.module.title,
          moduleOrder: assignment.module.order,
          order: assignment.order,
          maxPoints: assignment.maxScore || 100,
        },
        gradedScore,
        submission ? 1 : 0,
        feedback
      )
    )
  }

  items.sort((a, b) => {
    if (a.moduleOrder !== b.moduleOrder) return a.moduleOrder - b.moduleOrder
    if (a.type !== b.type && (a.type === 'assignment' || b.type === 'assignment')) {
      return a.type === 'assignment' ? 1 : -1
    }
    return a.order - b.order
  })

  // Group items per module (preserving sorted order)
  const moduleMap = new Map<string, ModuleGradeSummary>()
  for (const item of items) {
    let mod = moduleMap.get(item.moduleId)
    if (!mod) {
      mod = {
        moduleId: item.moduleId,
        moduleTitle: item.moduleTitle,
        moduleOrder: item.moduleOrder,
        percentage: null,
        letter: null,
        gradedItems: 0,
        totalItems: 0,
        items: [],
      }
      moduleMap.set(item.moduleId, mod)
    }
    mod.totalItems += 1
    mod.items.push(item)
    if (item.graded) mod.gradedItems += 1
  }

  // Module grade = points-weighted average of graded items inside the module
  for (const mod of moduleMap.values()) {
    let earned = 0
    let max = 0
    for (const item of mod.items) {
      if (item.graded && item.bestScore !== null) {
        earned += item.bestScore
        max += item.maxPoints
      }
    }
    if (max > 0) {
      mod.percentage = round2((earned / max) * 100)
      mod.letter = calculateLetterGrade(mod.percentage)
    }
  }

  // Running total (Moodle-style): weighted aggregate over graded items only
  let weightSum = 0
  let weightedSum = 0
  for (const item of items) {
    if (item.graded && item.percentage !== null) {
      weightSum += item.weightPct
      weightedSum += item.weightPct * item.percentage
    }
  }
  const runningTotal =
    weightSum > 0
      ? { percentage: round2(weightedSum / weightSum), letter: calculateLetterGrade(weightedSum / weightSum) }
      : null

  const isCompleted = enrollment.status === 'completed' || enrollment.completedAt !== null
  const finalPercentage = isCompleted
    ? round2(enrollment.overallGrade || runningTotal?.percentage || 0)
    : null
  const finalGrade = isCompleted
    ? {
        percentage: finalPercentage!,
        letter: enrollment.letterGrade || calculateLetterGrade(finalPercentage!),
        completedAt: enrollment.completedAt ? enrollment.completedAt.toISOString() : null,
        certificateNumber: certificate?.certificateNumber || null,
      }
    : null

  return {
    enrollmentId: enrollment.id,
    courseId: course.id,
    title: course.title,
    category: course.category,
    instructor: course.instructor,
    status: enrollment.status,
    progress: enrollment.progress,
    completedAt: enrollment.completedAt ? enrollment.completedAt.toISOString() : null,
    quizShare,
    assignmentShare,
    modules: Array.from(moduleMap.values()).sort((a, b) => a.moduleOrder - b.moduleOrder),
    items,
    gradedWeightPct: round2(weightSum),
    runningTotal,
    finalGrade,
  }
}

/**
 * Fetch an enrollment with everything the gradebook needs and build it.
 * Returns null when the enrollment does not exist.
 */
export async function loadCourseGradebook(enrollmentId: string): Promise<CourseGradebook | null> {
  const enrollment = await db.enrollment.findUnique({
    where: { id: enrollmentId },
    include: {
      course: {
        select: {
          id: true,
          title: true,
          category: true,
          instructor: true,
          certificateEnabled: true,
          modules: {
            orderBy: { order: 'asc' },
            select: {
              id: true,
              title: true,
              order: true,
              quizzes: {
                orderBy: { order: 'asc' },
                select: {
                  id: true,
                  title: true,
                  isFinalExam: true,
                  moduleId: true,
                  order: true,
                  questions: { select: { points: true } },
                },
              },
              assignments: {
                orderBy: { order: 'asc' },
                select: { id: true, title: true, moduleId: true, maxScore: true, order: true },
              },
            },
          },
        },
      },
      quizAttempts: {
        select: { quizId: true, score: true, maxScore: true, passed: true, completedAt: true },
      },
      submissions: {
        select: { assignmentId: true, score: true, feedback: true, status: true },
      },
      certificate: { select: { certificateNumber: true } },
    },
  })
  if (!enrollment) return null

  const quizzes = enrollment.course.modules.flatMap((m) =>
    m.quizzes.map((q) => ({ ...q, module: { title: m.title, order: m.order } }))
  )
  const assignments = enrollment.course.modules.flatMap((m) =>
    m.assignments.map((a) => ({ ...a, module: { title: m.title, order: m.order } }))
  )

  return buildCourseGradebook({
    enrollment: {
      id: enrollment.id,
      status: enrollment.status,
      progress: enrollment.progress,
      overallGrade: enrollment.overallGrade,
      letterGrade: enrollment.letterGrade,
      completedAt: enrollment.completedAt,
    },
    course: {
      id: enrollment.course.id,
      title: enrollment.course.title,
      category: enrollment.course.category,
      instructor: enrollment.course.instructor,
      certificateEnabled: enrollment.course.certificateEnabled,
    },
    quizzes,
    attempts: enrollment.quizAttempts,
    assignments,
    submissions: enrollment.submissions,
    certificate: enrollment.certificate,
  })
}
