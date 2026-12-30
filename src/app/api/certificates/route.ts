import { NextRequest, NextResponse } from 'next/server'
import { db } from '@/lib/db'
import { notifyCompletion } from '@/lib/notifications'
import { sendCourseCompletionEmail } from '@/lib/email'

/**
 * Calculate letter grade using the international grading system
 */
function calculateLetterGrade(percentage: number): string {
  if (percentage >= 97) return 'A+'
  if (percentage >= 93) return 'A'
  if (percentage >= 90) return 'A-'
  if (percentage >= 87) return 'B+'
  if (percentage >= 83) return 'B'
  if (percentage >= 80) return 'B-'
  if (percentage >= 77) return 'C+'
  if (percentage >= 73) return 'C'
  if (percentage >= 70) return 'C-'
  if (percentage >= 67) return 'D+'
  if (percentage >= 63) return 'D'
  if (percentage >= 60) return 'D-'
  return 'F'
}

export async function GET(request: NextRequest) {
  try {
    const searchParams = request.nextUrl.searchParams
    const userId = searchParams.get('userId')
    const certificateId = searchParams.get('certificateId')

    if (certificateId) {
      // Get a specific certificate with full transcript data
      const certificate = await db.certificate.findUnique({
        where: { id: certificateId },
        include: {
          user: {
            select: { id: true, name: true, email: true },
          },
          officialOrder: true,
          enrollment: {
            select: {
              id: true,
              // Course-completion date — the "Issued" date on the certificate
              // must be the day the student completed the ENTIRE course.
              completedAt: true,
              course: {
                select: {
                  id: true,
                  title: true,
                  category: true,
                  level: true,
                  duration: true,
                  instructor: true,
                  description: true,
                  certPath: true,
                  diplomaPath: true,
                  degreePath: true,
                  lifeCoachingPath: true,
                  modules: {
                    select: {
                      id: true,
                      title: true,
                      description: true,
                      order: true,
                      lessons: {
                        select: {
                          id: true,
                          title: true,
                          type: true,
                          duration: true,
                          order: true,
                        },
                        orderBy: { order: 'asc' },
                      },
                      quizzes: {
                        select: {
                          id: true,
                          title: true,
                          type: true,
                          isFinalExam: true,
                          passingScore: true,
                          maxAttempts: true,
                        },
                      },
                      assignments: {
                        select: {
                          id: true,
                          title: true,
                          type: true,
                          maxScore: true,
                        },
                      },
                    },
                    orderBy: { order: 'asc' },
                  },
                },
              },
              lessonProgress: {
                select: {
                  id: true,
                  lessonId: true,
                  completed: true,
                  completedAt: true,
                  timeSpent: true,
                },
              },
              quizAttempts: {
                select: {
                  id: true,
                  quizId: true,
                  score: true,
                  maxScore: true,
                  passed: true,
                  letterGrade: true,
                  completedAt: true,
                  timeSpent: true,
                  quiz: {
                    select: {
                      id: true,
                      title: true,
                      type: true,
                      isFinalExam: true,
                      moduleId: true,
                    },
                  },
                },
                orderBy: { completedAt: 'desc' },
              },
              submissions: {
                select: {
                  id: true,
                  assignmentId: true,
                  score: true,
                  feedback: true,
                  status: true,
                  submittedAt: true,
                  gradedAt: true,
                  assignment: {
                    select: {
                      id: true,
                      title: true,
                      type: true,
                      maxScore: true,
                      moduleId: true,
                    },
                  },
                },
                orderBy: { submittedAt: 'desc' },
              },
            },
          },
        },
      })

      if (!certificate) {
        return NextResponse.json({ error: 'Certificate not found' }, { status: 404 })
      }

      // Flatten the course info from enrollment
      const { enrollment, ...certData } = certificate
      const course = enrollment?.course || null

      // Build transcript data: group quiz attempts and submissions by module
      const transcriptModules = course?.modules.map((mod) => {
        // Find quiz attempts for this module
        const moduleQuizAttempts = (enrollment?.quizAttempts || []).filter(
          (a) => a.quiz.moduleId === mod.id
        )
        // Keep only the best attempt per quiz
        const bestQuizAttempts = Object.values(
          moduleQuizAttempts.reduce<Record<string, typeof moduleQuizAttempts[0]>>((acc, attempt) => {
            if (!acc[attempt.quizId] || attempt.score > acc[attempt.quizId].score) {
              acc[attempt.quizId] = attempt
            }
            return acc
          }, {})
        )

        // Find assignment submissions for this module
        const moduleSubmissions = (enrollment?.submissions || []).filter(
          (s) => s.assignment.moduleId === mod.id
        )

        // Module progress
        const moduleLessonIds = mod.lessons.map((l) => l.id)
        const completedLessons = (enrollment?.lessonProgress || []).filter(
          (lp) => moduleLessonIds.includes(lp.lessonId) && lp.completed
        ).length
        const totalLessons = mod.lessons.length

        return {
          id: mod.id,
          title: mod.title,
          description: mod.description,
          order: mod.order,
          totalLessons,
          completedLessons,
          quizzes: bestQuizAttempts.map((a) => ({
            id: a.id,
            quizId: a.quizId,
            title: a.quiz.title,
            type: a.quiz.type,
            isFinalExam: a.quiz.isFinalExam,
            score: a.score,
            maxScore: a.maxScore,
            passed: a.passed,
            letterGrade: a.letterGrade,
            completedAt: a.completedAt,
          })),
          assignments: moduleSubmissions.map((s) => ({
            id: s.id,
            assignmentId: s.assignmentId,
            title: s.assignment.title,
            type: s.assignment.type,
            maxScore: s.assignment.maxScore,
            score: s.score,
            status: s.status,
            feedback: s.feedback,
            gradedAt: s.gradedAt,
          })),
        }
      }) || []

      // Find the final exam attempt
      const finalExamAttempts = (enrollment?.quizAttempts || []).filter(
        (a) => a.quiz.isFinalExam
      )
      const bestFinalExam = finalExamAttempts.length > 0
        ? finalExamAttempts.reduce((best, a) => (a.score > best.score ? a : best), finalExamAttempts[0])
        : null

      return NextResponse.json({
        ...certData,
        // Expose the course-completion date so the UI (and PDF) can show it
        // as the Issued date — even for certificates whose stored issuedAt
        // was written at claim/generation time by older code paths.
        completedAt: enrollment?.completedAt || null,
        course,
        transcript: {
          modules: transcriptModules,
          finalExam: bestFinalExam ? {
            id: bestFinalExam.id,
            title: bestFinalExam.quiz.title,
            score: bestFinalExam.score,
            maxScore: bestFinalExam.maxScore,
            passed: bestFinalExam.passed,
            letterGrade: bestFinalExam.letterGrade,
            completedAt: bestFinalExam.completedAt,
          } : null,
          totalLessons: course?.modules.reduce((sum, m) => sum + m.lessons.length, 0) || 0,
          completedLessons: enrollment?.lessonProgress?.filter((lp) => lp.completed).length || 0,
          totalQuizAttempts: enrollment?.quizAttempts?.length || 0,
          totalSubmissions: enrollment?.submissions?.length || 0,
        },
      })
    }

    if (userId) {
      // Get all certificates for a user
      const certificates = await db.certificate.findMany({
        where: { userId },
        include: {
          officialOrder: true,
          enrollment: {
            select: {
              // completedAt = the day the student finished the whole course
              completedAt: true,
              course: {
                select: {
                  id: true,
                  title: true,
                  category: true,
                  level: true,
                  duration: true,
                  instructor: true,
                  image: true,
                  certPath: true,
                  diplomaPath: true,
                  degreePath: true,
                  lifeCoachingPath: true,
                },
              },
            },
          },
        },
        orderBy: { issuedAt: 'desc' },
      })

      // Flatten course info from enrollment
      const formatted = certificates.map((cert) => {
        const { enrollment, ...certData } = cert
        return {
          ...certData,
          completedAt: enrollment?.completedAt || null,
          course: enrollment?.course || null,
        }
      })

      return NextResponse.json(formatted)
    }

    return NextResponse.json(
      { error: 'userId or certificateId query parameter is required' },
      { status: 400 }
    )
  } catch (error) {
    console.error('Error fetching certificates:', error)
    return NextResponse.json({ error: 'Failed to fetch certificates' }, { status: 500 })
  }
}

export async function POST(request: NextRequest) {
  try {
    const body = await request.json()
    const { userId, courseId, enrollmentId } = body

    if (!userId || !courseId || !enrollmentId) {
      return NextResponse.json(
        { error: 'userId, courseId, and enrollmentId are required' },
        { status: 400 }
      )
    }

    // Check if certificate already exists for this enrollment
    const existingCert = await db.certificate.findUnique({
      where: { enrollmentId },
    })

    if (existingCert) {
      return NextResponse.json(
        { error: 'Certificate already exists for this enrollment', certificate: existingCert },
        { status: 409 }
      )
    }

    // Verify enrollment exists
    const enrollment = await db.enrollment.findUnique({
      where: { id: enrollmentId },
      include: {
        course: {
          include: {
            modules: {
              include: {
                lessons: true,
                quizzes: true,
              },
            },
          },
        },
        lessonProgress: true,
        quizAttempts: true,
      },
    })

    // Determine certificate type based on course path
    // Priority: degree > diploma > life_coaching > certificate
    const certType = enrollment?.course?.degreePath
      ? 'degree'
      : enrollment?.course?.diplomaPath
        ? 'diploma'
        : enrollment?.course?.lifeCoachingPath
          ? 'life_coaching'
          : 'certificate'

    if (!enrollment) {
      return NextResponse.json({ error: 'Enrollment not found' }, { status: 404 })
    }

    // Calculate final grade
    const quizScores = enrollment.quizAttempts
      .filter((a) => a.completedAt)
      .map((a) => a.score)
    const avgQuizScore = quizScores.length > 0
      ? quizScores.reduce((sum, s) => sum + s, 0) / quizScores.length
      : 0

    // Get assignment submissions with scores
    const submissions = await db.assignmentSubmission.findMany({
      where: { enrollmentId, score: { not: null } },
    })
    const assignmentScores = submissions
      .map((s) => s.score)
      .filter((s): s is number => s !== null)
    const avgAssignmentScore = assignmentScores.length > 0
      ? assignmentScores.reduce((sum, s) => sum + s, 0) / assignmentScores.length
      : 0

    // Weighted: 60% quizzes, 40% assignments (or 100% quizzes if no assignments)
    let finalGrade: number
    if (assignmentScores.length > 0) {
      finalGrade = Math.round((avgQuizScore * 0.6 + avgAssignmentScore * 0.4) * 100) / 100
    } else {
      finalGrade = Math.round(avgQuizScore * 100) / 100
    }

    // Calculate letter grade
    const letterGrade = calculateLetterGrade(finalGrade)

    // Generate unique certificate number
    const year = new Date().getFullYear()
    const random = Math.random().toString(36).substring(2, 8).toUpperCase()
    const certificateNumber = `DCI-${year}-${random}`

    // Create certificate
    // The Issued date shown on the certificate MUST be the date the student
    // COMPLETED the entire course (enrollment.completedAt — set when they
    // finished the last requirement), NOT the moment this certificate record
    // happens to be created (a student can claim/generate it days later).
    const completionDate = enrollment.completedAt ?? new Date()
    const certificate = await db.certificate.create({
      data: {
        userId,
        courseId,
        enrollmentId,
        certificateNumber,
        type: certType,
        finalGrade,
        letterGrade,
        issuedAt: completionDate,
      },
      include: {
        user: {
          select: { id: true, name: true, email: true },
        },
        enrollment: {
          select: {
            course: {
              select: { id: true, title: true, category: true, level: true, duration: true, instructor: true, certPath: true, diplomaPath: true, degreePath: true, lifeCoachingPath: true },
            },
          },
        },
      },
    })

    // Flatten course info
    const { enrollment: certEnrollment, ...certData } = certificate

    // Update enrollment
    // Preserve the ORIGINAL course-completion date — never overwrite it with
    // the certificate-generation moment.
    await db.enrollment.update({
      where: { id: enrollmentId },
      data: {
        status: 'completed',
        completedAt: enrollment.completedAt ?? new Date(),
        progress: 100,
        overallGrade: finalGrade,
        letterGrade,
      },
    })

    // Send completion notification (dashboard) + automated congratulatory email
    try {
      const student = await db.user.findUnique({ where: { id: userId } })
      const courseForNotif = await db.course.findUnique({ where: { id: courseId } })
      if (student && courseForNotif) {
        await notifyCompletion(
          userId,
          courseId,
          courseForNotif.title,
          student.name || 'Student',
          student.email,
          letterGrade
        )
      }
    } catch (notifError) {
      console.error('Failed to send completion notification:', notifError)
    }

    // Fire-and-forget automated completion email — congratulations + pointer
    // to download the certificate / diploma / degree from the student
    // dashboard. Never let email failure break the certificate flow.
    try {
      const studentForEmail = await db.user.findUnique({
        where: { id: userId },
        select: { email: true, name: true },
      })
      const courseForEmail = await db.course.findUnique({
        where: { id: courseId },
        select: { title: true },
      })
      if (studentForEmail?.email && courseForEmail) {
        sendCourseCompletionEmail(
          studentForEmail.email,
          studentForEmail.name || 'Student',
          courseForEmail.title,
          letterGrade ? `${letterGrade} (${finalGrade}%)` : `${finalGrade}%`,
          certificateNumber,
          userId,
          certType
        ).catch((emailError) => {
          console.error('Failed to send completion email:', emailError)
        })
      }
    } catch (emailLookupError) {
      console.error('Failed to prepare completion email:', emailLookupError)
    }

    return NextResponse.json({
      ...certData,
      course: certEnrollment?.course || null,
    }, { status: 201 })
  } catch (error) {
    console.error('Error generating certificate:', error)
    return NextResponse.json({ error: 'Failed to generate certificate' }, { status: 500 })
  }
}
