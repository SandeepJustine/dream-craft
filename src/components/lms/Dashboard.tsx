'use client'

import { useState, useEffect } from 'react'
import { useAppStore } from '@/lib/store'
import { Button } from '@/components/ui/button'
import { Card, CardContent } from '@/components/ui/card'
import { Progress } from '@/components/ui/progress'
import { Badge } from '@/components/ui/badge'
import { AnnouncementBoard } from '@/components/lms/AnnouncementBoard'
import { GradeBookTab } from './GradeBookTab'
import { TranscriptsTab } from './TranscriptsTab'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import {
  BookOpen,
  Clock,
  Trophy,
  TrendingUp,
  Play,
  ArrowRight,
  GraduationCap,
  LayoutDashboard,
  Award,
  CheckCircle,
  Video,
  FileQuestion,
  FileText,
  Calendar,
  Star,
  MessageSquare,
  Users,
  Heart,
  ClipboardList,
  ScrollText,
} from 'lucide-react'
import { CourseImage } from './CourseImage'
import { normalizeImageUrl } from '@/lib/cloud-embed'

interface QuizSummary {
  totalQuizzes: number
  passedQuizzes: number
  averageScore: number
}

interface AssignmentSummary {
  totalAssignments: number
  submittedAssignments: number
  averageScore: number
}

interface CertificateData {
  id: string
  certificateNumber: string
  finalGrade: number
  issuedAt: string
}

interface EnrollmentData {
  id: string
  courseId: string
  progress: number
  overallGrade: number
  status: string
  enrolledAt: string
  completedAt: string | null
  course: {
    id: string
    title: string
    description: string
    category: string
    level: string
    duration: string
    instructor: string
    image?: string | null
    featured?: boolean
    modulesCount: number
    lessonsCount: number
  }
  completedLessons: number
  totalLessons: number
  nextLesson: string | null
  quizSummary: QuizSummary
  assignmentSummary: AssignmentSummary
  certificate: CertificateData | null
}

interface LiveClassData {
  id: string
  courseId: string
  title: string
  description: string | null
  instructor: string
  scheduledAt: string
  duration: number
  meetingUrl: string | null
  status: string
}

export function Dashboard() {
  const { currentUser, navigate } = useAppStore()
  const [enrollments, setEnrollments] = useState<EnrollmentData[]>([])
  const [liveClasses, setLiveClasses] = useState<LiveClassData[]>([])
  const [loading, setLoading] = useState(true)
  const [activeTab, setActiveTab] = useState('learning')

  function calculateLetterGrade(score: number): string {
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

  useEffect(() => {
    if (!currentUser) {
      setLoading(false)
      return
    }

    const loadData = async () => {
      try {
        const [enrollRes, liveRes] = await Promise.all([
          fetch(`/api/enroll?userId=${currentUser.id}`),
          fetch('/api/live-classes?status=upcoming'),
        ])
        const enrollData = await enrollRes.json()
        const liveData = await liveRes.json()
        setEnrollments(enrollData)
        setLiveClasses(liveData.slice(0, 3))
      } catch (error) {
        console.error('Error loading dashboard data:', error)
      } finally {
        setLoading(false)
      }
    }

    loadData()
  }, [currentUser])

  const handleDemoLogin = async () => {
    try {
      const res = await fetch('/api/auth', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'login', email: 'student@dreamcraft.org', password: 'demo123' }),
      })
      const data = await res.json()
      if (data.user) {
        useAppStore.getState().setUser(data.user)
        const enrollRes = await fetch(`/api/enroll?userId=${data.user.id}`)
        const enrollData = await enrollRes.json()
        setEnrollments(enrollData)
        const liveRes = await fetch('/api/live-classes?status=upcoming')
        const liveData = await liveRes.json()
        setLiveClasses(liveData.slice(0, 3))
      }
    } catch (error) {
      console.error('Error logging in:', error)
    }
  }

  if (!currentUser) {
    return (
      <div className="min-h-[calc(100vh-200px)]">
        <div className="bg-gradient-to-r from-amber-50 to-emerald-50 py-10 sm:py-14">
          <div className="container mx-auto px-4 sm:px-6 lg:px-8">
            <h1 className="text-3xl sm:text-4xl font-bold text-foreground mb-3">
              My Learning
            </h1>
          </div>
        </div>
        <div className="container mx-auto px-4 sm:px-6 lg:px-8 py-16 text-center">
          <LayoutDashboard className="h-16 w-16 text-muted-foreground/30 mx-auto mb-6" />
          <h2 className="text-2xl font-bold text-foreground mb-3">Welcome to Your Dashboard</h2>
          <p className="text-muted-foreground mb-8 max-w-md mx-auto">
            Sign in to track your progress, access enrolled courses, and continue your learning journey.
          </p>
          <div className="flex flex-col sm:flex-row gap-3 justify-center">
            <Button
              className="bg-primary hover:bg-primary/90"
              onClick={handleDemoLogin}
            >
              <Play className="h-4 w-4 mr-2" />
              Try Demo Account
            </Button>
            <Button variant="outline" onClick={() => navigate('register')}>
              Sign Up Free
            </Button>
          </div>
        </div>
      </div>
    )
  }

  const completedCourses = enrollments.filter((e) => e.status === 'completed')
  const activeCourses = enrollments.filter((e) => e.status === 'active')
  const totalLessonsCompleted = enrollments.reduce((sum, e) => sum + e.completedLessons, 0)
  const totalCertificates = enrollments.filter((e) => e.certificate).length
  const avgGrade = completedCourses.length > 0
    ? Math.round(completedCourses.reduce((sum, e) => sum + e.overallGrade, 0) / completedCourses.length)
    : 0

  const formatDate = (dateStr: string) => {
    return new Date(dateStr).toLocaleDateString('en-US', {
      month: 'short',
      day: 'numeric',
      year: 'numeric',
    })
  }

  const formatLiveClassDate = (dateStr: string) => {
    const date = new Date(dateStr)
    const now = new Date()
    const diff = date.getTime() - now.getTime()
    const days = Math.floor(diff / (1000 * 60 * 60 * 24))
    if (days === 0) return 'Today'
    if (days === 1) return 'Tomorrow'
    if (days < 7) return `In ${days} days`
    return date.toLocaleDateString('en-US', { month: 'short', day: 'numeric' })
  }

  return (
    <div className="min-h-[calc(100vh-200px)]">
      {/* Header */}
      <div className="bg-gradient-to-r from-amber-50 via-amber-50/80 to-emerald-50 py-10 sm:py-14">
        <div className="container mx-auto px-4 sm:px-6 lg:px-8">
          <h1 className="text-3xl sm:text-4xl font-bold text-foreground mb-2">
            Welcome back, {currentUser.name?.split(' ')[0]}! 👋
          </h1>
          <p className="text-lg text-muted-foreground">
            Continue your journey of faith and learning.
          </p>
        </div>
      </div>

      <div className="container mx-auto px-4 sm:px-6 lg:px-8 py-8">
        {/* Stats Grid */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 mb-8">
          <Card className="border-border/50">
            <CardContent className="p-4 sm:p-6">
              <div className="flex items-center gap-3">
                <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-amber-100 text-amber-700">
                  <BookOpen className="h-5 w-5" />
                </div>
                <div>
                  <p className="text-2xl font-bold">{activeCourses.length}</p>
                  <p className="text-xs text-muted-foreground">Active Courses</p>
                </div>
              </div>
            </CardContent>
          </Card>
          <Card className="border-border/50">
            <CardContent className="p-4 sm:p-6">
              <div className="flex items-center gap-3">
                <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-emerald-100 text-emerald-700">
                  <Trophy className="h-5 w-5" />
                </div>
                <div>
                  <p className="text-2xl font-bold">{completedCourses.length}</p>
                  <p className="text-xs text-muted-foreground">Completed</p>
                </div>
              </div>
            </CardContent>
          </Card>
          <Card className="border-border/50">
            <CardContent className="p-4 sm:p-6">
              <div className="flex items-center gap-3">
                <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-amber-100 text-amber-700">
                  <TrendingUp className="h-5 w-5" />
                </div>
                <div>
                  <p className="text-2xl font-bold">{totalLessonsCompleted}</p>
                  <p className="text-xs text-muted-foreground">Lessons Done</p>
                </div>
              </div>
            </CardContent>
          </Card>
          <Card className="border-border/50">
            <CardContent className="p-4 sm:p-6">
              <div className="flex items-center gap-3">
                <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-emerald-100 text-emerald-700">
                  <Award className="h-5 w-5" />
                </div>
                <div>
                  <p className="text-2xl font-bold">{totalCertificates}</p>
                  <p className="text-xs text-muted-foreground">Certificates</p>
                </div>
              </div>
            </CardContent>
          </Card>
        </div>

        {/* Announcements — shown to all students. Admins/instructors see
            management controls (create/edit/delete) via the canManage prop. */}
        <AnnouncementBoard canManage={currentUser?.role === 'admin' || currentUser?.role === 'instructor'} />

        <Tabs value={activeTab} onValueChange={setActiveTab} className="w-full">
          <TabsList className="mb-6 h-auto max-w-full flex-wrap">
            <TabsTrigger value="learning">
              <BookOpen className="h-4 w-4 mr-1.5" />
              My Learning
            </TabsTrigger>
            <TabsTrigger value="gradebook">
              <ClipboardList className="h-4 w-4 mr-1.5" />
              Grade Book
            </TabsTrigger>
            <TabsTrigger value="completed">
              <Trophy className="h-4 w-4 mr-1.5" />
              Completed
            </TabsTrigger>
            <TabsTrigger value="certificates">
              <Award className="h-4 w-4 mr-1.5" />
              Certificates
            </TabsTrigger>
            <TabsTrigger value="transcripts">
              <ScrollText className="h-4 w-4 mr-1.5" />
              Transcripts
            </TabsTrigger>
          </TabsList>

          {/* Learning Tab */}
          <TabsContent value="learning" className="space-y-6">
            {activeCourses.length > 0 && (
              <div>
                <h2 className="text-xl font-bold text-foreground mb-4">Continue Learning</h2>
                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
                  {activeCourses.map((enrollment) => (
                    <Card key={enrollment.id} className="card-hover border-border/50 overflow-hidden group cursor-pointer" onClick={() => navigate('course-detail', { courseId: enrollment.courseId })}>
                      <div className="relative h-40 bg-gradient-to-br from-amber-50 to-emerald-50 flex items-center justify-center overflow-hidden">
                        {normalizeImageUrl(enrollment.course.image) ? (
                          <CourseImage
                            src={enrollment.course.image}
                            alt={enrollment.course.title}
                            className="w-full h-full"
                            imgClassName="w-full h-full object-cover"
                            hoverZoom
                          />
                        ) : (
                          <>
                            <div className="absolute inset-0 bg-[radial-gradient(circle_at_30%_50%,_var(--tw-gradient-stops))] from-amber-200/30 to-emerald-200/20" />
                            <BookOpen className="h-12 w-12 text-primary/30 group-hover:text-primary/50 transition-colors" />
                          </>
                        )}
                        {enrollment.course.featured && (
                          <Badge className="absolute top-3 left-3 bg-amber-600 text-white hover:bg-amber-700 text-xs gap-0.5">
                            <Star className="h-3 w-3 fill-current" />
                            Featured
                          </Badge>
                        )}
                        <Badge className="absolute top-3 right-3 bg-white/90 text-primary text-xs">
                          {enrollment.course.level}
                        </Badge>
                      </div>
                      <CardContent className="p-5">
                        <Badge className="bg-amber-100 text-amber-800 text-xs mb-2">
                          {enrollment.course.category}
                        </Badge>
                        <h3 className="font-semibold text-foreground mb-1 line-clamp-2">
                          {enrollment.course.title}
                        </h3>
                        <p className="text-xs text-muted-foreground mb-3">
                          {enrollment.course.instructor}
                        </p>

                        {/* Progress Bar */}
                        <div className="mb-3">
                          <div className="flex justify-between text-xs mb-1">
                            <span className="text-muted-foreground">Progress</span>
                            <span className="font-medium text-primary">{enrollment.progress}%</span>
                          </div>
                          <Progress value={enrollment.progress} className="h-1.5" />
                        </div>

                        {/* Stats Row */}
                        <div className="flex items-center gap-3 text-xs text-muted-foreground mb-4">
                          <span className="flex items-center gap-1">
                            <CheckCircle className="h-3 w-3" />
                            {enrollment.completedLessons}/{enrollment.totalLessons}
                          </span>
                          {enrollment.quizSummary.totalQuizzes > 0 && (
                            <span className="flex items-center gap-1">
                              <FileQuestion className="h-3 w-3" />
                              {enrollment.quizSummary.passedQuizzes}/{enrollment.quizSummary.totalQuizzes}
                            </span>
                          )}
                          {enrollment.assignmentSummary.totalAssignments > 0 && (
                            <span className="flex items-center gap-1">
                              <FileText className="h-3 w-3" />
                              {enrollment.assignmentSummary.submittedAssignments}/{enrollment.assignmentSummary.totalAssignments}
                            </span>
                          )}
                        </div>

                        {/* Score Badges */}
                        {(enrollment.quizSummary.averageScore > 0 || enrollment.assignmentSummary.averageScore > 0) && (
                          <div className="flex gap-2 mb-4">
                            {enrollment.quizSummary.averageScore > 0 && (
                              <Badge variant="outline" className="text-xs">
                                <Star className="h-3 w-3 mr-1 text-amber-500" />
                                Quiz: {Math.round(enrollment.quizSummary.averageScore)}%
                              </Badge>
                            )}
                            {enrollment.assignmentSummary.averageScore > 0 && (
                              <Badge variant="outline" className="text-xs">
                                <Star className="h-3 w-3 mr-1 text-emerald-500" />
                                Assign: {Math.round(enrollment.assignmentSummary.averageScore)}%
                              </Badge>
                            )}
                          </div>
                        )}

                        <Button
                          className="w-full bg-primary hover:bg-primary/90"
                          size="sm"
                          onClick={(e) => {
                            e.stopPropagation()
                            if (enrollment.nextLesson) {
                              navigate('lesson', { courseId: enrollment.courseId, lessonId: enrollment.nextLesson })
                            } else {
                              navigate('course-detail', { courseId: enrollment.courseId })
                            }
                          }}
                        >
                          <Play className="h-4 w-4 mr-2" />
                          Continue
                        </Button>
                      </CardContent>
                    </Card>
                  ))}
                </div>
              </div>
            )}

            {/* Upcoming Live Classes */}
            {liveClasses.length > 0 && (
              <div>
                <div className="flex items-center justify-between mb-4">
                  <h2 className="text-xl font-bold text-foreground">Upcoming Live Classes</h2>
                  <Button variant="ghost" size="sm" onClick={() => navigate('live-classes')} className="text-primary">
                    View All <ArrowRight className="h-4 w-4 ml-1" />
                  </Button>
                </div>
                <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                  {liveClasses.map((lc) => (
                    <Card key={lc.id} className="border-border/50">
                      <CardContent className="p-4">
                        <div className="flex items-center gap-2 mb-2">
                          <Badge className="bg-emerald-100 text-emerald-800 text-xs">
                            <Video className="h-3 w-3 mr-1" />
                            Live
                          </Badge>
                          <span className="text-xs text-muted-foreground">
                            {formatLiveClassDate(lc.scheduledAt)}
                          </span>
                        </div>
                        <h3 className="font-semibold text-sm text-foreground mb-1 line-clamp-2">{lc.title}</h3>
                        <p className="text-xs text-muted-foreground mb-3">{lc.instructor} · {lc.duration} min</p>
                        {lc.meetingUrl && (
                          <Button
                            size="sm"
                            variant="outline"
                            className="w-full text-xs"
                            onClick={() => window.open(lc.meetingUrl!, '_blank')}
                          >
                            Join Class
                          </Button>
                        )}
                      </CardContent>
                    </Card>
                  ))}
                </div>
              </div>
            )}

            {activeCourses.length === 0 && !loading && (
              <div className="text-center py-16">
                <GraduationCap className="h-16 w-16 text-muted-foreground/30 mx-auto mb-6" />
                <h2 className="text-2xl font-bold text-foreground mb-3">No Courses Yet</h2>
                <p className="text-muted-foreground mb-8 max-w-md mx-auto">
                  You haven&apos;t enrolled in any courses yet. Start exploring our catalog and find a course that interests you.
                </p>
                <Button className="bg-primary hover:bg-primary/90" onClick={() => navigate('courses')}>
                  <BookOpen className="h-4 w-4 mr-2" />
                  Browse Courses
                </Button>
              </div>
            )}
          </TabsContent>

          {/* Completed Tab */}
          <TabsContent value="completed" className="space-y-4">
            {completedCourses.length > 0 ? (
              completedCourses.map((enrollment) => (
                <Card key={enrollment.id} className="border-border/50">
                  <CardContent className="p-5">
                    <div className="flex flex-col sm:flex-row sm:items-center gap-4">
                      <div className="flex h-14 w-14 items-center justify-center rounded-xl bg-emerald-100 text-emerald-700 shrink-0">
                        <Trophy className="h-6 w-6" />
                      </div>
                      <div className="flex-1 min-w-0">
                        <div className="flex items-center gap-2 mb-1">
                          <h3 className="font-semibold text-foreground">{enrollment.course.title}</h3>
                          <Badge className="bg-emerald-100 text-emerald-800 text-xs">Completed</Badge>
                        </div>
                        <p className="text-xs text-muted-foreground mb-2">
                          {enrollment.course.category} · {enrollment.course.duration} · {enrollment.course.instructor}
                        </p>
                        <div className="flex flex-wrap gap-2">
                          <Badge variant="outline" className="text-xs">
                            <Star className="h-3 w-3 mr-1 text-amber-500" />
                            Grade: {Math.round(enrollment.overallGrade)}% ({calculateLetterGrade(enrollment.overallGrade)})
                          </Badge>
                          {enrollment.quizSummary.averageScore > 0 && (
                            <Badge variant="outline" className="text-xs">
                              Quiz Avg: {Math.round(enrollment.quizSummary.averageScore)}%
                            </Badge>
                          )}
                          {enrollment.assignmentSummary.averageScore > 0 && (
                            <Badge variant="outline" className="text-xs">
                              Assign Avg: {Math.round(enrollment.assignmentSummary.averageScore)}%
                            </Badge>
                          )}
                          {enrollment.completedAt && (
                            <Badge variant="outline" className="text-xs">
                              <Calendar className="h-3 w-3 mr-1" />
                              {formatDate(enrollment.completedAt)}
                            </Badge>
                          )}
                        </div>
                      </div>
                      <div className="flex gap-2 shrink-0">
                        {enrollment.certificate && (
                          <Button
                            size="sm"
                            variant="outline"
                            className="text-primary border-primary/20"
                            onClick={() => navigate('certificate', { certificateId: enrollment.certificate!.id })}
                          >
                            <Award className="h-4 w-4 mr-1" />
                            View Certificate
                          </Button>
                        )}
                        <Button
                          size="sm"
                          variant="ghost"
                          onClick={() => navigate('course-detail', { courseId: enrollment.courseId })}
                        >
                          Review Course
                        </Button>
                      </div>
                    </div>
                  </CardContent>
                </Card>
              ))
            ) : (
              <div className="text-center py-16">
                <Trophy className="h-16 w-16 text-muted-foreground/30 mx-auto mb-6" />
                <h2 className="text-2xl font-bold text-foreground mb-3">No Completed Courses</h2>
                <p className="text-muted-foreground mb-8 max-w-md mx-auto">
                  Keep learning! Complete your enrolled courses to earn certificates and track your achievements.
                </p>
                <Button className="bg-primary hover:bg-primary/90" onClick={() => navigate('courses')}>
                  <BookOpen className="h-4 w-4 mr-2" />
                  Browse Courses
                </Button>
              </div>
            )}
          </TabsContent>

          {/* Certificates Tab */}
          <TabsContent value="certificates" className="space-y-4">
            {enrollments.filter((e) => e.certificate).length > 0 ? (
              enrollments.filter((e) => e.certificate).map((enrollment) => (
                <Card key={enrollment.id} className="border-border/50 overflow-hidden">
                  <div className="flex flex-col sm:flex-row">
                    {/* Certificate Preview */}
                    <div className="sm:w-48 h-32 sm:h-auto bg-gradient-to-br from-amber-100 via-amber-50 to-emerald-50 flex items-center justify-center border-b sm:border-b-0 sm:border-r border-border/50">
                      <div className="text-center">
                        <Award className="h-10 w-10 text-amber-600 mx-auto mb-1" />
                        <p className="text-[10px] font-bold text-amber-700 uppercase tracking-wider">Completion</p>
                      </div>
                    </div>
                    <CardContent className="p-5 flex-1">
                      <div className="flex items-center gap-2 mb-1 flex-wrap">
                        <h3 className="font-semibold text-foreground">{enrollment.course.title}</h3>
                        {enrollment.overallGrade >= 90 ? (
                          <Badge className="bg-amber-100 text-amber-800 text-xs">Distinction</Badge>
                        ) : enrollment.overallGrade >= 80 ? (
                          <Badge className="bg-emerald-100 text-emerald-800 text-xs">Merit</Badge>
                        ) : (
                          <Badge className="bg-primary/10 text-primary text-xs">Pass</Badge>
                        )}
                        <Badge className="bg-primary/10 text-primary text-[10px]">
                          Certificate of Completion
                        </Badge>
                      </div>
                      <p className="text-xs text-muted-foreground mb-2">
                        {/* Issued date = the day the whole course was completed */}
                        Issued {enrollment.certificate && formatDate(enrollment.completedAt || enrollment.certificate.issuedAt)}
                      </p>
                      <div className="flex flex-wrap gap-2 mb-3">
                        <Badge variant="outline" className="text-xs font-mono">
                          {enrollment.certificate?.certificateNumber}
                        </Badge>
                        <Badge variant="outline" className="text-xs">
                          <Star className="h-3 w-3 mr-1 text-amber-500" />
                          Grade: {Math.round(enrollment.overallGrade)}% ({calculateLetterGrade(enrollment.overallGrade)})
                        </Badge>
                      </div>
                      <Button
                        size="sm"
                        className="bg-primary hover:bg-primary/90"
                        onClick={() => navigate('certificate', { certificateId: enrollment.certificate!.id })}
                      >
                        <Award className="h-4 w-4 mr-1" />
                        View Certificate
                      </Button>
                    </CardContent>
                  </div>
                </Card>
              ))
            ) : (
              <div className="text-center py-16">
                <Award className="h-16 w-16 text-muted-foreground/30 mx-auto mb-6" />
                <h2 className="text-2xl font-bold text-foreground mb-3">No Credentials Yet</h2>
                <p className="text-muted-foreground mb-8 max-w-md mx-auto">
                  Complete a course to earn your free Certificate of Completion. You can then order an official Certificate in Ministry, Diploma in Ministry, Degree in Ministry, or Certificate in Life Coaching.
                </p>
                <Button className="bg-primary hover:bg-primary/90" onClick={() => navigate('courses')}>
                  <BookOpen className="h-4 w-4 mr-2" />
                  Browse Courses
                </Button>
              </div>
            )}
          </TabsContent>

          {/* Grade Book Tab — every quiz, final exam and assignment grade,
              updated automatically; final grade once the course is completed */}
          <TabsContent value="gradebook">
            {currentUser && <GradeBookTab userId={currentUser.id} />}
          </TabsContent>

          {/* Transcripts Tab — one official branded PDF transcript per
              completed course, with the DreamCraft logo as the watermark */}
          <TabsContent value="transcripts">
            {currentUser && <TranscriptsTab userId={currentUser.id} />}
          </TabsContent>
        </Tabs>

        {/* Quick Actions */}
        <div className="mt-8 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
          <Card className="border-border/50 cursor-pointer card-hover" onClick={() => navigate('courses')}>
            <CardContent className="p-4 flex items-center gap-3">
              <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-amber-100 text-amber-700 shrink-0">
                <BookOpen className="h-5 w-5" />
              </div>
              <div>
                <p className="text-sm font-semibold text-foreground">Explore Courses</p>
                <p className="text-xs text-muted-foreground">Find your next course</p>
              </div>
              <ArrowRight className="h-4 w-4 text-muted-foreground ml-auto" />
            </CardContent>
          </Card>
          <Card className="border-border/50 cursor-pointer card-hover" onClick={() => navigate('live-classes')}>
            <CardContent className="p-4 flex items-center gap-3">
              <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-emerald-100 text-emerald-700 shrink-0">
                <Video className="h-5 w-5" />
              </div>
              <div>
                <p className="text-sm font-semibold text-foreground">Live Classes</p>
                <p className="text-xs text-muted-foreground">Join upcoming sessions</p>
              </div>
              <ArrowRight className="h-4 w-4 text-muted-foreground ml-auto" />
            </CardContent>
          </Card>
          <Card className="border-border/50 cursor-pointer card-hover" onClick={() => navigate('certificates')}>
            <CardContent className="p-4 flex items-center gap-3">
              <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-amber-100 text-amber-700 shrink-0">
                <Award className="h-5 w-5" />
              </div>
              <div>
                <p className="text-sm font-semibold text-foreground">My Certificates</p>
                <p className="text-xs text-muted-foreground">View your achievements</p>
              </div>
              <ArrowRight className="h-4 w-4 text-muted-foreground ml-auto" />
            </CardContent>
          </Card>
          <Card className="border-border/50 cursor-pointer card-hover" onClick={() => navigate('forum')}>
            <CardContent className="p-4 flex items-center gap-3">
              <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-sky-100 text-sky-700 shrink-0">
                <Users className="h-5 w-5" />
              </div>
              <div>
                <p className="text-sm font-semibold text-foreground">Course Forums</p>
                <p className="text-xs text-muted-foreground">Discuss with peers</p>
              </div>
              <ArrowRight className="h-4 w-4 text-muted-foreground ml-auto" />
            </CardContent>
          </Card>
          <Card className="border-border/50 cursor-pointer card-hover" onClick={() => navigate('chat')}>
            <CardContent className="p-4 flex items-center gap-3">
              <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-violet-100 text-violet-700 shrink-0">
                <MessageSquare className="h-5 w-5" />
              </div>
              <div>
                <p className="text-sm font-semibold text-foreground">Messages</p>
                <p className="text-xs text-muted-foreground">Chat with instructors</p>
              </div>
              <ArrowRight className="h-4 w-4 text-muted-foreground ml-auto" />
            </CardContent>
          </Card>
          <Card className="border-border/50 cursor-pointer card-hover" onClick={() => navigate('donate')}>
            <CardContent className="p-4 flex items-center gap-3">
              <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-rose-100 text-rose-700 shrink-0">
                <Heart className="h-5 w-5" />
              </div>
              <div>
                <p className="text-sm font-semibold text-foreground">Donate</p>
                <p className="text-xs text-muted-foreground">Support our mission</p>
              </div>
              <ArrowRight className="h-4 w-4 text-muted-foreground ml-auto" />
            </CardContent>
          </Card>
        </div>
      </div>
    </div>
  )
}
