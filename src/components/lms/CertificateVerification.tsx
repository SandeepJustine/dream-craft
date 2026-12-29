'use client'

import { useState } from 'react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Card, CardContent } from '@/components/ui/card'
import { Badge } from '@/components/ui/badge'
import { ShieldCheck, Search, Award, User, Calendar, FileCheck, AlertCircle, Loader2 } from 'lucide-react'

interface VerifyResult {
  fullName: string
  certificateType: string
  issuedDate: string
  certificateNumber: string
}

export function CertificateVerification() {
  const [query, setQuery] = useState('')
  const [results, setResults] = useState<VerifyResult[]>([])
  const [loading, setLoading] = useState(false)
  const [searched, setSearched] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const handleVerify = async (e: React.FormEvent) => {
    e.preventDefault()
    const trimmed = query.trim()
    if (trimmed.length < 2) {
      setError('Please enter at least 2 characters.')
      return
    }
    setLoading(true)
    setError(null)
    setResults([])
    try {
      const res = await fetch(
        `/api/certificates/verify?q=${encodeURIComponent(trimmed)}`
      )
      const data = await res.json()
      if (!res.ok) {
        setError(data?.error || 'Something went wrong. Please try again.')
      } else {
        setResults(Array.isArray(data.results) ? data.results : [])
      }
    } catch {
      setError('Network error. Please check your connection and try again.')
    } finally {
      setLoading(false)
      setSearched(true)
    }
  }

  return (
    <section className="py-16 sm:py-20 bg-gradient-to-b from-amber-50/60 to-background dark:from-stone-900/40 dark:to-background">
      <div className="container mx-auto px-4 sm:px-6 lg:px-8">
        {/* Section Header */}
        <div className="text-center mb-10">
          <div className="flex justify-center mb-4">
            <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-amber-100 text-amber-700 dark:bg-amber-900/30 dark:text-amber-400">
              <ShieldCheck className="h-6 w-6" />
            </div>
          </div>
          <h2 className="text-3xl sm:text-4xl font-bold text-foreground mb-4">
            Verify a Certificate
          </h2>
          <p className="text-muted-foreground text-lg max-w-2xl mx-auto">
            Enter the certificate holder&apos;s name or certificate number to confirm
            its authenticity. Every certificate issued by DreamCraft Christian
            Institute can be verified here.
          </p>
        </div>

        {/* Search Card */}
        <div className="max-w-2xl mx-auto">
          <Card className="border-amber-200/60 dark:border-amber-900/30 shadow-sm">
            <CardContent className="p-5 sm:p-6">
              <form onSubmit={handleVerify} className="flex flex-col sm:flex-row gap-3">
                <div className="relative flex-1">
                  <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground pointer-events-none" />
                  <Input
                    type="text"
                    value={query}
                    onChange={(e) => setQuery(e.target.value)}
                    placeholder="Enter name or certificate number (e.g. DC-2025-4438)"
                    className="pl-9 h-11"
                    aria-label="Certificate holder name or certificate number"
                  />
                </div>
                <Button
                  type="submit"
                  disabled={loading}
                  className="h-11 bg-amber-600 hover:bg-amber-700 text-white px-6"
                >
                  {loading ? (
                    <>
                      <Loader2 className="h-4 w-4 mr-2 animate-spin" />
                      Verifying
                    </>
                  ) : (
                    <>
                      <ShieldCheck className="h-4 w-4 mr-2" />
                      Verify
                    </>
                  )}
                </Button>
              </form>

              {error && (
                <div className="mt-4 flex items-start gap-2 rounded-md bg-red-50 dark:bg-red-950/30 p-3 text-sm text-red-700 dark:text-red-300">
                  <AlertCircle className="h-4 w-4 mt-0.5 shrink-0" />
                  <span>{error}</span>
                </div>
              )}
            </CardContent>
          </Card>

          {/* Results */}
          {searched && !loading && !error && (
            <div className="mt-6">
              {results.length === 0 ? (
                <div className="text-center py-10 px-4 rounded-lg border border-dashed border-amber-200 dark:border-amber-900/40 bg-amber-50/40 dark:bg-amber-950/10">
                  <AlertCircle className="h-8 w-8 mx-auto mb-3 text-amber-500" />
                  <p className="font-semibold text-foreground">
                    No certificate found
                  </p>
                  <p className="text-sm text-muted-foreground mt-1">
                    We could not find a certificate matching{' '}
                    <span className="font-medium">&ldquo;{query}&rdquo;</span>.
                    Please check the spelling and try again.
                  </p>
                </div>
              ) : (
                <div className="space-y-4">
                  <p className="text-sm text-muted-foreground text-center">
                    {results.length} {results.length === 1 ? 'certificate' : 'certificates'} found
                  </p>
                  {results.map((r) => (
                    <Card
                      key={r.certificateNumber}
                      className="overflow-hidden border-amber-200/60 dark:border-amber-900/30 shadow-sm"
                    >
                      <div className="flex items-center gap-2 bg-gradient-to-r from-amber-100 to-amber-50 dark:from-amber-950/40 dark:to-stone-900/40 px-5 py-3 border-b border-amber-200/60 dark:border-amber-900/30">
                        <FileCheck className="h-5 w-5 text-amber-700 dark:text-amber-400" />
                        <span className="font-semibold text-foreground">
                          Verified Certificate
                        </span>
                        <Badge
                          variant="secondary"
                          className="ml-auto bg-emerald-100 text-emerald-700 dark:bg-emerald-900/40 dark:text-emerald-300 hover:bg-emerald-100"
                        >
                          <ShieldCheck className="h-3 w-3 mr-1" />
                          Authentic
                        </Badge>
                      </div>
                      <CardContent className="p-5 sm:p-6 space-y-4">
                        <div className="grid sm:grid-cols-3 gap-4">
                          <div className="space-y-1">
                            <div className="flex items-center gap-1.5 text-xs font-medium uppercase tracking-wide text-muted-foreground">
                              <User className="h-3.5 w-3.5" />
                              Full Name
                            </div>
                            <div className="font-semibold text-foreground">
                              {r.fullName}
                            </div>
                          </div>
                          <div className="space-y-1">
                            <div className="flex items-center gap-1.5 text-xs font-medium uppercase tracking-wide text-muted-foreground">
                              <Award className="h-3.5 w-3.5" />
                              Certificate Type
                            </div>
                            <div className="font-semibold text-foreground">
                              {r.certificateType}
                            </div>
                          </div>
                          <div className="space-y-1">
                            <div className="flex items-center gap-1.5 text-xs font-medium uppercase tracking-wide text-muted-foreground">
                              <Calendar className="h-3.5 w-3.5" />
                              Issued Date
                            </div>
                            <div className="font-semibold text-foreground">
                              {r.issuedDate}
                            </div>
                          </div>
                        </div>
                        <div className="pt-3 border-t border-border/60 flex items-center justify-between text-xs text-muted-foreground">
                          <span>Certificate No.</span>
                          <span className="font-mono font-medium text-foreground">
                            {r.certificateNumber}
                          </span>
                        </div>
                      </CardContent>
                    </Card>
                  ))}
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </section>
  )
}
