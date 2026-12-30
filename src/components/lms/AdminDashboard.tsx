'use client'

import { useState, useEffect, useCallback, useRef, Fragment } from 'react'
import { useAppStore, type Page } from '@/lib/store'
import { Tabs, TabsList, TabsTrigger, TabsContent } from '@/components/ui/tabs'
import { ScrollArea } from '@/components/ui/scroll-area'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card'
import { Badge } from '@/components/ui/badge'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Textarea } from '@/components/ui/textarea'
import { Skeleton } from '@/components/ui/skeleton'
import { Separator } from '@/components/ui/separator'
import { Switch } from '@/components/ui/switch'
import { Progress } from '@/components/ui/progress'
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
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table'
import {
  Sheet,
  SheetContent,
  SheetHeader as SheetHeaderUI,
  SheetTitle,
  SheetTrigger,
} from '@/components/ui/sheet'
import { toast } from 'sonner'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'
import { AdminLiveChat } from '@/components/lms/AdminLiveChat'
import { UserAvatar } from '@/components/lms/UserAvatar'
import { applyThemeStyleTag } from '@/components/lms/ThemeApplier'
import { AnnouncementBoard } from '@/components/lms/AnnouncementBoard'
import {
  LayoutDashboard,
  Users,
  BookOpen,
  BarChart3,
  Library,
  Settings,
  Shield,
  LogOut,
  Plus,
  Search,
  ChevronDown,
  Trash2,
  UserPlus,
  TrendingUp,
  Award,
  GraduationCap,
  Activity,
  Clock,
  Star,
  Menu,
  Loader2,
  CheckCircle,
  AlertTriangle,
  ArrowRight,
  FileQuestion,
  Target,
  UsersRound,
  BookMarked,
  Save,
  ExternalLink,
  ImagePlus,
  X,
  CheckCircle2,
  XCircle,
  DollarSign,
  MessageSquare,
  Heart,
  Send,
  Megaphone,
  Sparkles,
  FileText,
  Mail,
  Phone,
  MessageCircle,
  Palette,
  Moon,
  Check,
  RotateCcw,
  Code2,
  AlertCircle,
  ShoppingBag,
  Pencil,
  Banknote,
  CreditCard,
  Smartphone,
  Download,
} from 'lucide-react'
import { buildCSV, downloadCSVFile, csvDateTime, csvToday, slugify } from '@/lib/csv'

// ─── Types ───────────────────────────────────────────────────────────────────

type AdminPage = 'admin-dashboard' | 'admin-users' | 'admin-courses' | 'admin-analytics' | 'admin-library' | 'admin-cert-orders' | 'admin-messages' | 'admin-donations' | 'admin-settings' | 'admin-live-chat' | 'admin-announcements' | 'admin-email'

interface AnalyticsOverview {
  totalUsers: number
  totalStudents: number
  totalInstructors: number
  totalCourses: number
  totalEnrollments: number
  totalCertificates: number
  totalQuizAttempts: number
  totalLessons: number
  totalAssignments: number
  averageGrade: number
  activeStudents: number
  completionRate: number
}

interface RecentEnrollment {
  id: string
  progress: number
  overallGrade: number
  letterGrade: string | null
  status: string
  enrolledAt: string
  user: { id: string; name: string; email: string; avatar: string | null }
  course: { id: string; title: string; category: string }
}

interface CourseWithStats {
  id: string
  title: string
  category: string
  enrolled: number
  rating: number
  featured: boolean
  _count: { enrollments: number; modules: number }
}

interface GradeDistribution {
  grade: string | null
  count: number
}

interface EnrollmentTrend {
  month: string
  count: number
}

interface AnalyticsData {
  overview: AnalyticsOverview
  recentEnrollments: RecentEnrollment[]
  coursesWithStats: CourseWithStats[]
  gradeDistribution: GradeDistribution[]
  enrollmentTrend: EnrollmentTrend[]
}

interface AdminUser {
  id: string
  email: string
  studentId?: string | null
  name: string
  avatar: string | null
  role: string
  bio: string | null
  phone: string | null
  country: string | null
  createdAt: string
  _count: {
    enrollments: number
    certificates: number
    quizAttempts: number
  }
}

interface UserCounts {
  students: number
  instructors: number
  admins: number
}

interface CourseData {
  id: string
  title: string
  description: string
  category: string
  level: string
  duration: string
  image: string | null
  instructor: string
  featured: boolean
  rating: number
  enrolled: number
  modulesCount: number
  lessonsCount: number
  certPath: boolean
  diplomaPath: boolean
  degreePath: boolean
  certPathOrder: number
  diplomaPathOrder: number
  degreePathOrder: number
}

interface SiteSetting {
  id: string
  key: string
  value: string
  createdAt: string
  updatedAt: string
}

interface FacultyMember {
  id: string
  name: string
  title: string
  bio: string
  image: string | null
  order: number
  createdAt: string
  updatedAt: string
}

// ─── Sidebar Navigation Config ───────────────────────────────────────────────

const NAV_ITEMS: { page: AdminPage | 'community'; label: string; icon: typeof LayoutDashboard }[] = [
  { page: 'admin-dashboard', label: 'Dashboard', icon: LayoutDashboard },
  { page: 'admin-users', label: 'Users', icon: Users },
  { page: 'admin-courses', label: 'Courses', icon: BookOpen },
  { page: 'admin-analytics', label: 'Analytics', icon: BarChart3 },
  { page: 'admin-messages', label: 'Messages', icon: MessageSquare },
  { page: 'admin-live-chat', label: 'Live Chat', icon: MessageCircle },
  { page: 'admin-donations', label: 'Donations', icon: Heart },
  { page: 'admin-library', label: 'Library', icon: Library },
  { page: 'admin-cert-orders', label: 'Cert Orders', icon: Award },
  { page: 'community', label: 'Community', icon: UsersRound },
  { page: 'admin-announcements', label: 'Announcements', icon: Megaphone },
  { page: 'admin-email', label: 'Email Center', icon: Mail },
  { page: 'admin-settings', label: 'Settings', icon: Settings },
]

// ─── Helpers ─────────────────────────────────────────────────────────────────

function formatDate(dateStr: string) {
  return new Date(dateStr).toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  })
}

function formatMonth(monthStr: string) {
  const [year, month] = monthStr.split('-')
  const date = new Date(parseInt(year), parseInt(month) - 1)
  return date.toLocaleDateString('en-US', { month: 'short', year: 'numeric' })
}

function getInitials(name: string) {
  return name
    .split(' ')
    .map((n) => n[0])
    .join('')
    .toUpperCase()
    .slice(0, 2)
}

function getRoleBadgeClass(role: string) {
  switch (role) {
    case 'admin':
      return 'bg-violet-100 text-violet-800 border-violet-200'
    case 'instructor':
      return 'bg-emerald-100 text-emerald-800 border-emerald-200'
    case 'student':
      return 'bg-amber-100 text-amber-800 border-amber-200'
    default:
      return 'bg-gray-100 text-gray-800 border-gray-200'
  }
}

function getGradeBarColor(grade: string | null) {
  if (!grade) return 'bg-gray-300'
  if (grade.startsWith('A')) return 'bg-emerald-500'
  if (grade.startsWith('B')) return 'bg-emerald-400'
  if (grade.startsWith('C')) return 'bg-amber-500'
  if (grade.startsWith('D')) return 'bg-orange-500'
  return 'bg-red-500'
}

// ─── Sidebar Content Component (declared outside render) ─────────────────────

function AdminSidebarContent({
  activePage,
  onNavClick,
  currentUser,
  onExitAdmin,
}: {
  activePage: AdminPage
  onNavClick: (page: AdminPage) => void
  currentUser: { id: string; name: string; email: string; avatar?: string; role?: string }
  onExitAdmin: () => void
}) {
  return (
    <div className="flex flex-col h-full">
      {/* Logo */}
      <div className="p-6 border-b border-border/50">
        <div className="flex items-center gap-3">
          <img src="/logo.png" alt="DreamCraft" className="h-10 w-10 rounded-lg object-contain" />
          <div>
            <h2 className="font-bold text-foreground text-sm">DreamCraft</h2>
            <p className="text-[10px] text-muted-foreground uppercase tracking-wider">Admin Panel</p>
          </div>
        </div>
      </div>

      {/* Nav Items */}
      <nav className="flex-1 p-4 space-y-1">
        {NAV_ITEMS.map((item) => {
          const Icon = item.icon
          const isActive = activePage === item.page
          return (
            <button
              key={item.page}
              onClick={() => onNavClick(item.page)}
              className={`w-full flex items-center gap-3 px-3 py-2.5 rounded-lg text-sm font-medium transition-all ${
                isActive
                  ? 'bg-primary/10 text-primary'
                  : 'text-muted-foreground hover:bg-muted hover:text-foreground'
              }`}
            >
              <Icon className="h-4.5 w-4.5" />
              {item.label}
            </button>
          )
        })}
      </nav>

      {/* User Info */}
      <div className="p-4 border-t border-border/50">
        <div className="flex items-center gap-3 mb-3">
          <UserAvatar
            src={currentUser.avatar}
            name={currentUser.name}
            className="h-9 w-9"
            fallbackClassName="bg-primary/10 text-primary text-xs font-semibold"
          />
          <div className="flex-1 min-w-0">
            <p className="text-sm font-medium text-foreground truncate">{currentUser.name}</p>
            <p className="text-[11px] text-muted-foreground truncate">{currentUser.email}</p>
          </div>
        </div>
        <Button
          variant="ghost"
          size="sm"
          className="w-full justify-start text-muted-foreground hover:text-foreground"
          onClick={onExitAdmin}
        >
          <LogOut className="h-4 w-4 mr-2" />
          Exit Admin
        </Button>
      </div>
    </div>
  )
}

// ─── Main Component ──────────────────────────────────────────────────────────

export function AdminDashboard() {
  const { currentUser, navigate, currentPage } = useAppStore()
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false)
  // Email Center is a real page ('admin-email') in the global store routing.
  // Determine active admin page
  const activePage = (['admin-dashboard', 'admin-users', 'admin-courses', 'admin-analytics', 'admin-library', 'admin-cert-orders', 'admin-messages', 'admin-donations', 'admin-settings', 'admin-live-chat', 'admin-announcements', 'admin-email'].includes(currentPage)
    ? currentPage
    : 'admin-dashboard') as AdminPage

  // Sidebar highlight target
  const sidebarActivePage: AdminPage = activePage

  // Access denied check
  if (!currentUser || currentUser.role !== 'admin') {
    return (
      <div className="min-h-screen flex items-center justify-center bg-background">
        <Card className="max-w-md w-full mx-4">
          <CardContent className="p-8 text-center">
            <div className="flex h-16 w-16 items-center justify-center rounded-full bg-red-100 mx-auto mb-4">
              <Shield className="h-8 w-8 text-red-600" />
            </div>
            <h2 className="text-2xl font-bold text-foreground mb-2">Access Denied</h2>
            <p className="text-muted-foreground mb-6">
              You don&apos;t have permission to access the admin dashboard. This area is restricted to administrators only.
            </p>
            <Button className="bg-primary hover:bg-primary/90" onClick={() => navigate('home')}>
              Back to Home
            </Button>
          </CardContent>
        </Card>
      </div>
    )
  }

  const handleNavClick = (page: AdminPage | 'community') => {
    navigate(page)
    setMobileMenuOpen(false)
  }

  return (
    <div className="min-h-screen flex bg-muted/30">
      {/* Desktop Sidebar */}
      <aside className="hidden lg:flex lg:w-[280px] lg:flex-col lg:fixed lg:inset-y-0 bg-card border-r border-border/50">
        <AdminSidebarContent
          activePage={sidebarActivePage}
          onNavClick={handleNavClick}
          currentUser={currentUser}
          onExitAdmin={() => navigate('home')}
        />
      </aside>

      {/* Mobile Sidebar */}
      <Sheet open={mobileMenuOpen} onOpenChange={setMobileMenuOpen}>
        <SheetContent side="left" className="w-[280px] p-0">
          <SheetHeaderUI className="sr-only">
            <SheetTitle>Admin Navigation</SheetTitle>
          </SheetHeaderUI>
          <AdminSidebarContent
            activePage={sidebarActivePage}
            onNavClick={handleNavClick}
            currentUser={currentUser}
            onExitAdmin={() => navigate('home')}
          />
        </SheetContent>
      </Sheet>

      {/* Main Content */}
      <div className="flex-1 lg:ml-[280px]">
        {/* Top Bar (mobile) */}
        <header className="sticky top-0 z-30 bg-card/80 backdrop-blur-lg border-b border-border/50 lg:hidden">
          <div className="flex items-center justify-between px-4 py-3">
            <Sheet open={mobileMenuOpen} onOpenChange={setMobileMenuOpen}>
              <SheetTrigger asChild>
                <Button variant="ghost" size="icon" className="lg:hidden">
                  <Menu className="h-5 w-5" />
                </Button>
              </SheetTrigger>
            </Sheet>
            <div className="flex items-center gap-2">
              <img src="/logo.png" alt="DreamCraft" className="h-7 w-7 rounded object-contain" />
              <span className="font-bold text-sm">Admin</span>
            </div>
            <UserAvatar
              src={currentUser.avatar}
              name={currentUser.name}
              className="h-8 w-8"
              fallbackClassName="bg-primary/10 text-primary text-xs"
            />
          </div>
        </header>

        {/* Page Content */}
        <main className="p-4 sm:p-6 lg:p-8">
          {activePage === 'admin-dashboard' && <DashboardSection />}
          {activePage === 'admin-users' && <UsersSection />}
          {activePage === 'admin-courses' && <CoursesSection />}
          {activePage === 'admin-analytics' && <AnalyticsSection />}
          {activePage === 'admin-messages' && <MessagesSection />}
          {activePage === 'admin-donations' && <DonationsSection />}
          {activePage === 'admin-library' && <LibrarySection />}
          {activePage === 'admin-cert-orders' && <CertOrdersSection />}
          {activePage === 'admin-live-chat' && <AdminLiveChat />}
          {activePage === 'admin-announcements' && (
            <div className="max-w-3xl">
              <h1 className="text-2xl sm:text-3xl font-bold text-foreground mb-2">Announcements</h1>
              <p className="text-muted-foreground mb-6">Post announcements that all students will see on their My Learning dashboard.</p>
              <AnnouncementBoard canManage />
            </div>
          )}
          {activePage === 'admin-settings' && <SettingsSection />}
          {activePage === 'admin-email' && <EmailCenterSection />}
        </main>
      </div>
    </div>
  )
}

// ─── Dashboard Section ───────────────────────────────────────────────────────

function DashboardSection() {
  const [analytics, setAnalytics] = useState<AnalyticsData | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const { navigate } = useAppStore()

  const fetchAnalytics = useCallback(async () => {
    try {
      setLoading(true)
      setError(null)
      const res = await fetch('/api/admin/analytics')
      if (!res.ok) throw new Error('Failed to fetch analytics')
      const data = await res.json()
      setAnalytics(data)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load analytics')
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    fetchAnalytics()
  }, [fetchAnalytics])

  if (loading) {
    return <DashboardSkeleton />
  }

  if (error || !analytics) {
    return (
      <div className="text-center py-16">
        <AlertTriangle className="h-12 w-12 text-muted-foreground/30 mx-auto mb-4" />
        <h3 className="text-lg font-semibold mb-2">Failed to Load Dashboard</h3>
        <p className="text-muted-foreground mb-4">{error}</p>
        <Button variant="outline" onClick={fetchAnalytics}>Try Again</Button>
      </div>
    )
  }

  const { overview, recentEnrollments, coursesWithStats, gradeDistribution, enrollmentTrend } = analytics

  const maxCourseEnrollments = Math.max(...coursesWithStats.map((c) => c._count.enrollments), 1)
  const maxTrendCount = Math.max(...enrollmentTrend.map((t) => t.count), 1)

  return (
    <div className="space-y-6">
      {/* Header */}
      <div>
        <h1 className="text-2xl sm:text-3xl font-bold text-foreground">Admin Dashboard</h1>
        <p className="text-muted-foreground mt-1">Overview of your learning management system</p>
      </div>

      {/* Metric Cards */}
      <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-6 gap-4">
        <MetricCard icon={Users} label="Total Users" value={overview.totalUsers} color="amber" />
        <MetricCard icon={BookOpen} label="Total Courses" value={overview.totalCourses} color="emerald" />
        <MetricCard icon={GraduationCap} label="Enrollments" value={overview.totalEnrollments} color="amber" />
        <MetricCard icon={Award} label="Certificates" value={overview.totalCertificates} color="emerald" />
        <MetricCard icon={Activity} label="Active Students" value={overview.activeStudents} color="amber" />
        <MetricCard icon={TrendingUp} label="Avg Grade" value={`${overview.averageGrade}%`} color="emerald" />
      </div>

      {/* Quick Actions */}
      <div className="flex flex-wrap gap-3">
        <Button className="bg-primary hover:bg-primary/90" onClick={() => navigate('admin-courses')}>
          <Plus className="h-4 w-4 mr-2" />
          Add Course
        </Button>
        <Button variant="outline" onClick={() => navigate('admin-users')}>
          <Users className="h-4 w-4 mr-2" />
          Manage Users
        </Button>
        <Button variant="outline" onClick={() => navigate('admin-analytics')}>
          <BarChart3 className="h-4 w-4 mr-2" />
          View Analytics
        </Button>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Recent Enrollments */}
        <Card className="border-border/50">
          <CardHeader className="pb-3">
            <CardTitle className="text-base font-semibold flex items-center gap-2">
              <Clock className="h-4 w-4 text-primary" />
              Recent Enrollments
            </CardTitle>
          </CardHeader>
          <CardContent>
            {recentEnrollments.length === 0 ? (
              <p className="text-sm text-muted-foreground text-center py-4">No recent enrollments</p>
            ) : (
              <div className="space-y-3 max-h-80 overflow-y-auto">
                {recentEnrollments.map((enrollment) => (
                  <div key={enrollment.id} className="flex items-center gap-3 p-2 rounded-lg hover:bg-muted/50 transition-colors">
                    <Avatar className="h-8 w-8">
                      <AvatarImage src={enrollment.user.avatar || undefined} />
                      <AvatarFallback className="bg-amber-100 text-amber-700 text-xs">
                        {getInitials(enrollment.user.name)}
                      </AvatarFallback>
                    </Avatar>
                    <div className="flex-1 min-w-0">
                      <p className="text-sm font-medium truncate">{enrollment.user.name}</p>
                      <p className="text-xs text-muted-foreground truncate">{enrollment.course.title}</p>
                    </div>
                    <div className="text-right shrink-0">
                      <Badge className={`text-[10px] ${getRoleBadgeClass(enrollment.status === 'completed' ? 'instructor' : 'student')}`}>
                        {enrollment.status}
                      </Badge>
                      <p className="text-[10px] text-muted-foreground mt-0.5">{formatDate(enrollment.enrolledAt)}</p>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </CardContent>
        </Card>

        {/* Course Popularity */}
        <Card className="border-border/50">
          <CardHeader className="pb-3">
            <CardTitle className="text-base font-semibold flex items-center gap-2">
              <Star className="h-4 w-4 text-primary" />
              Course Popularity
            </CardTitle>
          </CardHeader>
          <CardContent>
            {coursesWithStats.length === 0 ? (
              <p className="text-sm text-muted-foreground text-center py-4">No courses yet</p>
            ) : (
              <div className="space-y-3 max-h-80 overflow-y-auto">
                {coursesWithStats.slice(0, 8).map((course) => (
                  <div key={course.id} className="space-y-1.5">
                    <div className="flex items-center justify-between">
                      <p className="text-sm font-medium truncate pr-2">{course.title}</p>
                      <span className="text-xs text-muted-foreground shrink-0">
                        {course._count.enrollments} enrolled
                      </span>
                    </div>
                    <div className="h-2 bg-muted rounded-full overflow-hidden">
                      <div
                        className="h-full bg-gradient-to-r from-amber-500 to-emerald-500 rounded-full transition-all"
                        style={{ width: `${(course._count.enrollments / maxCourseEnrollments) * 100}%` }}
                      />
                    </div>
                  </div>
                ))}
              </div>
            )}
          </CardContent>
        </Card>

        {/* Grade Distribution */}
        <Card className="border-border/50">
          <CardHeader className="pb-3">
            <CardTitle className="text-base font-semibold flex items-center gap-2">
              <Target className="h-4 w-4 text-primary" />
              Grade Distribution
            </CardTitle>
          </CardHeader>
          <CardContent>
            {gradeDistribution.length === 0 ? (
              <p className="text-sm text-muted-foreground text-center py-4">No graded enrollments yet</p>
            ) : (
              <div className="space-y-2">
                {gradeDistribution.map((g) => (
                  <div key={g.grade} className="flex items-center gap-3">
                    <span className="text-sm font-mono font-semibold w-8">{g.grade || 'N/A'}</span>
                    <div className="flex-1 h-6 bg-muted rounded overflow-hidden">
                      <div
                        className={`h-full ${getGradeBarColor(g.grade)} rounded transition-all`}
                        style={{
                          width: `${(g.count / Math.max(...gradeDistribution.map((x) => x.count))) * 100}%`,
                          minWidth: g.count > 0 ? '2rem' : '0',
                        }}
                      />
                    </div>
                    <span className="text-xs text-muted-foreground w-6 text-right">{g.count}</span>
                  </div>
                ))}
              </div>
            )}
          </CardContent>
        </Card>

        {/* Enrollment Trend */}
        <Card className="border-border/50">
          <CardHeader className="pb-3">
            <CardTitle className="text-base font-semibold flex items-center gap-2">
              <TrendingUp className="h-4 w-4 text-primary" />
              Enrollment Trend
            </CardTitle>
          </CardHeader>
          <CardContent>
            {enrollmentTrend.length === 0 ? (
              <p className="text-sm text-muted-foreground text-center py-4">No enrollment data yet</p>
            ) : (
              <div className="space-y-2">
                {enrollmentTrend.map((t) => (
                  <div key={t.month} className="flex items-center gap-3">
                    <span className="text-xs text-muted-foreground w-20">{formatMonth(t.month)}</span>
                    <div className="flex-1 h-6 bg-muted rounded overflow-hidden">
                      <div
                        className="h-full bg-gradient-to-r from-primary/80 to-primary rounded transition-all"
                        style={{
                          width: `${(t.count / maxTrendCount) * 100}%`,
                          minWidth: t.count > 0 ? '1.5rem' : '0',
                        }}
                      />
                    </div>
                    <span className="text-xs font-semibold w-6 text-right">{t.count}</span>
                  </div>
                ))}
              </div>
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  )
}

function MetricCard({ icon: Icon, label, value, color }: { icon: typeof Users; label: string; value: number | string; color: 'amber' | 'emerald' }) {
  return (
    <Card className="border-border/50">
      <CardContent className="p-4">
        <div className="flex items-center gap-2 mb-2">
          <div className={`flex h-8 w-8 items-center justify-center rounded-lg ${
            color === 'amber' ? 'bg-amber-100 text-amber-700' : 'bg-emerald-100 text-emerald-700'
          }`}>
            <Icon className="h-4 w-4" />
          </div>
        </div>
        <p className="text-xl font-bold text-foreground">{value}</p>
        <p className="text-xs text-muted-foreground">{label}</p>
      </CardContent>
    </Card>
  )
}

function DashboardSkeleton() {
  return (
    <div className="space-y-6">
      <div>
        <Skeleton className="h-8 w-48 mb-2" />
        <Skeleton className="h-4 w-72" />
      </div>
      <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-6 gap-4">
        {Array.from({ length: 6 }).map((_, i) => (
          <Card key={i} className="border-border/50">
            <CardContent className="p-4">
              <Skeleton className="h-8 w-8 rounded-lg mb-2" />
              <Skeleton className="h-6 w-16 mb-1" />
              <Skeleton className="h-3 w-20" />
            </CardContent>
          </Card>
        ))}
      </div>
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {Array.from({ length: 4 }).map((_, i) => (
          <Card key={i} className="border-border/50">
            <CardContent className="p-6">
              <Skeleton className="h-5 w-32 mb-4" />
              {Array.from({ length: 4 }).map((_, j) => (
                <Skeleton key={j} className="h-10 w-full mb-2" />
              ))}
            </CardContent>
          </Card>
        ))}
      </div>
    </div>
  )
}

// ─── Users Section ───────────────────────────────────────────────────────────

function UsersSection() {
  const [users, setUsers] = useState<AdminUser[]>([])
  const [counts, setCounts] = useState<UserCounts>({ students: 0, instructors: 0, admins: 0 })
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [roleFilter, setRoleFilter] = useState<string>('all')
  const [searchQuery, setSearchQuery] = useState('')
  const [addDialogOpen, setAddDialogOpen] = useState(false)
  const [deleteDialogOpen, setDeleteDialogOpen] = useState(false)
  const [selectedUser, setSelectedUser] = useState<AdminUser | null>(null)
  const [submitting, setSubmitting] = useState(false)

  // Add user form state
  const [formName, setFormName] = useState('')
  const [formEmail, setFormEmail] = useState('')
  const [formPassword, setFormPassword] = useState('')
  const [formRole, setFormRole] = useState('student')

  const fetchUsers = useCallback(async () => {
    try {
      setLoading(true)
      setError(null)
      const params = new URLSearchParams()
      if (roleFilter !== 'all') params.set('role', roleFilter)
      if (searchQuery.trim()) params.set('search', searchQuery.trim())
      const res = await fetch(`/api/admin/users?${params.toString()}`)
      if (!res.ok) throw new Error('Failed to fetch users')
      const data = await res.json()
      setUsers(data.users)
      setCounts(data.counts)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load users')
    } finally {
      setLoading(false)
    }
  }, [roleFilter, searchQuery])

  useEffect(() => {
    fetchUsers()
  }, [fetchUsers])

  const handleCreateUser = async () => {
    if (!formName.trim() || !formEmail.trim() || !formPassword.trim()) return
    try {
      setSubmitting(true)
      const res = await fetch('/api/admin/users', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'create',
          name: formName.trim(),
          email: formEmail.trim(),
          password: formPassword,
          role: formRole,
        }),
      })
      if (!res.ok) {
        const data = await res.json()
        throw new Error(data.error || 'Failed to create user')
      }
      setFormName('')
      setFormEmail('')
      setFormPassword('')
      setFormRole('student')
      setAddDialogOpen(false)
      fetchUsers()
    } catch (err) {
      console.error(err)
    } finally {
      setSubmitting(false)
    }
  }

  const handleUpdateRole = async (userId: string, role: string) => {
    try {
      const res = await fetch('/api/admin/users', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'update-role', userId, role }),
      })
      if (!res.ok) throw new Error('Failed to update role')
      fetchUsers()
    } catch (err) {
      console.error(err)
    }
  }

  const handleExportUsers = () => {
    // Exports exactly what the admin sees — the current list already
    // respects the active role filter + search query.
    if (users.length === 0) {
      toast.error('No users to export')
      return
    }
    const csv = buildCSV(
      ['Student ID', 'Name', 'Email', 'Role', 'Phone', 'Country', 'Enrolled Courses', 'Certificates', 'Quiz Attempts', 'Joined'],
      users.map((u) => [
        u.studentId || '',
        u.name || '',
        u.email,
        u.role,
        u.phone || '',
        u.country || '',
        u._count.enrollments,
        u._count.certificates,
        u._count.quizAttempts,
        csvDateTime(u.createdAt),
      ])
    )
    downloadCSVFile(`dreamcraft-users-${csvToday()}.csv`, csv)
    toast.success(`Exported ${users.length} user${users.length === 1 ? '' : 's'} to CSV`)
  }

  const handleDeleteUser = async () => {
    if (!selectedUser) return
    try {
      const res = await fetch('/api/admin/users', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'delete', userId: selectedUser.id }),
      })
      if (!res.ok) throw new Error('Failed to delete user')
      setDeleteDialogOpen(false)
      setSelectedUser(null)
      fetchUsers()
    } catch (err) {
      console.error(err)
    }
  }

  const roleFilters = [
    { key: 'all', label: 'All', count: counts.students + counts.instructors + counts.admins },
    { key: 'student', label: 'Students', count: counts.students },
    { key: 'instructor', label: 'Instructors', count: counts.instructors },
    { key: 'admin', label: 'Admins', count: counts.admins },
  ]

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl sm:text-3xl font-bold text-foreground">User Management</h1>
          <p className="text-muted-foreground mt-1">Manage students, instructors, and administrators</p>
        </div>
        <div className="flex items-center gap-2 shrink-0">
          <Button
            variant="outline"
            className="shrink-0"
            onClick={handleExportUsers}
            disabled={users.length === 0}
            title="Download the current user list as a CSV file"
          >
            <Download className="h-4 w-4 mr-2" />
            Export CSV
          </Button>
          <Button className="bg-primary hover:bg-primary/90 shrink-0" onClick={() => setAddDialogOpen(true)}>
            <UserPlus className="h-4 w-4 mr-2" />
            Add User
          </Button>
        </div>
      </div>

      {/* Role Filter Buttons */}
      <div className="flex items-center gap-2 flex-wrap">
        {roleFilters.map((f) => (
          <Button
            key={f.key}
            variant={roleFilter === f.key ? 'default' : 'outline'}
            size="sm"
            className={roleFilter === f.key ? 'bg-primary hover:bg-primary/90' : ''}
            onClick={() => setRoleFilter(f.key)}
          >
            {f.label}
            <Badge variant="secondary" className="ml-2 text-[10px] px-1.5">
              {f.count}
            </Badge>
          </Button>
        ))}
      </div>

      {/* Search */}
      <div className="relative max-w-sm">
        <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
        <Input
          placeholder="Search by name or email..."
          value={searchQuery}
          onChange={(e) => setSearchQuery(e.target.value)}
          className="pl-9"
        />
      </div>

      {/* Users Table */}
      {loading ? (
        <div className="space-y-3">
          {Array.from({ length: 5 }).map((_, i) => (
            <Skeleton key={i} className="h-16 w-full" />
          ))}
        </div>
      ) : error ? (
        <div className="text-center py-12">
          <AlertTriangle className="h-12 w-12 text-muted-foreground/30 mx-auto mb-4" />
          <p className="text-muted-foreground">{error}</p>
          <Button variant="outline" className="mt-4" onClick={fetchUsers}>Try Again</Button>
        </div>
      ) : users.length === 0 ? (
        <div className="text-center py-12">
          <UsersRound className="h-12 w-12 text-muted-foreground/30 mx-auto mb-4" />
          <h3 className="text-lg font-semibold mb-2">No Users Found</h3>
          <p className="text-muted-foreground">Try adjusting your search or filter criteria.</p>
        </div>
      ) : (
        <Card className="border-border/50 overflow-hidden">
          <div className="overflow-x-auto">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>User</TableHead>
                  <TableHead>Role</TableHead>
                  <TableHead className="hidden md:table-cell">Enrollments</TableHead>
                  <TableHead className="hidden md:table-cell">Certificates</TableHead>
                  <TableHead className="hidden sm:table-cell">Join Date</TableHead>
                  <TableHead className="text-right">Actions</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {users.map((user) => (
                  <TableRow key={user.id}>
                    <TableCell>
                      <div className="flex items-center gap-3">
                        <Avatar className="h-9 w-9">
                          <AvatarImage src={user.avatar || undefined} />
                          <AvatarFallback className="bg-primary/10 text-primary text-xs font-semibold">
                            {getInitials(user.name)}
                          </AvatarFallback>
                        </Avatar>
                        <div className="min-w-0">
                          <p className="text-sm font-medium truncate max-w-[180px]">{user.name}</p>
                          <p className="text-xs text-muted-foreground truncate max-w-[180px]">{user.email}</p>
                          {user.studentId && user.role === 'student' && (
                            <p className="text-[10px] font-mono text-amber-700 dark:text-amber-400">Student ID: {user.studentId}</p>
                          )}
                        </div>
                      </div>
                    </TableCell>
                    <TableCell>
                      <Badge className={`text-[10px] ${getRoleBadgeClass(user.role)}`}>
                        {user.role.charAt(0).toUpperCase() + user.role.slice(1)}
                      </Badge>
                    </TableCell>
                    <TableCell className="hidden md:table-cell">
                      <span className="text-sm">{user._count.enrollments}</span>
                    </TableCell>
                    <TableCell className="hidden md:table-cell">
                      <span className="text-sm">{user._count.certificates}</span>
                    </TableCell>
                    <TableCell className="hidden sm:table-cell text-sm text-muted-foreground">
                      {formatDate(user.createdAt)}
                    </TableCell>
                    <TableCell className="text-right">
                      <div className="flex items-center justify-end gap-1">
                        <DropdownMenu>
                          <DropdownMenuTrigger asChild>
                            <Button variant="ghost" size="sm" className="h-8 text-xs">
                              <ChevronDown className="h-3 w-3 mr-1" />
                              Role
                            </Button>
                          </DropdownMenuTrigger>
                          <DropdownMenuContent align="end">
                            <DropdownMenuItem
                              className={user.role === 'student' ? 'bg-muted' : ''}
                              onClick={() => handleUpdateRole(user.id, 'student')}
                            >
                              Student
                            </DropdownMenuItem>
                            <DropdownMenuItem
                              className={user.role === 'instructor' ? 'bg-muted' : ''}
                              onClick={() => handleUpdateRole(user.id, 'instructor')}
                            >
                              Instructor
                            </DropdownMenuItem>
                            <DropdownMenuItem
                              className={user.role === 'admin' ? 'bg-muted' : ''}
                              onClick={() => handleUpdateRole(user.id, 'admin')}
                            >
                              Admin
                            </DropdownMenuItem>
                          </DropdownMenuContent>
                        </DropdownMenu>
                        <Button
                          variant="ghost"
                          size="icon"
                          className="h-8 w-8 text-muted-foreground hover:text-destructive"
                          onClick={() => {
                            setSelectedUser(user)
                            setDeleteDialogOpen(true)
                          }}
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </Button>
                      </div>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>
        </Card>
      )}

      {/* Add User Dialog */}
      <Dialog open={addDialogOpen} onOpenChange={setAddDialogOpen}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Add New User</DialogTitle>
            <DialogDescription>Create a new user account in the system.</DialogDescription>
          </DialogHeader>
          <div className="space-y-4 mt-4">
            <div>
              <Label htmlFor="user-name">Full Name *</Label>
              <Input
                id="user-name"
                placeholder="Enter full name"
                value={formName}
                onChange={(e) => setFormName(e.target.value)}
                className="mt-1.5"
              />
            </div>
            <div>
              <Label htmlFor="user-email">Email *</Label>
              <Input
                id="user-email"
                type="email"
                placeholder="user@example.com"
                value={formEmail}
                onChange={(e) => setFormEmail(e.target.value)}
                className="mt-1.5"
              />
            </div>
            <div>
              <Label htmlFor="user-password">Password *</Label>
              <Input
                id="user-password"
                type="password"
                placeholder="Enter password"
                value={formPassword}
                onChange={(e) => setFormPassword(e.target.value)}
                className="mt-1.5"
              />
            </div>
            <div>
              <Label>Role</Label>
              <Select value={formRole} onValueChange={setFormRole}>
                <SelectTrigger className="mt-1.5">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="student">Student</SelectItem>
                  <SelectItem value="instructor">Instructor</SelectItem>
                  <SelectItem value="admin">Admin</SelectItem>
                </SelectContent>
              </Select>
            </div>
          </div>
          <DialogFooter className="mt-6">
            <Button variant="outline" onClick={() => setAddDialogOpen(false)}>Cancel</Button>
            <Button
              className="bg-primary hover:bg-primary/90"
              onClick={handleCreateUser}
              disabled={submitting || !formName.trim() || !formEmail.trim() || !formPassword.trim()}
            >
              {submitting && <Loader2 className="h-4 w-4 mr-2 animate-spin" />}
              Create User
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Delete Confirmation */}
      <AlertDialog open={deleteDialogOpen} onOpenChange={setDeleteDialogOpen}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Delete User</AlertDialogTitle>
            <AlertDialogDescription>
              Are you sure you want to delete <strong>{selectedUser?.name}</strong>? This action cannot be undone
              and will remove all their data including enrollments, progress, and certificates.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel onClick={() => setSelectedUser(null)}>Cancel</AlertDialogCancel>
            <AlertDialogAction
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
              onClick={handleDeleteUser}
            >
              Delete User
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  )
}

// ─── Courses Section ─────────────────────────────────────────────────────────

function CoursesSection() {
  const [courses, setCourses] = useState<CourseData[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [searchQuery, setSearchQuery] = useState('')
  const [categoryFilter, setCategoryFilter] = useState('all')
  const [courseToDelete, setCourseToDelete] = useState<CourseData | null>(null)
  const [deleting, setDeleting] = useState(false)
  const [exportingCourseId, setExportingCourseId] = useState<string | null>(null)
  const { navigate, currentUser } = useAppStore()

  const fetchCourses = useCallback(async () => {
    try {
      setLoading(true)
      setError(null)
      const res = await fetch('/api/courses')
      if (!res.ok) throw new Error('Failed to fetch courses')
      const data = await res.json()
      setCourses(data)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load courses')
    } finally {
      setLoading(false)
    }
  }, [])

  const handleDeleteCourse = async () => {
    if (!courseToDelete) return
    if (!currentUser?.id) {
      toast.error('You must be logged in to delete a course')
      return
    }
    setDeleting(true)
    try {
      const res = await fetch('/api/courses', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'delete', id: courseToDelete.id, userId: currentUser.id }),
      })
      if (!res.ok) {
        const err = await res.json()
        throw new Error(err.error || 'Failed to delete course')
      }
      toast.success(`"${courseToDelete.title}" deleted`)
      setCourseToDelete(null)
      fetchCourses()
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Failed to delete course')
    } finally {
      setDeleting(false)
    }
  }

  // Per-course "Students CSV" — downloads the enrollment list (with
  // progress / grades / certificate numbers) via the shared export API.
  // Admins are allowed to export ANY course (the endpoint checks the role).
  const handleExportCourseStudents = async (courseId: string, courseTitle: string) => {
    if (!currentUser?.id) {
      toast.error('You must be logged in to export students')
      return
    }
    setExportingCourseId(courseId)
    try {
      const params = new URLSearchParams({ instructorId: currentUser.id, courseId })
      const res = await fetch(`/api/instructor/students-export?${params.toString()}`)
      if (!res.ok) {
        const data = await res.json().catch(() => ({}))
        throw new Error(data.error || 'Failed to export students')
      }
      const csv = await res.text()
      downloadCSVFile(`students-${slugify(courseTitle)}-${csvToday()}.csv`, csv)
      toast.success(`Exported students of "${courseTitle}"`)
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Failed to export students')
    } finally {
      setExportingCourseId(null)
    }
  }

  useEffect(() => {
    fetchCourses()
  }, [fetchCourses])

  const categories = ['all', ...Array.from(new Set(courses.map((c) => c.category)))]

  const filteredCourses = courses.filter((c) => {
    const matchesCategory = categoryFilter === 'all' || c.category === categoryFilter
    const matchesSearch = !searchQuery.trim() ||
      c.title.toLowerCase().includes(searchQuery.toLowerCase()) ||
      c.instructor.toLowerCase().includes(searchQuery.toLowerCase())
    return matchesCategory && matchesSearch
  })

  return (
    <div className="space-y-6">
      {/* Header */}
      <div>
        <h1 className="text-2xl sm:text-3xl font-bold text-foreground">Course Management</h1>
        <p className="text-muted-foreground mt-1">View and manage all courses in the system</p>
      </div>

      {/* Filters */}
      <div className="flex flex-col sm:flex-row gap-3">
        <div className="relative flex-1 max-w-sm">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
          <Input
            placeholder="Search courses..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            className="pl-9"
          />
        </div>
        <div className="flex items-center gap-2 flex-wrap">
          {categories.map((cat) => (
            <Button
              key={cat}
              variant={categoryFilter === cat ? 'default' : 'outline'}
              size="sm"
              className={categoryFilter === cat ? 'bg-primary hover:bg-primary/90' : ''}
              onClick={() => setCategoryFilter(cat)}
            >
              {cat === 'all' ? 'All' : cat}
            </Button>
          ))}
        </div>
      </div>

      {/* Course Grid */}
      {loading ? (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
          {Array.from({ length: 6 }).map((_, i) => (
            <Card key={i} className="border-border/50 overflow-hidden">
              <Skeleton className="h-40" />
              <CardContent className="p-5 space-y-3">
                <Skeleton className="h-4 w-2/3" />
                <Skeleton className="h-3 w-full" />
                <Skeleton className="h-3 w-4/5" />
              </CardContent>
            </Card>
          ))}
        </div>
      ) : error ? (
        <div className="text-center py-12">
          <AlertTriangle className="h-12 w-12 text-muted-foreground/30 mx-auto mb-4" />
          <p className="text-muted-foreground">{error}</p>
          <Button variant="outline" className="mt-4" onClick={fetchCourses}>Try Again</Button>
        </div>
      ) : filteredCourses.length === 0 ? (
        <div className="text-center py-12">
          <BookMarked className="h-12 w-12 text-muted-foreground/30 mx-auto mb-4" />
          <h3 className="text-lg font-semibold mb-2">No Courses Found</h3>
          <p className="text-muted-foreground">Try adjusting your search or filter.</p>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
          {filteredCourses.map((course) => (
            <Card
              key={course.id}
              className="border-border/50 overflow-hidden cursor-pointer card-hover group"
              onClick={() => navigate('course-detail', { courseId: course.id })}
            >
              {/* Course Image / Placeholder */}
              <div className="relative h-40 overflow-hidden">
                {course.image ? (
                  <img
                    src={course.image}
                    alt={course.title}
                    className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
                  />
                ) : (
                  <div className="w-full h-full bg-gradient-to-br from-amber-50 to-emerald-50 flex items-center justify-center">
                    <BookOpen className="h-12 w-12 text-primary/20" />
                  </div>
                )}
                <div className="absolute top-3 left-3 flex gap-2">
                  <Badge className="bg-amber-100 text-amber-800 text-[10px]">{course.category}</Badge>
                  <Badge className="bg-emerald-100 text-emerald-800 text-[10px]">{course.level}</Badge>
                  {course.certPath && (
                    <Badge className="bg-amber-500 text-white text-[10px]">
                      <Award className="h-2.5 w-2.5 mr-0.5" /> Cert Path
                    </Badge>
                  )}
                  {course.diplomaPath && (
                    <Badge className="bg-emerald-600 text-white text-[10px]">
                      <GraduationCap className="h-2.5 w-2.5 mr-0.5" /> Diploma Path
                    </Badge>
                  )}
                  {course.degreePath && (
                    <Badge className="bg-purple-600 text-white text-[10px]">
                      <GraduationCap className="h-2.5 w-2.5 mr-0.5" /> Degree Path
                    </Badge>
                  )}
                </div>
                {course.featured && (
                  <Badge className="absolute top-3 right-3 bg-primary text-primary-foreground text-[10px]">
                    <Star className="h-3 w-3 mr-0.5" /> Featured
                  </Badge>
                )}
              </div>

              <CardContent className="p-5">
                <h3 className="font-semibold text-foreground mb-1 line-clamp-2 group-hover:text-primary transition-colors">
                  {course.title}
                </h3>
                <p className="text-xs text-muted-foreground mb-3">{course.instructor} · {course.duration}</p>

                {/* Stats */}
                <div className="flex items-center gap-3 text-xs text-muted-foreground mb-3">
                  <span className="flex items-center gap-1">
                    <Users className="h-3 w-3" />
                    {course.enrolled} enrolled
                  </span>
                  <span className="flex items-center gap-1">
                    <Star className="h-3 w-3 text-amber-500" />
                    {course.rating.toFixed(1)}
                  </span>
                </div>

                <div className="flex items-center gap-2">
                  <Badge variant="outline" className="text-[10px]">
                    {course.modulesCount} modules
                  </Badge>
                  <Badge variant="outline" className="text-[10px]">
                    {course.lessonsCount} lessons
                  </Badge>
                </div>

                <div className="flex items-center justify-between mt-3">
                  <div className="flex items-center gap-3">
                    <Button variant="ghost" size="sm" className="text-primary text-xs p-0 h-auto">
                      View Details <ArrowRight className="h-3 w-3 ml-1" />
                    </Button>
                    <Button
                      variant="ghost"
                      size="sm"
                      className="text-primary text-xs p-0 h-auto"
                      title="Export this course's enrolled students + progress as CSV"
                      disabled={exportingCourseId === course.id}
                      onClick={(e) => {
                        e.stopPropagation()
                        handleExportCourseStudents(course.id, course.title)
                      }}
                    >
                      {exportingCourseId === course.id ? (
                        <Loader2 className="h-3 w-3 mr-1 animate-spin" />
                      ) : (
                        <Download className="h-3 w-3 mr-1" />
                      )}
                      Students CSV
                    </Button>
                  </div>
                  <Button
                    variant="ghost"
                    size="sm"
                    className="text-destructive hover:text-destructive hover:bg-destructive/10 text-xs p-0 h-auto"
                    onClick={(e) => {
                      e.stopPropagation()
                      setCourseToDelete(course)
                    }}
                  >
                    <Trash2 className="h-3 w-3 mr-1" /> Delete
                  </Button>
                </div>
              </CardContent>
            </Card>
          ))}
        </div>
      )}

      {/* Summary */}
      {!loading && filteredCourses.length > 0 && (
        <p className="text-sm text-muted-foreground">
          Showing {filteredCourses.length} of {courses.length} courses
        </p>
      )}

      {/* Delete Confirmation Dialog */}
      <AlertDialog open={!!courseToDelete} onOpenChange={(open) => { if (!open) setCourseToDelete(null) }}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Delete Course</AlertDialogTitle>
            <AlertDialogDescription>
              Are you sure you want to delete <strong>{courseToDelete?.title}</strong>? This will permanently remove the course, all its modules, lessons, quizzes, assignments, and student progress. This action cannot be undone.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={deleting}>Cancel</AlertDialogCancel>
            <AlertDialogAction
              onClick={handleDeleteCourse}
              disabled={deleting}
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
            >
              {deleting ? 'Deleting...' : 'Delete Course'}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  )
}

// ─── Analytics Section ───────────────────────────────────────────────────────

function AnalyticsSection() {
  const [analytics, setAnalytics] = useState<AnalyticsData | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  const fetchAnalytics = useCallback(async () => {
    try {
      setLoading(true)
      setError(null)
      const res = await fetch('/api/admin/analytics')
      if (!res.ok) throw new Error('Failed to fetch analytics')
      const data = await res.json()
      setAnalytics(data)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load analytics')
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    fetchAnalytics()
  }, [fetchAnalytics])

  if (loading) {
    return <AnalyticsSkeleton />
  }

  if (error || !analytics) {
    return (
      <div className="text-center py-16">
        <AlertTriangle className="h-12 w-12 text-muted-foreground/30 mx-auto mb-4" />
        <h3 className="text-lg font-semibold mb-2">Failed to Load Analytics</h3>
        <p className="text-muted-foreground mb-4">{error}</p>
        <Button variant="outline" onClick={fetchAnalytics}>Try Again</Button>
      </div>
    )
  }

  const { overview, gradeDistribution, enrollmentTrend, coursesWithStats } = analytics
  const maxTrendCount = Math.max(...enrollmentTrend.map((t) => t.count), 1)
  const maxGradeCount = Math.max(...gradeDistribution.map((g) => g.count), 1)
  const topCourses = coursesWithStats.slice(0, 5)

  return (
    <div className="space-y-6">
      {/* Header */}
      <div>
        <h1 className="text-2xl sm:text-3xl font-bold text-foreground">Analytics</h1>
        <p className="text-muted-foreground mt-1">Detailed reports and insights about your LMS</p>
      </div>

      {/* Enhanced Statistics */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <Card className="border-border/50">
          <CardContent className="p-5">
            <div className="flex items-center gap-3 mb-3">
              <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-emerald-100 text-emerald-700">
                <Target className="h-5 w-5" />
              </div>
              <p className="text-sm text-muted-foreground">Completion Rate</p>
            </div>
            <p className="text-3xl font-bold text-foreground">{overview.completionRate}%</p>
            <Progress value={overview.completionRate} className="h-1.5 mt-2" />
          </CardContent>
        </Card>
        <Card className="border-border/50">
          <CardContent className="p-5">
            <div className="flex items-center gap-3 mb-3">
              <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-amber-100 text-amber-700">
                <Activity className="h-5 w-5" />
              </div>
              <p className="text-sm text-muted-foreground">Active Students</p>
            </div>
            <p className="text-3xl font-bold text-foreground">{overview.activeStudents}</p>
            <p className="text-xs text-muted-foreground mt-1">Last 30 days</p>
          </CardContent>
        </Card>
        <Card className="border-border/50">
          <CardContent className="p-5">
            <div className="flex items-center gap-3 mb-3">
              <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-emerald-100 text-emerald-700">
                <TrendingUp className="h-5 w-5" />
              </div>
              <p className="text-sm text-muted-foreground">Average Grade</p>
            </div>
            <p className="text-3xl font-bold text-foreground">{overview.averageGrade}%</p>
            <p className="text-xs text-muted-foreground mt-1">Across all enrollments</p>
          </CardContent>
        </Card>
        <Card className="border-border/50">
          <CardContent className="p-5">
            <div className="flex items-center gap-3 mb-3">
              <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-amber-100 text-amber-700">
                <FileQuestion className="h-5 w-5" />
              </div>
              <p className="text-sm text-muted-foreground">Quiz Attempts</p>
            </div>
            <p className="text-3xl font-bold text-foreground">{overview.totalQuizAttempts}</p>
            <p className="text-xs text-muted-foreground mt-1">Total attempts</p>
          </CardContent>
        </Card>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Grade Distribution */}
        <Card className="border-border/50">
          <CardHeader className="pb-3">
            <CardTitle className="text-base font-semibold flex items-center gap-2">
              <GraduationCap className="h-4 w-4 text-primary" />
              Grade Distribution
            </CardTitle>
            <CardDescription>Letter grade distribution across all enrollments</CardDescription>
          </CardHeader>
          <CardContent>
            {gradeDistribution.length === 0 ? (
              <p className="text-sm text-muted-foreground text-center py-8">No graded enrollments yet</p>
            ) : (
              <div className="space-y-3">
                {gradeDistribution.map((g) => (
                  <div key={g.grade} className="flex items-center gap-3">
                    <span className="text-sm font-mono font-bold w-8 text-center">{g.grade || 'N/A'}</span>
                    <div className="flex-1 h-8 bg-muted rounded-md overflow-hidden">
                      <div
                        className={`h-full ${getGradeBarColor(g.grade)} rounded-md flex items-center px-3 transition-all`}
                        style={{
                          width: `${Math.max((g.count / maxGradeCount) * 100, 15)}%`,
                        }}
                      >
                        <span className="text-xs font-semibold text-white">{g.count}</span>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </CardContent>
        </Card>

        {/* Enrollment Trend */}
        <Card className="border-border/50">
          <CardHeader className="pb-3">
            <CardTitle className="text-base font-semibold flex items-center gap-2">
              <TrendingUp className="h-4 w-4 text-primary" />
              Monthly Signups
            </CardTitle>
            <CardDescription>New student registrations over the past 6 months</CardDescription>
          </CardHeader>
          <CardContent>
            {enrollmentTrend.length === 0 ? (
              <p className="text-sm text-muted-foreground text-center py-8">No signup data yet</p>
            ) : (
              <div className="flex items-end gap-2 h-48">
                {enrollmentTrend.map((t) => (
                  <div key={t.month} className="flex-1 flex flex-col items-center gap-1">
                    <span className="text-xs font-semibold">{t.count}</span>
                    <div className="w-full bg-muted rounded-t-md overflow-hidden relative" style={{ height: '100%' }}>
                      <div
                        className="absolute bottom-0 w-full bg-gradient-to-t from-primary to-primary/60 rounded-t-md transition-all"
                        style={{ height: `${(t.count / maxTrendCount) * 100}%`, minHeight: t.count > 0 ? '4px' : '0' }}
                      />
                    </div>
                    <span className="text-[10px] text-muted-foreground whitespace-nowrap">{formatMonth(t.month)}</span>
                  </div>
                ))}
              </div>
            )}
          </CardContent>
        </Card>
      </div>

      {/* Top Performing Courses */}
      <Card className="border-border/50">
        <CardHeader className="pb-3">
          <CardTitle className="text-base font-semibold flex items-center gap-2">
            <Star className="h-4 w-4 text-primary" />
            Top Performing Courses
          </CardTitle>
          <CardDescription>Courses ranked by enrollment count</CardDescription>
        </CardHeader>
        <CardContent>
          {topCourses.length === 0 ? (
            <p className="text-sm text-muted-foreground text-center py-8">No courses yet</p>
          ) : (
            <div className="space-y-3">
              {topCourses.map((course, index) => (
                <div key={course.id} className="flex items-center gap-4 p-3 rounded-lg hover:bg-muted/50 transition-colors">
                  <div className={`flex h-10 w-10 items-center justify-center rounded-lg font-bold text-sm ${
                    index === 0 ? 'bg-amber-100 text-amber-800' :
                    index === 1 ? 'bg-stone-200 text-stone-700' :
                    index === 2 ? 'bg-orange-100 text-orange-800' :
                    'bg-muted text-muted-foreground'
                  }`}>
                    #{index + 1}
                  </div>
                  <div className="flex-1 min-w-0">
                    <p className="text-sm font-medium truncate">{course.title}</p>
                    <div className="flex items-center gap-2 mt-0.5">
                      <Badge variant="outline" className="text-[10px]">{course.category}</Badge>
                      <span className="text-xs text-muted-foreground">{course._count.modules} modules</span>
                    </div>
                  </div>
                  <div className="text-right shrink-0">
                    <p className="text-sm font-semibold">{course._count.enrollments}</p>
                    <p className="text-[10px] text-muted-foreground">enrollments</p>
                  </div>
                  <div className="flex items-center gap-1 shrink-0">
                    <Star className="h-3.5 w-3.5 text-amber-500 fill-amber-500" />
                    <span className="text-sm font-medium">{course.rating.toFixed(1)}</span>
                  </div>
                </div>
              ))}
            </div>
          )}
        </CardContent>
      </Card>

      {/* Additional Stats */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
        <Card className="border-border/50">
          <CardContent className="p-4 text-center">
            <p className="text-2xl font-bold text-foreground">{overview.totalLessons}</p>
            <p className="text-xs text-muted-foreground">Total Lessons</p>
          </CardContent>
        </Card>
        <Card className="border-border/50">
          <CardContent className="p-4 text-center">
            <p className="text-2xl font-bold text-foreground">{overview.totalAssignments}</p>
            <p className="text-xs text-muted-foreground">Assignments</p>
          </CardContent>
        </Card>
        <Card className="border-border/50">
          <CardContent className="p-4 text-center">
            <p className="text-2xl font-bold text-foreground">{overview.totalCertificates}</p>
            <p className="text-xs text-muted-foreground">Certificates Issued</p>
          </CardContent>
        </Card>
        <Card className="border-border/50">
          <CardContent className="p-4 text-center">
            <p className="text-2xl font-bold text-foreground">{overview.totalInstructors}</p>
            <p className="text-xs text-muted-foreground">Instructors</p>
          </CardContent>
        </Card>
      </div>
    </div>
  )
}

function AnalyticsSkeleton() {
  return (
    <div className="space-y-6">
      <div>
        <Skeleton className="h-8 w-32 mb-2" />
        <Skeleton className="h-4 w-64" />
      </div>
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        {Array.from({ length: 4 }).map((_, i) => (
          <Card key={i} className="border-border/50">
            <CardContent className="p-5">
              <Skeleton className="h-10 w-10 rounded-xl mb-3" />
              <Skeleton className="h-8 w-20 mb-1" />
              <Skeleton className="h-3 w-28" />
            </CardContent>
          </Card>
        ))}
      </div>
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {Array.from({ length: 2 }).map((_, i) => (
          <Card key={i} className="border-border/50">
            <CardContent className="p-6">
              <Skeleton className="h-5 w-40 mb-4" />
              {Array.from({ length: 5 }).map((_, j) => (
                <Skeleton key={j} className="h-8 w-full mb-2" />
              ))}
            </CardContent>
          </Card>
        ))}
      </div>
    </div>
  )
}

// ─── Library Section ─────────────────────────────────────────────────────────

function LibrarySection() {
  const { navigate } = useAppStore()

  return (
    <div className="space-y-6">
      {/* Header */}
      <div>
        <h1 className="text-2xl sm:text-3xl font-bold text-foreground">Library Management</h1>
        <p className="text-muted-foreground mt-1">Manage digital library resources for students and instructors</p>
      </div>

      {/* Info Card */}
      <Card className="border-border/50">
        <CardContent className="p-8 text-center">
          <div className="flex h-16 w-16 items-center justify-center rounded-full bg-amber-100 mx-auto mb-4">
            <Library className="h-8 w-8 text-amber-700" />
          </div>
          <h2 className="text-xl font-bold text-foreground mb-2">Digital Library</h2>
          <p className="text-muted-foreground max-w-md mx-auto mb-6">
            Access the full digital library to browse, add, and manage resources including books, articles, videos, and documents.
          </p>
          <Button
            className="bg-primary hover:bg-primary/90"
            onClick={() => navigate('library')}
          >
            <BookOpen className="h-4 w-4 mr-2" />
            Open Library
            <ExternalLink className="h-4 w-4 ml-2" />
          </Button>
        </CardContent>
      </Card>

      {/* Quick Stats */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
        <Card className="border-border/50">
          <CardContent className="p-4 text-center">
            <BookOpen className="h-6 w-6 text-amber-600 mx-auto mb-2" />
            <p className="text-lg font-bold">Books</p>
            <p className="text-xs text-muted-foreground">Browse collection</p>
          </CardContent>
        </Card>
        <Card className="border-border/50">
          <CardContent className="p-4 text-center">
            <FileQuestion className="h-6 w-6 text-emerald-600 mx-auto mb-2" />
            <p className="text-lg font-bold">Articles</p>
            <p className="text-xs text-muted-foreground">Research papers</p>
          </CardContent>
        </Card>
        <Card className="border-border/50">
          <CardContent className="p-4 text-center">
            <Activity className="h-6 w-6 text-rose-600 mx-auto mb-2" />
            <p className="text-lg font-bold">Videos</p>
            <p className="text-xs text-muted-foreground">Watch & learn</p>
          </CardContent>
        </Card>
        <Card className="border-border/50">
          <CardContent className="p-4 text-center">
            <BookMarked className="h-6 w-6 text-violet-600 mx-auto mb-2" />
            <p className="text-lg font-bold">Documents</p>
            <p className="text-xs text-muted-foreground">Download PDFs</p>
          </CardContent>
        </Card>
      </div>
    </div>
  )
}

// ─── Official Certificate Orders Section ────────────────────────────────────

interface CertOrderData {
  id: string
  userId: string
  courseId: string
  enrollmentId: string
  certificateId: string
  type: string
  paymentMethod: string
  paymentRef: string | null
  amountUSD: number
  amountMWK: number
  status: string
  createdAt: string
  reviewedAt: string | null
  adminNote: string | null
  user: {
    id: string
    name: string
    email: string
    phone: string | null
  }
  certificate: {
    id: string
    certificateNumber: string
    type: string
    finalGrade: number
    letterGrade: string | null
    issuedAt: string
    enrollment: {
      course: {
        id: string
        title: string
        category: string
        level: string
        instructor: string
      }
    }
  }
}

function CertOrdersSection() {
  const [orders, setOrders] = useState<CertOrderData[]>([])
  const [stats, setStats] = useState({ total: 0, pending: 0, approved: 0, rejected: 0, totalRevenueMWK: 0 })
  const [loading, setLoading] = useState(true)
  const [filterStatus, setFilterStatus] = useState<string>('all')
  const [processing, setProcessing] = useState<string | null>(null)
  const [adminNote, setAdminNote] = useState('')
  const [rejectDialogOpen, setRejectDialogOpen] = useState(false)
  const [selectedOrderId, setSelectedOrderId] = useState<string | null>(null)

  useEffect(() => {
    fetchOrders()
  }, [])

  const fetchOrders = async () => {
    try {
      const res = await fetch('/api/certificates/orders')
      if (!res.ok) throw new Error('Failed to fetch orders')
      const data = await res.json()
      setOrders(data.orders || [])
      setStats(data.stats || { total: 0, pending: 0, approved: 0, rejected: 0, totalRevenueMWK: 0 })
    } catch (err) {
      console.error('Error fetching cert orders:', err)
    } finally {
      setLoading(false)
    }
  }

  const handleApprove = async (orderId: string) => {
    setProcessing(orderId)
    try {
      const res = await fetch('/api/certificates/orders', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ orderId, action: 'approve' }),
      })
      if (!res.ok) throw new Error('Failed to approve order')
      toast.success('Order approved successfully! The student can now download their official certificate.')
      await fetchOrders()
    } catch (err) {
      toast.error('Failed to approve order')
    } finally {
      setProcessing(null)
    }
  }

  const handleReject = async (orderId: string) => {
    setProcessing(orderId)
    try {
      const res = await fetch('/api/certificates/orders', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ orderId, action: 'reject', adminNote }),
      })
      if (!res.ok) throw new Error('Failed to reject order')
      toast.success('Order rejected.')
      setRejectDialogOpen(false)
      setAdminNote('')
      setSelectedOrderId(null)
      await fetchOrders()
    } catch (err) {
      toast.error('Failed to reject order')
    } finally {
      setProcessing(null)
    }
  }

  const filteredOrders = filterStatus === 'all' ? orders : orders.filter(o => o.status === filterStatus)

  const getStatusBadge = (status: string) => {
    switch (status) {
      case 'pending': return <Badge className="bg-amber-100 text-amber-800 border-amber-200">Pending</Badge>
      case 'approved': return <Badge className="bg-emerald-100 text-emerald-800 border-emerald-200">Approved</Badge>
      case 'rejected': return <Badge className="bg-red-100 text-red-800 border-red-200">Rejected</Badge>
      default: return <Badge variant="outline">{status}</Badge>
    }
  }

  const getPaymentMethodLabel = (method: string) => {
    switch (method) {
      case 'bank_transfer': return 'Bank Transfer'
      case 'airtel_money': return 'Airtel Money'
      case 'tnm_mpamba': return 'TNM Mpamba'
      default: return method
    }
  }

  if (loading) {
    return (
      <div className="space-y-6">
        <Skeleton className="h-10 w-64" />
        <div className="grid grid-cols-1 sm:grid-cols-4 gap-4">
          {[1, 2, 3, 4].map(i => <Skeleton key={i} className="h-24" />)}
        </div>
        <Skeleton className="h-96" />
      </div>
    )
  }

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-2xl font-bold text-foreground flex items-center gap-2">
          <Award className="h-6 w-6 text-amber-600" />
          Official Certificate Orders
        </h2>
        <p className="text-muted-foreground mt-1">
          Manage student orders for official Certificate in Ministry, Diploma in Ministry, Degree in Ministry, and Certificate in Life Coaching
        </p>
      </div>

      {/* Stats Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-4 gap-4">
        <Card className="border-border/50">
          <CardContent className="p-4">
            <div className="flex items-center gap-3">
              <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-amber-100">
                <Clock className="h-5 w-5 text-amber-700" />
              </div>
              <div>
                <p className="text-2xl font-bold">{stats.pending}</p>
                <p className="text-xs text-muted-foreground">Pending</p>
              </div>
            </div>
          </CardContent>
        </Card>
        <Card className="border-border/50">
          <CardContent className="p-4">
            <div className="flex items-center gap-3">
              <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-emerald-100">
                <CheckCircle2 className="h-5 w-5 text-emerald-700" />
              </div>
              <div>
                <p className="text-2xl font-bold">{stats.approved}</p>
                <p className="text-xs text-muted-foreground">Approved</p>
              </div>
            </div>
          </CardContent>
        </Card>
        <Card className="border-border/50">
          <CardContent className="p-4">
            <div className="flex items-center gap-3">
              <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-red-100">
                <XCircle className="h-5 w-5 text-red-700" />
              </div>
              <div>
                <p className="text-2xl font-bold">{stats.rejected}</p>
                <p className="text-xs text-muted-foreground">Rejected</p>
              </div>
            </div>
          </CardContent>
        </Card>
        <Card className="border-border/50">
          <CardContent className="p-4">
            <div className="flex items-center gap-3">
              <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-violet-100">
                <DollarSign className="h-5 w-5 text-violet-700" />
              </div>
              <div>
                <p className="text-2xl font-bold">MK {stats.totalRevenueMWK.toLocaleString()}</p>
                <p className="text-xs text-muted-foreground">Revenue</p>
              </div>
            </div>
          </CardContent>
        </Card>
      </div>

      {/* Filter */}
      <div className="flex items-center gap-2">
        <span className="text-sm text-muted-foreground">Filter:</span>
        {['all', 'pending', 'approved', 'rejected'].map(status => (
          <Button
            key={status}
            variant={filterStatus === status ? 'default' : 'outline'}
            size="sm"
            onClick={() => setFilterStatus(status)}
          >
            {status === 'all' ? 'All' : status.charAt(0).toUpperCase() + status.slice(1)}
          </Button>
        ))}
      </div>

      {/* Orders Table */}
      {filteredOrders.length === 0 ? (
        <Card className="border-border/50">
          <CardContent className="p-12 text-center">
            <Award className="h-12 w-12 text-muted-foreground/30 mx-auto mb-4" />
            <h3 className="text-lg font-semibold mb-2">No Orders Yet</h3>
            <p className="text-muted-foreground text-sm">
              When students order official certificates, their orders will appear here for review.
            </p>
          </CardContent>
        </Card>
      ) : (
        <div className="space-y-4">
          {filteredOrders.map(order => (
            <Card key={order.id} className="border-border/50 overflow-hidden">
              <div className="flex flex-col lg:flex-row">
                {/* Status Indicator */}
                <div className={`lg:w-2 ${
                  order.status === 'pending' ? 'bg-amber-400' :
                  order.status === 'approved' ? 'bg-emerald-400' :
                  'bg-red-400'
                }`} />
                <CardContent className="p-5 flex-1">
                  <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4">
                    <div className="flex-1">
                      {/* Student & Course Info */}
                      <div className="flex items-center gap-2 mb-2">
                        <h3 className="font-semibold text-foreground">
                          {order.certificate.enrollment.course.title}
                        </h3>
                        {getStatusBadge(order.status)}
                      </div>

                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-x-6 gap-y-1 text-sm">
                        <div className="flex items-center gap-2 text-muted-foreground">
                          <span className="font-medium">Student:</span>
                          <span>{order.user.name}</span>
                          <span className="text-xs">({order.user.email})</span>
                        </div>
                        <div className="flex items-center gap-2 text-muted-foreground">
                          <span className="font-medium">Credential:</span>
                          <span>{order.type === 'degree' ? 'Degree in Ministry' : order.type === 'diploma' ? 'Diploma in Ministry' : order.type === 'life_coaching' ? 'Certificate in Life Coaching' : 'Certificate in Ministry'}</span>
                        </div>
                        <div className="flex items-center gap-2 text-muted-foreground">
                          <span className="font-medium">Payment:</span>
                          <span>{getPaymentMethodLabel(order.paymentMethod)}</span>
                          {order.paymentRef && (
                            <Badge variant="outline" className="text-[10px] font-mono">
                              Ref: {order.paymentRef}
                            </Badge>
                          )}
                        </div>
                        <div className="flex items-center gap-2 text-muted-foreground">
                          <span className="font-medium">Amount:</span>
                          <span className="font-semibold text-foreground">${order.amountUSD} / MK {order.amountMWK.toLocaleString()}</span>
                        </div>
                        <div className="flex items-center gap-2 text-muted-foreground">
                          <span className="font-medium">Cert #:</span>
                          <span className="font-mono text-xs">{order.certificate.certificateNumber}</span>
                        </div>
                        <div className="flex items-center gap-2 text-muted-foreground">
                          <span className="font-medium">Grade:</span>
                          <span>{order.certificate.finalGrade}% ({order.certificate.letterGrade})</span>
                        </div>
                        <div className="flex items-center gap-2 text-muted-foreground">
                          <span className="font-medium">Ordered:</span>
                          <span>{formatDate(order.createdAt)}</span>
                        </div>
                        {order.reviewedAt && (
                          <div className="flex items-center gap-2 text-muted-foreground">
                            <span className="font-medium">Reviewed:</span>
                            <span>{formatDate(order.reviewedAt)}</span>
                          </div>
                        )}
                      </div>

                      {order.adminNote && (
                        <div className="mt-2 text-sm bg-muted/50 rounded px-3 py-1.5">
                          <span className="font-medium">Admin Note:</span> {order.adminNote}
                        </div>
                      )}
                    </div>

                    {/* Action Buttons */}
                    {order.status === 'pending' && (
                      <div className="flex items-center gap-2 shrink-0">
                        <Button
                          size="sm"
                          className="bg-emerald-600 hover:bg-emerald-700 text-white"
                          onClick={() => handleApprove(order.id)}
                          disabled={processing === order.id}
                        >
                          {processing === order.id ? (
                            <Loader2 className="h-4 w-4 mr-1 animate-spin" />
                          ) : (
                            <CheckCircle2 className="h-4 w-4 mr-1" />
                          )}
                          Approve
                        </Button>
                        <Button
                          size="sm"
                          variant="destructive"
                          onClick={() => {
                            setSelectedOrderId(order.id)
                            setRejectDialogOpen(true)
                          }}
                          disabled={processing === order.id}
                        >
                          <XCircle className="h-4 w-4 mr-1" />
                          Reject
                        </Button>
                      </div>
                    )}
                  </div>
                </CardContent>
              </div>
            </Card>
          ))}
        </div>
      )}

      {/* Reject Dialog */}
      <Dialog open={rejectDialogOpen} onOpenChange={setRejectDialogOpen}>
        <DialogContent className="z-[9999]">
          <DialogHeader>
            <DialogTitle>Reject Certificate Order</DialogTitle>
            <DialogDescription>
              Please provide a reason for rejecting this order. The student will see this note.
            </DialogDescription>
          </DialogHeader>
          <Textarea
            placeholder="Enter reason for rejection..."
            value={adminNote}
            onChange={(e) => setAdminNote(e.target.value)}
            rows={3}
          />
          <DialogFooter>
            <Button variant="outline" onClick={() => { setRejectDialogOpen(false); setAdminNote(''); setSelectedOrderId(null) }}>
              Cancel
            </Button>
            <Button
              variant="destructive"
              onClick={() => selectedOrderId && handleReject(selectedOrderId)}
              disabled={!adminNote.trim() || processing === selectedOrderId}
            >
              {processing === selectedOrderId ? <Loader2 className="h-4 w-4 mr-1 animate-spin" /> : null}
              Reject Order
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  )
}

// ─── Messages Section (Admin ↔ Instructor) ───────────────────────────────────

interface ChatUser {
  id: string
  name: string
  email: string
  avatar?: string | null
  role?: string
}

interface ChatMessage {
  id: string
  senderId: string
  receiverId?: string | null
  content: string
  isGroup: boolean
  isRead: boolean
  createdAt: string
  sender?: ChatUser
  receiver?: ChatUser | null
}

interface Conversation {
  instructor: ChatUser
  latestMessage: ChatMessage | null
  unreadCount: number
}

interface MessageStats {
  totalMessages: number
  directMessages: number
  groupMessages: number
  unreadDirect: number
  unreadGroup: number
}

function MessagesSection() {
  const { currentUser } = useAppStore()
  const adminId = currentUser?.id || ''

  const [conversations, setConversations] = useState<Conversation[]>([])
  const [selectedInstructorId, setSelectedInstructorId] = useState<string | null>(null)
  const [messages, setMessages] = useState<ChatMessage[]>([])
  const [groupMessages, setGroupMessages] = useState<ChatMessage[]>([])
  const [stats, setStats] = useState<MessageStats | null>(null)
  const [newMessage, setNewMessage] = useState('')
  const [broadcastMessage, setBroadcastMessage] = useState('')
  const [loading, setLoading] = useState(true)
  const [activeTab, setActiveTab] = useState<'direct' | 'broadcast'>('direct')
  const [sending, setSending] = useState(false)
  const [sendingBroadcast, setSendingBroadcast] = useState(false)
  const [search, setSearch] = useState('')

  const messagesEndRef = useRef<HTMLDivElement>(null)

  const fetchConversations = useCallback(async () => {
    if (!adminId) return
    try {
      const res = await fetch(`/api/admin-instructor-messages?action=conversations&adminId=${encodeURIComponent(adminId)}&showAll=true`)
      if (!res.ok) throw new Error('Failed to fetch conversations')
      const data = await res.json()
      setConversations(data.conversations || [])
    } catch (err) {
      console.error('Error fetching conversations:', err)
    }
  }, [adminId])

  const fetchStats = useCallback(async () => {
    if (!adminId) return
    try {
      const res = await fetch(`/api/admin-instructor-messages?action=stats&userId=${encodeURIComponent(adminId)}`)
      if (!res.ok) throw new Error('Failed to fetch stats')
      const data = await res.json()
      setStats(data.stats || null)
    } catch (err) {
      console.error('Error fetching stats:', err)
    }
  }, [adminId])

  const fetchGroupMessages = useCallback(async () => {
    try {
      const res = await fetch('/api/admin-instructor-messages?action=group-messages')
      if (!res.ok) throw new Error('Failed to fetch group messages')
      const data = await res.json()
      setGroupMessages(data.messages || [])
    } catch (err) {
      console.error('Error fetching group messages:', err)
    }
  }, [])

  const fetchMessages = useCallback(async () => {
    if (!adminId || !selectedInstructorId) return
    try {
      const res = await fetch(`/api/admin-instructor-messages?action=messages&userId1=${encodeURIComponent(adminId)}&userId2=${encodeURIComponent(selectedInstructorId)}`)
      if (!res.ok) throw new Error('Failed to fetch messages')
      const data = await res.json()
      setMessages(data.messages || [])
    } catch (err) {
      console.error('Error fetching messages:', err)
    }
  }, [adminId, selectedInstructorId])

  // Initial load
  useEffect(() => {
    let mounted = true
    Promise.all([fetchConversations(), fetchStats(), fetchGroupMessages()]).finally(() => {
      if (mounted) setLoading(false)
    })
    return () => {
      mounted = false
    }
  }, [fetchConversations, fetchStats, fetchGroupMessages])

  // Fetch + mark-read when selecting an instructor
  useEffect(() => {
    if (!adminId || !selectedInstructorId) return
    fetchMessages()
    // Mark messages from that instructor as read
    fetch('/api/admin-instructor-messages', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ action: 'mark-read', receiverId: adminId }),
    })
      .then(() => {
        fetchStats()
        fetchConversations()
      })
      .catch((err) => console.error('Error marking messages as read:', err))
  }, [adminId, selectedInstructorId, fetchMessages, fetchStats, fetchConversations])

  // Poll messages every 5 seconds
  useEffect(() => {
    if (!selectedInstructorId) return
    const interval = setInterval(() => {
      fetchMessages()
    }, 5000)
    return () => clearInterval(interval)
  }, [selectedInstructorId, fetchMessages])

  // Poll stats + conversations every 10s
  useEffect(() => {
    const interval = setInterval(() => {
      fetchStats()
      fetchConversations()
    }, 10000)
    return () => clearInterval(interval)
  }, [fetchStats, fetchConversations])

  // Auto-scroll on new messages
  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' })
  }, [messages])

  const handleSend = async () => {
    const content = newMessage.trim()
    if (!content || !selectedInstructorId || !adminId) return
    setSending(true)
    try {
      const res = await fetch('/api/admin-instructor-messages', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'send', senderId: adminId, receiverId: selectedInstructorId, content }),
      })
      if (!res.ok) throw new Error('Failed to send message')
      setNewMessage('')
      await fetchMessages()
      fetchConversations()
      fetchStats()
    } catch (err) {
      console.error(err)
      toast.error('Failed to send message')
    } finally {
      setSending(false)
    }
  }

  const handleSendBroadcast = async () => {
    const content = broadcastMessage.trim()
    if (!content || !adminId) return
    setSendingBroadcast(true)
    try {
      const res = await fetch('/api/admin-instructor-messages', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'send-group', senderId: adminId, content }),
      })
      if (!res.ok) throw new Error('Failed to send broadcast')
      toast.success('Broadcast sent to all instructors')
      setBroadcastMessage('')
      await fetchGroupMessages()
      fetchStats()
    } catch (err) {
      console.error(err)
      toast.error('Failed to send broadcast')
    } finally {
      setSendingBroadcast(false)
    }
  }

  const selectedInstructor = conversations.find((c) => c.instructor.id === selectedInstructorId)?.instructor || null
  const filteredConversations = conversations.filter(
    (c) =>
      !search ||
      c.instructor.name.toLowerCase().includes(search.toLowerCase()) ||
      c.instructor.email.toLowerCase().includes(search.toLowerCase())
  )

  if (loading) {
    return (
      <div className="space-y-6">
        <Skeleton className="h-10 w-64" />
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
          {[1, 2, 3, 4].map((i) => (
            <Skeleton key={i} className="h-24" />
          ))}
        </div>
        <Skeleton className="h-96" />
      </div>
    )
  }

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-2xl font-bold text-foreground flex items-center gap-2">
          <MessageSquare className="h-6 w-6 text-primary" />
          Admin ↔ Instructor Messages
        </h2>
        <p className="text-muted-foreground mt-1">
          Communicate directly with instructors or broadcast announcements to all instructors.
        </p>
      </div>

      {/* Stats Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-5 gap-4">
        <Card className="border-border/50">
          <CardContent className="p-4">
            <div className="flex items-center gap-3">
              <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-primary/10">
                <MessageSquare className="h-5 w-5 text-primary" />
              </div>
              <div>
                <p className="text-2xl font-bold">{stats?.totalMessages ?? 0}</p>
                <p className="text-xs text-muted-foreground">Total Messages</p>
              </div>
            </div>
          </CardContent>
        </Card>
        <Card className="border-border/50">
          <CardContent className="p-4">
            <div className="flex items-center gap-3">
              <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-emerald-100">
                <Mail className="h-5 w-5 text-emerald-700" />
              </div>
              <div>
                <p className="text-2xl font-bold">{stats?.directMessages ?? 0}</p>
                <p className="text-xs text-muted-foreground">Direct</p>
              </div>
            </div>
          </CardContent>
        </Card>
        <Card className="border-border/50">
          <CardContent className="p-4">
            <div className="flex items-center gap-3">
              <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-violet-100">
                <Megaphone className="h-5 w-5 text-violet-700" />
              </div>
              <div>
                <p className="text-2xl font-bold">{stats?.groupMessages ?? 0}</p>
                <p className="text-xs text-muted-foreground">Broadcasts</p>
              </div>
            </div>
          </CardContent>
        </Card>
        <Card className="border-border/50">
          <CardContent className="p-4">
            <div className="flex items-center gap-3">
              <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-amber-100">
                <Mail className="h-5 w-5 text-amber-700" />
              </div>
              <div>
                <p className="text-2xl font-bold">{stats?.unreadDirect ?? 0}</p>
                <p className="text-xs text-muted-foreground">Unread Direct</p>
              </div>
            </div>
          </CardContent>
        </Card>
        <Card className="border-border/50">
          <CardContent className="p-4">
            <div className="flex items-center gap-3">
              <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-rose-100">
                <Megaphone className="h-5 w-5 text-rose-700" />
              </div>
              <div>
                <p className="text-2xl font-bold">{stats?.unreadGroup ?? 0}</p>
                <p className="text-xs text-muted-foreground">Unread Broadcast</p>
              </div>
            </div>
          </CardContent>
        </Card>
      </div>

      <Tabs value={activeTab} onValueChange={(v) => setActiveTab(v as 'direct' | 'broadcast')}>
        <TabsList>
          <TabsTrigger value="direct" className="flex items-center gap-2">
            <Mail className="h-4 w-4" /> Direct Messages
          </TabsTrigger>
          <TabsTrigger value="broadcast" className="flex items-center gap-2">
            <Megaphone className="h-4 w-4" /> Broadcast
          </TabsTrigger>
        </TabsList>

        {/* Direct Messages Tab */}
        <TabsContent value="direct" className="mt-4">
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
            {/* Instructor List */}
            <Card className="border-border/50 lg:col-span-1">
              <CardHeader className="pb-3">
                <CardTitle className="text-base flex items-center gap-2">
                  <Users className="h-4 w-4" /> Instructors
                </CardTitle>
                <div className="relative mt-2">
                  <Search className="absolute left-2.5 top-2.5 h-4 w-4 text-muted-foreground" />
                  <Input
                    placeholder="Search instructors..."
                    value={search}
                    onChange={(e) => setSearch(e.target.value)}
                    className="pl-8 h-9"
                  />
                </div>
              </CardHeader>
              <CardContent className="p-0">
                <ScrollArea className="h-[480px]">
                  {filteredConversations.length === 0 ? (
                    <div className="p-6 text-center text-sm text-muted-foreground">
                      No instructors found.
                    </div>
                  ) : (
                    <div className="px-2 pb-2 space-y-1">
                      {filteredConversations.map((conv) => (
                        <button
                          key={conv.instructor.id}
                          onClick={() => setSelectedInstructorId(conv.instructor.id)}
                          className={`w-full text-left p-3 rounded-lg flex items-start gap-3 transition-colors ${
                            selectedInstructorId === conv.instructor.id
                              ? 'bg-primary/10 border border-primary/20'
                              : 'hover:bg-muted/60 border border-transparent'
                          }`}
                        >
                          <Avatar className="h-10 w-10 shrink-0">
                            <AvatarImage src={conv.instructor.avatar || undefined} />
                            <AvatarFallback className="bg-emerald-100 text-emerald-700 text-xs font-semibold">
                              {getInitials(conv.instructor.name)}
                            </AvatarFallback>
                          </Avatar>
                          <div className="flex-1 min-w-0">
                            <div className="flex items-center justify-between gap-2">
                              <p className="text-sm font-medium truncate">{conv.instructor.name}</p>
                              {conv.unreadCount > 0 && (
                                <Badge className="bg-rose-500 text-white text-[10px] px-1.5 h-5 shrink-0">
                                  {conv.unreadCount}
                                </Badge>
                              )}
                            </div>
                            <p className="text-xs text-muted-foreground truncate mt-0.5">
                              {conv.latestMessage?.content || 'No messages yet'}
                            </p>
                          </div>
                        </button>
                      ))}
                    </div>
                  )}
                </ScrollArea>
              </CardContent>
            </Card>

            {/* Chat Window */}
            <Card className="border-border/50 lg:col-span-2 flex flex-col">
              {!selectedInstructor ? (
                <CardContent className="p-12 text-center">
                  <MessageSquare className="h-12 w-12 text-muted-foreground/30 mx-auto mb-4" />
                  <h3 className="text-lg font-semibold mb-2">Select an Instructor</h3>
                  <p className="text-muted-foreground text-sm">
                    Choose an instructor from the list to start a conversation.
                  </p>
                </CardContent>
              ) : (
                <>
                  <CardHeader className="pb-3 border-b border-border/50">
                    <div className="flex items-center gap-3">
                      <Avatar className="h-10 w-10">
                        <AvatarImage src={selectedInstructor.avatar || undefined} />
                        <AvatarFallback className="bg-emerald-100 text-emerald-700 text-xs font-semibold">
                          {getInitials(selectedInstructor.name)}
                        </AvatarFallback>
                      </Avatar>
                      <div className="flex-1 min-w-0">
                        <p className="font-semibold truncate">{selectedInstructor.name}</p>
                        <p className="text-xs text-muted-foreground truncate">{selectedInstructor.email}</p>
                      </div>
                    </div>
                  </CardHeader>
                  <CardContent className="p-0 flex-1">
                    <ScrollArea className="h-[400px] p-4">
                      <div className="space-y-3">
                        {messages.length === 0 ? (
                          <div className="text-center py-12 text-sm text-muted-foreground">
                            No messages yet. Start the conversation below.
                          </div>
                        ) : (
                          messages.map((msg) => {
                            const isMine = msg.senderId === adminId
                            return (
                              <div
                                key={msg.id}
                                className={`flex ${isMine ? 'justify-end' : 'justify-start'}`}
                              >
                                <div className={`max-w-[75%] rounded-2xl px-4 py-2 ${
                                  isMine
                                    ? 'bg-primary text-primary-foreground rounded-br-md'
                                    : 'bg-muted text-foreground rounded-bl-md'
                                }`}>
                                  <p className="text-sm whitespace-pre-wrap break-words">{msg.content}</p>
                                  <p className={`text-[10px] mt-1 ${isMine ? 'text-primary-foreground/70' : 'text-muted-foreground'}`}>
                                    {new Date(msg.createdAt).toLocaleString()}
                                  </p>
                                </div>
                              </div>
                            )
                          })
                        )}
                        <div ref={messagesEndRef} />
                      </div>
                    </ScrollArea>
                  </CardContent>
                  <div className="p-3 border-t border-border/50 flex gap-2">
                    <Input
                      placeholder="Type a message..."
                      value={newMessage}
                      onChange={(e) => setNewMessage(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter' && !e.shiftKey) {
                          e.preventDefault()
                          handleSend()
                        }
                      }}
                      disabled={sending}
                    />
                    <Button onClick={handleSend} disabled={sending || !newMessage.trim()}>
                      {sending ? <Loader2 className="h-4 w-4 mr-1 animate-spin" /> : <Send className="h-4 w-4 mr-1" />}
                      Send
                    </Button>
                  </div>
                </>
              )}
            </Card>
          </div>
        </TabsContent>

        {/* Broadcast Tab */}
        <TabsContent value="broadcast" className="mt-4">
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            {/* Broadcast Composer */}
            <Card className="border-violet-200/50 bg-gradient-to-br from-violet-50/50 to-card dark:from-violet-950/20 dark:to-card">
              <CardHeader>
                <div className="flex items-center gap-3">
                  <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-violet-100 text-violet-700 dark:bg-violet-900/40 dark:text-violet-400">
                    <Megaphone className="h-5 w-5" />
                  </div>
                  <div>
                    <CardTitle className="text-lg">Broadcast to All Instructors</CardTitle>
                    <CardDescription>Send a single message to every instructor</CardDescription>
                  </div>
                </div>
              </CardHeader>
              <CardContent className="space-y-4">
                <div>
                  <Label htmlFor="broadcast" className="text-sm font-medium mb-1.5 block">
                    Message
                  </Label>
                  <Textarea
                    id="broadcast"
                    placeholder="Type your announcement to all instructors..."
                    value={broadcastMessage}
                    onChange={(e) => setBroadcastMessage(e.target.value)}
                    rows={6}
                  />
                </div>
                <div className="flex items-center justify-between">
                  <p className="text-xs text-muted-foreground">
                    Recipients: <span className="font-medium">{conversations.length} instructor(s)</span>
                  </p>
                  <Button
                    onClick={handleSendBroadcast}
                    disabled={sendingBroadcast || !broadcastMessage.trim()}
                    className="bg-violet-600 hover:bg-violet-700 text-white"
                  >
                    {sendingBroadcast ? <Loader2 className="h-4 w-4 mr-1 animate-spin" /> : <Send className="h-4 w-4 mr-1" />}
                    Send Broadcast
                  </Button>
                </div>
              </CardContent>
            </Card>

            {/* Broadcast History */}
            <Card className="border-border/50">
              <CardHeader className="pb-3">
                <CardTitle className="text-base">Broadcast History</CardTitle>
                <CardDescription>Recent messages sent to all instructors</CardDescription>
              </CardHeader>
              <CardContent className="p-0">
                <ScrollArea className="h-[460px]">
                  {groupMessages.length === 0 ? (
                    <div className="p-6 text-center text-sm text-muted-foreground">
                      No broadcasts yet.
                    </div>
                  ) : (
                    <div className="px-3 pb-3 space-y-3">
                      {groupMessages.map((msg) => {
                        const isMine = msg.senderId === adminId
                        return (
                          <div key={msg.id} className="border border-border/50 rounded-lg p-3 bg-muted/30">
                            <div className="flex items-center gap-2 mb-2">
                              <Avatar className="h-7 w-7">
                                <AvatarImage src={msg.sender?.avatar || undefined} />
                                <AvatarFallback className="bg-primary/10 text-primary text-[10px] font-semibold">
                                  {getInitials(msg.sender?.name || '?')}
                                </AvatarFallback>
                              </Avatar>
                              <div className="flex-1 min-w-0">
                                <p className="text-xs font-medium truncate">
                                  {msg.sender?.name || 'Unknown'}
                                  {isMine && <span className="text-muted-foreground ml-1">(You)</span>}
                                </p>
                                <p className="text-[10px] text-muted-foreground">
                                  {new Date(msg.createdAt).toLocaleString()}
                                </p>
                              </div>
                              <Badge className="bg-violet-100 text-violet-700 border-violet-200 text-[10px]">
                                <Megaphone className="h-3 w-3 mr-1" /> Broadcast
                              </Badge>
                            </div>
                            <p className="text-sm whitespace-pre-wrap break-words">{msg.content}</p>
                          </div>
                        )
                      })}
                    </div>
                  )}
                </ScrollArea>
              </CardContent>
            </Card>
          </div>
        </TabsContent>
      </Tabs>
    </div>
  )
}

// ─── Donations Section ───────────────────────────────────────────────────────

interface Donation {
  id: string
  donorName: string
  donorEmail: string
  amount: number
  currency: string
  amountMWK: number
  message?: string | null
  paymentMethod: string
  status: string
  createdAt: string
}

interface DonationStats {
  totalDonations: number
  totalAmountUSD: number
  totalAmountMWK: number
  pendingCount: number
  confirmedCount: number
  failedCount: number
  byPaymentMethod: Array<{ method: string; count: number; totalUSD: number }>
}

function formatUSD(amount: number) {
  return `$${amount.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`
}

function formatMWK(amount: number) {
  return `MK ${Math.round(amount).toLocaleString('en-US')}`
}

function DonationsSection() {
  const [donations, setDonations] = useState<Donation[]>([])
  const [stats, setStats] = useState<DonationStats | null>(null)
  const [loading, setLoading] = useState(true)
  const [statusFilter, setStatusFilter] = useState<string>('all')
  const [processing, setProcessing] = useState<string | null>(null)

  const fetchDonations = useCallback(async () => {
    try {
      const url =
        statusFilter === 'all'
          ? '/api/donations?action=list'
          : `/api/donations?action=list&status=${encodeURIComponent(statusFilter)}`
      const res = await fetch(url)
      if (!res.ok) throw new Error('Failed to fetch donations')
      const data = await res.json()
      setDonations(data.donations || [])
    } catch (err) {
      console.error('Error fetching donations:', err)
    }
  }, [statusFilter])

  const fetchStats = useCallback(async () => {
    try {
      const res = await fetch('/api/donations?action=stats')
      if (!res.ok) throw new Error('Failed to fetch donation stats')
      const data = await res.json()
      setStats(data.stats || null)
    } catch (err) {
      console.error('Error fetching donation stats:', err)
    }
  }, [])

  useEffect(() => {
    Promise.all([fetchDonations(), fetchStats()]).finally(() => setLoading(false))
  }, [fetchDonations, fetchStats])

  const handleUpdateStatus = async (donationId: string, status: 'confirmed' | 'failed') => {
    setProcessing(donationId)
    try {
      const res = await fetch('/api/donations', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'update-status', donationId, status }),
      })
      if (!res.ok) throw new Error('Failed to update status')
      toast.success(`Donation marked as ${status}`)
      await Promise.all([fetchDonations(), fetchStats()])
    } catch (err) {
      console.error(err)
      toast.error('Failed to update donation status')
    } finally {
      setProcessing(null)
    }
  }

  const getStatusBadge = (status: string) => {
    switch (status) {
      case 'pending':
        return <Badge className="bg-amber-100 text-amber-800 border-amber-200">Pending</Badge>
      case 'confirmed':
        return <Badge className="bg-emerald-100 text-emerald-800 border-emerald-200">Confirmed</Badge>
      case 'failed':
        return <Badge className="bg-red-100 text-red-800 border-red-200">Failed</Badge>
      default:
        return <Badge variant="outline">{status}</Badge>
    }
  }

  const getPaymentMethodLabel = (method: string) => {
    switch (method) {
      case 'bank_transfer':
        return 'Bank Transfer'
      case 'airtel_money':
        return 'Airtel Money'
      case 'tnm_mpamba':
        return 'TNM Mpamba'
      default:
        return method
    }
  }

  if (loading) {
    return (
      <div className="space-y-6">
        <Skeleton className="h-10 w-64" />
        <div className="grid grid-cols-2 lg:grid-cols-3 gap-4">
          {[1, 2, 3, 4, 5, 6].map((i) => (
            <Skeleton key={i} className="h-24" />
          ))}
        </div>
        <Skeleton className="h-96" />
      </div>
    )
  }

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-2xl font-bold text-foreground flex items-center gap-2">
          <Heart className="h-6 w-6 text-rose-600" />
          Donations
        </h2>
        <p className="text-muted-foreground mt-1">
          Track and manage donations contributed by supporters of the institute.
        </p>
      </div>

      {/* Stats Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-3 gap-4">
        <Card className="border-border/50">
          <CardContent className="p-4">
            <div className="flex items-center gap-3">
              <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-rose-100">
                <Heart className="h-5 w-5 text-rose-700" />
              </div>
              <div>
                <p className="text-2xl font-bold">{stats?.totalDonations ?? 0}</p>
                <p className="text-xs text-muted-foreground">Total Donations</p>
              </div>
            </div>
          </CardContent>
        </Card>
        <Card className="border-border/50">
          <CardContent className="p-4">
            <div className="flex items-center gap-3">
              <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-emerald-100">
                <DollarSign className="h-5 w-5 text-emerald-700" />
              </div>
              <div>
                <p className="text-2xl font-bold">{formatUSD(stats?.totalAmountUSD ?? 0)}</p>
                <p className="text-xs text-muted-foreground">Total USD</p>
              </div>
            </div>
          </CardContent>
        </Card>
        <Card className="border-border/50">
          <CardContent className="p-4">
            <div className="flex items-center gap-3">
              <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-violet-100">
                <DollarSign className="h-5 w-5 text-violet-700" />
              </div>
              <div>
                <p className="text-2xl font-bold">{formatMWK(stats?.totalAmountMWK ?? 0)}</p>
                <p className="text-xs text-muted-foreground">Total MWK</p>
              </div>
            </div>
          </CardContent>
        </Card>
        <Card className="border-border/50">
          <CardContent className="p-4">
            <div className="flex items-center gap-3">
              <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-amber-100">
                <Clock className="h-5 w-5 text-amber-700" />
              </div>
              <div>
                <p className="text-2xl font-bold">{stats?.pendingCount ?? 0}</p>
                <p className="text-xs text-muted-foreground">Pending</p>
              </div>
            </div>
          </CardContent>
        </Card>
        <Card className="border-border/50">
          <CardContent className="p-4">
            <div className="flex items-center gap-3">
              <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-emerald-100">
                <CheckCircle2 className="h-5 w-5 text-emerald-700" />
              </div>
              <div>
                <p className="text-2xl font-bold">{stats?.confirmedCount ?? 0}</p>
                <p className="text-xs text-muted-foreground">Confirmed</p>
              </div>
            </div>
          </CardContent>
        </Card>
        <Card className="border-border/50">
          <CardContent className="p-4">
            <div className="flex items-center gap-3">
              <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-red-100">
                <XCircle className="h-5 w-5 text-red-700" />
              </div>
              <div>
                <p className="text-2xl font-bold">{stats?.failedCount ?? 0}</p>
                <p className="text-xs text-muted-foreground">Failed</p>
              </div>
            </div>
          </CardContent>
        </Card>
      </div>

      {/* Payment Method Breakdown */}
      {stats && stats.byPaymentMethod.length > 0 && (
        <Card className="border-border/50">
          <CardHeader className="pb-3">
            <CardTitle className="text-base">Breakdown by Payment Method</CardTitle>
          </CardHeader>
          <CardContent>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              {stats.byPaymentMethod.map((m) => (
                <div key={m.method} className="border border-border/50 rounded-lg p-3">
                  <p className="text-sm font-medium">{getPaymentMethodLabel(m.method)}</p>
                  <p className="text-2xl font-bold mt-1">{m.count}</p>
                  <p className="text-xs text-muted-foreground">{formatUSD(m.totalUSD)}</p>
                </div>
              ))}
            </div>
          </CardContent>
        </Card>
      )}

      {/* Filter */}
      <div className="flex items-center gap-2 flex-wrap">
        <span className="text-sm text-muted-foreground">Filter:</span>
        {['all', 'pending', 'confirmed', 'failed'].map((status) => (
          <Button
            key={status}
            variant={statusFilter === status ? 'default' : 'outline'}
            size="sm"
            onClick={() => setStatusFilter(status)}
          >
            {status === 'all' ? 'All' : status.charAt(0).toUpperCase() + status.slice(1)}
          </Button>
        ))}
      </div>

      {/* Donations Table */}
      <Card className="border-border/50">
        <CardHeader className="pb-3">
          <CardTitle className="text-base">All Donations</CardTitle>
        </CardHeader>
        <CardContent className="p-0">
          {donations.length === 0 ? (
            <div className="p-12 text-center">
              <Heart className="h-12 w-12 text-muted-foreground/30 mx-auto mb-4" />
              <h3 className="text-lg font-semibold mb-2">No Donations Yet</h3>
              <p className="text-muted-foreground text-sm">
                When supporters contribute, their donations will appear here.
              </p>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Donor</TableHead>
                    <TableHead>Amount</TableHead>
                    <TableHead>Payment Method</TableHead>
                    <TableHead>Status</TableHead>
                    <TableHead>Date</TableHead>
                    <TableHead>Message</TableHead>
                    <TableHead className="text-right">Actions</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {donations.map((donation) => (
                    <TableRow key={donation.id}>
                      <TableCell>
                        <div>
                          <p className="font-medium text-sm">{donation.donorName}</p>
                          <p className="text-xs text-muted-foreground">{donation.donorEmail}</p>
                        </div>
                      </TableCell>
                      <TableCell>
                        <div>
                          <p className="font-semibold text-sm">{formatUSD(donation.amount)}</p>
                          <p className="text-xs text-muted-foreground">{formatMWK(donation.amountMWK)}</p>
                        </div>
                      </TableCell>
                      <TableCell className="text-sm">{getPaymentMethodLabel(donation.paymentMethod)}</TableCell>
                      <TableCell>{getStatusBadge(donation.status)}</TableCell>
                      <TableCell className="text-sm text-muted-foreground">{formatDate(donation.createdAt)}</TableCell>
                      <TableCell className="text-sm text-muted-foreground max-w-xs">
                        <p className="truncate">{donation.message || '—'}</p>
                      </TableCell>
                      <TableCell className="text-right">
                        {donation.status === 'pending' ? (
                          <div className="flex items-center justify-end gap-2">
                            <Button
                              size="sm"
                              className="bg-emerald-600 hover:bg-emerald-700 text-white h-8"
                              onClick={() => handleUpdateStatus(donation.id, 'confirmed')}
                              disabled={processing === donation.id}
                            >
                              {processing === donation.id ? (
                                <Loader2 className="h-3.5 w-3.5 mr-1 animate-spin" />
                              ) : (
                                <CheckCircle2 className="h-3.5 w-3.5 mr-1" />
                              )}
                              Confirm
                            </Button>
                            <Button
                              size="sm"
                              variant="destructive"
                              className="h-8"
                              onClick={() => handleUpdateStatus(donation.id, 'failed')}
                              disabled={processing === donation.id}
                            >
                              <XCircle className="h-3.5 w-3.5 mr-1" />
                              Failed
                            </Button>
                          </div>
                        ) : (
                          <span className="text-xs text-muted-foreground">—</span>
                        )}
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  )
}

// ─── Settings Section ────────────────────────────────────────────────────────

// The applyThemeStyleTag helper lives in ThemeApplier.tsx and is imported
// there so both the SettingsSection (on save) and the ThemeApplier (on page
// load) use the EXACT SAME injection logic — a single <style id="theme-overrides">
// tag with :root + .dark rules. This avoids the inline-style-specificity bug
// where light-mode inline styles would override dark-mode .dark rules.

// A clickable theme-preset swatch used in the Website Theme editor card.
function ThemePresetButton({
  id,
  name,
  primary,
  accent,
  background,
  selected,
  onSelect,
}: {
  id: string
  name: string
  primary: string
  accent: string
  background: string
  selected: boolean
  onSelect: (id: string) => void
}) {
  return (
    <button
      type="button"
      onClick={() => onSelect(id)}
      className={`relative flex items-center gap-2.5 p-2.5 rounded-lg border text-left transition-all hover:shadow-sm ${
        selected
          ? 'border-primary ring-2 ring-primary/30 bg-primary/5'
          : 'border-border hover:border-primary/40'
      }`}
      aria-pressed={selected}
    >
      <span className="flex -space-x-1.5 shrink-0">
        <span className="h-5 w-5 rounded-full border-2 border-white dark:border-card shadow-sm" style={{ backgroundColor: primary }} />
        <span className="h-5 w-5 rounded-full border-2 border-white dark:border-card shadow-sm" style={{ backgroundColor: accent }} />
        <span className="h-5 w-5 rounded-full border-2 border-white dark:border-card shadow-sm" style={{ backgroundColor: background }} />
      </span>
      <span className="text-xs font-medium text-foreground truncate flex-1">{name}</span>
      {selected && <Check className="h-3.5 w-3.5 text-primary shrink-0" />}
    </button>
  )
}

function SettingsSection() {
  const [settings, setSettings] = useState<SiteSetting[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [saving, setSaving] = useState(false)
  const [saveSuccess, setSaveSuccess] = useState(false)

  // Form state
  const [formFields, setFormFields] = useState<Record<string, string>>({})

  // Certificate signature & seal state
  const [certificateSignature, setCertificateSignature] = useState<string>('')
  const [certificateSeal, setCertificateSeal] = useState<string>('')
  const [directorName, setDirectorName] = useState<string>('')
  const [directorTitle, setDirectorTitle] = useState<string>('')
  const [certSaving, setCertSaving] = useState(false)
  const [certSaveSuccess, setCertSaveSuccess] = useState(false)
  const [uploadingSignature, setUploadingSignature] = useState(false)
  const [uploadingSeal, setUploadingSeal] = useState(false)

  // Website content editor state (per-section save)
  const [websiteSaving, setWebsiteSaving] = useState<string | null>(null)
  const [websiteSuccess, setWebsiteSuccess] = useState<string | null>(null)

  // WhatsApp widget settings state
  const [whatsappEnabled, setWhatsappEnabled] = useState(false)
  const [whatsappNumber, setWhatsappNumber] = useState('')
  const [whatsappMessage, setWhatsappMessage] = useState('')
  const [whatsappLabel, setWhatsappLabel] = useState('')
  const [whatsappSaving, setWhatsappSaving] = useState(false)
  const [whatsappSuccess, setWhatsappSuccess] = useState(false)

  // Live chat widget toggle state
  const [livechatEnabled, setLivechatEnabled] = useState(true)
  const [livechatSaving, setLivechatSaving] = useState(false)
  const [livechatSuccess, setLivechatSuccess] = useState(false)

  // External chatbot / live-chat embed code state
  const [externalChatEnabled, setExternalChatEnabled] = useState(false)
  const [externalChatType, setExternalChatType] = useState('chatbot')
  const [externalChatCode, setExternalChatCode] = useState('')
  const [externalChatSaving, setExternalChatSaving] = useState(false)
  const [externalChatSuccess, setExternalChatSuccess] = useState(false)

  // Store URL setting state
  const [storeUrl, setStoreUrl] = useState('')
  const [storeSaving, setStoreSaving] = useState(false)
  const [storeSuccess, setStoreSuccess] = useState(false)

  // Donation payment details state — the bank account and mobile-money
  // numbers that donors see on the public Donate page. Saved to SiteSetting
  // and consumed by DonationPage.tsx via /api/settings.
  const DEFAULT_DONATION_FIELDS = {
    donation_bank_name: 'National Bank of Malawi',
    donation_account_name: 'DreamCraft Christian Institute',
    donation_account_number: '7123456789',
    donation_airtel_number: '+265 888 123 456',
    donation_airtel_name: 'DreamCraft Christian Institute',
    donation_tnm_number: '+265 999 123 456',
    donation_tnm_name: 'DreamCraft Christian Institute',
    donation_mwk_rate: '1750',
  }
  const [donationFields, setDonationFields] = useState<Record<string, string>>(DEFAULT_DONATION_FIELDS)
  const [donationSaving, setDonationSaving] = useState(false)
  const [donationSuccess, setDonationSuccess] = useState(false)

  // Footer & contact info state — everything shown in the website footer's
  // "Contact Us" section and the bottom bar. Consumed by Footer.tsx via
  // /api/settings. Blank contact_phone falls back to "24/7 Support Available"
  // and blank footer_text to an automatic © year line in the Footer component.
  const DEFAULT_FOOTER_FIELDS = {
    footer_country: 'Malawi, Africa',
    contact_email: 'info@dreamcraftinstitute.org',
    contact_phone: '',
    footer_description:
      'Free, accessible online Christian education and training, nurturing believers to grow in skill, deepen in faith, and amplify their influence.',
    footer_tagline: 'Free Christian Education for All · Equipping Believers Worldwide',
    footer_text: '',
    social_facebook: 'https://www.facebook.com/61581280748513',
  }
  const [footerFields, setFooterFields] = useState<Record<string, string>>(DEFAULT_FOOTER_FIELDS)
  const [footerSaving, setFooterSaving] = useState(false)
  const [footerSuccess, setFooterSuccess] = useState(false)

  // SEO settings state (applies to all pages by default; per-page overrides
  // optional). The SEOApplier component reads these and injects <meta> tags
  // into the document <head> at runtime so the admin can change them without
  // touching layout.tsx or rebuilding.
  const [seoTitle, setSeoTitle] = useState('DreamCraft Christian Institute - Free Online Christian Education')
  const [seoDescription, setSeoDescription] = useState('Free online Christian courses to grow in faith and purpose. Learn anytime, anywhere with DreamCraft Christian Institute\u2019s accessible Bible college education.')
  const [seoKeywords, setSeoKeywords] = useState('Free Christian courses, Christian leadership training, Biblical education online, Free Bible courses, Christian education, Ministry training')
  const [seoOgImage, setSeoOgImage] = useState('/hero-image.png')
  const [seoCanonicalUrl, setSeoCanonicalUrl] = useState('https://www.dreamcraftinstitute.org')
  const [seoRobots, setSeoRobots] = useState('index, follow')
  const [seoAuthor, setSeoAuthor] = useState('DreamCraft Christian Institute')
  const [seoTwitterCard, setSeoTwitterCard] = useState('summary_large_image')
  const [seoGoogleVerification, setSeoGoogleVerification] = useState('')
  const [seoStructuredData, setSeoStructuredData] = useState('')
  const [seoSaving, setSeoSaving] = useState(false)
  const [seoSuccess, setSeoSuccess] = useState(false)
  // Per-page SEO overrides (homepage, about, courses, apply, donate, doctrine, library)
  // Each page can have its own title + description that overrides the global defaults.
  type PageSeoOverride = { title: string; description: string }
  const [seoPageOverrides, setSeoPageOverrides] = useState<Record<string, PageSeoOverride>>({})
  const SEO_PAGES: Array<{ id: string; label: string; path: string }> = [
    { id: 'home', label: 'Homepage', path: '/' },
    { id: 'about', label: 'About Us', path: '/about' },
    { id: 'courses', label: 'Course Catalog', path: '/courses' },
    { id: 'apply', label: 'Apply Now', path: '/apply' },
    { id: 'donate', label: 'Donate', path: '/donate' },
    { id: 'doctrine', label: 'Our Doctrine', path: '/doctrine' },
    { id: 'library', label: 'Digital Library', path: '/library' },
  ]

  // Faculty management state
  const [faculty, setFaculty] = useState<FacultyMember[]>([])
  const [facultyLoading, setFacultyLoading] = useState(true)
  const [facultyName, setFacultyName] = useState('')
  const [facultyTitle, setFacultyTitle] = useState('')
  const [facultyBio, setFacultyBio] = useState('')
  const [facultyImage, setFacultyImage] = useState('')
  const [facultyOrder, setFacultyOrder] = useState(0)
  const [facultyEditingId, setFacultyEditingId] = useState<string | null>(null)
  const [facultySaving, setFacultySaving] = useState(false)
  const facultyImageInputRef = useRef<HTMLInputElement>(null)

  // Website theme editor state
  const [themePreset, setThemePreset] = useState('brand')
  const [themePrimary, setThemePrimary] = useState('#4A1E1E')
  const [themeAccent, setThemeAccent] = useState('#C19A6B')
  const [themeBackground, setThemeBackground] = useState('#F5F0E6')
  const [themeSaving, setThemeSaving] = useState(false)
  const [themeSuccess, setThemeSuccess] = useState(false)

  // Dark mode theme state — the admin can independently customise the night
  // vision colours, exactly like the light mode above. When a preset is chosen,
  // the preset's darkPrimary/darkAccent/darkBackground are loaded here. When
  // "custom" is active, the admin can pick any three hex colours for the dark
  // side. The ThemeApplier sets these on the `.dark` CSS selector at runtime.
  const [darkThemePrimary, setDarkThemePrimary] = useState('#C19A6B')
  const [darkThemeAccent, setDarkThemeAccent] = useState('#4A1E1E')
  const [darkThemeBackground, setDarkThemeBackground] = useState('#1C1410')

  const signatureInputRef = useRef<HTMLInputElement>(null)
  const sealInputRef = useRef<HTMLInputElement>(null)

  // Default settings keys to show in the form
  const settingsConfig = [
    { key: 'institute_name', label: 'Institute Name', type: 'text', placeholder: 'DreamCraft Christian Institute' },
    { key: 'tagline', label: 'Tagline', type: 'text', placeholder: 'Walk in Faith, Grow in Knowledge' },
    { key: 'contact_email', label: 'Contact Email', type: 'text', placeholder: 'info@dreamcraftinstitute.org' },
    { key: 'contact_phone', label: 'Contact Phone', type: 'text', placeholder: '+265 888 123 456' },
    { key: 'address', label: 'Address', type: 'text', placeholder: '123 Faith Avenue, Nairobi, Kenya' },
    { key: 'welcome_message', label: 'Welcome Message', type: 'textarea', placeholder: 'Welcome to DreamCraft Christian Institute...' },
    { key: 'footer_text', label: 'Footer Text', type: 'text', placeholder: '© 2025 DreamCraft Christian Institute' },
    { key: 'social_facebook', label: 'Facebook URL', type: 'text', placeholder: 'https://facebook.com/dreamcraft' },
    { key: 'social_twitter', label: 'Twitter URL', type: 'text', placeholder: 'https://twitter.com/dreamcraft' },
    { key: 'social_youtube', label: 'YouTube URL', type: 'text', placeholder: 'https://youtube.com/dreamcraft' },
  ]

  // Website content editor config — keyed by section for per-section save
  const websiteContentConfig: Array<{ key: string; label: string; type: 'text' | 'textarea'; placeholder: string; section: string }> = [
    // Homepage Hero Section
    { key: 'hero_badge', label: 'Hero Badge', type: 'text', placeholder: '100% Free Online Christian Education', section: 'hero' },
    { key: 'hero_title', label: 'Hero Title', type: 'text', placeholder: 'Grow in Faith, Skill & Purpose', section: 'hero' },
    { key: 'hero_subtitle', label: 'Hero Subtitle', type: 'textarea', placeholder: 'Discover free, world-class Christian education accessible to everyone, everywhere.', section: 'hero' },
    { key: 'hero_cta_primary', label: 'Primary CTA Text', type: 'text', placeholder: 'Get Started', section: 'hero' },
    { key: 'hero_cta_secondary', label: 'Secondary CTA Text', type: 'text', placeholder: 'Learn More', section: 'hero' },
    { key: 'hero_cta_donate', label: 'Donate CTA Text', type: 'text', placeholder: 'Donate Now', section: 'hero' },
    { key: 'hero_background_image', label: 'Background Image URL', type: 'text', placeholder: '/hero-image.png', section: 'hero' },
    // Homepage Features Section
    { key: 'features_title', label: 'Features Title', type: 'text', placeholder: 'Why Choose DreamCraft?', section: 'features' },
    { key: 'features_subtitle', label: 'Features Subtitle', type: 'textarea', placeholder: 'A short paragraph describing the institute highlights.', section: 'features' },
    { key: 'feature_1_title', label: 'Feature 1 Title', type: 'text', placeholder: 'Faith-Based Learning', section: 'features' },
    { key: 'feature_1_description', label: 'Feature 1 Description', type: 'textarea', placeholder: 'Biblically-grounded curriculum...', section: 'features' },
    { key: 'feature_2_title', label: 'Feature 2 Title', type: 'text', placeholder: 'Expert Instructors', section: 'features' },
    { key: 'feature_2_description', label: 'Feature 2 Description', type: 'textarea', placeholder: 'Learn from experienced pastors and educators...', section: 'features' },
    { key: 'feature_3_title', label: 'Feature 3 Title', type: 'text', placeholder: 'Flexible Learning', section: 'features' },
    { key: 'feature_3_description', label: 'Feature 3 Description', type: 'textarea', placeholder: 'Study at your own pace, on your schedule...', section: 'features' },
    { key: 'feature_4_title', label: 'Feature 4 Title', type: 'text', placeholder: 'Certified Programs', section: 'features' },
    { key: 'feature_4_description', label: 'Feature 4 Description', type: 'textarea', placeholder: 'Earn certificates and diplomas...', section: 'features' },
    // Homepage CTA Section
    { key: 'cta_title', label: 'CTA Title', type: 'text', placeholder: 'Ready to Begin Your Journey?', section: 'cta' },
    { key: 'cta_subtitle', label: 'CTA Subtitle', type: 'textarea', placeholder: 'Join thousands of students growing in faith and knowledge.', section: 'cta' },
    { key: 'cta_button_text', label: 'CTA Button Text', type: 'text', placeholder: 'Get Started Today', section: 'cta' },
    { key: 'cta_button_link', label: 'CTA Button Link (page name)', type: 'text', placeholder: 'apply', section: 'cta' },
    // About Page Content
    { key: 'about_title', label: 'About Title', type: 'text', placeholder: 'About DreamCraft Christian Institute', section: 'about' },
    { key: 'about_mission', label: 'Mission Statement', type: 'textarea', placeholder: 'Our mission is to...', section: 'about' },
    { key: 'about_vision', label: 'Vision Statement', type: 'textarea', placeholder: 'Our vision is to...', section: 'about' },
    { key: 'about_history', label: 'History', type: 'textarea', placeholder: 'Founded in...', section: 'about' },
    // Doctrine Page Content
    { key: 'doctrine_title', label: 'Doctrine Title', type: 'text', placeholder: 'Our Doctrine & Beliefs', section: 'doctrine' },
    { key: 'doctrine_intro', label: 'Doctrine Introduction', type: 'textarea', placeholder: 'An introductory paragraph about our statement of faith...', section: 'doctrine' },
    { key: 'doctrine_beliefs', label: 'Core Beliefs (one per line)', type: 'textarea', placeholder: 'We believe in...\nWe believe in...', section: 'doctrine' },
  ]

  const fetchSettings = useCallback(async () => {
    try {
      setLoading(true)
      setError(null)
      const res = await fetch('/api/settings')
      if (!res.ok) throw new Error('Failed to fetch settings')
      const data = await res.json()
      setSettings(data)

      // Initialize form fields from fetched settings.
      // IMPORTANT: when a setting does not yet exist in the database, seed the
      // field with its configured default (the placeholder text) so the admin
      // sees the actual current values and can edit them — rather than empty
      // boxes that only show grey placeholder hints. The admin can then save
      // to persist the defaults (or change them first).
      const fields: Record<string, string> = {}
      settingsConfig.forEach((config) => {
        const existing = data.find((s: SiteSetting) => s.key === config.key)
        fields[config.key] = existing ? existing.value : (config.placeholder ?? '')
      })
      websiteContentConfig.forEach((config) => {
        const existing = data.find((s: SiteSetting) => s.key === config.key)
        fields[config.key] = existing ? existing.value : (config.placeholder ?? '')
      })
      setFormFields(fields)

      // Initialize certificate settings from fetched data
      const sigSetting = data.find((s: SiteSetting) => s.key === 'certificate_signature')
      const sealSetting = data.find((s: SiteSetting) => s.key === 'certificate_seal')
      const nameSetting = data.find((s: SiteSetting) => s.key === 'certificate_director_name')
      const titleSetting = data.find((s: SiteSetting) => s.key === 'certificate_director_title')
      setCertificateSignature(sigSetting ? sigSetting.value : '')
      setCertificateSeal(sealSetting ? sealSetting.value : '')
      setDirectorName(nameSetting ? nameSetting.value : '')
      setDirectorTitle(titleSetting ? titleSetting.value : '')

      // Initialize WhatsApp widget settings from fetched data
      const waEnabled = data.find((s: SiteSetting) => s.key === 'whatsapp_enabled')
      const waNumber = data.find((s: SiteSetting) => s.key === 'whatsapp_number')
      const waMessage = data.find((s: SiteSetting) => s.key === 'whatsapp_prefilled_message')
      const waLabel = data.find((s: SiteSetting) => s.key === 'whatsapp_widget_label')
      setWhatsappEnabled(waEnabled ? waEnabled.value === 'true' : false)
      setWhatsappNumber(waNumber ? waNumber.value : '')
      setWhatsappMessage(waMessage ? waMessage.value : '')
      setWhatsappLabel(waLabel ? waLabel.value : '')

      // Initialize live chat widget toggle (defaults to enabled when unset)
      const lcEnabled = data.find((s: SiteSetting) => s.key === 'livechat_enabled')
      setLivechatEnabled(lcEnabled ? lcEnabled.value === 'true' : true)

      // Initialize external chatbot / live-chat embed code settings
      const exEnabled = data.find((s: SiteSetting) => s.key === 'external_chat_enabled')
      const exType = data.find((s: SiteSetting) => s.key === 'external_chat_type')
      const exCode = data.find((s: SiteSetting) => s.key === 'external_chat_embed')
      setExternalChatEnabled(exEnabled ? exEnabled.value === 'true' : false)
      setExternalChatType(exType ? exType.value : 'chatbot')
      setExternalChatCode(exCode ? exCode.value : '')

      // Initialize store URL setting
      const sUrl = data.find((s: SiteSetting) => s.key === 'store_url')
      setStoreUrl(sUrl ? sUrl.value : '')

      // Initialize donation payment details (fall back to the published
      // defaults so the admin always sees the values currently in effect)
      const settingValue = (key: string) => data.find((s: SiteSetting) => s.key === key)?.value || ''
      const seeded = (key: string) => {
        const v = settingValue(key)
        return v.trim() !== '' ? v : DEFAULT_DONATION_FIELDS[key as keyof typeof DEFAULT_DONATION_FIELDS]
      }
      setDonationFields({
        donation_bank_name: seeded('donation_bank_name'),
        donation_account_name: seeded('donation_account_name'),
        donation_account_number: seeded('donation_account_number'),
        donation_airtel_number: seeded('donation_airtel_number'),
        donation_airtel_name: seeded('donation_airtel_name'),
        donation_tnm_number: seeded('donation_tnm_number'),
        donation_tnm_name: seeded('donation_tnm_name'),
        donation_mwk_rate: seeded('donation_mwk_rate'),
      })

      // Initialize footer & contact fields (blank phone/copyright are valid —
      // the Footer falls back to "24/7 Support Available" / an automatic © line)
      const seededFooter = (key: string) => {
        const v = settingValue(key)
        return v.trim() !== ''
          ? v
          : DEFAULT_FOOTER_FIELDS[key as keyof typeof DEFAULT_FOOTER_FIELDS]
      }
      setFooterFields({
        footer_country: seededFooter('footer_country'),
        contact_email: seededFooter('contact_email'),
        contact_phone: settingValue('contact_phone'),
        footer_description: seededFooter('footer_description'),
        footer_tagline: seededFooter('footer_tagline'),
        footer_text: settingValue('footer_text'),
        social_facebook: seededFooter('social_facebook'),
      })

      // Initialize SEO settings (defaults to the brand identity)
      const seoFind = (key: string) => data.find((s: SiteSetting) => s.key === key)?.value || ''
      if (seoFind('seo_title')) setSeoTitle(seoFind('seo_title'))
      if (seoFind('seo_description')) setSeoDescription(seoFind('seo_description'))
      if (seoFind('seo_keywords')) setSeoKeywords(seoFind('seo_keywords'))
      if (seoFind('seo_og_image')) setSeoOgImage(seoFind('seo_og_image'))
      if (seoFind('seo_canonical_url')) setSeoCanonicalUrl(seoFind('seo_canonical_url'))
      if (seoFind('seo_robots')) setSeoRobots(seoFind('seo_robots'))
      if (seoFind('seo_author')) setSeoAuthor(seoFind('seo_author'))
      if (seoFind('seo_twitter_card')) setSeoTwitterCard(seoFind('seo_twitter_card'))
      if (seoFind('seo_google_verification')) setSeoGoogleVerification(seoFind('seo_google_verification'))
      if (seoFind('seo_structured_data')) setSeoStructuredData(seoFind('seo_structured_data'))
      // Load per-page SEO overrides
      const overrides: Record<string, PageSeoOverride> = {}
      for (const page of SEO_PAGES) {
        const title = seoFind(`seo_page_${page.id}_title`)
        const desc = seoFind(`seo_page_${page.id}_description`)
        if (title || desc) {
          overrides[page.id] = { title, description: desc }
        }
      }
      setSeoPageOverrides(overrides)

      // Initialize website theme settings (defaults to brand identity)
      const tPreset = data.find((s: SiteSetting) => s.key === 'theme_preset')
      const tPrimary = data.find((s: SiteSetting) => s.key === 'theme_primary')
      const tAccent = data.find((s: SiteSetting) => s.key === 'theme_accent')
      const tBg = data.find((s: SiteSetting) => s.key === 'theme_background')
      const tDarkPrimary = data.find((s: SiteSetting) => s.key === 'theme_dark_primary')
      const tDarkAccent = data.find((s: SiteSetting) => s.key === 'theme_dark_accent')
      const tDarkBg = data.find((s: SiteSetting) => s.key === 'theme_dark_background')
      setThemePreset(tPreset ? tPreset.value : 'brand')
      setThemePrimary(tPrimary ? tPrimary.value : '#4A1E1E')
      setThemeAccent(tAccent ? tAccent.value : '#C19A6B')
      setThemeBackground(tBg ? tBg.value : '#F5F0E6')
      // Dark mode theme (night vision) — defaults to the brand dark trio.
      // If a preset was chosen, the preset's dark values take precedence.
      setDarkThemePrimary(tDarkPrimary ? tDarkPrimary.value : '#C19A6B')
      setDarkThemeAccent(tDarkAccent ? tDarkAccent.value : '#4A1E1E')
      setDarkThemeBackground(tDarkBg ? tDarkBg.value : '#1C1410')
      // If a named preset is set, expand its dark-mode colours so the UI
      // shows the preset's dark trio (not stale custom values from a
      // previous session).
      if (tPreset && tPreset.value && tPreset.value !== 'custom') {
        const { PRESETS } = await import('@/lib/theme-presets')
        const found = PRESETS.find((p) => p.id === tPreset.value)
        if (found) {
          setDarkThemePrimary(found.darkPrimary || found.primary)
          setDarkThemeAccent(found.darkAccent || found.accent)
          setDarkThemeBackground(found.darkBackground || '#1C1410')
        }
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load settings')
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    fetchSettings()
  }, [fetchSettings])

  const handleSave = async () => {
    try {
      setSaving(true)
      setSaveSuccess(false)

      // Save all changed settings
      const promises = Object.entries(formFields).map(([key, value]) =>
        fetch('/api/settings', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ key, value }),
        })
      )

      await Promise.all(promises)
      setSaveSuccess(true)
      setTimeout(() => setSaveSuccess(false), 3000)
      fetchSettings()
    } catch (err) {
      console.error(err)
    } finally {
      setSaving(false)
    }
  }

  const updateField = (key: string, value: string) => {
    setFormFields((prev) => ({ ...prev, [key]: value }))
  }

  // Save a single website-content section by section id
  const handleSaveWebsiteSection = async (section: string) => {
    try {
      setWebsiteSaving(section)
      setWebsiteSuccess(null)
      const keys = websiteContentConfig.filter((c) => c.section === section).map((c) => c.key)
      await Promise.all(
        keys.map((key) =>
          fetch('/api/settings', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ key, value: formFields[key] || '' }),
          })
        )
      )
      setWebsiteSuccess(section)
      setTimeout(() => setWebsiteSuccess(null), 3000)
      toast.success('Section saved successfully')
    } catch (err) {
      console.error(err)
      toast.error('Failed to save section')
    } finally {
      setWebsiteSaving(null)
    }
  }

  // Save WhatsApp widget settings
  const handleSaveWhatsApp = async () => {
    try {
      setWhatsappSaving(true)
      setWhatsappSuccess(false)
      // Normalize phone number: keep digits only
      const normalizedNumber = whatsappNumber.replace(/[^0-9]/g, '')
      const entries: Array<{ key: string; value: string }> = [
        { key: 'whatsapp_enabled', value: whatsappEnabled ? 'true' : 'false' },
        { key: 'whatsapp_number', value: normalizedNumber },
        { key: 'whatsapp_prefilled_message', value: whatsappMessage },
        { key: 'whatsapp_widget_label', value: whatsappLabel },
      ]
      await Promise.all(
        entries.map((entry) =>
          fetch('/api/settings', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(entry),
          })
        )
      )
      setWhatsappSuccess(true)
      setWhatsappNumber(normalizedNumber)
      setTimeout(() => setWhatsappSuccess(false), 3000)
      toast.success('WhatsApp widget settings saved')
    } catch (err) {
      console.error(err)
      toast.error('Failed to save WhatsApp settings')
    } finally {
      setWhatsappSaving(false)
    }
  }

  // Save live chat widget toggle
  const handleSaveLiveChat = async () => {
    try {
      setLivechatSaving(true)
      setLivechatSuccess(false)
      await fetch('/api/settings', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ key: 'livechat_enabled', value: livechatEnabled ? 'true' : 'false' }),
      })
      setLivechatSuccess(true)
      setTimeout(() => setLivechatSuccess(false), 3000)
      toast.success(livechatEnabled ? 'Live chat widget enabled' : 'Live chat widget disabled')
    } catch (err) {
      console.error(err)
      toast.error('Failed to save live chat setting')
    } finally {
      setLivechatSaving(false)
    }
  }

  // Save external chatbot / live-chat embed code
  const handleSaveExternalChat = async () => {
    try {
      setExternalChatSaving(true)
      setExternalChatSuccess(false)
      const entries: Array<{ key: string; value: string }> = [
        { key: 'external_chat_enabled', value: externalChatEnabled ? 'true' : 'false' },
        { key: 'external_chat_type', value: externalChatType },
        { key: 'external_chat_embed', value: externalChatCode },
      ]
      await Promise.all(
        entries.map((entry) =>
          fetch('/api/settings', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(entry),
          })
        )
      )
      setExternalChatSuccess(true)
      setTimeout(() => setExternalChatSuccess(false), 3000)
      toast.success(
        externalChatEnabled
          ? 'External chat embed saved — it will appear on all public pages.'
          : 'External chat embed disabled'
      )
    } catch (err) {
      console.error(err)
      toast.error('Failed to save external chat embed')
    } finally {
      setExternalChatSaving(false)
    }
  }

  // Save store URL
  const handleSaveStore = async () => {
    try {
      setStoreSaving(true)
      setStoreSuccess(false)
      await fetch('/api/settings', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ key: 'store_url', value: storeUrl.trim() }),
      })
      setStoreSuccess(true)
      setTimeout(() => setStoreSuccess(false), 3000)
      toast.success('Store link saved')
    } catch (err) {
      console.error(err)
      toast.error('Failed to save store link')
    } finally {
      setStoreSaving(false)
    }
  }

  // Save donation payment details (bank account & mobile-money numbers shown
  // on the public Donate page)
  const handleSaveDonation = async () => {
    try {
      setDonationSaving(true)
      setDonationSuccess(false)
      await Promise.all(
        Object.entries(donationFields).map(([key, value]) =>
          fetch('/api/settings', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ key, value }),
          })
        )
      )
      setDonationSuccess(true)
      setTimeout(() => setDonationSuccess(false), 3000)
      toast.success('Donation payment details saved — the Donate page is updated')
    } catch (err) {
      console.error(err)
      toast.error('Failed to save donation payment details')
    } finally {
      setDonationSaving(false)
    }
  }

  // Save footer & contact info (Contact Us section + bottom bar of the footer)
  const handleSaveFooter = async () => {
    try {
      setFooterSaving(true)
      setFooterSuccess(false)
      await Promise.all(
        Object.entries(footerFields).map(([key, value]) =>
          fetch('/api/settings', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ key, value: value.trim() }),
          })
        )
      )
      setFooterSuccess(true)
      setTimeout(() => setFooterSuccess(false), 3000)
      toast.success('Footer & contact info saved')
    } catch (err) {
      console.error(err)
      toast.error('Failed to save footer & contact info')
    } finally {
      setFooterSaving(false)
    }
  }

  // Fetch faculty members
  const fetchFaculty = useCallback(async () => {
    try {
      setFacultyLoading(true)
      const res = await fetch('/api/faculty')
      if (!res.ok) throw new Error('Failed to fetch faculty')
      const data = await res.json()
      setFaculty(data)
    } catch (err) {
      console.error(err)
    } finally {
      setFacultyLoading(false)
    }
  }, [])

  useEffect(() => {
    fetchFaculty()
  }, [fetchFaculty])

  // Faculty image upload → base64 (reuses the certificate-image pattern)
  const handleFacultyImageUpload = (file: File) => {
    const reader = new FileReader()
    reader.onload = (e) => {
      const base64 = e.target?.result as string
      setFacultyImage(base64)
    }
    reader.readAsDataURL(file)
  }

  // Add or update a faculty member
  const handleSaveFaculty = async () => {
    if (!facultyName.trim() || !facultyTitle.trim()) {
      toast.error('Name and title are required')
      return
    }
    try {
      setFacultySaving(true)
      const isEditing = !!facultyEditingId
      const res = await fetch('/api/faculty', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: isEditing ? 'update' : 'create',
          id: isEditing ? facultyEditingId : undefined,
          name: facultyName.trim(),
          title: facultyTitle.trim(),
          bio: facultyBio.trim(),
          image: facultyImage || null,
          order: facultyOrder,
        }),
      })
      if (!res.ok) throw new Error('Failed to save faculty member')
      // Reset form
      setFacultyName('')
      setFacultyTitle('')
      setFacultyBio('')
      setFacultyImage('')
      setFacultyOrder(0)
      setFacultyEditingId(null)
      toast.success(isEditing ? 'Faculty member updated' : 'Faculty member added')
      fetchFaculty()
    } catch (err) {
      console.error(err)
      toast.error('Failed to save faculty member')
    } finally {
      setFacultySaving(false)
    }
  }

  // Edit a faculty member (loads it into the form)
  const handleEditFaculty = (m: FacultyMember) => {
    setFacultyName(m.name)
    setFacultyTitle(m.title)
    setFacultyBio(m.bio)
    setFacultyImage(m.image ?? '')
    setFacultyOrder(m.order)
    setFacultyEditingId(m.id)
    // Scroll the form into view
    facultyImageInputRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' })
  }

  // Delete a faculty member
  const handleDeleteFaculty = async (id: string) => {
    if (!window.confirm('Remove this faculty member?')) return
    try {
      const res = await fetch('/api/faculty', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'delete', id }),
      })
      if (!res.ok) throw new Error('Failed to delete')
      toast.success('Faculty member removed')
      // If we were editing this one, reset the form
      if (facultyEditingId === id) {
        setFacultyName('')
        setFacultyTitle('')
        setFacultyBio('')
        setFacultyImage('')
        setFacultyOrder(0)
        setFacultyEditingId(null)
      }
      fetchFaculty()
    } catch (err) {
      console.error(err)
      toast.error('Failed to remove faculty member')
    }
  }

  // Cancel editing
  const handleCancelFacultyEdit = () => {
    setFacultyName('')
    setFacultyTitle('')
    setFacultyBio('')
    setFacultyImage('')
    setFacultyOrder(0)
    setFacultyEditingId(null)
  }

  // Save website theme colours
  const handleSaveTheme = async () => {
    try {
      setThemeSaving(true)
      setThemeSuccess(false)
      const entries: Array<{ key: string; value: string }> = [
        { key: 'theme_preset', value: themePreset },
        { key: 'theme_primary', value: themePrimary },
        { key: 'theme_accent', value: themeAccent },
        { key: 'theme_background', value: themeBackground },
        // Dark-mode (night vision) equivalents — saved independently so the
        // admin can customise the dark side separately from the light side.
        { key: 'theme_dark_primary', value: darkThemePrimary },
        { key: 'theme_dark_accent', value: darkThemeAccent },
        { key: 'theme_dark_background', value: darkThemeBackground },
      ]
      await Promise.all(
        entries.map((entry) =>
          fetch('/api/settings', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(entry),
          })
        )
      )
      // Apply the theme immediately to this tab so the admin sees the change
      // without a full reload. Uses a single style tag with :root + .dark
      // rules so the cascade works correctly in both light and dark modes.
      try {
        const { hexToOklch } = await import('@/lib/theme-presets')
        applyThemeStyleTag(themePrimary, themeAccent, themeBackground, darkThemePrimary, darkThemeAccent, darkThemeBackground, hexToOklch)
      } catch {
        // non-critical
      }
      setThemeSuccess(true)
      setTimeout(() => setThemeSuccess(false), 3000)
      toast.success('Website theme saved (light + dark)')
    } catch (err) {
      console.error(err)
      toast.error('Failed to save theme')
    } finally {
      setThemeSaving(false)
    }
  }

  // Reset theme to brand defaults (both light + dark)
  const handleResetTheme = async () => {
    setThemePreset('brand')
    setThemePrimary('#4A1E1E')
    setThemeAccent('#C19A6B')
    setThemeBackground('#F5F0E6')
    // Dark brand defaults
    setDarkThemePrimary('#C19A6B')
    setDarkThemeAccent('#4A1E1E')
    setDarkThemeBackground('#1C1410')
    // Persist the reset
    try {
      await Promise.all(
        [
          { key: 'theme_preset', value: 'brand' },
          { key: 'theme_primary', value: '#4A1E1E' },
          { key: 'theme_accent', value: '#C19A6B' },
          { key: 'theme_background', value: '#F5F0E6' },
          { key: 'theme_dark_primary', value: '#C19A6B' },
          { key: 'theme_dark_accent', value: '#4A1E1E' },
          { key: 'theme_dark_background', value: '#1C1410' },
        ].map((entry) =>
          fetch('/api/settings', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(entry),
          })
        )
      )
      // Restore the CSS variables to brand defaults (light + dark) via the
      // unified style tag.
      const { hexToOklch } = await import('@/lib/theme-presets')
      applyThemeStyleTag('#4A1E1E', '#C19A6B', '#F5F0E6', '#C19A6B', '#4A1E1E', '#1C1410', hexToOklch)
      toast.success('Theme reset to DreamCraft brand defaults (light + dark)')
    } catch {
      toast.error('Failed to reset theme')
    }
  }

  // Apply a preset to the three light colour fields AND the three dark
  // colour fields. Each preset now ships with a tuned dark-mode trio.
  const applyPreset = (presetId: string) => {
    setThemePreset(presetId)
    import('@/lib/theme-presets').then(({ PRESETS }) => {
      const found = PRESETS.find((p) => p.id === presetId)
      if (found) {
        setThemePrimary(found.primary)
        setThemeAccent(found.accent)
        setThemeBackground(found.background)
        // Load the preset's dark-mode colours too — so the night-vision
        // colour pickers below immediately reflect the chosen preset.
        setDarkThemePrimary(found.darkPrimary || found.primary)
        setDarkThemeAccent(found.darkAccent || found.accent)
        setDarkThemeBackground(found.darkBackground || '#1C1410')
      }
    })
  }

  // Save SEO settings (global + per-page overrides).
  const handleSaveSeo = async () => {
    try {
      setSeoSaving(true)
      setSeoSuccess(false)
      const entries: Array<{ key: string; value: string }> = [
        { key: 'seo_title', value: seoTitle },
        { key: 'seo_description', value: seoDescription },
        { key: 'seo_keywords', value: seoKeywords },
        { key: 'seo_og_image', value: seoOgImage },
        { key: 'seo_canonical_url', value: seoCanonicalUrl },
        { key: 'seo_robots', value: seoRobots },
        { key: 'seo_author', value: seoAuthor },
        { key: 'seo_twitter_card', value: seoTwitterCard },
        { key: 'seo_google_verification', value: seoGoogleVerification },
        { key: 'seo_structured_data', value: seoStructuredData },
      ]
      // Add per-page override entries
      for (const page of SEO_PAGES) {
        const override = seoPageOverrides[page.id]
        entries.push({
          key: `seo_page_${page.id}_title`,
          value: override?.title || '',
        })
        entries.push({
          key: `seo_page_${page.id}_description`,
          value: override?.description || '',
        })
      }
      await Promise.all(
        entries.map((entry) =>
          fetch('/api/settings', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(entry),
          })
        )
      )
      // Apply the SEO meta tags immediately to this tab so the admin sees the
      // change in the browser tab title without a full reload.
      try {
        const { applySeoToHead } = await import('@/components/lms/SEOApplier')
        applySeoToHead({
          title: seoTitle,
          description: seoDescription,
          keywords: seoKeywords,
          ogImage: seoOgImage,
          canonicalUrl: seoCanonicalUrl,
          robots: seoRobots,
          author: seoAuthor,
          twitterCard: seoTwitterCard,
          googleVerification: seoGoogleVerification,
          structuredData: seoStructuredData,
        }, seoPageOverrides)
      } catch {
        // non-critical
      }
      setSeoSuccess(true)
      setTimeout(() => setSeoSuccess(false), 3000)
      toast.success('SEO settings saved')
    } catch (err) {
      console.error(err)
      toast.error('Failed to save SEO settings')
    } finally {
      setSeoSaving(false)
    }
  }

  // Certificate image upload handler
  const handleImageUpload = async (file: File, key: 'certificate_signature' | 'certificate_seal') => {
    const reader = new FileReader()
    reader.onload = async (e) => {
      const base64 = e.target?.result as string
      if (key === 'certificate_signature') {
        setUploadingSignature(true)
        setCertificateSignature(base64)
      } else {
        setUploadingSeal(true)
        setCertificateSeal(base64)
      }
      try {
        const res = await fetch('/api/settings', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ key, value: base64 }),
        })
        if (!res.ok) throw new Error('Failed to save image')
        fetchSettings()
      } catch (err) {
        console.error(err)
      } finally {
        if (key === 'certificate_signature') setUploadingSignature(false)
        else setUploadingSeal(false)
      }
    }
    reader.readAsDataURL(file)
  }

  // Remove certificate image
  const handleRemoveImage = async (key: 'certificate_signature' | 'certificate_seal') => {
    if (key === 'certificate_signature') {
      setCertificateSignature('')
    } else {
      setCertificateSeal('')
    }
    try {
      await fetch('/api/settings', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ key, value: '' }),
      })
      fetchSettings()
    } catch (err) {
      console.error(err)
    }
  }

  // Save certificate text fields
  const handleSaveCertFields = async () => {
    try {
      setCertSaving(true)
      setCertSaveSuccess(false)
      await Promise.all([
        fetch('/api/settings', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ key: 'certificate_director_name', value: directorName }),
        }),
        fetch('/api/settings', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ key: 'certificate_director_title', value: directorTitle }),
        }),
      ])
      setCertSaveSuccess(true)
      setTimeout(() => setCertSaveSuccess(false), 3000)
      fetchSettings()
    } catch (err) {
      console.error(err)
    } finally {
      setCertSaving(false)
    }
  }

  if (loading) {
    return (
      <div className="space-y-6">
        <div>
          <Skeleton className="h-8 w-40 mb-2" />
          <Skeleton className="h-4 w-64" />
        </div>
        <Card className="border-border/50">
          <CardContent className="p-6 space-y-4">
            {Array.from({ length: 5 }).map((_, i) => (
              <div key={i}>
                <Skeleton className="h-4 w-32 mb-2" />
                <Skeleton className="h-10 w-full" />
              </div>
            ))}
          </CardContent>
        </Card>
      </div>
    )
  }

  if (error) {
    return (
      <div className="text-center py-16">
        <AlertTriangle className="h-12 w-12 text-muted-foreground/30 mx-auto mb-4" />
        <h3 className="text-lg font-semibold mb-2">Failed to Load Settings</h3>
        <p className="text-muted-foreground mb-4">{error}</p>
        <Button variant="outline" onClick={fetchSettings}>Try Again</Button>
      </div>
    )
  }

  // Website content editor section metadata
  const websiteSections: Array<{
    id: string
    title: string
    description: string
    icon: typeof Sparkles
    accent: string
    iconBg: string
    saveLabel: string
  }> = [
    {
      id: 'hero',
      title: 'Homepage Hero Section',
      description: 'The main banner at the top of the homepage',
      icon: Sparkles,
      accent: 'from-rose-50/50 to-card dark:from-rose-950/20 dark:to-card border-rose-200/50',
      iconBg: 'bg-rose-100 text-rose-700 dark:bg-rose-900/40 dark:text-rose-400',
      saveLabel: 'Save Hero',
    },
    {
      id: 'features',
      title: 'Homepage Features Section',
      description: 'The "Why Choose DreamCraft" highlights grid',
      icon: Star,
      accent: 'from-amber-50/50 to-card dark:from-amber-950/20 dark:to-card border-amber-200/50',
      iconBg: 'bg-amber-100 text-amber-700 dark:bg-amber-900/40 dark:text-amber-400',
      saveLabel: 'Save Features',
    },
    {
      id: 'cta',
      title: 'Homepage CTA Section',
      description: 'The call-to-action banner near the bottom of the homepage',
      icon: Megaphone,
      accent: 'from-violet-50/50 to-card dark:from-violet-950/20 dark:to-card border-violet-200/50',
      iconBg: 'bg-violet-100 text-violet-700 dark:bg-violet-900/40 dark:text-violet-400',
      saveLabel: 'Save CTA',
    },
    {
      id: 'about',
      title: 'About Page Content',
      description: 'Mission, vision, and history shown on the About page',
      icon: FileText,
      accent: 'from-emerald-50/50 to-card dark:from-emerald-950/20 dark:to-card border-emerald-200/50',
      iconBg: 'bg-emerald-100 text-emerald-700 dark:bg-emerald-900/40 dark:text-emerald-400',
      saveLabel: 'Save About',
    },
    {
      id: 'doctrine',
      title: 'Doctrine Page Content',
      description: 'Statement of faith and core beliefs',
      icon: BookOpen,
      accent: 'from-teal-50/50 to-card dark:from-teal-950/20 dark:to-card border-teal-200/50',
      iconBg: 'bg-teal-100 text-teal-700 dark:bg-teal-900/40 dark:text-teal-400',
      saveLabel: 'Save Doctrine',
    },
  ]

  return (
    <div className="space-y-6 max-w-3xl">
      {/* Header */}
      <div>
        <h1 className="text-2xl sm:text-3xl font-bold text-foreground">Site Settings</h1>
        <p className="text-muted-foreground mt-1">Configure your learning management system</p>
      </div>

      {/* Success Message */}
      {saveSuccess && (
        <div className="flex items-center gap-2 p-3 rounded-lg bg-emerald-50 border border-emerald-200 text-emerald-800">
          <CheckCircle className="h-4 w-4 shrink-0" />
          <p className="text-sm font-medium">Settings saved successfully!</p>
        </div>
      )}

      {/* ─── Website Theme Editor ─── */}
      <Card className="border-violet-200/50 bg-gradient-to-br from-violet-50/50 to-card dark:from-violet-950/20 dark:to-card">
        <CardHeader>
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-violet-100 text-violet-700 dark:bg-violet-900/40 dark:text-violet-400">
              <Palette className="h-5 w-5" />
            </div>
            <div>
              <CardTitle className="text-lg">Website Theme</CardTitle>
              <CardDescription>
                Change the colour scheme of the entire website. Pick a preset or choose custom colours.
              </CardDescription>
            </div>
          </div>
        </CardHeader>
        <CardContent className="space-y-5">
          {themeSuccess && (
            <div className="flex items-center gap-2 p-3 rounded-lg bg-emerald-50 border border-emerald-200 text-emerald-800">
              <CheckCircle className="h-4 w-4 shrink-0" />
              <p className="text-sm font-medium">Theme saved! Changes apply site-wide.</p>
            </div>
          )}

          {/* Preset selector */}
          <div>
            <Label className="text-sm font-semibold mb-2 block">Theme Presets</Label>
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5">
              <ThemePresetButton
                id="brand"
                name="DreamCraft Brand"
                primary="#4A1E1E"
                accent="#C19A6B"
                background="#F5F0E6"
                selected={themePreset === 'brand'}
                onSelect={applyPreset}
              />
              <ThemePresetButton
                id="royal"
                name="Royal Purple"
                primary="#4C1D95"
                accent="#D4AF37"
                background="#FAF8F2"
                selected={themePreset === 'royal'}
                onSelect={applyPreset}
              />
              <ThemePresetButton
                id="forest"
                name="Forest Grace"
                primary="#1B4332"
                accent="#B08968"
                background="#F4F1EA"
                selected={themePreset === 'forest'}
                onSelect={applyPreset}
              />
              <ThemePresetButton
                id="crimson"
                name="Crimson Faith"
                primary="#7F1D1D"
                accent="#94785B"
                background="#F7F4EF"
                selected={themePreset === 'crimson'}
                onSelect={applyPreset}
              />
              <ThemePresetButton
                id="midnight"
                name="Midnight Blue"
                primary="#1E3A5F"
                accent="#94A3B8"
                background="#F1F5F9"
                selected={themePreset === 'midnight'}
                onSelect={applyPreset}
              />
              <ThemePresetButton
                id="sunrise"
                name="Sunrise Hope"
                primary="#9A3412"
                accent="#F59E0B"
                background="#FFF8F0"
                selected={themePreset === 'sunrise'}
                onSelect={applyPreset}
              />
            </div>
          </div>

          <Separator />

          {/* Custom colour pickers */}
          <div>
            <Label className="text-sm font-semibold mb-3 block">Custom Colours</Label>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <div>
                <Label htmlFor="theme-primary" className="text-xs font-medium text-muted-foreground mb-1.5 block">
                  Primary Colour
                </Label>
                <div className="flex items-center gap-2">
                  <input
                    id="theme-primary"
                    type="color"
                    value={themePrimary}
                    onChange={(e) => {
                      setThemePrimary(e.target.value)
                      setThemePreset('custom')
                    }}
                    className="h-10 w-12 rounded-md border border-border cursor-pointer bg-transparent p-0.5"
                    aria-label="Primary colour"
                  />
                  <Input
                    type="text"
                    value={themePrimary}
                    onChange={(e) => {
                      setThemePrimary(e.target.value)
                      setThemePreset('custom')
                    }}
                    className="font-mono text-xs"
                    placeholder="#4A1E1E"
                  />
                </div>
                <p className="text-[11px] text-muted-foreground mt-1">Headings, buttons, links</p>
              </div>
              <div>
                <Label htmlFor="theme-accent" className="text-xs font-medium text-muted-foreground mb-1.5 block">
                  Accent Colour
                </Label>
                <div className="flex items-center gap-2">
                  <input
                    id="theme-accent"
                    type="color"
                    value={themeAccent}
                    onChange={(e) => {
                      setThemeAccent(e.target.value)
                      setThemePreset('custom')
                    }}
                    className="h-10 w-12 rounded-md border border-border cursor-pointer bg-transparent p-0.5"
                    aria-label="Accent colour"
                  />
                  <Input
                    type="text"
                    value={themeAccent}
                    onChange={(e) => {
                      setThemeAccent(e.target.value)
                      setThemePreset('custom')
                    }}
                    className="font-mono text-xs"
                    placeholder="#C19A6B"
                  />
                </div>
                <p className="text-[11px] text-muted-foreground mt-1">Highlights, badges, accents</p>
              </div>
              <div>
                <Label htmlFor="theme-background" className="text-xs font-medium text-muted-foreground mb-1.5 block">
                  Background Colour
                </Label>
                <div className="flex items-center gap-2">
                  <input
                    id="theme-background"
                    type="color"
                    value={themeBackground}
                    onChange={(e) => {
                      setThemeBackground(e.target.value)
                      setThemePreset('custom')
                    }}
                    className="h-10 w-12 rounded-md border border-border cursor-pointer bg-transparent p-0.5"
                    aria-label="Background colour"
                  />
                  <Input
                    type="text"
                    value={themeBackground}
                    onChange={(e) => {
                      setThemeBackground(e.target.value)
                      setThemePreset('custom')
                    }}
                    className="font-mono text-xs"
                    placeholder="#F5F0E6"
                  />
                </div>
                <p className="text-[11px] text-muted-foreground mt-1">Page background</p>
              </div>
            </div>
          </div>

          {/* Live preview swatch bar */}
          <div className="rounded-lg border border-dashed border-border/70 bg-background p-4">
            <p className="text-xs font-semibold text-muted-foreground uppercase tracking-wider mb-3">Live Preview (Light Mode)</p>
            <div className="flex items-center gap-3 flex-wrap">
              <div className="flex items-center gap-2">
                <span className="h-8 w-8 rounded-full border border-border" style={{ backgroundColor: themePrimary }} />
                <span className="h-8 w-8 rounded-full border border-border" style={{ backgroundColor: themeAccent }} />
                <span className="h-8 w-8 rounded-full border border-border" style={{ backgroundColor: themeBackground }} />
              </div>
              <div
                className="flex-1 min-w-[180px] rounded-lg p-3 border border-border"
                style={{ backgroundColor: themeBackground }}
              >
                <p className="text-sm font-bold mb-1" style={{ color: themePrimary }}>
                  Sample Heading Text
                </p>
                <p className="text-xs mb-2" style={{ color: themePrimary }}>
                  Body text in the primary colour.
                </p>
                <span
                  className="inline-block px-3 py-1 rounded-full text-xs font-medium"
                  style={{ backgroundColor: themeAccent, color: themeBackground }}
                >
                  Accent Badge
                </span>
              </div>
            </div>
          </div>

          <Separator />

          {/* ─── Dark Mode (Night Vision) Custom Colours ─── */}
          <div>
            <div className="flex items-center gap-2 mb-3">
              <Moon className="h-4 w-4 text-violet-600 dark:text-violet-400" />
              <Label className="text-sm font-semibold block">Night Vision (Dark Mode) Custom Colours</Label>
            </div>
            <p className="text-xs text-muted-foreground mb-3">
              Customise the colours that appear when dark mode is active. Each preset above
              ships with tuned dark-mode colours — these are loaded automatically when you
              pick a preset. You can fine-tune them here independently from the light mode.
            </p>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <div>
                <Label htmlFor="dark-theme-primary" className="text-xs font-medium text-muted-foreground mb-1.5 block">
                  Dark Primary Colour
                </Label>
                <div className="flex items-center gap-2">
                  <input
                    id="dark-theme-primary"
                    type="color"
                    value={darkThemePrimary}
                    onChange={(e) => {
                      setDarkThemePrimary(e.target.value)
                      setThemePreset('custom')
                    }}
                    className="h-10 w-12 rounded-md border border-border cursor-pointer bg-transparent p-0.5"
                    aria-label="Dark primary colour"
                  />
                  <Input
                    type="text"
                    value={darkThemePrimary}
                    onChange={(e) => {
                      setDarkThemePrimary(e.target.value)
                      setThemePreset('custom')
                    }}
                    className="font-mono text-xs"
                    placeholder="#C19A6B"
                  />
                </div>
                <p className="text-[11px] text-muted-foreground mt-1">Buttons, links, headings in dark mode</p>
              </div>
              <div>
                <Label htmlFor="dark-theme-accent" className="text-xs font-medium text-muted-foreground mb-1.5 block">
                  Dark Accent Colour
                </Label>
                <div className="flex items-center gap-2">
                  <input
                    id="dark-theme-accent"
                    type="color"
                    value={darkThemeAccent}
                    onChange={(e) => {
                      setDarkThemeAccent(e.target.value)
                      setThemePreset('custom')
                    }}
                    className="h-10 w-12 rounded-md border border-border cursor-pointer bg-transparent p-0.5"
                    aria-label="Dark accent colour"
                  />
                  <Input
                    type="text"
                    value={darkThemeAccent}
                    onChange={(e) => {
                      setDarkThemeAccent(e.target.value)
                      setThemePreset('custom')
                    }}
                    className="font-mono text-xs"
                    placeholder="#4A1E1E"
                  />
                </div>
                <p className="text-[11px] text-muted-foreground mt-1">Highlights, badges, accents in dark mode</p>
              </div>
              <div>
                <Label htmlFor="dark-theme-background" className="text-xs font-medium text-muted-foreground mb-1.5 block">
                  Dark Background Colour
                </Label>
                <div className="flex items-center gap-2">
                  <input
                    id="dark-theme-background"
                    type="color"
                    value={darkThemeBackground}
                    onChange={(e) => {
                      setDarkThemeBackground(e.target.value)
                      setThemePreset('custom')
                    }}
                    className="h-10 w-12 rounded-md border border-border cursor-pointer bg-transparent p-0.5"
                    aria-label="Dark background colour"
                  />
                  <Input
                    type="text"
                    value={darkThemeBackground}
                    onChange={(e) => {
                      setDarkThemeBackground(e.target.value)
                      setThemePreset('custom')
                    }}
                    className="font-mono text-xs"
                    placeholder="#1C1410"
                  />
                </div>
                <p className="text-[11px] text-muted-foreground mt-1">Page background in dark mode</p>
              </div>
            </div>
          </div>

          {/* Dark mode live preview swatch bar */}
          <div className="rounded-lg border border-dashed border-border/70 p-4" style={{ backgroundColor: darkThemeBackground }}>
            <p className="text-xs font-semibold uppercase tracking-wider mb-3" style={{ color: darkThemeAccent }}>Live Preview (Dark Mode)</p>
            <div className="flex items-center gap-3 flex-wrap">
              <div className="flex items-center gap-2">
                <span className="h-8 w-8 rounded-full border border-white/20" style={{ backgroundColor: darkThemePrimary }} />
                <span className="h-8 w-8 rounded-full border border-white/20" style={{ backgroundColor: darkThemeAccent }} />
                <span className="h-8 w-8 rounded-full border border-white/20" style={{ backgroundColor: darkThemeBackground }} />
              </div>
              <div
                className="flex-1 min-w-[180px] rounded-lg p-3 border border-white/10"
                style={{ backgroundColor: darkThemeBackground }}
              >
                <p className="text-sm font-bold mb-1" style={{ color: darkThemePrimary }}>
                  Sample Heading Text
                </p>
                <p className="text-xs mb-2" style={{ color: darkThemePrimary }}>
                  Body text in the dark primary colour.
                </p>
                <span
                  className="inline-block px-3 py-1 rounded-full text-xs font-medium"
                  style={{ backgroundColor: darkThemePrimary, color: darkThemeBackground }}
                >
                  Primary Button
                </span>
              </div>
            </div>
          </div>

          {/* Save + Reset buttons */}
          <div className="flex items-center justify-end gap-3">
            <Button variant="outline" onClick={handleResetTheme} disabled={themeSaving}>
              <RotateCcw className="h-4 w-4 mr-2" />
              Reset to Brand
            </Button>
            <Button onClick={handleSaveTheme} disabled={themeSaving}>
              {themeSaving ? (
                <Loader2 className="h-4 w-4 mr-2 animate-spin" />
              ) : (
                <Save className="h-4 w-4 mr-2" />
              )}
              Save Theme
            </Button>
          </div>
        </CardContent>
      </Card>

      {/* ─── SEO Settings ─── */}
      <Card className="border-emerald-200/50 bg-gradient-to-br from-emerald-50/50 to-card dark:from-emerald-950/20 dark:to-card">
        <CardHeader>
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-emerald-100 text-emerald-700 dark:bg-emerald-900/40 dark:text-emerald-400">
              <Search className="h-5 w-5" />
            </div>
            <div>
              <CardTitle className="text-lg">SEO Settings</CardTitle>
              <CardDescription>
                Optimise your site for search engines and social media. These meta tags apply to all pages by default; you can override them per-page below.
              </CardDescription>
            </div>
          </div>
        </CardHeader>
        <CardContent className="space-y-5">
          {seoSuccess && (
            <div className="flex items-center gap-2 p-3 rounded-lg bg-emerald-50 border border-emerald-200 text-emerald-800">
              <CheckCircle className="h-4 w-4 shrink-0" />
              <p className="text-sm font-medium">SEO settings saved! Meta tags are now live in the page source.</p>
            </div>
          )}

          {/* Global SEO fields */}
          <div>
            <Label className="text-sm font-semibold mb-3 block">Global Search Engine Optimisation</Label>
            <div className="space-y-4">
              {/* SEO Title */}
              <div className="space-y-2">
                <Label htmlFor="seo-title" className="text-xs font-medium text-muted-foreground">
                  SEO Title <span className="text-destructive">*</span>
                </Label>
                <Input
                  id="seo-title"
                  value={seoTitle}
                  onChange={(e) => setSeoTitle(e.target.value)}
                  placeholder="DreamCraft Christian Institute - Free Online Christian Education"
                  maxLength={70}
                />
                <div className="flex items-center justify-between">
                  <p className="text-[11px] text-muted-foreground">Shown in browser tabs and as the blue clickable link in Google search results.</p>
                  <span className={`text-[11px] font-mono ${seoTitle.length > 60 ? 'text-amber-600' : 'text-muted-foreground'}`}>{seoTitle.length}/70</span>
                </div>
              </div>

              {/* Search Description */}
              <div className="space-y-2">
                <Label htmlFor="seo-description" className="text-xs font-medium text-muted-foreground">
                  Short Search Description <span className="text-destructive">*</span>
                </Label>
                <Textarea
                  id="seo-description"
                  value={seoDescription}
                  onChange={(e) => setSeoDescription(e.target.value)}
                  placeholder="Free online Christian courses to grow in faith and purpose..."
                  rows={3}
                  maxLength={170}
                />
                <div className="flex items-center justify-between">
                  <p className="text-[11px] text-muted-foreground">The grey text under your link in Google search results. Keep it under ~155 characters for best display.</p>
                  <span className={`text-[11px] font-mono ${seoDescription.length > 155 ? 'text-amber-600' : 'text-muted-foreground'}`}>{seoDescription.length}/170</span>
                </div>
              </div>

              {/* Search Word Tags / Keywords */}
              <div className="space-y-2">
                <Label htmlFor="seo-keywords" className="text-xs font-medium text-muted-foreground">
                  Search Word Tags (Keywords)
                </Label>
                <Input
                  id="seo-keywords"
                  value={seoKeywords}
                  onChange={(e) => setSeoKeywords(e.target.value)}
                  placeholder="Free Christian courses, Bible study, ministry training, ..."
                />
                <p className="text-[11px] text-muted-foreground">Comma-separated words and phrases people might search to find your site. (Note: Google largely ignores the keywords meta tag, but some search engines and directories still use it.)</p>
              </div>

              {/* Canonical URL + OG Image */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="space-y-2">
                  <Label htmlFor="seo-canonical" className="text-xs font-medium text-muted-foreground">
                    Canonical URL (site base URL)
                  </Label>
                  <Input
                    id="seo-canonical"
                    value={seoCanonicalUrl}
                    onChange={(e) => setSeoCanonicalUrl(e.target.value)}
                    placeholder="https://www.dreamcraftinstitute.org"
                  />
                  <p className="text-[11px] text-muted-foreground">Used for canonical links and to resolve relative OG image URLs.</p>
                </div>
                <div className="space-y-2">
                  <Label htmlFor="seo-og-image" className="text-xs font-medium text-muted-foreground">
                    Open Graph Image (social preview)
                  </Label>
                  <Input
                    id="seo-og-image"
                    value={seoOgImage}
                    onChange={(e) => setSeoOgImage(e.target.value)}
                    placeholder="/hero-image.png"
                  />
                  <p className="text-[11px] text-muted-foreground">Image shown when your site is shared on Facebook, Twitter, WhatsApp, etc.</p>
                </div>
              </div>

              {/* Robots + Author + Twitter Card */}
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <div className="space-y-2">
                  <Label htmlFor="seo-robots" className="text-xs font-medium text-muted-foreground">
                    Robots (indexing)
                  </Label>
                  <Select value={seoRobots} onValueChange={setSeoRobots}>
                    <SelectTrigger id="seo-robots"><SelectValue /></SelectTrigger>
                    <SelectContent>
                      <SelectItem value="index, follow">index, follow (default — allow indexing)</SelectItem>
                      <SelectItem value="noindex, follow">noindex, follow (don't index, follow links)</SelectItem>
                      <SelectItem value="index, nofollow">index, nofollow (index, don't follow links)</SelectItem>
                      <SelectItem value="noindex, nofollow">noindex, nofollow (block completely)</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
                <div className="space-y-2">
                  <Label htmlFor="seo-author" className="text-xs font-medium text-muted-foreground">
                    Author / Site Name
                  </Label>
                  <Input
                    id="seo-author"
                    value={seoAuthor}
                    onChange={(e) => setSeoAuthor(e.target.value)}
                    placeholder="DreamCraft Christian Institute"
                  />
                </div>
                <div className="space-y-2">
                  <Label htmlFor="seo-twitter-card" className="text-xs font-medium text-muted-foreground">
                    Twitter Card Type
                  </Label>
                  <Select value={seoTwitterCard} onValueChange={setSeoTwitterCard}>
                    <SelectTrigger id="seo-twitter-card"><SelectValue /></SelectTrigger>
                    <SelectContent>
                      <SelectItem value="summary_large_image">summary_large_image (large preview)</SelectItem>
                      <SelectItem value="summary">summary (small square)</SelectItem>
                      <SelectItem value="app">app (mobile app)</SelectItem>
                      <SelectItem value="player">player (video/audio)</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
              </div>

              {/* Google Search Console verification */}
              <div className="space-y-2">
                <Label htmlFor="seo-google-verify" className="text-xs font-medium text-muted-foreground">
                  Google Search Console Verification Code
                </Label>
                <Input
                  id="seo-google-verify"
                  value={seoGoogleVerification}
                  onChange={(e) => setSeoGoogleVerification(e.target.value)}
                  placeholder="e.g. google-site-verification=abcdef123456..."
                />
                <p className="text-[11px] text-muted-foreground">Paste the content value from Google Search Console's verification meta tag (not the whole tag).</p>
              </div>

              {/* JSON-LD Structured Data */}
              <div className="space-y-2">
                <Label htmlFor="seo-structured-data" className="text-xs font-medium text-muted-foreground">
                  JSON-LD Structured Data (optional, advanced)
                </Label>
                <Textarea
                  id="seo-structured-data"
                  value={seoStructuredData}
                  onChange={(e) => setSeoStructuredData(e.target.value)}
                  placeholder='{"@context":"https://schema.org","@type":"Organization","name":"DreamCraft Christian Institute","url":"https://www.dreamcraftinstitute.org"}'
                  rows={4}
                  className="font-mono text-xs"
                />
                <p className="text-[11px] text-muted-foreground">Schema.org JSON-LD for rich search results (organization, course, FAQ, etc.). Leave empty if unsure.</p>
              </div>
            </div>
          </div>

          <Separator />

          {/* Google Search Preview */}
          <div className="rounded-lg border border-dashed border-border/70 bg-background p-4">
            <p className="text-xs font-semibold text-muted-foreground uppercase tracking-wider mb-3">Google Search Preview</p>
            <div className="space-y-1">
              <p className="text-[11px] text-emerald-700">{seoCanonicalUrl.replace(/^https?:\/\//, '').split('/')[0] || 'yourdomain.com'}</p>
              <p className="text-base text-blue-700 font-medium leading-snug truncate">{seoTitle || 'Your SEO Title'}</p>
              <p className="text-sm text-muted-foreground line-clamp-2">{seoDescription || 'Your search description appears here...'}</p>
            </div>
            <p className="text-[10px] text-muted-foreground mt-3">This is approximately how your site will appear in Google search results.</p>
          </div>

          <Separator />

          {/* Per-Page SEO Overrides */}
          <div>
            <Label className="text-sm font-semibold mb-2 block">Per-Page SEO Overrides (Optional)</Label>
            <p className="text-xs text-muted-foreground mb-3">
              Set a custom title + description for specific pages. These override the global defaults above when the visitor is on that page. Leave blank to use the global values.
            </p>
            <div className="space-y-3">
              {SEO_PAGES.map((page) => {
                const override = seoPageOverrides[page.id] || { title: '', description: '' }
                return (
                  <div key={page.id} className="rounded-lg border border-border/50 p-3 bg-muted/20">
                    <div className="flex items-center gap-2 mb-2">
                      <Badge variant="outline" className="text-[10px] font-mono">{page.path}</Badge>
                      <span className="text-xs font-medium text-foreground">{page.label}</span>
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                      <Input
                        placeholder="Custom title (override)..."
                        value={override.title}
                        onChange={(e) => setSeoPageOverrides({
                          ...seoPageOverrides,
                          [page.id]: { ...override, title: e.target.value },
                        })}
                        className="text-xs"
                      />
                      <Input
                        placeholder="Custom description (override)..."
                        value={override.description}
                        onChange={(e) => setSeoPageOverrides({
                          ...seoPageOverrides,
                          [page.id]: { ...override, description: e.target.value },
                        })}
                        className="text-xs"
                      />
                    </div>
                  </div>
                )
              })}
            </div>
          </div>

          {/* Save SEO button */}
          <div className="flex items-center justify-end gap-3 pt-1">
            <Button onClick={handleSaveSeo} disabled={seoSaving}>
              {seoSaving ? (
                <Loader2 className="h-4 w-4 mr-2 animate-spin" />
              ) : (
                <Save className="h-4 w-4 mr-2" />
              )}
              Save SEO Settings
            </Button>
          </div>
        </CardContent>
      </Card>

      {/* ─── Website Content Editor ─── */}
      <div className="pt-2">
        <h3 className="text-lg font-bold text-foreground flex items-center gap-2">
          <BookMarked className="h-5 w-5 text-primary" />
          Website Content Editor
        </h3>
        <p className="text-sm text-muted-foreground mt-1">
          Edit the content shown across your public website. Save each section individually.
        </p>
      </div>

      {websiteSections.map((section) => {
        const SectionIcon = section.icon
        const sectionConfigs = websiteContentConfig.filter((c) => c.section === section.id)
        return (
          <Card key={section.id} className={`bg-gradient-to-br ${section.accent}`}>
            <CardHeader>
              <div className="flex items-center gap-3">
                <div className={`flex h-10 w-10 items-center justify-center rounded-lg ${section.iconBg}`}>
                  <SectionIcon className="h-5 w-5" />
                </div>
                <div>
                  <CardTitle className="text-lg">{section.title}</CardTitle>
                  <CardDescription>{section.description}</CardDescription>
                </div>
              </div>
            </CardHeader>
            <CardContent className="space-y-4">
              {websiteSuccess === section.id && (
                <div className="flex items-center gap-2 p-3 rounded-lg bg-emerald-50 border border-emerald-200 text-emerald-800">
                  <CheckCircle className="h-4 w-4 shrink-0" />
                  <p className="text-sm font-medium">Section saved successfully!</p>
                </div>
              )}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                {sectionConfigs.map((config) => (
                  <div key={config.key} className={config.type === 'textarea' ? 'sm:col-span-2' : ''}>
                    <Label htmlFor={config.key} className="text-sm font-medium mb-1.5 block">
                      {config.label}
                    </Label>
                    {config.type === 'textarea' ? (
                      <Textarea
                        id={config.key}
                        placeholder={config.placeholder}
                        value={formFields[config.key] || ''}
                        onChange={(e) => updateField(config.key, e.target.value)}
                        rows={3}
                      />
                    ) : (
                      <Input
                        id={config.key}
                        placeholder={config.placeholder}
                        value={formFields[config.key] || ''}
                        onChange={(e) => updateField(config.key, e.target.value)}
                      />
                    )}
                  </div>
                ))}
              </div>
              <div className="flex items-center justify-end gap-3 pt-1">
                <Button
                  onClick={() => handleSaveWebsiteSection(section.id)}
                  disabled={websiteSaving === section.id}
                >
                  {websiteSaving === section.id ? (
                    <Loader2 className="h-4 w-4 mr-2 animate-spin" />
                  ) : (
                    <Save className="h-4 w-4 mr-2" />
                  )}
                  {section.saveLabel}
                </Button>
              </div>
            </CardContent>
          </Card>
        )
      })}

      <Separator />

      {/* Certificate Signature & Seal Card */}
      <Card className="border-amber-200/50 bg-gradient-to-br from-amber-50/50 to-card dark:from-amber-950/20 dark:to-card">
        <CardHeader>
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-amber-100 text-amber-700 dark:bg-amber-900/40 dark:text-amber-400">
              <Award className="h-5 w-5" />
            </div>
            <div>
              <CardTitle className="text-lg">Certificate Signature &amp; Seal</CardTitle>
              <CardDescription>Upload your director signature and institute seal for certificate PDFs</CardDescription>
            </div>
          </div>
        </CardHeader>
        <CardContent className="space-y-6">
          {/* Certificate Save Success */}
          {certSaveSuccess && (
            <div className="flex items-center gap-2 p-3 rounded-lg bg-emerald-50 border border-emerald-200 text-emerald-800">
              <CheckCircle className="h-4 w-4 shrink-0" />
              <p className="text-sm font-medium">Certificate settings saved successfully!</p>
            </div>
          )}

          {/* Image Uploads */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-6">
            {/* Director Signature Upload */}
            <div className="space-y-3">
              <Label className="text-sm font-semibold flex items-center gap-2">
                <ImagePlus className="h-4 w-4 text-amber-600" />
                Director Signature
              </Label>
              <p className="text-[11px] text-muted-foreground">
                Signed automatically onto every certificate and transcript. If no image is uploaded, the system signs with a script font using the Director Name below.
              </p>
              <input
                type="file"
                accept="image/*"
                ref={signatureInputRef}
                className="hidden"
                onChange={(e) => {
                  const file = e.target.files?.[0]
                  if (file) handleImageUpload(file, 'certificate_signature')
                  e.target.value = ''
                }}
              />
              {certificateSignature ? (
                <div className="relative group">
                  <div className="border-2 border-amber-200 dark:border-amber-800 rounded-lg p-2 bg-white dark:bg-gray-900 flex items-center justify-center" style={{ width: '100%', minHeight: '60px' }}>
                    <img
                      src={certificateSignature}
                      alt="Director Signature"
                      className="max-h-[50px] max-w-[100px] object-contain"
                    />
                  </div>
                  <Button
                    variant="destructive"
                    size="sm"
                    className="absolute -top-2 -right-2 h-6 w-6 rounded-full p-0 opacity-0 group-hover:opacity-100 transition-opacity"
                    onClick={() => handleRemoveImage('certificate_signature')}
                  >
                    <X className="h-3 w-3" />
                  </Button>
                  {uploadingSignature && (
                    <div className="absolute inset-0 flex items-center justify-center bg-white/60 rounded-lg">
                      <Loader2 className="h-5 w-5 animate-spin text-amber-600" />
                    </div>
                  )}
                </div>
              ) : (
                <button
                  onClick={() => signatureInputRef.current?.click()}
                  disabled={uploadingSignature}
                  className="w-full border-2 border-dashed border-amber-200 dark:border-amber-800 rounded-lg p-4 flex flex-col items-center justify-center gap-2 hover:border-amber-400 hover:bg-amber-50/50 dark:hover:bg-amber-950/20 transition-colors min-h-[80px] disabled:opacity-50"
                >
                  {uploadingSignature ? (
                    <Loader2 className="h-5 w-5 animate-spin text-amber-600" />
                  ) : (
                    <>
                      <ImagePlus className="h-6 w-6 text-amber-400" />
                      <span className="text-xs text-muted-foreground">Click to upload signature</span>
                      <span className="text-[10px] text-muted-foreground">PNG, JPG, or SVG · used on certificates &amp; transcripts</span>
                    </>
                  )}
                </button>
              )}
              {!certificateSignature && (
                <Button
                  variant="outline"
                  size="sm"
                  className="w-full border-amber-200 text-amber-700 hover:bg-amber-50 dark:border-amber-800 dark:text-amber-400 dark:hover:bg-amber-950/30"
                  onClick={() => signatureInputRef.current?.click()}
                  disabled={uploadingSignature}
                >
                  {uploadingSignature ? <Loader2 className="h-4 w-4 mr-2 animate-spin" /> : <ImagePlus className="h-4 w-4 mr-2" />}
                  Upload Signature
                </Button>
              )}
            </div>

            {/* Institute Seal Upload */}
            <div className="space-y-3">
              <Label className="text-sm font-semibold flex items-center gap-2">
                <Award className="h-4 w-4 text-amber-600" />
                Institute Seal
              </Label>
              <input
                type="file"
                accept="image/*"
                ref={sealInputRef}
                className="hidden"
                onChange={(e) => {
                  const file = e.target.files?.[0]
                  if (file) handleImageUpload(file, 'certificate_seal')
                  e.target.value = ''
                }}
              />
              {certificateSeal ? (
                <div className="relative group">
                  <div className="border-2 border-amber-200 dark:border-amber-800 rounded-lg p-2 bg-white dark:bg-gray-900 flex items-center justify-center" style={{ width: '100%', minHeight: '60px' }}>
                    <img
                      src={certificateSeal}
                      alt="Institute Seal"
                      className="max-h-[60px] max-w-[60px] object-contain rounded-full"
                    />
                  </div>
                  <Button
                    variant="destructive"
                    size="sm"
                    className="absolute -top-2 -right-2 h-6 w-6 rounded-full p-0 opacity-0 group-hover:opacity-100 transition-opacity"
                    onClick={() => handleRemoveImage('certificate_seal')}
                  >
                    <X className="h-3 w-3" />
                  </Button>
                  {uploadingSeal && (
                    <div className="absolute inset-0 flex items-center justify-center bg-white/60 rounded-lg">
                      <Loader2 className="h-5 w-5 animate-spin text-amber-600" />
                    </div>
                  )}
                </div>
              ) : (
                <button
                  onClick={() => sealInputRef.current?.click()}
                  disabled={uploadingSeal}
                  className="w-full border-2 border-dashed border-amber-200 dark:border-amber-800 rounded-lg p-4 flex flex-col items-center justify-center gap-2 hover:border-amber-400 hover:bg-amber-50/50 dark:hover:bg-amber-950/20 transition-colors min-h-[80px] disabled:opacity-50"
                >
                  {uploadingSeal ? (
                    <Loader2 className="h-5 w-5 animate-spin text-amber-600" />
                  ) : (
                    <>
                      <Award className="h-6 w-6 text-amber-400" />
                      <span className="text-xs text-muted-foreground">Click to upload seal</span>
                      <span className="text-[10px] text-muted-foreground">PNG, JPG, or SVG</span>
                    </>
                  )}
                </button>
              )}
              {!certificateSeal && (
                <Button
                  variant="outline"
                  size="sm"
                  className="w-full border-amber-200 text-amber-700 hover:bg-amber-50 dark:border-amber-800 dark:text-amber-400 dark:hover:bg-amber-950/30"
                  onClick={() => sealInputRef.current?.click()}
                  disabled={uploadingSeal}
                >
                  {uploadingSeal ? <Loader2 className="h-4 w-4 mr-2 animate-spin" /> : <Award className="h-4 w-4 mr-2" />}
                  Upload Seal
                </Button>
              )}
            </div>
          </div>

          <Separator />

          {/* Director Info Text Fields */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <Label htmlFor="certificate_director_name" className="text-sm font-medium mb-1.5 block">
                Director Name
              </Label>
              <Input
                id="certificate_director_name"
                placeholder="e.g., Rev. Dr. John Smith"
                value={directorName}
                onChange={(e) => setDirectorName(e.target.value)}
                className="border-amber-200 focus:border-amber-400 dark:border-amber-800 dark:focus:border-amber-600"
              />
            </div>
            <div>
              <Label htmlFor="certificate_director_title" className="text-sm font-medium mb-1.5 block">
                Director Title
              </Label>
              <Input
                id="certificate_director_title"
                placeholder="e.g., Director of Education"
                value={directorTitle}
                onChange={(e) => setDirectorTitle(e.target.value)}
                className="border-amber-200 focus:border-amber-400 dark:border-amber-800 dark:focus:border-amber-600"
              />
            </div>
          </div>

          {/* Save Certificate Settings */}
          <div className="flex items-center justify-end gap-3">
            <Button
              className="bg-amber-600 hover:bg-amber-700 text-white"
              onClick={handleSaveCertFields}
              disabled={certSaving}
            >
              {certSaving ? (
                <Loader2 className="h-4 w-4 mr-2 animate-spin" />
              ) : (
                <Save className="h-4 w-4 mr-2" />
              )}
              Save Certificate Settings
            </Button>
          </div>
        </CardContent>
      </Card>

      {/* WhatsApp Widget Settings */}
      <Card className="border-border/50">
        <CardHeader>
          <CardTitle className="text-lg flex items-center gap-2">
            <span className="inline-flex h-7 w-7 items-center justify-center rounded-md bg-[#25D366]/15">
              <Phone className="h-4 w-4 text-[#25D366]" />
            </span>
            WhatsApp Widget
          </CardTitle>
          <CardDescription>
            Toggle the floating WhatsApp chat button (left side of the screen) and configure the phone number visitors reach when they tap it.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-5">
          {/* Enable / Disable toggle */}
          <div className="flex items-center justify-between rounded-lg border border-border/60 p-4 bg-muted/30">
            <div className="space-y-0.5 pr-4">
              <Label htmlFor="whatsapp-enabled" className="text-sm font-semibold">
                Show WhatsApp widget
              </Label>
              <p className="text-xs text-muted-foreground">
                When ON, a floating WhatsApp button appears on the left side of every public page. The right-side live chat is unaffected.
              </p>
            </div>
            <Switch
              id="whatsapp-enabled"
              checked={whatsappEnabled}
              onCheckedChange={setWhatsappEnabled}
            />
          </div>

          {/* Phone number */}
          <div>
            <Label htmlFor="whatsapp-number" className="text-sm font-medium mb-1.5 block">
              WhatsApp Phone Number <span className="text-destructive">*</span>
            </Label>
            <Input
              id="whatsapp-number"
              type="tel"
              inputMode="tel"
              placeholder="e.g. 265999123456"
              value={whatsappNumber}
              onChange={(e) => setWhatsappNumber(e.target.value)}
            />
            <p className="text-xs text-muted-foreground mt-1.5">
              Full international number, digits only, including country code. Malawi example: <code className="text-foreground">265999123456</code>. This is the number students will message.
            </p>
          </div>

          {/* Widget label */}
          <div>
            <Label htmlFor="whatsapp-label" className="text-sm font-medium mb-1.5 block">
              Widget Label
            </Label>
            <Input
              id="whatsapp-label"
              type="text"
              placeholder="Chat with us on WhatsApp"
              value={whatsappLabel}
              onChange={(e) => setWhatsappLabel(e.target.value)}
            />
            <p className="text-xs text-muted-foreground mt-1.5">
              Shown in the header of the expanded chat card and as the button tooltip.
            </p>
          </div>

          {/* Prefilled message */}
          <div>
            <Label htmlFor="whatsapp-message" className="text-sm font-medium mb-1.5 block">
              Prefilled Message
            </Label>
            <Textarea
              id="whatsapp-message"
              placeholder="Hello DreamCraft Christian Institute, I would like to know more about your courses."
              value={whatsappMessage}
              onChange={(e) => setWhatsappMessage(e.target.value)}
              rows={3}
            />
            <p className="text-xs text-muted-foreground mt-1.5">
              This text is pre-loaded into WhatsApp when a visitor starts a chat, so they can send it instantly.
            </p>
          </div>

          {/* Live preview */}
          <div className="rounded-lg border border-dashed border-border/70 bg-background p-4">
            <p className="text-xs font-semibold text-muted-foreground uppercase tracking-wider mb-3">Live Preview</p>
            <div className="flex items-center gap-3">
              <div className={`h-12 w-12 rounded-full flex items-center justify-center shadow-md ${whatsappEnabled ? 'bg-[#25D366]' : 'bg-muted'}`}>
                <svg viewBox="0 0 24 24" fill="currentColor" className={`h-7 w-7 ${whatsappEnabled ? 'text-white' : 'text-muted-foreground'}`}>
                  <path d="M17.472 14.382c-.297-.149-1.758-.867-2.03-.967-.273-.099-.471-.148-.67.15-.197.297-.767.966-.94 1.164-.173.199-.347.223-.644.075-.297-.15-1.255-.463-2.39-1.475-.883-.788-1.48-1.761-1.653-2.059-.173-.297-.018-.458.13-.606.134-.133.298-.347.446-.52.149-.174.198-.298.298-.497.099-.198.05-.371-.025-.52-.075-.149-.669-1.612-.916-2.207-.242-.579-.487-.5-.669-.51-.173-.008-.371-.01-.57-.01-.198 0-.52.074-.792.372-.272.297-1.04 1.016-1.04 2.479 0 1.462 1.065 2.875 1.213 3.074.149.198 2.096 3.2 5.077 4.487.709.306 1.262.489 1.694.625.712.227 1.36.195 1.871.118.571-.085 1.758-.719 2.006-1.413.248-.694.248-1.289.173-1.413-.074-.124-.272-.198-.57-.347m-5.421 7.403h-.004a9.87 9.87 0 01-5.031-1.378l-.361-.214-3.741.982.998-3.648-.235-.374a9.86 9.86 0 01-1.51-5.26c.001-5.45 4.436-9.884 9.888-9.884 2.64 0 5.122 1.03 6.988 2.898a9.825 9.825 0 012.893 6.994c-.003 5.45-4.437 9.884-9.885 9.884m8.413-18.297A11.815 11.815 0 0012.05 0C5.495 0 .16 5.335.157 11.892c0 2.096.547 4.142 1.588 5.945L.057 24l6.305-1.654a11.882 11.882 0 005.683 1.448h.005c6.554 0 11.89-5.335 11.893-11.893a11.821 11.821 0 00-3.48-8.413z" />
                </svg>
              </div>
              <div className="min-w-0">
                <p className="text-sm font-semibold text-foreground truncate">
                  {whatsappLabel || 'Chat with us on WhatsApp'}
                </p>
                <p className="text-xs text-muted-foreground">
                  {whatsappEnabled
                    ? whatsappNumber
                      ? `Opens chat with ${whatsappNumber}`
                      : 'No number set — add a phone number'
                    : 'Currently hidden (toggle is OFF)'}
                </p>
              </div>
            </div>
          </div>

          {/* Save button + success indicator */}
          <div className="flex items-center justify-end gap-3">
            {whatsappSuccess && (
              <span className="text-sm text-emerald-600 flex items-center gap-1.5">
                <CheckCircle2 className="h-4 w-4" />
                Saved!
              </span>
            )}
            <Button
              className="bg-[#25D366] hover:bg-[#1ebe5d] text-white"
              onClick={handleSaveWhatsApp}
              disabled={whatsappSaving}
            >
              {whatsappSaving ? (
                <Loader2 className="h-4 w-4 mr-2 animate-spin" />
              ) : (
                <Save className="h-4 w-4 mr-2" />
              )}
              Save WhatsApp Settings
            </Button>
          </div>
        </CardContent>
      </Card>

      {/* Live Chat Widget Toggle */}
      <Card className="border-border/50">
        <CardHeader>
          <CardTitle className="text-lg flex items-center gap-2">
            <span className="inline-flex h-7 w-7 items-center justify-center rounded-md bg-primary/10">
              <MessageCircle className="h-4 w-4 text-primary" />
            </span>
            Live Chat Widget
          </CardTitle>
          <CardDescription>
            Toggle the floating live chat button (right side of the screen). When
            OFF, the chat widget stops appearing on the public website and
            visitors cannot start new conversations. Manage active conversations
            from the <strong>Live Chat</strong> tab in the sidebar.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-5">
          {/* Enable / Disable toggle */}
          <div className="flex items-center justify-between rounded-lg border border-border/60 p-4 bg-muted/30">
            <div className="space-y-0.5 pr-4">
              <Label htmlFor="livechat-enabled" className="text-sm font-semibold">
                Show live chat widget
              </Label>
              <p className="text-xs text-muted-foreground">
                {livechatEnabled
                  ? 'ON — visitors can open the chat and send you messages.'
                  : 'OFF — the chat button is hidden from the public website.'}
              </p>
            </div>
            <Switch
              id="livechat-enabled"
              checked={livechatEnabled}
              onCheckedChange={setLivechatEnabled}
            />
          </div>

          {/* Save button + success indicator */}
          <div className="flex items-center justify-end gap-3">
            {livechatSuccess && (
              <span className="text-sm text-emerald-600 flex items-center gap-1.5">
                <CheckCircle2 className="h-4 w-4" />
                Saved!
              </span>
            )}
            <Button
              onClick={handleSaveLiveChat}
              disabled={livechatSaving}
            >
              {livechatSaving ? (
                <Loader2 className="h-4 w-4 mr-2 animate-spin" />
              ) : (
                <Save className="h-4 w-4 mr-2" />
              )}
              Save Live Chat Setting
            </Button>
          </div>
        </CardContent>
      </Card>

      {/* External Chatbot / Live Chat Embed Code */}
      <Card className="border-border/50">
        <CardHeader>
          <CardTitle className="text-lg flex items-center gap-2">
            <span className="inline-flex h-7 w-7 items-center justify-center rounded-md bg-primary/10">
              <Code2 className="h-4 w-4 text-primary" />
            </span>
            External Chatbot / Live Chat Embed Code
          </CardTitle>
          <CardDescription>
            Paste the embed code from any third-party chat service (e.g.{' '}
            <strong>Tawk.to</strong>, <strong>Intercom</strong>,{' '}
            <strong>Crisp</strong>, <strong>Tidio</strong>,{' '}
            <strong>HubSpot</strong>) and it will appear on every public page
            of the website. Use this together with the built-in Live Chat and
            WhatsApp toggles above — enable whichever channels you want, in
            any combination.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-5">
          {/* Enable / Disable toggle */}
          <div className="flex items-center justify-between rounded-lg border border-border/60 p-4 bg-muted/30">
            <div className="space-y-0.5 pr-4">
              <Label htmlFor="external-chat-enabled" className="text-sm font-semibold">
                Enable external chat embed
              </Label>
              <p className="text-xs text-muted-foreground">
                {externalChatEnabled
                  ? 'ON — the embed code below is injected on all public pages.'
                  : 'OFF — no external embed code is loaded. Paste your code and turn this on to activate.'}
              </p>
            </div>
            <Switch
              id="external-chat-enabled"
              checked={externalChatEnabled}
              onCheckedChange={setExternalChatEnabled}
            />
          </div>

          {/* Chat type selector */}
          <div className="space-y-2">
            <Label htmlFor="external-chat-type" className="text-sm font-medium">
              Chat Type
            </Label>
            <Select value={externalChatType} onValueChange={setExternalChatType}>
              <SelectTrigger id="external-chat-type" className="w-full sm:w-72">
                <SelectValue placeholder="Select type" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="chatbot">Chatbot (AI / automated)</SelectItem>
                <SelectItem value="livechat">Live Chat (human agents)</SelectItem>
                <SelectItem value="other">Other</SelectItem>
              </SelectContent>
            </Select>
            <p className="text-xs text-muted-foreground">
              This label is for your own organisation. It does not change how the
              embed code works.
            </p>
          </div>

          {/* Embed code textarea */}
          <div className="space-y-2">
            <Label htmlFor="external-chat-code" className="text-sm font-medium">
              Embed Code <span className="text-muted-foreground font-normal">(HTML / &lt;script&gt;)</span>
            </Label>
            <Textarea
              id="external-chat-code"
              value={externalChatCode}
              onChange={(e) => setExternalChatCode(e.target.value)}
              rows={9}
              className="font-mono text-xs"
              placeholder={'<!-- Paste your chat widget embed code here -->\n<script type="text/javascript">\n  // e.g. Tawk.to, Intercom, Crisp, Tidio embed\n</script>'}
            />
            <p className="text-xs text-muted-foreground">
              Paste the full snippet exactly as provided by your chat service.
              Only the code inside this box is embedded.
            </p>
          </div>

          {/* Security warning */}
          <div className="flex items-start gap-2.5 rounded-lg border border-amber-300/60 bg-amber-50 dark:bg-amber-950/30 p-3.5">
            <AlertCircle className="h-4 w-4 text-amber-600 mt-0.5 shrink-0" />
            <p className="text-xs text-amber-800 dark:text-amber-200">
              <strong>Security note:</strong> only paste embed code from
              providers you trust. This code runs on every page of your website.
              Changes take effect for visitors on the next page load.
            </p>
          </div>

          {/* Save button + success indicator */}
          <div className="flex items-center justify-end gap-3">
            {externalChatSuccess && (
              <span className="text-sm text-emerald-600 flex items-center gap-1.5">
                <CheckCircle2 className="h-4 w-4" />
                Saved!
              </span>
            )}
            <Button
              onClick={handleSaveExternalChat}
              disabled={externalChatSaving}
            >
              {externalChatSaving ? (
                <Loader2 className="h-4 w-4 mr-2 animate-spin" />
              ) : (
                <Save className="h-4 w-4 mr-2" />
              )}
              Save External Chat Embed
            </Button>
          </div>
        </CardContent>
      </Card>

      {/* Store Link Setting */}
      <Card className="border-border/50">
        <CardHeader>
          <CardTitle className="text-lg flex items-center gap-2">
            <span className="inline-flex h-7 w-7 items-center justify-center rounded-md bg-primary/10">
              <ShoppingBag className="h-4 w-4 text-primary" />
            </span>
            Store Link
          </CardTitle>
          <CardDescription>
            Paste the URL of your external online store (e.g. a Shopify site). When
            visitors click <strong>Store</strong> in the website menu, the link opens
            in a new tab. Leave blank to hide the store button behaviour (the menu
            item still appears but does nothing until a URL is set).
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="space-y-2">
            <Label htmlFor="store-url" className="text-sm font-medium">
              Store URL
            </Label>
            <Input
              id="store-url"
              type="url"
              placeholder="https://shop.dreamcraftinstitute.org"
              value={storeUrl}
              onChange={(e) => setStoreUrl(e.target.value)}
            />
            <p className="text-xs text-muted-foreground">
              Use a full URL including https://
            </p>
          </div>
          <div className="flex items-center justify-end gap-3">
            {storeSuccess && (
              <span className="text-sm text-emerald-600 flex items-center gap-1.5">
                <CheckCircle2 className="h-4 w-4" />
                Saved!
              </span>
            )}
            <Button onClick={handleSaveStore} disabled={storeSaving}>
              {storeSaving ? (
                <Loader2 className="h-4 w-4 mr-2 animate-spin" />
              ) : (
                <Save className="h-4 w-4 mr-2" />
              )}
              Save Store Link
            </Button>
          </div>
        </CardContent>
      </Card>

      {/* Donation Payment Details */}
      <Card className="border-rose-200/50 bg-gradient-to-br from-rose-50/40 to-card dark:from-rose-950/20 dark:to-card">
        <CardHeader>
          <CardTitle className="text-lg flex items-center gap-2">
            <span className="inline-flex h-7 w-7 items-center justify-center rounded-md bg-rose-100 text-rose-700 dark:bg-rose-900/40 dark:text-rose-400">
              <Heart className="h-4 w-4" />
            </span>
            Donation Payment Details
          </CardTitle>
          <CardDescription>
            The account numbers and phone numbers donors see on the{' '}
            <strong>Donate</strong> page when they choose a payment method.
            Update these whenever your bank or mobile-money details change —
            the Donate page updates instantly for everyone.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-5">
          {/* Bank Transfer */}
          <div className="rounded-lg border border-border/60 p-4 bg-background/60 space-y-4">
            <h4 className="text-sm font-semibold flex items-center gap-2">
              <Banknote className="h-4 w-4 text-emerald-600" />
              Bank Transfer
            </h4>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="space-y-2">
                <Label htmlFor="donation-bank-name" className="text-sm font-medium">
                  Bank Name
                </Label>
                <Input
                  id="donation-bank-name"
                  placeholder="National Bank of Malawi"
                  value={donationFields.donation_bank_name || ''}
                  onChange={(e) => setDonationFields((prev) => ({ ...prev, donation_bank_name: e.target.value }))}
                />
              </div>
              <div className="space-y-2">
                <Label htmlFor="donation-account-name" className="text-sm font-medium">
                  Account Name
                </Label>
                <Input
                  id="donation-account-name"
                  placeholder="DreamCraft Christian Institute"
                  value={donationFields.donation_account_name || ''}
                  onChange={(e) => setDonationFields((prev) => ({ ...prev, donation_account_name: e.target.value }))}
                />
              </div>
              <div className="space-y-2 sm:col-span-2">
                <Label htmlFor="donation-account-number" className="text-sm font-medium">
                  Account Number
                </Label>
                <Input
                  id="donation-account-number"
                  placeholder="7123456789"
                  value={donationFields.donation_account_number || ''}
                  onChange={(e) => setDonationFields((prev) => ({ ...prev, donation_account_number: e.target.value }))}
                />
              </div>
            </div>
          </div>

          {/* Airtel Money */}
          <div className="rounded-lg border border-border/60 p-4 bg-background/60 space-y-4">
            <h4 className="text-sm font-semibold flex items-center gap-2">
              <Smartphone className="h-4 w-4 text-rose-600" />
              Airtel Money
            </h4>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="space-y-2">
                <Label htmlFor="donation-airtel-number" className="text-sm font-medium">
                  Airtel Money Number
                </Label>
                <Input
                  id="donation-airtel-number"
                  type="tel"
                  placeholder="+265 888 123 456"
                  value={donationFields.donation_airtel_number || ''}
                  onChange={(e) => setDonationFields((prev) => ({ ...prev, donation_airtel_number: e.target.value }))}
                />
              </div>
              <div className="space-y-2">
                <Label htmlFor="donation-airtel-name" className="text-sm font-medium">
                  Registered Name
                </Label>
                <Input
                  id="donation-airtel-name"
                  placeholder="DreamCraft Christian Institute"
                  value={donationFields.donation_airtel_name || ''}
                  onChange={(e) => setDonationFields((prev) => ({ ...prev, donation_airtel_name: e.target.value }))}
                />
              </div>
            </div>
          </div>

          {/* TNM Mpamba */}
          <div className="rounded-lg border border-border/60 p-4 bg-background/60 space-y-4">
            <h4 className="text-sm font-semibold flex items-center gap-2">
              <Smartphone className="h-4 w-4 text-amber-600" />
              TNM Mpamba
            </h4>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="space-y-2">
                <Label htmlFor="donation-tnm-number" className="text-sm font-medium">
                  TNM Mpamba Number
                </Label>
                <Input
                  id="donation-tnm-number"
                  type="tel"
                  placeholder="+265 999 123 456"
                  value={donationFields.donation_tnm_number || ''}
                  onChange={(e) => setDonationFields((prev) => ({ ...prev, donation_tnm_number: e.target.value }))}
                />
              </div>
              <div className="space-y-2">
                <Label htmlFor="donation-tnm-name" className="text-sm font-medium">
                  Registered Name
                </Label>
                <Input
                  id="donation-tnm-name"
                  placeholder="DreamCraft Christian Institute"
                  value={donationFields.donation_tnm_name || ''}
                  onChange={(e) => setDonationFields((prev) => ({ ...prev, donation_tnm_name: e.target.value }))}
                />
              </div>
            </div>
          </div>

          {/* Exchange rate */}
          <div className="rounded-lg border border-border/60 p-4 bg-background/60 space-y-4">
            <h4 className="text-sm font-semibold flex items-center gap-2">
              <CreditCard className="h-4 w-4 text-primary" />
              Exchange Rate
            </h4>
            <div className="space-y-2">
              <Label htmlFor="donation-mwk-rate" className="text-sm font-medium">
                USD → Malawi Kwacha rate (MK per $1)
              </Label>
              <Input
                id="donation-mwk-rate"
                type="number"
                min={1}
                placeholder="1750"
                value={donationFields.donation_mwk_rate || ''}
                onChange={(e) => setDonationFields((prev) => ({ ...prev, donation_mwk_rate: e.target.value }))}
              />
              <p className="text-xs text-muted-foreground">
                Used to show donors the Kwacha equivalent of their USD donation
                and to pre-fill the amount on the payment instructions.
              </p>
            </div>
          </div>

          <div className="flex items-center justify-end gap-3">
            {donationSuccess && (
              <span className="text-sm text-emerald-600 flex items-center gap-1.5">
                <CheckCircle2 className="h-4 w-4" />
                Saved!
              </span>
            )}
            <Button onClick={handleSaveDonation} disabled={donationSaving}>
              {donationSaving ? (
                <Loader2 className="h-4 w-4 mr-2 animate-spin" />
              ) : (
                <Save className="h-4 w-4 mr-2" />
              )}
              Save Donation Details
            </Button>
          </div>
        </CardContent>
      </Card>

      {/* Footer & Contact Info */}
      <Card className="border-border/50">
        <CardHeader>
          <CardTitle className="text-lg flex items-center gap-2">
            <span className="inline-flex h-7 w-7 items-center justify-center rounded-md bg-primary/10">
              <Mail className="h-4 w-4 text-primary" />
            </span>
            Footer &amp; Contact Info
          </CardTitle>
          <CardDescription>
            Edit everything shown in the website footer: the{' '}
            <strong>Contact Us</strong> section (country/location, email,
            phone), the brand description, the bottom-bar tagline, the
            copyright line and the Facebook link.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="space-y-2">
              <Label htmlFor="footer-country" className="text-sm font-medium">
                Country / Location
              </Label>
              <Input
                id="footer-country"
                placeholder="Malawi, Africa"
                value={footerFields.footer_country || ''}
                onChange={(e) => setFooterFields((prev) => ({ ...prev, footer_country: e.target.value }))}
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="footer-contact-email" className="text-sm font-medium">
                Contact Email
              </Label>
              <Input
                id="footer-contact-email"
                type="email"
                placeholder="info@dreamcraftinstitute.org"
                value={footerFields.contact_email || ''}
                onChange={(e) => setFooterFields((prev) => ({ ...prev, contact_email: e.target.value }))}
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="footer-contact-phone" className="text-sm font-medium">
                Contact Phone
              </Label>
              <Input
                id="footer-contact-phone"
                type="tel"
                placeholder="24/7 Support Available"
                value={footerFields.contact_phone || ''}
                onChange={(e) => setFooterFields((prev) => ({ ...prev, contact_phone: e.target.value }))}
              />
              <p className="text-xs text-muted-foreground">
                Leave blank to show &quot;24/7 Support Available&quot;.
              </p>
            </div>
            <div className="space-y-2">
              <Label htmlFor="footer-social-facebook" className="text-sm font-medium">
                Facebook URL
              </Label>
              <Input
                id="footer-social-facebook"
                type="url"
                placeholder="https://www.facebook.com/your-page"
                value={footerFields.social_facebook || ''}
                onChange={(e) => setFooterFields((prev) => ({ ...prev, social_facebook: e.target.value }))}
              />
            </div>
          </div>
          <div className="space-y-2">
            <Label htmlFor="footer-description" className="text-sm font-medium">
              Footer Description
            </Label>
            <Textarea
              id="footer-description"
              rows={3}
              placeholder="Short description shown under the logo in the footer."
              value={footerFields.footer_description || ''}
              onChange={(e) => setFooterFields((prev) => ({ ...prev, footer_description: e.target.value }))}
            />
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="space-y-2">
              <Label htmlFor="footer-tagline" className="text-sm font-medium">
                Footer Tagline (bottom bar)
              </Label>
              <Input
                id="footer-tagline"
                placeholder="Free Christian Education for All"
                value={footerFields.footer_tagline || ''}
                onChange={(e) => setFooterFields((prev) => ({ ...prev, footer_tagline: e.target.value }))}
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="footer-copyright" className="text-sm font-medium">
                Copyright Text
              </Label>
              <Input
                id="footer-copyright"
                placeholder="© 2025 DreamCraft Christian Institute"
                value={footerFields.footer_text || ''}
                onChange={(e) => setFooterFields((prev) => ({ ...prev, footer_text: e.target.value }))}
              />
              <p className="text-xs text-muted-foreground">
                Leave blank for an automatic &quot;© year … All rights
                reserved.&quot; line.
              </p>
            </div>
          </div>
          <div className="flex items-center justify-end gap-3">
            {footerSuccess && (
              <span className="text-sm text-emerald-600 flex items-center gap-1.5">
                <CheckCircle2 className="h-4 w-4" />
                Saved!
              </span>
            )}
            <Button onClick={handleSaveFooter} disabled={footerSaving}>
              {footerSaving ? (
                <Loader2 className="h-4 w-4 mr-2 animate-spin" />
              ) : (
                <Save className="h-4 w-4 mr-2" />
              )}
              Save Footer Info
            </Button>
          </div>
        </CardContent>
      </Card>

      {/* Faculty / Team Members Management */}
      <Card className="border-border/50">
        <CardHeader>
          <CardTitle className="text-lg flex items-center gap-2">
            <span className="inline-flex h-7 w-7 items-center justify-center rounded-md bg-primary/10">
              <Users className="h-4 w-4 text-primary" />
            </span>
            Faculty &amp; Team Members
          </CardTitle>
          <CardDescription>
            Add the faculty and team members that appear on the public{' '}
            <strong>Faculty</strong> page (reachable from the About page).
            Upload a photo and write a short bio for each member. Members are
            ordered by the &quot;Order&quot; field (lower numbers appear first).
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-6">
          {/* Add / Edit form */}
          <div className="rounded-lg border border-border/60 p-4 bg-muted/30 space-y-4">
            <div className="flex items-center justify-between">
              <h4 className="text-sm font-semibold">
                {facultyEditingId ? 'Edit Faculty Member' : 'Add New Faculty Member'}
              </h4>
              {facultyEditingId && (
                <Button variant="ghost" size="sm" onClick={handleCancelFacultyEdit}>
                  Cancel
                </Button>
              )}
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="space-y-2">
                <Label htmlFor="faculty-name" className="text-sm font-medium">
                  Name <span className="text-destructive">*</span>
                </Label>
                <Input
                  id="faculty-name"
                  placeholder="Dr. John Smith"
                  value={facultyName}
                  onChange={(e) => setFacultyName(e.target.value)}
                />
              </div>
              <div className="space-y-2">
                <Label htmlFor="faculty-title" className="text-sm font-medium">
                  Title / Role <span className="text-destructive">*</span>
                </Label>
                <Input
                  id="faculty-title"
                  placeholder="Dean of Students"
                  value={facultyTitle}
                  onChange={(e) => setFacultyTitle(e.target.value)}
                />
              </div>
            </div>
            <div className="space-y-2">
              <Label htmlFor="faculty-bio" className="text-sm font-medium">
                Short Bio
              </Label>
              <Textarea
                id="faculty-bio"
                rows={3}
                placeholder="A brief description of the faculty member's background, expertise, and passion for ministry."
                value={facultyBio}
                onChange={(e) => setFacultyBio(e.target.value)}
              />
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="space-y-2">
                <Label htmlFor="faculty-order" className="text-sm font-medium">
                  Display Order
                </Label>
                <Input
                  id="faculty-order"
                  type="number"
                  min={0}
                  placeholder="0"
                  value={facultyOrder}
                  onChange={(e) => setFacultyOrder(parseInt(e.target.value, 10) || 0)}
                />
                <p className="text-xs text-muted-foreground">Lower numbers appear first.</p>
              </div>
              {/* Image upload */}
              <div className="space-y-2">
                <Label className="text-sm font-medium">Photo</Label>
                <div className="flex items-center gap-3">
                  {facultyImage ? (
                    <img
                      src={facultyImage}
                      alt="Faculty preview"
                      className="h-16 w-16 rounded-full object-cover border-2 border-border"
                    />
                  ) : (
                    <div className="h-16 w-16 rounded-full bg-muted flex items-center justify-center border-2 border-border">
                      <ImagePlus className="h-6 w-6 text-muted-foreground" />
                    </div>
                  )}
                  <div className="flex flex-col gap-2">
                    <input
                      ref={facultyImageInputRef}
                      type="file"
                      accept="image/*"
                      className="hidden"
                      onChange={(e) => {
                        const file = e.target.files?.[0]
                        if (file) handleFacultyImageUpload(file)
                      }}
                    />
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      onClick={() => facultyImageInputRef.current?.click()}
                    >
                      <ImagePlus className="h-4 w-4 mr-2" />
                      {facultyImage ? 'Change Photo' : 'Upload Photo'}
                    </Button>
                    {facultyImage && (
                      <Button
                        type="button"
                        variant="ghost"
                        size="sm"
                        onClick={() => setFacultyImage('')}
                      >
                        Remove
                      </Button>
                    )}
                  </div>
                </div>
              </div>
            </div>
            <div className="flex justify-end">
              <Button onClick={handleSaveFaculty} disabled={facultySaving}>
                {facultySaving ? (
                  <Loader2 className="h-4 w-4 mr-2 animate-spin" />
                ) : (
                  <Save className="h-4 w-4 mr-2" />
                )}
                {facultyEditingId ? 'Update Member' : 'Add Member'}
              </Button>
            </div>
          </div>

          {/* Existing members list */}
          <div className="space-y-3">
            <h4 className="text-sm font-semibold text-muted-foreground uppercase tracking-wider">
              Current Members ({faculty.length})
            </h4>
            {facultyLoading ? (
              <div className="space-y-2">
                {Array.from({ length: 2 }).map((_, i) => (
                  <Skeleton key={i} className="h-16 w-full" />
                ))}
              </div>
            ) : faculty.length === 0 ? (
              <p className="text-sm text-muted-foreground text-center py-6">
                No faculty members yet. Add one above.
              </p>
            ) : (
              <div className="space-y-2 max-h-80 overflow-y-auto">
                {faculty.map((m) => (
                  <div
                    key={m.id}
                    className="flex items-center gap-3 rounded-lg border border-border/60 p-3 bg-background"
                  >
                    {m.image ? (
                      <img
                        src={m.image}
                        alt={m.name}
                        className="h-10 w-10 rounded-full object-cover"
                      />
                    ) : (
                      <div className="h-10 w-10 rounded-full bg-muted flex items-center justify-center">
                        <Users className="h-5 w-5 text-muted-foreground" />
                      </div>
                    )}
                    <div className="flex-1 min-w-0">
                      <p className="text-sm font-medium text-foreground truncate">{m.name}</p>
                      <p className="text-xs text-muted-foreground truncate">{m.title}</p>
                    </div>
                    <div className="flex items-center gap-1">
                      <Button
                        variant="ghost"
                        size="icon"
                        className="h-8 w-8"
                        onClick={() => handleEditFaculty(m)}
                        aria-label={`Edit ${m.name}`}
                      >
                        <Pencil className="h-4 w-4" />
                      </Button>
                      <Button
                        variant="ghost"
                        size="icon"
                        className="h-8 w-8 text-destructive hover:text-destructive"
                        onClick={() => handleDeleteFaculty(m.id)}
                        aria-label={`Delete ${m.name}`}
                      >
                        <Trash2 className="h-4 w-4" />
                      </Button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </CardContent>
      </Card>

      {/* Settings Form */}
      <Card className="border-border/50">
        <CardHeader>
          <CardTitle className="text-lg">General Settings</CardTitle>
          <CardDescription>Manage your institute information and preferences</CardDescription>
        </CardHeader>
        <CardContent className="space-y-5">
          {/* Institute Info Group */}
          <div>
            <h3 className="text-sm font-semibold text-muted-foreground uppercase tracking-wider mb-4">Institute Information</h3>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              {settingsConfig.filter((c) => ['institute_name', 'tagline', 'contact_email', 'contact_phone', 'address'].includes(c.key)).map((config) => (
                <div key={config.key} className={config.key === 'address' ? 'sm:col-span-2' : ''}>
                  <Label htmlFor={config.key} className="text-sm font-medium mb-1.5 block">
                    {config.label}
                  </Label>
                  <Input
                    id={config.key}
                    type={config.type}
                    placeholder={config.placeholder}
                    value={formFields[config.key] || ''}
                    onChange={(e) => updateField(config.key, e.target.value)}
                  />
                </div>
              ))}
            </div>
          </div>

          <Separator />

          {/* Content Group */}
          <div>
            <h3 className="text-sm font-semibold text-muted-foreground uppercase tracking-wider mb-4">Content</h3>
            <div className="space-y-4">
              {settingsConfig.filter((c) => ['welcome_message', 'footer_text'].includes(c.key)).map((config) => (
                <div key={config.key}>
                  <Label htmlFor={config.key} className="text-sm font-medium mb-1.5 block">
                    {config.label}
                  </Label>
                  {config.type === 'textarea' ? (
                    <Textarea
                      id={config.key}
                      placeholder={config.placeholder}
                      value={formFields[config.key] || ''}
                      onChange={(e) => updateField(config.key, e.target.value)}
                      rows={3}
                    />
                  ) : (
                    <Input
                      id={config.key}
                      placeholder={config.placeholder}
                      value={formFields[config.key] || ''}
                      onChange={(e) => updateField(config.key, e.target.value)}
                    />
                  )}
                </div>
              ))}
            </div>
          </div>

          <Separator />

          {/* Social Media Group */}
          <div>
            <h3 className="text-sm font-semibold text-muted-foreground uppercase tracking-wider mb-4">Social Media</h3>
            <div className="space-y-4">
              {settingsConfig.filter((c) => c.key.startsWith('social_')).map((config) => (
                <div key={config.key}>
                  <Label htmlFor={config.key} className="text-sm font-medium mb-1.5 block">
                    {config.label}
                  </Label>
                  <Input
                    id={config.key}
                    placeholder={config.placeholder}
                    value={formFields[config.key] || ''}
                    onChange={(e) => updateField(config.key, e.target.value)}
                  />
                </div>
              ))}
            </div>
          </div>

          <Separator />

          {/* Save Button */}
          <div className="flex items-center justify-end gap-3">
            <Button variant="outline" onClick={fetchSettings}>Reset</Button>
            <Button
              className="bg-primary hover:bg-primary/90"
              onClick={handleSave}
              disabled={saving}
            >
              {saving ? (
                <Loader2 className="h-4 w-4 mr-2 animate-spin" />
              ) : (
                <Save className="h-4 w-4 mr-2" />
              )}
              Save Settings
            </Button>
          </div>
        </CardContent>
      </Card>

      {/* Custom Settings */}
      <Card className="border-border/50">
        <CardHeader>
          <CardTitle className="text-lg">Custom Settings</CardTitle>
          <CardDescription>All settings stored in the database</CardDescription>
        </CardHeader>
        <CardContent>
          {settings.length === 0 ? (
            <p className="text-sm text-muted-foreground text-center py-4">No custom settings configured yet</p>
          ) : (
            <div className="space-y-2 max-h-64 overflow-y-auto">
              {settings.map((setting) => (
                <div key={setting.id} className="flex items-center gap-3 p-2 rounded hover:bg-muted/50">
                  <span className="text-xs font-mono font-medium text-primary w-40 truncate">{setting.key}</span>
                  <span className="text-xs text-muted-foreground flex-1 truncate">{setting.value}</span>
                  <span className="text-[10px] text-muted-foreground shrink-0">
                    {formatDate(setting.updatedAt)}
                  </span>
                </div>
              ))}
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  )
}

// ─── Email Center Section ─────────────────────────────────────────────────────

interface EmailLogEntry {
  id: string
  to: string
  subject: string
  type: string
  status: string
  error: string | null
  createdAt: string
  user?: { id: string; name: string; email: string } | null
}

interface EmailLogsStats {
  total: number
  sent: number
  failed: number
  welcome: number
  passwordReset: number
  courseComplete: number
  enrollWelcome: number
  inactivityNudge: number
}

interface EmailLogsResponse {
  emails: EmailLogEntry[]
  total: number
  stats: EmailLogsStats
}

interface SweepSummaryResult {
  skipped?: boolean
  reason?: string
  checked: number
  sent: number
  skippedCount: number
}

const SMTP_FORM_FIELDS: { key: string; label: string; placeholder?: string; inputType?: string; hint?: string }[] = [
  { key: 'smtp_host', label: 'SMTP Host', placeholder: 'smtp.example.com' },
  { key: 'smtp_port', label: 'SMTP Port', placeholder: '465', hint: '465 = SSL/TLS, 587 = STARTTLS' },
  { key: 'smtp_user', label: 'SMTP Username', placeholder: 'user@example.com' },
  { key: 'smtp_pass', label: 'SMTP Password', inputType: 'password', placeholder: 'SMTP or app password' },
  { key: 'smtp_from_email', label: 'From Email', placeholder: 'noreply@dreamcraft.org' },
  { key: 'smtp_from_name', label: 'From Name', placeholder: 'DreamCraft Christian Institute' },
  { key: 'site_url', label: 'Site URL', placeholder: 'https://dreamcraft-lms-jdo0.zai-ai.site', hint: 'Used for links and buttons inside emails' },
]

function formatEmailTimestamp(dateStr: string) {
  return new Date(dateStr).toLocaleString('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
  })
}

function getEmailStatusBadgeClass(status: string) {
  switch (status) {
    case 'sent':
      return 'bg-emerald-100 text-emerald-800 border-emerald-200'
    case 'logged':
      return 'bg-amber-100 text-amber-800 border-amber-200'
    case 'failed':
      return 'bg-red-100 text-red-800 border-red-200'
    default:
      return 'bg-gray-100 text-gray-800 border-gray-200'
  }
}

function getEmailTypeLabel(type: string) {
  return type.replace(/_/g, ' ')
}

function EmailCenterSection() {
  const { currentUser } = useAppStore()
  const adminId = currentUser?.id || ''

  const [settingsMap, setSettingsMap] = useState<Record<string, string>>({})
  const [form, setForm] = useState<Record<string, string>>({})
  const [secureEnabled, setSecureEnabled] = useState(true)
  const [emailEnabled, setEmailEnabled] = useState(true)
  const [logs, setLogs] = useState<EmailLogEntry[]>([])
  const [logStats, setLogStats] = useState<EmailLogsStats | null>(null)
  const [loading, setLoading] = useState(true)
  const [savingSmtp, setSavingSmtp] = useState(false)
  const [sendingTest, setSendingTest] = useState(false)
  const [sweeping, setSweeping] = useState(false)
  const [testResult, setTestResult] = useState<string | null>(null)
  const [sweepResult, setSweepResult] = useState<string | null>(null)

  const fetchSettings = useCallback(async () => {
    try {
      const res = await fetch('/api/settings')
      if (!res.ok) throw new Error('Failed to fetch settings')
      const data = (await res.json()) as SiteSetting[]
      const map: Record<string, string> = {}
      for (const setting of data) map[setting.key] = setting.value
      setSettingsMap(map)
      setForm({
        smtp_host: map.smtp_host || '',
        smtp_port: map.smtp_port || '465',
        smtp_user: map.smtp_user || '',
        smtp_pass: map.smtp_pass || '',
        smtp_from_email: map.smtp_from_email || '',
        smtp_from_name: map.smtp_from_name || 'DreamCraft Christian Institute',
        site_url: map.site_url || '',
      })
      const portValue = map.smtp_port || '465'
      const secureRaw = (map.smtp_secure || '').toLowerCase()
      setSecureEnabled(secureRaw === '' ? portValue === '465' : secureRaw === 'true')
      setEmailEnabled((map.email_enabled || 'true').toLowerCase() !== 'false')
    } catch (err) {
      console.error('Error fetching email settings:', err)
      toast.error('Failed to load SMTP settings')
    }
  }, [])

  const fetchLogs = useCallback(async () => {
    try {
      const res = await fetch('/api/email?action=logs&limit=25')
      if (!res.ok) throw new Error('Failed to fetch email logs')
      const data = (await res.json()) as EmailLogsResponse
      setLogs(data.emails || [])
      setLogStats(data.stats || null)
    } catch (err) {
      console.error('Error fetching email logs:', err)
      toast.error('Failed to load email log')
    }
  }, [])

  useEffect(() => {
    let mounted = true
    Promise.all([fetchSettings(), fetchLogs()]).finally(() => {
      if (mounted) setLoading(false)
    })
    return () => {
      mounted = false
    }
  }, [fetchSettings, fetchLogs])

  const smtpConfigured = Boolean(settingsMap.smtp_host && settingsMap.smtp_user && settingsMap.smtp_pass)

  const saveSmtp = async () => {
    setSavingSmtp(true)
    try {
      const payload: Record<string, string> = {
        ...form,
        smtp_secure: secureEnabled ? 'true' : 'false',
        email_enabled: emailEnabled ? 'true' : 'false',
      }
      for (const [key, value] of Object.entries(payload)) {
        const res = await fetch('/api/settings', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ key, value }),
        })
        if (!res.ok) throw new Error(`Failed to save setting "${key}"`)
      }
      await fetchSettings()
      toast.success('SMTP settings saved')
    } catch (err) {
      console.error('Error saving SMTP settings:', err)
      toast.error(err instanceof Error ? err.message : 'Failed to save SMTP settings')
    } finally {
      setSavingSmtp(false)
    }
  }

  const sendTest = async () => {
    if (!adminId) return
    setSendingTest(true)
    try {
      const res = await fetch('/api/email', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'test', userId: adminId }),
      })
      const data = (await res.json()) as { ok?: boolean; status?: string; to?: string; message?: string; error?: string }
      if (!res.ok || !data.ok) throw new Error(data.error || data.message || 'Test email failed')
      setTestResult(`${data.message || 'Test email processed'}${data.to ? ` — sent to ${data.to}` : ''}`)
      toast.success(data.message || 'Test email on its way')
      fetchLogs()
    } catch (err) {
      console.error('Error sending test email:', err)
      toast.error(err instanceof Error ? err.message : 'Failed to send test email')
    } finally {
      setSendingTest(false)
    }
  }

  const runSweep = async () => {
    if (!adminId) return
    setSweeping(true)
    try {
      const res = await fetch('/api/email', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'sweep', userId: adminId }),
      })
      const data = (await res.json()) as { ok?: boolean; error?: string; summary?: SweepSummaryResult }
      if (!res.ok || !data.ok) throw new Error(data.error || 'Inactivity sweep failed')
      const summary = data.summary
      if (summary?.skipped) {
        setSweepResult(`Sweep skipped: ${summary.reason || 'email sending is unavailable'}`)
        toast.info('Sweep skipped')
      } else if (summary) {
        const skippedPart = summary.skippedCount > 0 ? `, ${summary.skippedCount} skipped` : ''
        setSweepResult(`${summary.sent} nudges sent${skippedPart} (checked ${summary.checked} enrollments)`)
        toast.success(summary.sent > 0 ? `${summary.sent} nudges sent` : 'Sweep finished — no nudges were due')
      } else {
        setSweepResult('Sweep finished')
      }
      fetchLogs()
    } catch (err) {
      console.error('Error running inactivity sweep:', err)
      toast.error(err instanceof Error ? err.message : 'Failed to run inactivity sweep')
    } finally {
      setSweeping(false)
    }
  }

  if (loading) {
    return (
      <div className="max-w-4xl space-y-6">
        <Skeleton className="h-9 w-56" />
        <Skeleton className="h-28 w-full" />
        <Skeleton className="h-72 w-full" />
        <Skeleton className="h-64 w-full" />
      </div>
    )
  }

  return (
    <div className="max-w-4xl space-y-6">
      {/* Header */}
      <div>
        <h1 className="text-2xl sm:text-3xl font-bold text-foreground">Email Center</h1>
        <p className="text-muted-foreground mt-1">
          Configure outgoing email, run automated sweeps, and monitor every message the system sends.
        </p>
      </div>

      {/* SMTP status */}
      <Card className="border-border/50">
        <CardContent className="p-4 sm:p-6">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-primary/10">
                <Mail className="h-5 w-5 text-primary" />
              </div>
              <div>
                <p className="text-sm font-semibold text-foreground">Outgoing Email Status</p>
                <p className="text-xs text-muted-foreground">
                  From: {settingsMap.smtp_from_name || 'DreamCraft Christian Institute'} &lt;{settingsMap.smtp_from_email || settingsMap.smtp_user || 'not set'}&gt;
                </p>
              </div>
            </div>
            {emailEnabled ? (
              smtpConfigured ? (
                <Badge className="bg-emerald-100 text-emerald-800 border-emerald-200">SMTP configured</Badge>
              ) : (
                <Badge className="bg-amber-100 text-amber-800 border-amber-200">Not configured — emails are logged only</Badge>
              )
            ) : (
              <Badge className="bg-amber-100 text-amber-800 border-amber-200">Email sending disabled</Badge>
            )}
          </div>
        </CardContent>
      </Card>

      {/* SMTP configuration form */}
      <Card className="border-border/50">
        <CardHeader className="pb-4">
          <CardTitle className="text-lg">SMTP Configuration</CardTitle>
          <CardDescription>
            Stored as site settings and applied within 60 seconds. When no SMTP host is set, emails are recorded in the log only.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-5">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            {SMTP_FORM_FIELDS.map((field) => (
              <div key={field.key} className="space-y-1.5">
                <Label htmlFor={`email-${field.key}`} className="text-sm font-medium">
                  {field.label}
                </Label>
                <Input
                  id={`email-${field.key}`}
                  type={field.inputType || 'text'}
                  placeholder={field.placeholder}
                  value={form[field.key] || ''}
                  onChange={(e) => setForm((prev) => ({ ...prev, [field.key]: e.target.value }))}
                />
                {field.hint && <p className="text-[11px] text-muted-foreground">{field.hint}</p>}
              </div>
            ))}
          </div>

          <Separator />

          <div className="space-y-4">
            <div className="flex items-center justify-between gap-4">
              <div>
                <Label htmlFor="email-secure" className="text-sm font-medium">Secure SSL/TLS</Label>
                <p className="text-xs text-muted-foreground">Enabled by default for port 465</p>
              </div>
              <Switch
                id="email-secure"
                checked={secureEnabled}
                onCheckedChange={(checked) => setSecureEnabled(checked)}
              />
            </div>
            <div className="flex items-center justify-between gap-4">
              <div>
                <Label htmlFor="email-enabled" className="text-sm font-medium">Email sending enabled</Label>
                <p className="text-xs text-muted-foreground">Turn off to log emails without delivering them</p>
              </div>
              <Switch
                id="email-enabled"
                checked={emailEnabled}
                onCheckedChange={(checked) => setEmailEnabled(checked)}
              />
            </div>
          </div>

          <div className="flex items-center justify-end gap-3">
            <Button variant="outline" onClick={fetchSettings} disabled={savingSmtp}>
              <RotateCcw className="h-4 w-4 mr-2" />
              Reset
            </Button>
            <Button className="bg-primary hover:bg-primary/90" onClick={saveSmtp} disabled={savingSmtp}>
              {savingSmtp ? (
                <Loader2 className="h-4 w-4 mr-2 animate-spin" />
              ) : (
                <Save className="h-4 w-4 mr-2" />
              )}
              Save SMTP Settings
            </Button>
          </div>
        </CardContent>
      </Card>

      {/* Automated actions */}
      <Card className="border-border/50">
        <CardHeader className="pb-4">
          <CardTitle className="text-lg">Automated Email Actions</CardTitle>
          <CardDescription>
            The scheduler runs an inactivity sweep every 30 minutes. Students inactive for 3+ days receive at most two nudges per week.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="flex flex-wrap gap-3">
            <Button
              className="bg-primary hover:bg-primary/90"
              onClick={sendTest}
              disabled={sendingTest || !adminId}
            >
              {sendingTest ? (
                <Loader2 className="h-4 w-4 mr-2 animate-spin" />
              ) : (
                <Send className="h-4 w-4 mr-2" />
              )}
              Send Test Email
            </Button>
            <Button variant="outline" onClick={runSweep} disabled={sweeping || !adminId}>
              {sweeping ? (
                <Loader2 className="h-4 w-4 mr-2 animate-spin" />
              ) : (
                <Users className="h-4 w-4 mr-2" />
              )}
              Run Inactivity Sweep Now
            </Button>
          </div>
          {(testResult || sweepResult) && (
            <div className="space-y-2 rounded-lg border border-border/50 bg-muted/40 p-3">
              {testResult && (
                <p className="text-xs text-muted-foreground flex items-center gap-2">
                  <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600 shrink-0" />
                  {testResult}
                </p>
              )}
              {sweepResult && (
                <p className="text-xs text-muted-foreground flex items-center gap-2">
                  <AlertCircle className="h-3.5 w-3.5 text-amber-600 shrink-0" />
                  {sweepResult}
                </p>
              )}
            </div>
          )}
        </CardContent>
      </Card>

      {/* Email log */}
      <Card className="border-border/50">
        <CardHeader className="pb-4">
          <div className="flex items-center justify-between gap-3">
            <div>
              <CardTitle className="text-lg">Email Log</CardTitle>
              <CardDescription>Last 25 emails sent or logged by the system</CardDescription>
            </div>
            <Button variant="outline" size="sm" onClick={fetchLogs}>
              <RotateCcw className="h-4 w-4 mr-2" />
              Refresh
            </Button>
          </div>
          {logStats && (
            <div className="flex flex-wrap gap-2 pt-2">
              <Badge variant="outline" className="bg-muted/60 text-foreground border-border/50">
                Total: {logStats.total}
              </Badge>
              <Badge className="bg-emerald-100 text-emerald-800 border-emerald-200">Sent: {logStats.sent}</Badge>
              <Badge className="bg-red-100 text-red-800 border-red-200">Failed: {logStats.failed}</Badge>
            </div>
          )}
        </CardHeader>
        <CardContent>
          {logs.length === 0 ? (
            <p className="text-sm text-muted-foreground text-center py-8">
              No emails logged yet. Send a test email to verify the system.
            </p>
          ) : (
            <div className="max-h-96 overflow-y-auto rounded-lg border border-border/50">
              <Table>
                <TableHeader className="sticky top-0 bg-card">
                  <TableRow>
                    <TableHead className="text-xs">To</TableHead>
                    <TableHead className="text-xs">Subject</TableHead>
                    <TableHead className="text-xs">Type</TableHead>
                    <TableHead className="text-xs">Status</TableHead>
                    <TableHead className="text-xs text-right">When</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {logs.map((log) => (
                    <TableRow key={log.id}>
                      <TableCell className="text-xs font-medium max-w-[160px] truncate" title={log.to}>
                        {log.to}
                      </TableCell>
                      <TableCell className="text-xs max-w-[220px] truncate" title={log.subject}>
                        {log.subject}
                      </TableCell>
                      <TableCell>
                        <Badge variant="outline" className="bg-primary/5 text-primary border-primary/20 text-[10px]">
                          {getEmailTypeLabel(log.type)}
                        </Badge>
                      </TableCell>
                      <TableCell>
                        <Badge className={`text-[10px] border ${getEmailStatusBadgeClass(log.status)}`}>
                          {log.status}
                        </Badge>
                      </TableCell>
                      <TableCell className="text-[11px] text-muted-foreground text-right whitespace-nowrap">
                        {formatEmailTimestamp(log.createdAt)}
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  )
}
