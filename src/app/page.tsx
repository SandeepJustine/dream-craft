'use client'

import { useEffect, useState } from 'react'
import { useAppStore } from '@/lib/store'
import { Navbar } from '@/components/lms/Navbar'
import { Footer } from '@/components/lms/Footer'
import { Hero } from '@/components/lms/Hero'
import { Features } from '@/components/lms/Features'
import { CourseCatalog } from '@/components/lms/CourseCatalog'
import { CourseDetail } from '@/components/lms/CourseDetail'
import { Dashboard } from '@/components/lms/Dashboard'
import { LessonPlayer } from '@/components/lms/LessonPlayer'
import { AboutPage } from '@/components/lms/AboutPage'
import { ApplyPage } from '@/components/lms/ApplyPage'
import { DoctrinePage } from '@/components/lms/DoctrinePage'
import { DonationPage } from '@/components/lms/DonationPage'
import { CTA } from '@/components/lms/CTA'
import { FAQ } from '@/components/lms/FAQ'
import { AuthPage } from '@/components/lms/AuthPage'
import { QuizPlayer } from '@/components/lms/QuizPlayer'
import { AssignmentPage } from '@/components/lms/AssignmentPage'
import { CertificateView } from '@/components/lms/CertificateView'
import { CertificatesList } from '@/components/lms/CertificatesList'
import { LiveClassesPage } from '@/components/lms/LiveClassesPage'
import { PrivateChat } from '@/components/lms/PrivateChat'
import { ProfilePage } from '@/components/lms/ProfilePage'
import { CourseForum } from '@/components/lms/CourseForum'
import { LibraryPage } from '@/components/lms/LibraryPage'
import { AdminDashboard } from '@/components/lms/AdminDashboard'
import { InstructorDashboard } from '@/components/lms/InstructorDashboard'
import { CertificateVerification } from '@/components/lms/CertificateVerification'
import { LiveChatWidget } from '@/components/lms/LiveChatWidget'
import { WhatsAppWidget } from '@/components/lms/WhatsAppWidget'
import { ExternalChatInjector } from '@/components/lms/ExternalChatInjector'
import { FacultyPage } from '@/components/lms/FacultyPage'
import { DownloadsPanel } from '@/components/lms/DownloadsPanel'
import { CommunityPage } from '@/components/lms/CommunityPage'
import { TranslationProvider } from '@/lib/translation-context'
import { PageTranslator } from '@/components/lms/PageTranslator'
import { ThemeApplier } from '@/components/lms/ThemeApplier'
import { SEOApplier } from '@/components/lms/SEOApplier'
import { OnboardingTour } from '@/components/lms/OnboardingTour'

// Home page composition
function HomePage() {
  return (
    <>
      <Hero />
      <Features />
      <CTA />
      <CertificateVerification />
      <FAQ />
    </>
  )
}

export default function Home() {
  const { currentPage, currentUser } = useAppStore()
  const hydrateFromPath = useAppStore((s) => s.hydrateFromPath)
  const hydrateUser = useAppStore((s) => s.hydrateUser)

  // ── Onboarding tour ──────────────────────────────────────────────────
  // Auto-shows for new students on their first visit. Stored in localStorage
  // so it only appears once. Can be re-triggered from the Profile page.
  const [showTour, setShowTour] = useState(false)

  useEffect(() => {
    // Small delay so the page settles before the tour pops out.
    const timer = setTimeout(() => {
      // Only show for students (not instructors/admins/guests).
      if (currentUser?.role !== 'student') return
      // Check if the tour has already been completed.
      const tourSeen = localStorage.getItem('dreamcraft-tour-completed')
      // Also check for a manual re-trigger flag from the Profile page.
      const retrigger = localStorage.getItem('dreamcraft-tour-retrigger')
      if (retrigger) {
        localStorage.removeItem('dreamcraft-tour-retrigger')
        setShowTour(true)
      } else if (!tourSeen) {
        setShowTour(true)
      }
    }, 1500)
    return () => clearTimeout(timer)
  }, [currentUser?.role])

  const handleTourComplete = () => {
    setShowTour(false)
    localStorage.setItem('dreamcraft-tour-completed', 'true')
  }

  // ── URL path sync + session hydration ────────────────────────────────
  // On first mount, restore the page from the URL path so a refresh / deep
  // link / custom-domain visit lands on the correct page instead of home
  // (clean URLs like /courses instead of /#courses). Also restore the
  // logged-in user from localStorage so admin / instructor / student
  // sessions survive a refresh and stay on their page. Both run AFTER
  // hydration to avoid SSR/client mismatch. popstate keeps the visible
  // page in sync with browser back/forward.
  useEffect(() => {
    hydrateUser()
    hydrateFromPath()
    const onPopState = () => hydrateFromPath()
    window.addEventListener('popstate', onPopState)
    return () => window.removeEventListener('popstate', onPopState)
  }, [hydrateFromPath, hydrateUser])

  const adminPages = ['admin-dashboard', 'admin-users', 'admin-courses', 'admin-analytics', 'admin-library', 'admin-settings', 'admin-cert-orders', 'admin-messages', 'admin-donations', 'admin-live-chat', 'admin-announcements', 'admin-email']
  const instructorPages = ['instructor-dashboard', 'instructor-courses', 'instructor-students', 'instructor-grading', 'instructor-library', 'instructor-forum', 'instructor-quizzes', 'instructor-live-classes', 'instructor-messages', 'instructor-announcements']
  const isAdminPage = adminPages.includes(currentPage)
  const isInstructorPage = instructorPages.includes(currentPage)
  const hideFooterPages = ['lesson', 'quiz', 'assignment', 'login', 'register', 'chat', ...adminPages, ...instructorPages]
  const hideNavbar = isAdminPage || isInstructorPage
  const hideFooter = hideFooterPages.includes(currentPage)
  // Floating support widgets (WhatsApp=left, LiveChat=right) show on public pages
  // where the navbar is visible. Hidden on admin/instructor dashboards.
  const showFloatingWidgets = !hideNavbar

  const renderPage = () => {
    switch (currentPage) {
      case 'home':
        return <HomePage />
      case 'courses':
        return <CourseCatalog />
      case 'course-detail':
        return <CourseDetail />
      case 'dashboard':
        return <Dashboard />
      case 'lesson':
        return <LessonPlayer />
      case 'about':
        return <AboutPage />
      case 'faculty':
        return <FacultyPage />
      case 'downloads':
        return <DownloadsPanel />
      case 'community':
        return <CommunityPage />
      case 'apply':
        return <ApplyPage />
      case 'doctrine':
        return <DoctrinePage />
      case 'donate':
        return <DonationPage />
      case 'login':
        return <AuthPage />
      case 'register':
        return <AuthPage />
      case 'quiz':
        return <QuizPlayer />
      case 'assignment':
        return <AssignmentPage />
      case 'certificate':
        return <CertificateView />
      case 'certificates':
        return <CertificatesList />
      case 'live-classes':
        return <LiveClassesPage />
      case 'forum':
        return <CourseForum />
      case 'library':
        return <LibraryPage />
      case 'chat':
        return <PrivateChat />
      case 'profile':
        return <ProfilePage />
      case 'admin-dashboard':
      case 'admin-users':
      case 'admin-courses':
      case 'admin-analytics':
      case 'admin-settings':
      case 'admin-library':
      case 'admin-cert-orders':
      case 'admin-messages':
      case 'admin-donations':
        return <AdminDashboard />
      case 'admin-live-chat':
        return <AdminDashboard />
      case 'admin-announcements':
        return <AdminDashboard />
      case 'admin-email':
        return <AdminDashboard />
      case 'instructor-dashboard':
      case 'instructor-courses':
      case 'instructor-students':
      case 'instructor-grading':
      case 'instructor-library':
      case 'instructor-forum':
      case 'instructor-quizzes':
      case 'instructor-live-classes':
      case 'instructor-messages':
        return <InstructorDashboard />
      case 'instructor-announcements':
        return <InstructorDashboard />
      default:
        return <HomePage />
    }
  }

  return (
    <TranslationProvider>
      <ThemeApplier />
      <SEOApplier />
      <div className="min-h-screen flex flex-col">
        {!hideNavbar && <Navbar />}
        <PageTranslator>{renderPage()}</PageTranslator>
        {!hideFooter && <Footer />}
        {/* Floating support widgets — WhatsApp on LEFT, Live Chat on RIGHT,
            plus any external chatbot/live-chat embed code from Settings */}
        {showFloatingWidgets && (
          <>
            <WhatsAppWidget />
            <LiveChatWidget />
            <ExternalChatInjector />
          </>
        )}
      </div>

      {/* Onboarding tour — pops out for new students on first visit */}
      {showTour && (
        <OnboardingTour onComplete={handleTourComplete} />
      )}
    </TranslationProvider>
  )
}
