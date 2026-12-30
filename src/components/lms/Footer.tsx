'use client'

import { useEffect, useState } from 'react'
import { useAppStore, type Page } from '@/lib/store'
import { Cross, Facebook, Mail, MapPin, Phone, Heart } from 'lucide-react'
import { Button } from '@/components/ui/button'

const footerLinks = [
  {
    title: 'Quick Links',
    links: [
      { label: 'Home', page: 'home' as Page },
      { label: 'Courses', page: 'courses' as Page },
      { label: 'About Us', page: 'about' as Page },
      { label: 'Apply Now', page: 'apply' as Page },
      { label: 'Donate', page: 'donate' as Page },
    ],
  },
  {
    title: 'Resources',
    links: [
      { label: 'Our Doctrine', page: 'doctrine' as Page },
      { label: 'Student Dashboard', page: 'dashboard' as Page },
      { label: 'Course Catalog', page: 'courses' as Page },
      { label: 'Admissions', page: 'apply' as Page },
      { label: 'Community', page: 'community' as Page },
      { label: 'Downloads', page: 'downloads' as Page },
    ],
  },
]

/**
 * Fallback values used when the corresponding setting has not been saved yet.
 * The admin can override all of these from Admin → Settings → "Footer & Contact
 * Info" (stored in the SiteSetting table via /api/settings).
 */
const DEFAULT_FOOTER = {
  footer_description:
    'Free, accessible online Christian education and training, nurturing believers to grow in skill, deepen in faith, and amplify their influence.',
  footer_country: 'Malawi, Africa',
  contact_email: 'info@dreamcraftinstitute.org',
  contact_phone: '24/7 Support Available',
  social_facebook: 'https://www.facebook.com/61581280748513',
  footer_tagline: 'Free Christian Education for All · Equipping Believers Worldwide',
}

export function Footer() {
  const { navigate } = useAppStore()
  const [settings, setSettings] = useState<Record<string, string>>({})

  // Load editable footer/contact details from the site settings API.
  // Until the request completes (or if it fails) the hardcoded defaults above
  // are shown, so the footer never renders empty.
  useEffect(() => {
    let cancelled = false
    fetch('/api/settings')
      .then((res) => (res.ok ? res.json() : []))
      .then((data: Array<{ key: string; value: string }>) => {
        if (cancelled || !Array.isArray(data)) return
        const map: Record<string, string> = {}
        data.forEach((d) => {
          map[d.key] = d.value
        })
        setSettings(map)
      })
      .catch(() => {
        // silently ignore — defaults remain visible
      })
    return () => {
      cancelled = true
    }
  }, [])

  // Return the saved setting, falling back to the default when missing/blank.
  const get = (key: string) => {
    const value = settings[key]
    return value && value.trim() !== '' ? value : DEFAULT_FOOTER[key as keyof typeof DEFAULT_FOOTER]
  }

  const email = get('contact_email')
  const phone = get('contact_phone')
  const country = get('footer_country')
  const description = get('footer_description')
  const tagline = get('footer_tagline')
  const facebookUrl = get('social_facebook')
  const copyright =
    (settings['footer_text'] || '').trim() ||
    `© ${new Date().getFullYear()} DreamCraft Christian Institute. All rights reserved.`

  return (
    <footer className="bg-stone-900 dark:bg-stone-950 text-stone-300 mt-auto">
      <div className="container mx-auto px-4 sm:px-6 lg:px-8 py-12 lg:py-16">
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-8 lg:gap-12">
          {/* Brand */}
          <div className="lg:col-span-1">
            <div className="flex items-center gap-2.5 mb-4">
              <img src="/logo.png" alt="DreamCraft Christian Institute" className="h-9 w-9 rounded-lg object-cover" />
              <div className="flex flex-col">
                <span className="text-base font-bold text-white leading-tight">
                  DreamCraft
                </span>
                <span className="text-[10px] font-medium text-stone-400 leading-tight tracking-wider uppercase">
                  Christian Institute
                </span>
              </div>
            </div>
            <p className="text-sm text-stone-400 leading-relaxed mb-4">
              {description}
            </p>
            <div className="flex gap-3 mb-5">
              <a
                href={facebookUrl}
                target="_blank"
                rel="noopener noreferrer"
                aria-label="Facebook"
                className="flex h-9 w-9 items-center justify-center rounded-lg bg-stone-800 dark:bg-stone-800 hover:bg-amber-600 transition-colors text-stone-400 hover:text-white"
              >
                <Facebook className="h-4 w-4" />
              </a>
              <a
                href={`mailto:${email}`}
                aria-label="Email"
                className="flex h-9 w-9 items-center justify-center rounded-lg bg-stone-800 dark:bg-stone-800 hover:bg-amber-600 transition-colors text-stone-400 hover:text-white"
              >
                <Mail className="h-4 w-4" />
              </a>
            </div>
            {/* Donate CTA */}
            <Button
              size="sm"
              onClick={() => navigate('donate')}
              className="bg-rose-600 hover:bg-rose-700 text-white"
            >
              <Heart className="h-4 w-4 mr-1.5" />
              Support Our Mission
            </Button>
          </div>

          {/* Links */}
          {footerLinks.map((group) => (
            <div key={group.title}>
              <h3 className="text-sm font-semibold text-white mb-4">{group.title}</h3>
              <ul className="space-y-2.5">
                {group.links.map((link) => (
                  <li key={link.label}>
                    <button
                      onClick={() => navigate(link.page)}
                      className={`text-sm transition-colors ${
                        link.label === 'Donate'
                          ? 'text-rose-400 hover:text-rose-300 font-medium'
                          : 'text-stone-400 hover:text-amber-400'
                      }`}
                    >
                      {link.label}
                    </button>
                  </li>
                ))}
              </ul>
            </div>
          ))}

          {/* Contact */}
          <div>
            <h3 className="text-sm font-semibold text-white mb-4">Contact Us</h3>
            <ul className="space-y-3">
              <li className="flex items-start gap-2.5 text-sm text-stone-400">
                <MapPin className="h-4 w-4 mt-0.5 shrink-0 text-amber-500" />
                <span>{country}</span>
              </li>
              <li className="flex items-start gap-2.5 text-sm text-stone-400">
                <Mail className="h-4 w-4 mt-0.5 shrink-0 text-amber-500" />
                <a href={`mailto:${email}`} className="hover:text-amber-400 transition-colors break-all">
                  {email}
                </a>
              </li>
              <li className="flex items-start gap-2.5 text-sm text-stone-400">
                <Phone className="h-4 w-4 mt-0.5 shrink-0 text-amber-500" />
                <span>{phone}</span>
              </li>
            </ul>
          </div>
        </div>

        <div className="mt-12 pt-8 border-t border-stone-800 dark:border-stone-800">
          <div className="flex flex-col sm:flex-row items-center justify-between gap-4">
            <p className="text-xs text-stone-500">{copyright}</p>
            <p className="text-xs text-stone-500">{tagline}</p>
          </div>
        </div>
      </div>
    </footer>
  )
}
