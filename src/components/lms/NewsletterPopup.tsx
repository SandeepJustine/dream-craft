'use client'

import { useState } from 'react'
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
} from '@/components/ui/dialog'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Mail, CheckCircle, Loader2, Sparkles } from 'lucide-react'

interface NewsletterPopupProps {
  open: boolean
  onOpenChange: (open: boolean) => void
}

export function NewsletterPopup({ open, onOpenChange }: NewsletterPopupProps) {
  const [email, setEmail] = useState('')
  const [status, setStatus] = useState<'idle' | 'loading' | 'success' | 'error'>('idle')
  const [errorMessage, setErrorMessage] = useState('')

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()

    if (!email.trim()) {
      setErrorMessage('Please enter your email address.')
      setStatus('error')
      return
    }

    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/
    if (!emailRegex.test(email.trim())) {
      setErrorMessage('Please enter a valid email address.')
      setStatus('error')
      return
    }

    setStatus('loading')
    setErrorMessage('')

    try {
      const res = await fetch('/api/newsletter', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'subscribe', email: email.trim() }),
      })

      const data = await res.json()

      if (!res.ok) {
        throw new Error(data.error || 'Something went wrong. Please try again.')
      }

      setStatus('success')
      setEmail('')

      // Auto-close after showing success message
      setTimeout(() => {
        onOpenChange(false)
        setTimeout(() => setStatus('idle'), 300)
      }, 2000)
    } catch (err) {
      setErrorMessage(err instanceof Error ? err.message : 'Something went wrong. Please try again.')
      setStatus('error')
    }
  }

  const handleOpenChange = (value: boolean) => {
    if (status === 'loading') return
    onOpenChange(value)
    // Reset state when dialog closes
    if (!value) {
      setTimeout(() => {
        setStatus('idle')
        setEmail('')
        setErrorMessage('')
      }, 200)
    }
  }

  return (
    <Dialog open={open} onOpenChange={handleOpenChange}>
      <DialogContent className="sm:max-w-md overflow-hidden p-0 gap-0">
        {/* Decorative top gradient bar */}
        <div className="h-2 bg-gradient-to-r from-amber-500 via-amber-400 to-emerald-500" />

        <div className="p-6 sm:p-8">
          {status === 'success' ? (
            /* Success State */
            <div className="flex flex-col items-center justify-center py-8 text-center">
              <div className="h-16 w-16 rounded-full bg-emerald-100 dark:bg-emerald-900/30 flex items-center justify-center mb-4">
                <CheckCircle className="h-8 w-8 text-emerald-600 dark:text-emerald-400" />
              </div>
              <h3 className="text-xl font-semibold text-foreground mb-2">You&apos;re Subscribed!</h3>
              <p className="text-muted-foreground text-sm">
                Thank you for joining our newsletter. Stay tuned for the latest courses and updates.
              </p>
            </div>
          ) : (
            /* Form State */
            <>
              <DialogHeader className="mb-6">
                <div className="flex items-center gap-3 mb-2">
                  <div className="h-10 w-10 rounded-xl bg-gradient-to-br from-amber-500 to-emerald-500 flex items-center justify-center shadow-lg shadow-amber-500/20">
                    <Mail className="h-5 w-5 text-white" />
                  </div>
                  <DialogTitle className="text-xl font-bold text-foreground">
                    Stay Updated
                  </DialogTitle>
                </div>
                <DialogDescription className="text-muted-foreground text-sm leading-relaxed">
                  Subscribe to our newsletter for the latest courses and updates from DreamCraft Christian Institute.
                </DialogDescription>
              </DialogHeader>

              <form onSubmit={handleSubmit} className="space-y-4">
                <div className="space-y-2">
                  <Label htmlFor="newsletter-email" className="text-sm font-medium text-foreground">
                    Email Address
                  </Label>
                  <div className="relative">
                    <Mail className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
                    <Input
                      id="newsletter-email"
                      type="email"
                      placeholder="you@example.com"
                      value={email}
                      onChange={(e) => {
                        setEmail(e.target.value)
                        if (status === 'error') {
                          setStatus('idle')
                          setErrorMessage('')
                        }
                      }}
                      className="pl-10 h-11"
                      disabled={status === 'loading'}
                      autoComplete="email"
                    />
                  </div>
                  {status === 'error' && errorMessage && (
                    <p className="text-sm text-red-500 dark:text-red-400 flex items-center gap-1.5">
                      <span className="inline-block h-1 w-1 rounded-full bg-red-500 dark:bg-red-400" />
                      {errorMessage}
                    </p>
                  )}
                </div>

                <Button
                  type="submit"
                  disabled={status === 'loading'}
                  className="w-full h-11 bg-gradient-to-r from-amber-600 to-amber-500 hover:from-amber-700 hover:to-amber-600 text-white font-medium rounded-lg shadow-md shadow-amber-500/20 transition-all duration-200"
                >
                  {status === 'loading' ? (
                    <>
                      <Loader2 className="h-4 w-4 mr-2 animate-spin" />
                      Subscribing...
                    </>
                  ) : (
                    <>
                      <Sparkles className="h-4 w-4 mr-2" />
                      Subscribe
                    </>
                  )}
                </Button>

                <p className="text-xs text-muted-foreground text-center leading-relaxed">
                  We respect your privacy. Unsubscribe at any time.
                </p>
              </form>
            </>
          )}
        </div>
      </DialogContent>
    </Dialog>
  )
}
