'use client'

import { useCallback, useEffect, useRef, useState } from 'react'
import { useAppStore } from '@/lib/store'
import { Button } from '@/components/ui/button'
import { BookOpen, ArrowRight, CheckCircle, Cross, Heart, ChevronLeft, ChevronRight } from 'lucide-react'
import { AnimatePresence, motion } from 'framer-motion'

// ─── Hero slides ──────────────────────────────────────────────────────────────
// Each slide pairs a background photo with its own headline message, so the
// carousel tells the DreamCraft story: study → community → graduation.
const SLIDES = [
  {
    src: '/hero-image.png',
    alt: 'Students studying the Bible together around a table in warm sunlight',
    heading: 'Grow in Faith',
    subheading: 'Free, accessible online education that nurtures believers to deepen in faith and amplify their influence for God\u2019s kingdom.',
  },
  {
    src: '/hero-online.png',
    alt: 'A student taking an online course on a laptop beside an open Bible',
    heading: 'Learn Anywhere',
    subheading: 'Study at your own pace on any device — video lessons, quizzes and resources available wherever God has placed you.',
  },
  {
    src: '/hero-mentoring.png',
    alt: 'A mentor leading a small group study with open Bibles',
    heading: 'Be Equipped',
    subheading: 'Practical courses in Ministry, Leadership, Life Coaching and Management — taught by experienced mentors.',
  },
  {
    src: '/hero-graduation.png',
    alt: 'A joyful graduate in cap and gown celebrating with a Bible',
    heading: 'Finish Strong',
    subheading: 'Earn a recognised certificate of completion and step boldly into the purpose God has for you.',
  },
]

const SLIDE_INTERVAL_MS = 7000

export function Hero() {
  const { navigate } = useAppStore()
  const [activeIndex, setActiveIndex] = useState(0)
  const [paused, setPaused] = useState(false)
  const timerRef = useRef<ReturnType<typeof setInterval> | null>(null)

  const goTo = useCallback((index: number) => {
    setActiveIndex((prev) => (index + SLIDES.length) % SLIDES.length)
  }, [])

  const goToPrev = useCallback(() => goTo(activeIndex - 1), [activeIndex, goTo])
  const goToNext = useCallback(() => goTo(activeIndex + 1), [activeIndex, goTo])

  // Auto-advance the carousel (pauses while the visitor hovers/interacts)
  useEffect(() => {
    if (paused) return
    timerRef.current = setInterval(() => {
      setActiveIndex((prev) => (prev + 1) % SLIDES.length)
    }, SLIDE_INTERVAL_MS)
    return () => {
      if (timerRef.current) clearInterval(timerRef.current)
    }
  }, [paused])

  const slide = SLIDES[activeIndex]

  return (
    <section
      className="relative min-h-screen flex items-center justify-center overflow-hidden"
      aria-roledescription="carousel"
      aria-label="DreamCraft highlights"
      onMouseEnter={() => setPaused(true)}
      onMouseLeave={() => setPaused(false)}
      onTouchStart={() => setPaused(true)}
      onTouchEnd={() => setPaused(false)}
    >
      {/* Crossfading background slides with a slow Ken-Burns drift */}
      <div className="absolute inset-0" aria-hidden="true">
        <AnimatePresence mode="popLayout">
          <motion.div
            key={slide.src}
            className="absolute inset-0"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 1.1, ease: 'easeInOut' }}
          >
            <motion.div
              className="absolute inset-0 bg-cover bg-center bg-no-repeat"
              style={{ backgroundImage: `url('${slide.src}')` }}
              initial={{ scale: 1 }}
              animate={{ scale: 1.07 }}
              transition={{ duration: SLIDE_INTERVAL_MS / 1000 + 1.5, ease: 'linear' }}
            />
          </motion.div>
        </AnimatePresence>
      </div>

      {/* Semi-transparent dark overlay */}
      <div className="absolute inset-0 bg-black/55" />

      {/* Subtle gradient accents */}
      <div className="absolute inset-0 bg-gradient-to-t from-black/30 via-transparent to-black/10" />
      <div className="absolute inset-0 bg-[radial-gradient(ellipse_at_top_right,_var(--tw-gradient-stops))] from-amber-900/20 via-transparent to-transparent" />
      <div className="absolute inset-0 bg-[radial-gradient(ellipse_at_bottom_left,_var(--tw-gradient-stops))] from-emerald-900/10 via-transparent to-transparent" />

      {/* Content */}
      <div className="relative z-10 container mx-auto px-4 sm:px-6 lg:px-8 py-20 sm:py-28 lg:py-36">
        <div className="max-w-3xl mx-auto text-center">
          {/* Badge */}
          <div className="inline-flex items-center gap-2 bg-white/10 backdrop-blur-sm text-white/90 px-4 py-1.5 rounded-full text-sm font-medium mb-8 border border-white/20">
            <Cross className="h-4 w-4" />
            100% Free Online Christian Education
          </div>

          {/* Heading (crossfades with the slide) */}
          <div className="relative min-h-[5.5rem] sm:min-h-[7rem] lg:min-h-[9rem] mb-6">
            <AnimatePresence mode="popLayout">
              <motion.h1
                key={`heading-${activeIndex}`}
                className="absolute inset-0 text-4xl sm:text-5xl lg:text-6xl xl:text-7xl font-bold tracking-tight text-white leading-[1.1] flex items-center justify-center"
                initial={{ opacity: 0, y: 14 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -14 }}
                transition={{ duration: 0.7, ease: 'easeOut' }}
              >
                {slide.heading.split(' ').map((word, i, words) =>
                  i === words.length - 1 ? (
                    <span key={i} className="text-amber-400">
                      {word}
                    </span>
                  ) : (
                    <span key={i}>{word}&nbsp;</span>
                  )
                )}
              </motion.h1>
            </AnimatePresence>
          </div>

          {/* Subheading */}
          <div className="relative min-h-[3.5rem] sm:min-h-[3rem] mb-10">
            <AnimatePresence mode="popLayout">
              <motion.p
                key={`sub-${activeIndex}`}
                className="absolute inset-0 text-lg sm:text-xl text-white/80 leading-relaxed max-w-2xl mx-auto"
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -10 }}
                transition={{ duration: 0.7, ease: 'easeOut', delay: 0.1 }}
              >
                {slide.subheading}
              </motion.p>
            </AnimatePresence>
          </div>

          {/* CTA Buttons */}
          <div className="flex flex-col sm:flex-row gap-4 justify-center mb-12">
            <Button
              size="lg"
              className="bg-amber-600 hover:bg-amber-700 text-white text-base px-8 h-13 rounded-xl shadow-lg shadow-amber-900/30"
              onClick={() => navigate('courses')}
            >
              <BookOpen className="h-5 w-5 mr-2" />
              Get Started
            </Button>
            <Button
              variant="outline"
              size="lg"
              className="text-base px-8 h-13 border-white/30 text-white hover:bg-white/10 hover:text-white rounded-xl backdrop-blur-sm"
              onClick={() => navigate('about')}
            >
              Learn More
              <ArrowRight className="h-4 w-4 ml-2" />
            </Button>
            <Button
              size="lg"
              className="bg-rose-600 hover:bg-rose-700 text-white text-base px-8 h-13 rounded-xl shadow-lg shadow-rose-900/30"
              onClick={() => navigate('donate')}
            >
              <Heart className="h-5 w-5 mr-2" />
              Donate Now
            </Button>
          </div>

          {/* Trust badges */}
          <div className="flex flex-wrap gap-x-8 gap-y-3 justify-center text-sm text-white/70">
            <div className="flex items-center gap-2">
              <CheckCircle className="h-4 w-4 text-emerald-400" />
              <span>No hidden fees</span>
            </div>
            <div className="flex items-center gap-2">
              <CheckCircle className="h-4 w-4 text-emerald-400" />
              <span>Self-paced learning</span>
            </div>
            <div className="flex items-center gap-2">
              <CheckCircle className="h-4 w-4 text-emerald-400" />
              <span>Certificate of completion</span>
            </div>
          </div>

          {/* Carousel controls: arrows + dots */}
          <div className="mt-10 flex items-center justify-center gap-4">
            <button
              type="button"
              onClick={goToPrev}
              aria-label="Previous slide"
              className="flex h-10 w-10 items-center justify-center rounded-full border border-white/25 bg-white/10 text-white backdrop-blur-sm transition-colors hover:bg-white/20 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/60"
            >
              <ChevronLeft className="h-5 w-5" />
            </button>
            <div className="flex items-center gap-2.5" role="tablist" aria-label="Choose slide">
              {SLIDES.map((s, i) => (
                <button
                  key={s.src}
                  type="button"
                  role="tab"
                  aria-selected={i === activeIndex}
                  aria-label={`Slide ${i + 1}: ${s.heading}`}
                  onClick={() => goTo(i)}
                  className={`h-2.5 rounded-full transition-all duration-300 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/60 ${
                    i === activeIndex ? 'w-8 bg-amber-400' : 'w-2.5 bg-white/40 hover:bg-white/60'
                  }`}
                />
              ))}
            </div>
            <button
              type="button"
              onClick={goToNext}
              aria-label="Next slide"
              className="flex h-10 w-10 items-center justify-center rounded-full border border-white/25 bg-white/10 text-white backdrop-blur-sm transition-colors hover:bg-white/20 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/60"
            >
              <ChevronRight className="h-5 w-5" />
            </button>
          </div>
        </div>
      </div>

      {/* Bottom fade into next section */}
      <div className="absolute bottom-0 left-0 right-0 h-24 bg-gradient-to-t from-background to-transparent" />
    </section>
  )
}
