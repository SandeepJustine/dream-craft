'use client'

import { useState, useEffect } from 'react'
import { useAppStore } from '@/lib/store'
import { Button } from '@/components/ui/button'
import { Card, CardContent } from '@/components/ui/card'
import { Badge } from '@/components/ui/badge'
import { Progress } from '@/components/ui/progress'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import { toast } from 'sonner'
import {
  Award,
  GraduationCap,
  Crown,
  CheckCircle2,
  Lock,
  Loader2,
  CreditCard,
  Scroll,
  Trophy,
} from 'lucide-react'

interface PathCourse {
  courseId: string
  title: string
  issuedAt: string
}

interface PathProgress {
  type: string
  label: string
  description: string
  required: number
  completed: number
  eligible: boolean
  orderStatus: string | null
  priceUSD: number
  priceMWK: number
  courses: PathCourse[]
}

const PATH_ICONS: Record<string, typeof Award> = {
  certificate: Scroll,
  diploma: Award,
  degree: GraduationCap,
}

const PATH_ACCENTS: Record<string, { bg: string; text: string; ring: string; bar: string }> = {
  certificate: {
    bg: 'bg-amber-50 dark:bg-amber-950/20',
    text: 'text-amber-700 dark:text-amber-400',
    ring: 'ring-amber-200 dark:ring-amber-900/40',
    bar: '[&>[data-slot=progress-indicator]]:bg-amber-500',
  },
  diploma: {
    bg: 'bg-emerald-50 dark:bg-emerald-950/20',
    text: 'text-emerald-700 dark:text-emerald-400',
    ring: 'ring-emerald-200 dark:ring-emerald-900/40',
    bar: '[&>[data-slot=progress-indicator]]:bg-emerald-500',
  },
  degree: {
    bg: 'bg-violet-50 dark:bg-violet-950/20',
    text: 'text-violet-700 dark:text-violet-400',
    ring: 'ring-violet-200 dark:ring-violet-900/40',
    bar: '[&>[data-slot=progress-indicator]]:bg-violet-500',
  },
}

export function CredentialPaths() {
  const { currentUser } = useAppStore()
  const [paths, setPaths] = useState<PathProgress[]>([])
  const [loading, setLoading] = useState(true)
  const [orderPath, setOrderPath] = useState<PathProgress | null>(null)
  const [submitting, setSubmitting] = useState(false)
  const [paymentMethod, setPaymentMethod] = useState('bank_transfer')
  const [paymentRef, setPaymentRef] = useState('')

  const fetchProgress = async () => {
    if (!currentUser) {
      setLoading(false)
      return
    }
    try {
      const res = await fetch(`/api/certificates/progress?userId=${currentUser.id}`)
      if (!res.ok) throw new Error('Failed to fetch progress')
      const data = await res.json()
      setPaths(data.paths || [])
    } catch {
      // silent fail — section just won't render data
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    fetchProgress()
  }, [currentUser])

  const handleOrder = async () => {
    if (!currentUser || !orderPath) return
    if (!paymentMethod) {
      toast.error('Please select a payment method.')
      return
    }
    setSubmitting(true)
    try {
      const res = await fetch('/api/certificates/order', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          userId: currentUser.id,
          path: orderPath.type,
          paymentMethod,
          paymentRef,
        }),
      })
      const data = await res.json()
      if (!res.ok) {
        throw new Error(data?.error || 'Failed to submit order')
      }
      toast.success(`${orderPath.label} order submitted! We will verify your payment and approve it shortly.`)
      setOrderPath(null)
      setPaymentRef('')
      fetchProgress()
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Failed to submit order')
    } finally {
      setSubmitting(false)
    }
  }

  if (!currentUser || loading || paths.length === 0) {
    return null
  }

  return (
    <div className="mb-10">
      <div className="flex items-center gap-3 mb-2">
        <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-amber-100 dark:bg-amber-900/30">
          <Trophy className="h-5 w-5 text-amber-700 dark:text-amber-400" />
        </div>
        <div>
          <h2 className="text-xl sm:text-2xl font-bold text-foreground">
            Credential Paths
          </h2>
          <p className="text-sm text-muted-foreground">
            Complete the required courses on each path to earn your official ministry credential.
          </p>
        </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-3 gap-4 mt-4">
        {paths.map((p) => {
          const Icon = PATH_ICONS[p.type] || Award
          const accent = PATH_ACCENTS[p.type] || PATH_ACCENTS.certificate
          const pct = p.required > 0 ? Math.min(100, Math.round((p.completed / p.required) * 100)) : 0
          const alreadyApproved = p.orderStatus === 'approved'
          const alreadyPending = p.orderStatus === 'pending'

          return (
            <Card
              key={p.type}
              className={`relative overflow-hidden border-border/50 ring-1 ${accent.ring}`}
            >
              <div className={`px-5 py-4 ${accent.bg} border-b border-border/40`}>
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2.5">
                    <div className={`flex h-9 w-9 items-center justify-center rounded-lg bg-white/70 dark:bg-background/70 shadow-sm`}>
                      <Icon className={`h-5 w-5 ${accent.text}`} />
                    </div>
                    <div>
                      <h3 className="font-semibold text-foreground leading-tight">
                        {p.label}
                      </h3>
                      <p className={`text-xs ${accent.text} font-medium`}>
                        {p.required} courses required
                      </p>
                    </div>
                  </div>
                  {alreadyApproved && (
                    <Badge className="bg-emerald-100 text-emerald-800 border-emerald-200">
                      <Crown className="h-3 w-3 mr-1" />
                      Earned
                    </Badge>
                  )}
                  {alreadyPending && !alreadyApproved && (
                    <Badge className="bg-amber-100 text-amber-800 border-amber-200">
                      <Loader2 className="h-3 w-3 mr-1 animate-spin" />
                      Pending
                    </Badge>
                  )}
                </div>
              </div>

              <CardContent className="p-5">
                <p className="text-xs text-muted-foreground mb-3 leading-relaxed">
                  {p.description}
                </p>

                {/* Progress bar */}
                <div className="mb-1.5 flex items-center justify-between text-xs">
                  <span className="font-medium text-foreground">
                    {p.completed} / {p.required} completed
                  </span>
                  <span className={`${accent.text} font-semibold`}>{pct}%</span>
                </div>
                <Progress value={pct} className={`h-2 ${accent.bar}`} />

                {/* Completed courses list */}
                {p.courses.length > 0 && (
                  <div className="mt-4 max-h-32 overflow-y-auto pr-1 space-y-1.5">
                    {p.courses.slice(0, 5).map((c) => (
                      <div key={c.courseId} className="flex items-start gap-2 text-xs">
                        <CheckCircle2 className={`h-3.5 w-3.5 mt-0.5 shrink-0 ${accent.text}`} />
                        <span className="text-foreground/80 line-clamp-1">{c.title}</span>
                      </div>
                    ))}
                    {p.courses.length > 5 && (
                      <p className="text-[11px] text-muted-foreground pl-5">
                        + {p.courses.length - 5} more
                      </p>
                    )}
                  </div>
                )}

                {/* Order button */}
                <div className="mt-4 pt-3 border-t border-border/40">
                  {alreadyApproved ? (
                    <div className="flex items-center gap-2 text-sm text-emerald-700 dark:text-emerald-400 font-medium">
                      <CheckCircle2 className="h-4 w-4" />
                      Credential awarded
                    </div>
                  ) : alreadyPending ? (
                    <div className="flex items-center gap-2 text-sm text-amber-700 dark:text-amber-400 font-medium">
                      <Loader2 className="h-4 w-4 animate-spin" />
                      Awaiting payment approval
                    </div>
                  ) : p.eligible ? (
                    <Button
                      className={`w-full ${accent.text.replace('text-', 'bg-').replace('700', '600')} hover:opacity-90 text-white`}
                      onClick={() => setOrderPath(p)}
                    >
                      <Crown className="h-4 w-4 mr-2" />
                      Order Official {p.label}
                    </Button>
                  ) : (
                    <Button
                      variant="outline"
                      className="w-full"
                      disabled
                      title={`Complete ${p.required - p.completed} more course(s) to unlock`}
                    >
                      <Lock className="h-4 w-4 mr-2" />
                      {p.required - p.completed} more to unlock
                    </Button>
                  )}
                  {p.eligible && !alreadyApproved && !alreadyPending && (
                    <p className="text-[11px] text-muted-foreground mt-2 text-center">
                      ${p.priceUSD} (MK {p.priceMWK.toLocaleString()})
                    </p>
                  )}
                </div>
              </CardContent>
            </Card>
          )
        })}
      </div>

      {/* Order Dialog */}
      <Dialog open={!!orderPath} onOpenChange={(open) => !open && setOrderPath(null)}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <Crown className="h-5 w-5 text-amber-600" />
              Order {orderPath?.label}
            </DialogTitle>
            <DialogDescription>
              You have completed {orderPath?.completed} of {orderPath?.required} required courses.
              Submit your payment details below to order your official credential.
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-4 py-2">
            <div className="rounded-lg bg-amber-50 dark:bg-amber-950/20 border border-amber-200/60 dark:border-amber-900/40 p-3 text-sm">
              <div className="flex justify-between mb-1">
                <span className="text-muted-foreground">Credential</span>
                <span className="font-semibold text-foreground">{orderPath?.label}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-muted-foreground">Total</span>
                <span className="font-bold text-amber-700 dark:text-amber-400">
                  ${orderPath?.priceUSD} (MK {orderPath?.priceMWK?.toLocaleString()})
                </span>
              </div>
            </div>

            <div className="space-y-2">
              <Label htmlFor="payment-method">Payment Method</Label>
              <Select value={paymentMethod} onValueChange={setPaymentMethod}>
                <SelectTrigger id="payment-method" className="w-full">
                  <SelectValue placeholder="Select payment method" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="bank_transfer">Bank Transfer</SelectItem>
                  <SelectItem value="airtel_money">Airtel Money</SelectItem>
                  <SelectItem value="tnm_mpamba">TNM Mpamba</SelectItem>
                </SelectContent>
              </Select>
            </div>

            <div className="space-y-2">
              <Label htmlFor="payment-ref">Payment Reference (optional)</Label>
              <Input
                id="payment-ref"
                value={paymentRef}
                onChange={(e) => setPaymentRef(e.target.value)}
                placeholder="Transaction reference number"
              />
            </div>
          </div>

          <DialogFooter>
            <Button variant="outline" onClick={() => setOrderPath(null)} disabled={submitting}>
              Cancel
            </Button>
            <Button
              onClick={handleOrder}
              disabled={submitting}
              className="bg-amber-600 hover:bg-amber-700 text-white"
            >
              {submitting ? (
                <>
                  <Loader2 className="h-4 w-4 mr-2 animate-spin" />
                  Submitting...
                </>
              ) : (
                <>
                  <CreditCard className="h-4 w-4 mr-2" />
                  Submit Order
                </>
              )}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  )
}
