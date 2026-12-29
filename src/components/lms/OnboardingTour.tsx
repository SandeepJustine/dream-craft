'use client'

import { useState, useEffect } from 'react'
import { motion, AnimatePresence } from 'framer-motion'
import { Button } from '@/components/ui/button'
import {
  GraduationCap,
  BookOpen,
  LayoutDashboard,
  BookMarked,
  Video,
  Award,
  User,
  X,
  ChevronRight,
  ChevronLeft,
  CheckCircle2,
  Sparkles,
} from 'lucide-react'

// ─── Brand colours (from the logo / theme-presets) ───────────────────────────
const BRAND = {
  primary: '#4A1E1E',   // Dark Brown
  accent: '#C19A6B',    // Golden Brown
  background: '#F5F0E6', // Cream
}

// ─── Tour Steps ──────────────────────────────────────────────────────────────

interface TourStep {
  icon: typeof BookOpen
  title: string
  description: string
  color: string
  bgColor: string
}

const TOUR_STEPS: TourStep[] = [
  {
    icon: Sparkles,
    title: 'Welcome to DreamCraft!',
    description: 'We\'re excited to have you join our community of faith-driven learners. This quick tour will show you how to get the most out of your learning experience. It takes less than a minute — let\'s get started!',
    color: BRAND.primary,
    bgColor: `${BRAND.accent}20`,
  },
  {
    icon: BookOpen,
    title: 'Browse Courses',
    description: 'Visit the Courses page to explore our catalog of free Christian courses. Filter by category (Life Coaching, Leadership, Ministry, Management), read course descriptions, and enroll in any course that interests you — completely free.',
    color: '#1B4332', // forest green for courses
    bgColor: '#1B433220',
  },
  {
    icon: LayoutDashboard,
    title: 'My Learning Dashboard',
    description: 'After enrolling, your dashboard shows your courses, progress percentage, completed lessons, and quiz scores. Continue where you left off with one click. This is your learning home base.',
    color: BRAND.primary,
    bgColor: `${BRAND.accent}20`,
  },
  {
    icon: BookMarked,
    title: 'Digital Library',
    description: 'The Library contains books, articles, videos, audio, and documents to supplement your studies. Browse by type, search by title or author, and access resources anytime — even before enrolling in a course.',
    color: '#7F1D1D', // crimson
    bgColor: '#7F1D1D20',
  },
  {
    icon: Video,
    title: 'Live Classes',
    description: 'Join interactive live video sessions with your instructors. When a live class is scheduled, click "Join Class" to enter the in-app video room — just like Google Meet. You can mute, share your screen, raise your hand, and chat with the class.',
    color: '#1E3A5F', // midnight blue
    bgColor: '#1E3A5F20',
  },
  {
    icon: Award,
    title: 'Certificates',
    description: 'Complete your courses and pass the final exams to earn certificates. View, download, and share your certificates from the Certificates page. You can also order official printed certificates for a fee.',
    color: '#9A3412', // sunrise orange
    bgColor: '#9A341220',
  },
  {
    icon: User,
    title: 'Your Profile',
    description: 'Click your avatar in the top-right corner to access your profile. Upload a photo, update your bio, change your password, and set your preferred learning language. You can also restart this tour from your profile anytime.',
    color: BRAND.primary,
    bgColor: `${BRAND.accent}20`,
  },
  {
    icon: CheckCircle2,
    title: 'You\'re All Set!',
    description: 'That\'s it! You now know how to navigate DreamCraft Christian Institute. Enroll in your first course, join a live class, or explore the library. If you ever need this tour again, you can restart it from your Profile page. Happy learning!',
    color: '#1B4332',
    bgColor: '#1B433220',
  },
]

// ─── Component ───────────────────────────────────────────────────────────────

interface OnboardingTourProps {
  /** Called when the tour completes or is skipped. */
  onComplete: () => void
}

export function OnboardingTour({ onComplete }: OnboardingTourProps) {
  const [currentStep, setCurrentStep] = useState(0)
  const [isVisible, setIsVisible] = useState(true)

  const step = TOUR_STEPS[currentStep]
  const Icon = step.icon
  const isLastStep = currentStep === TOUR_STEPS.length - 1
  const isFirstStep = currentStep === 0
  const progress = ((currentStep + 1) / TOUR_STEPS.length) * 100

  const handleNext = () => {
    if (isLastStep) {
      handleComplete()
    } else {
      setCurrentStep((prev) => prev + 1)
    }
  }

  const handlePrev = () => {
    if (!isFirstStep) {
      setCurrentStep((prev) => prev - 1)
    }
  }

  const handleSkip = () => {
    setIsVisible(false)
    setTimeout(onComplete, 300) // wait for exit animation
  }

  const handleComplete = () => {
    setIsVisible(false)
    setTimeout(onComplete, 300)
  }

  // Close on Escape key
  useEffect(() => {
    const handler = (e: KeyboardEvent) => {
      if (e.key === 'Escape') handleSkip()
      if (e.key === 'ArrowRight') handleNext()
      if (e.key === 'ArrowLeft' && !isFirstStep) handlePrev()
    }
    window.addEventListener('keydown', handler)
    return () => window.removeEventListener('keydown', handler)
  }, [currentStep])

  return (
    <AnimatePresence>
      {isVisible && (
        <motion.div
          className="fixed inset-0 z-[100] flex items-center justify-center p-4"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.2 }}
        >
          {/* Backdrop with brand-tinted blur */}
          <div
            className="absolute inset-0 backdrop-blur-sm"
            style={{ backgroundColor: 'rgba(74, 30, 30, 0.6)' }} // brand primary at 60% opacity
            onClick={handleSkip}
          />

          {/* Tour card — pops out with scale + spring animation */}
          <motion.div
            className="relative w-full max-w-lg rounded-2xl shadow-2xl overflow-hidden"
            style={{
              backgroundColor: BRAND.background, // cream background
              border: `2px solid ${BRAND.accent}`, // golden brown border
            }}
            initial={{ scale: 0.7, opacity: 0, y: 30 }}
            animate={{ scale: 1, opacity: 1, y: 0 }}
            exit={{ scale: 0.7, opacity: 0, y: 30 }}
            transition={{ type: 'spring', damping: 20, stiffness: 300 }}
            key={currentStep} // re-trigger animation on step change
          >
            {/* Decorative top stripe with brand colours */}
            <div
              className="h-1.5"
              style={{
                background: `linear-gradient(to right, ${BRAND.primary}, ${BRAND.accent}, ${BRAND.primary})`,
              }}
            />

            {/* Skip button (top-right) */}
            <button
              onClick={handleSkip}
              className="absolute top-4 right-4 z-10 p-1.5 rounded-full transition-colors"
              style={{ color: BRAND.primary, backgroundColor: 'transparent' }}
              onMouseEnter={(e) => (e.currentTarget.style.backgroundColor = `${BRAND.primary}10`)}
              onMouseLeave={(e) => (e.currentTarget.style.backgroundColor = 'transparent')}
              title="Skip tour"
              aria-label="Skip tour"
            >
              <X className="h-5 w-5" />
            </button>

            {/* Progress bar */}
            <div className="h-1 bg-black/10">
              <motion.div
                className="h-full"
                style={{ backgroundColor: BRAND.accent }}
                initial={{ width: 0 }}
                animate={{ width: `${progress}%` }}
                transition={{ duration: 0.3 }}
              />
            </div>

            {/* Content */}
            <div className="p-6 sm:p-8">
              {/* Icon — pops out with a bounce */}
              <motion.div
                className="flex justify-center mb-5"
                initial={{ scale: 0, rotate: -180 }}
                animate={{ scale: 1, rotate: 0 }}
                transition={{ type: 'spring', damping: 12, stiffness: 200, delay: 0.1 }}
              >
                <div
                  className="flex h-20 w-20 items-center justify-center rounded-full"
                  style={{ backgroundColor: step.bgColor }}
                >
                  <Icon
                    className="h-10 w-10"
                    style={{ color: step.color }}
                  />
                </div>
              </motion.div>

              {/* Step counter */}
              <div className="text-center mb-2">
                <span
                  className="text-xs font-semibold uppercase tracking-wider"
                  style={{ color: BRAND.accent }}
                >
                  Step {currentStep + 1} of {TOUR_STEPS.length}
                </span>
              </div>

              {/* Title + description — fade in on each step */}
              <motion.h2
                className="text-xl sm:text-2xl font-bold text-center mb-3"
                style={{ color: BRAND.primary, fontFamily: 'var(--font-playfair), Georgia, serif' }}
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ delay: 0.15 }}
              >
                {step.title}
              </motion.h2>
              <motion.p
                className="text-sm sm:text-base text-center leading-relaxed mb-6"
                style={{ color: '#5a4a3a' }}
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ delay: 0.2 }}
              >
                {step.description}
              </motion.p>

              {/* Progress dots */}
              <div className="flex items-center justify-center gap-1.5 mb-6">
                {TOUR_STEPS.map((_, i) => (
                  <button
                    key={i}
                    onClick={() => setCurrentStep(i)}
                    className="transition-all"
                    style={{
                      width: i === currentStep ? '24px' : '8px',
                      height: '8px',
                      borderRadius: '4px',
                      backgroundColor: i === currentStep ? BRAND.accent : i < currentStep ? BRAND.primary : `${BRAND.primary}30`,
                    }}
                    title={`Go to step ${i + 1}`}
                    aria-label={`Go to step ${i + 1}`}
                  />
                ))}
              </div>

              {/* Navigation buttons */}
              <div className="flex items-center justify-between gap-3">
                {/* Previous button */}
                <Button
                  variant="ghost"
                  onClick={handlePrev}
                  disabled={isFirstStep}
                  className="gap-1.5"
                  style={{ color: BRAND.primary, opacity: isFirstStep ? 0.4 : 1 }}
                >
                  <ChevronLeft className="h-4 w-4" />
                  <span className="hidden sm:inline">Back</span>
                </Button>

                {/* Skip tour (left side, only on first step) */}
                {isFirstStep && (
                  <button
                    onClick={handleSkip}
                    className="text-xs text-muted-foreground hover:text-foreground transition-colors"
                  >
                    Skip tour
                  </button>
                )}

                {/* Next / Finish button */}
                <Button
                  onClick={handleNext}
                  className="gap-1.5 text-white"
                  style={{
                    backgroundColor: BRAND.primary,
                    border: `1px solid ${BRAND.primary}`,
                  }}
                >
                  {isLastStep ? (
                    <>
                      <CheckCircle2 className="h-4 w-4" />
                      <span>Get Started</span>
                    </>
                  ) : (
                    <>
                      <span>Next</span>
                      <ChevronRight className="h-4 w-4" />
                    </>
                  )}
                </Button>
              </div>
            </div>

            {/* Decorative bottom stripe */}
            <div
              className="h-1"
              style={{
                background: `linear-gradient(to right, ${BRAND.accent}, ${BRAND.primary}, ${BRAND.accent})`,
              }}
            />
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  )
}
