'use client'

import { useState, useEffect } from 'react'
import { useAppStore } from '@/lib/store'
import { Button } from '@/components/ui/button'
import { Badge } from '@/components/ui/badge'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from '@/components/ui/dialog'
import { Label } from '@/components/ui/label'
import { Input } from '@/components/ui/input'
import { Textarea } from '@/components/ui/textarea'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import {
  calculateLetterGrade,
  getGradeBgColor,
  getGradeLabel,
} from '@/lib/grading'
import {
  CERT_REQUIRED_COURSES,
  DIPLOMA_REQUIRED_COURSES,
  DEGREE_REQUIRED_COURSES,
  getRequiredCount,
} from '@/lib/credentialPaths'
import {
  Award,
  Download,
  Share2,
  ArrowLeft,
  GraduationCap,
  BookOpen,
  CheckCircle2,
  Info,
  Loader2,
  Crown,
  CreditCard,
  Clock,
  AlertCircle,
  Shield,
  Lock,
} from 'lucide-react'
import { toast } from 'sonner'

// MWK conversion rate: $1 = MK 1,750
const MWK_RATE = 1750
const CERT_PRICE_USD = 25
const LIFE_COACHING_PRICE_USD = 25 // same as Certificate in Ministry
const DIPLOMA_PRICE_USD = 50
const DEGREE_PRICE_USD = 100

// Expose the required-course counts to the UI for eligibility messaging.
// These mirror the values in src/lib/credentialPaths.ts.
const REQUIRED_COURSES = {
  certificate: CERT_REQUIRED_COURSES,
  diploma: DIPLOMA_REQUIRED_COURSES,
  degree: DEGREE_REQUIRED_COURSES,
}

interface OfficialOrderData {
  id: string
  status: string
  type: string
  paymentMethod: string
  paymentRef: string | null
  amountUSD: number
  amountMWK: number
  createdAt: string
  reviewedAt: string | null
  adminNote: string | null
}

interface CertificateData {
  id: string
  userId: string
  courseId: string
  enrollmentId: string
  certificateNumber: string
  type: string
  finalGrade: number
  letterGrade?: string
  issuedAt: string
  /** Day the student completed the ENTIRE course — shown as the Issued date. */
  completedAt?: string | null
  officialOrder?: OfficialOrderData | null
  user: {
    id: string
    name: string
    email: string
  }
  course: {
    id: string
    title: string
    category: string
    level: string
    duration: string
    instructor: string
    certPath?: boolean
    diplomaPath?: boolean
    degreePath?: boolean
    lifeCoachingPath?: boolean
  } | null
}

export function CertificateView() {
  const { selectedCertificateId, navigate, currentUser } = useAppStore()
  const [certificate, setCertificate] = useState<CertificateData | null>(null)
  const [loading, setLoading] = useState(true)
  const [downloading, setDownloading] = useState(false)
  const [downloadingOfficial, setDownloadingOfficial] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [signatureUrl, setSignatureUrl] = useState<string | null>(null)
  const [sealUrl, setSealUrl] = useState<string | null>(null)
  const [directorName, setDirectorName] = useState('Director of Education')
  const [directorTitle, setDirectorTitle] = useState('')

  // Order modal state
  const [orderDialogOpen, setOrderDialogOpen] = useState(false)
  const [paymentMethod, setPaymentMethod] = useState('')
  const [paymentRef, setPaymentRef] = useState('')
  const [submitting, setSubmitting] = useState(false)

  // Path-completion progress (for credential eligibility messaging)
  const [pathProgress, setPathProgress] = useState<{ completed: number; required: number } | null>(null)

  useEffect(() => {
    if (selectedCertificateId) {
      fetchCertificate()
    } else {
      setLoading(false)
      setError('No certificate selected')
    }
  }, [selectedCertificateId])

  // Fetch the student's progress toward the relevant credential path so we
  // can show an eligibility hint next to the order button.
  useEffect(() => {
    if (!currentUser) return
    let cancelled = false
    ;(async () => {
      try {
        const res = await fetch(`/api/certificates/progress?userId=${currentUser.id}`)
        if (!res.ok) return
        const data = await res.json()
        if (cancelled || !certificate) return
        const certType = certificate.type || 'certificate'
        const match = (data.paths || []).find(
          (p: { type: string; completed: number; required: number }) => p.type === certType
        )
        if (match) {
          setPathProgress({ completed: match.completed, required: match.required })
        }
      } catch {
        // silent — eligibility banner just won't show
      }
    })()
    return () => {
      cancelled = true
    }
  }, [currentUser, certificate])

  const fetchCertificate = async () => {
    try {
      const res = await fetch(`/api/certificates?certificateId=${selectedCertificateId}`)
      if (!res.ok) throw new Error('Certificate not found')
      const data = await res.json()
      setCertificate(data)

      // Fetch certificate settings (signature, seal, director info)
      try {
        const settingsRes = await fetch('/api/settings')
        if (settingsRes.ok) {
          const allSettings = await settingsRes.json()
          const settingsMap = Object.fromEntries(
            (allSettings as { key: string; value: string }[]).map((s) => [s.key, s.value])
          )
          if (settingsMap['certificate_signature']) setSignatureUrl(settingsMap['certificate_signature'])
          if (settingsMap['certificate_seal']) setSealUrl(settingsMap['certificate_seal'])
          if (settingsMap['certificate_director_name']) setDirectorName(settingsMap['certificate_director_name'])
          if (settingsMap['certificate_director_title']) setDirectorTitle(settingsMap['certificate_director_title'])
        }
      } catch {
        // Settings not found is OK, use defaults
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load certificate')
    } finally {
      setLoading(false)
    }
  }

  const formatDate = (dateStr: string) => {
    return new Date(dateStr).toLocaleDateString('en-US', {
      year: 'numeric',
      month: 'long',
      day: 'numeric',
    })
  }

  const getLetterGrade = (): string => {
    if (certificate?.letterGrade) return certificate.letterGrade
    if (certificate?.finalGrade !== undefined) return calculateLetterGrade(certificate.finalGrade)
    return 'N/A'
  }

  const handleDownloadCompletion = async () => {
    if (!certificate || downloading) return
    setDownloading(true)

    try {
      const res = await fetch(`/api/certificates/download?certificateId=${certificate.id}`)
      if (!res.ok) throw new Error('Failed to generate PDF')

      const blob = await res.blob()
      const url = window.URL.createObjectURL(blob)
      const link = document.createElement('a')
      link.href = url
      link.download = `DreamCraft_Completion_Certificate_${certificate.certificateNumber}.pdf`
      document.body.appendChild(link)
      link.click()
      document.body.removeChild(link)
      window.URL.revokeObjectURL(url)
    } catch (err) {
      console.error('PDF download failed:', err)
      toast.error('Failed to download certificate. Please try again.')
    } finally {
      setDownloading(false)
    }
  }

  const handleDownloadOfficial = async () => {
    if (!certificate || downloadingOfficial) return
    setDownloadingOfficial(true)

    try {
      const res = await fetch(`/api/certificates/download?certificateId=${certificate.id}&official=true`)
      if (!res.ok) {
        const data = await res.json().catch(() => ({}))
        throw new Error(data.error || 'Failed to generate official certificate PDF')
      }

      const blob = await res.blob()
      const url = window.URL.createObjectURL(blob)
      const link = document.createElement('a')
      link.href = url
      const certType = certificate.type || 'certificate'
      link.download = certType === 'degree'
        ? `DreamCraft_Degree_in_Ministry_${certificate.certificateNumber}.pdf`
        : certType === 'diploma'
          ? `DreamCraft_Diploma_in_Ministry_${certificate.certificateNumber}.pdf`
          : certType === 'life_coaching'
            ? `DreamCraft_Certificate_in_Life_Coaching_${certificate.certificateNumber}.pdf`
            : `DreamCraft_Certificate_in_Ministry_${certificate.certificateNumber}.pdf`
      document.body.appendChild(link)
      link.click()
      document.body.removeChild(link)
      window.URL.revokeObjectURL(url)
      toast.success('Official certificate downloaded successfully!')
    } catch (err) {
      console.error('Official PDF download failed:', err)
      toast.error(err instanceof Error ? err.message : 'Failed to download official certificate.')
    } finally {
      setDownloadingOfficial(false)
    }
  }

  const handleOrderOfficial = async () => {
    if (!certificate || !paymentMethod || submitting) return
    setSubmitting(true)

    try {
      const res = await fetch('/api/certificates/order', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          userId: currentUser?.id,
          courseId: certificate.courseId,
          enrollmentId: certificate.enrollmentId,
          certificateId: certificate.id,
          paymentMethod,
          paymentRef,
        }),
      })

      const data = await res.json()

      if (!res.ok) {
        throw new Error(data.error || 'Failed to submit order')
      }

      toast.success('Official certificate order submitted! We will verify your payment and approve it shortly.')
      setOrderDialogOpen(false)
      setPaymentMethod('')
      setPaymentRef('')

      // Refresh certificate data
      await fetchCertificate()
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Failed to submit order')
    } finally {
      setSubmitting(false)
    }
  }

  if (loading) {
    return (
      <div className="min-h-[calc(100vh-200px)]">
        <div className="bg-gradient-to-r from-amber-50 to-emerald-50 py-10 sm:py-14">
          <div className="container mx-auto px-4 sm:px-6 lg:px-8">
            <div className="h-10 w-64 bg-muted/50 rounded animate-pulse" />
          </div>
        </div>
        <div className="container mx-auto px-4 sm:px-6 lg:px-8 py-8 flex justify-center">
          <div className="w-full max-w-4xl">
            <div className="aspect-[1.414] bg-muted/30 rounded-lg animate-pulse" />
          </div>
        </div>
      </div>
    )
  }

  if (error || !certificate) {
    return (
      <div className="min-h-[calc(100vh-200px)]">
        <div className="bg-gradient-to-r from-amber-50 to-emerald-50 py-10 sm:py-14">
          <div className="container mx-auto px-4 sm:px-6 lg:px-8">
            <h1 className="text-3xl sm:text-4xl font-bold text-foreground">Certificate</h1>
          </div>
        </div>
        <div className="container mx-auto px-4 sm:px-6 lg:px-8 py-16 text-center">
          <Award className="h-16 w-16 text-muted-foreground/30 mx-auto mb-6" />
          <h2 className="text-2xl font-bold text-foreground mb-3">Certificate Not Found</h2>
          <p className="text-muted-foreground mb-8">{error || 'The requested certificate could not be found.'}</p>
          <Button className="bg-primary hover:bg-primary/90" onClick={() => navigate('certificates')}>
            <ArrowLeft className="h-4 w-4 mr-2" />
            Back to My Certificates
          </Button>
        </div>
      </div>
    )
  }

  const certType = certificate.type || 'certificate'
  const isOfficialApproved = certificate.officialOrder?.status === 'approved'
  const isOfficialPending = certificate.officialOrder?.status === 'pending'
  const isOfficialRejected = certificate.officialOrder?.status === 'rejected'
  const officialTitle = certType === 'degree'
    ? 'Degree in Ministry'
    : certType === 'diploma'
      ? 'Diploma in Ministry'
      : certType === 'life_coaching'
        ? 'Certificate in Life Coaching'
        : 'Certificate in Ministry'
  const priceUSD = certType === 'degree'
    ? DEGREE_PRICE_USD
    : certType === 'diploma'
      ? DIPLOMA_PRICE_USD
      : certType === 'life_coaching'
        ? LIFE_COACHING_PRICE_USD
        : CERT_PRICE_USD
  const priceMWK = priceUSD * MWK_RATE

  const letterGrade = getLetterGrade()

  return (
    <div className="min-h-[calc(100vh-200px)]">
      {/* Header */}
      <div className="bg-gradient-to-r from-amber-50 to-emerald-50 py-10 sm:py-14">
        <div className="container mx-auto px-4 sm:px-6 lg:px-8">
          <div className="flex items-center gap-3 mb-3">
            <Button
              variant="ghost"
              size="sm"
              className="text-muted-foreground hover:text-foreground"
              onClick={() => navigate('certificates')}
            >
              <ArrowLeft className="h-4 w-4 mr-1" />
              Back
            </Button>
          </div>
          <div className="flex items-center gap-3 mb-2">
            <h1 className="text-3xl sm:text-4xl font-bold text-foreground">
              Certificate of Completion
            </h1>
            {isOfficialApproved && (
              <Badge className="bg-emerald-100 text-emerald-800 border-emerald-200 text-sm">
                <Crown className="h-3.5 w-3.5 mr-1" />
                Official {officialTitle}
              </Badge>
            )}
          </div>
          <p className="text-lg text-muted-foreground">
            {isOfficialApproved
              ? 'You have both a completion certificate and an official credential'
              : 'Download your free completion certificate, or order your official credential'}
          </p>
        </div>
      </div>

      <div className="container mx-auto px-4 sm:px-6 lg:px-8 py-8">
        {/* Action Buttons */}
        <div className="flex flex-wrap gap-3 mb-8">
          {/* Free Completion Certificate Download */}
          <Button
            className="bg-primary hover:bg-primary/90"
            onClick={handleDownloadCompletion}
            disabled={downloading}
            size="lg"
          >
            {downloading ? (
              <Loader2 className="h-5 w-5 mr-2 animate-spin" />
            ) : (
              <Download className="h-5 w-5 mr-2" />
            )}
            {downloading ? 'Generating...' : 'Download Completion Certificate (Free)'}
          </Button>

          {/* Official Certificate Download or Order Button */}
          {isOfficialApproved ? (
            <Button
              className="bg-gradient-to-r from-amber-600 to-amber-700 hover:from-amber-700 hover:to-amber-800 text-white"
              onClick={handleDownloadOfficial}
              disabled={downloadingOfficial}
              size="lg"
            >
              {downloadingOfficial ? (
                <Loader2 className="h-5 w-5 mr-2 animate-spin" />
              ) : (
                <Crown className="h-5 w-5 mr-2" />
              )}
              {downloadingOfficial ? 'Generating...' : `Download ${officialTitle}`}
            </Button>
          ) : (
            <Dialog open={orderDialogOpen} onOpenChange={setOrderDialogOpen}>
              <DialogTrigger asChild>
                <Button
                  className="bg-gradient-to-r from-amber-600 to-amber-700 hover:from-amber-700 hover:to-amber-800 text-white"
                  size="lg"
                  disabled={isOfficialPending}
                >
                  {isOfficialPending ? (
                    <>
                      <Clock className="h-5 w-5 mr-2 animate-pulse" />
                      Payment Pending Review...
                    </>
                  ) : (
                    <>
                      <Crown className="h-5 w-5 mr-2" />
                      Order {officialTitle} (${priceUSD} / MK {priceMWK.toLocaleString()})
                    </>
                  )}
                </Button>
              </DialogTrigger>
              <DialogContent className="sm:max-w-lg z-[9999]">
                <DialogHeader>
                  <DialogTitle className="flex items-center gap-2">
                    <Crown className="h-5 w-5 text-amber-600" />
                    Order Official {officialTitle}
                  </DialogTitle>
                  <DialogDescription>
                    Upgrade your completion certificate to an official {officialTitle} from DreamCraft Christian Institute.
                  </DialogDescription>
                </DialogHeader>

                <div className="space-y-5 py-4">
                  {/* Pricing Info */}
                  <div className="bg-gradient-to-r from-amber-50 to-emerald-50 rounded-lg p-4 border border-amber-200/50">
                    <div className="flex items-center justify-between mb-2">
                      <span className="font-semibold text-foreground">Official {officialTitle}</span>
                      <Badge className="bg-amber-100 text-amber-800 border-amber-200">
                        {certType === 'degree'
                          ? 'Degree Path'
                          : certType === 'diploma'
                            ? 'Diploma Path'
                            : certType === 'life_coaching'
                              ? 'Life Coaching Path'
                              : 'Certificate Path'}
                      </Badge>
                    </div>
                    <div className="flex items-center gap-4 text-sm">
                      <span className="text-muted-foreground">USD ${priceUSD}</span>
                      <span className="text-amber-600 font-semibold">MK {priceMWK.toLocaleString()}</span>
                    </div>
                    {certType === 'life_coaching' && (
                      <p className="text-xs text-muted-foreground mt-2">
                        Priced the same as the Certificate in Ministry.
                      </p>
                    )}
                  </div>

                  {/* Payment Method */}
                  <div className="space-y-2">
                    <Label>Payment Method *</Label>
                    <Select value={paymentMethod} onValueChange={setPaymentMethod}>
                      <SelectTrigger>
                        <SelectValue placeholder="Select payment method" />
                      </SelectTrigger>
                      <SelectContent className="z-[9999]">
                        <SelectItem value="bank_transfer">Bank Transfer</SelectItem>
                        <SelectItem value="airtel_money">Airtel Money</SelectItem>
                        <SelectItem value="tnm_mpamba">TNM Mpamba</SelectItem>
                      </SelectContent>
                    </Select>
                  </div>

                  {/* Payment Details Based on Method */}
                  {paymentMethod === 'bank_transfer' && (
                    <div className="bg-stone-50 rounded-lg p-4 text-sm space-y-1">
                      <p className="font-semibold text-foreground mb-2">Bank Transfer Details</p>
                      <p className="text-muted-foreground">Bank: <span className="text-foreground font-medium">National Bank of Malawi</span></p>
                      <p className="text-muted-foreground">Account: <span className="text-foreground font-medium">DreamCraft Christian Institute</span></p>
                      <p className="text-muted-foreground">Account #: <span className="text-foreground font-mono">1234567890</span></p>
                      <p className="text-muted-foreground">Amount: <span className="text-foreground font-semibold">MK {priceMWK.toLocaleString()}</span></p>
                    </div>
                  )}

                  {paymentMethod === 'airtel_money' && (
                    <div className="bg-red-50 rounded-lg p-4 text-sm space-y-1">
                      <p className="font-semibold text-foreground mb-2">Airtel Money Details</p>
                      <p className="text-muted-foreground">Number: <span className="text-foreground font-mono">+265 888 000 000</span></p>
                      <p className="text-muted-foreground">Name: <span className="text-foreground font-medium">DreamCraft Institute</span></p>
                      <p className="text-muted-foreground">Amount: <span className="text-foreground font-semibold">MK {priceMWK.toLocaleString()}</span></p>
                    </div>
                  )}

                  {paymentMethod === 'tnm_mpamba' && (
                    <div className="bg-orange-50 rounded-lg p-4 text-sm space-y-1">
                      <p className="font-semibold text-foreground mb-2">TNM Mpamba Details</p>
                      <p className="text-muted-foreground">Number: <span className="text-foreground font-mono">+265 999 000 000</span></p>
                      <p className="text-muted-foreground">Name: <span className="text-foreground font-medium">DreamCraft Institute</span></p>
                      <p className="text-muted-foreground">Amount: <span className="text-foreground font-semibold">MK {priceMWK.toLocaleString()}</span></p>
                    </div>
                  )}

                  {/* Transaction Reference */}
                  {paymentMethod && (
                    <div className="space-y-2">
                      <Label>Transaction Reference Number</Label>
                      <Input
                        placeholder="Enter your payment reference/transaction ID"
                        value={paymentRef}
                        onChange={(e) => setPaymentRef(e.target.value)}
                      />
                      <p className="text-xs text-muted-foreground">
                        After making payment, enter the transaction reference number above for verification.
                      </p>
                    </div>
                  )}
                </div>

                <DialogFooter>
                  <Button variant="outline" onClick={() => setOrderDialogOpen(false)}>
                    Cancel
                  </Button>
                  <Button
                    className="bg-gradient-to-r from-amber-600 to-amber-700 hover:from-amber-700 hover:to-amber-800 text-white"
                    onClick={handleOrderOfficial}
                    disabled={!paymentMethod || submitting}
                  >
                    {submitting ? (
                      <Loader2 className="h-4 w-4 mr-2 animate-spin" />
                    ) : (
                      <CreditCard className="h-4 w-4 mr-2" />
                    )}
                    {submitting ? 'Submitting...' : 'Submit Order'}
                  </Button>
                </DialogFooter>
              </DialogContent>
            </Dialog>
          )}

          <Button variant="outline">
            <Share2 className="h-4 w-4 mr-2" />
            Share
          </Button>
          <Button variant="outline" onClick={() => navigate('certificates')}>
            <ArrowLeft className="h-4 w-4 mr-2" />
            My Certificates
          </Button>
        </div>

        {/* Credential Path Eligibility Notice */}
        {pathProgress && certType !== 'life_coaching' && !isOfficialApproved && !isOfficialPending && (
          <div className={`mb-8 rounded-lg p-4 flex items-start gap-3 border ${
            pathProgress.completed >= pathProgress.required
              ? 'bg-emerald-50 border-emerald-200'
              : 'bg-amber-50 border-amber-200'
          }`}>
            {pathProgress.completed >= pathProgress.required ? (
              <CheckCircle2 className="h-5 w-5 text-emerald-600 mt-0.5 shrink-0" />
            ) : (
              <Lock className="h-5 w-5 text-amber-600 mt-0.5 shrink-0" />
            )}
            <div>
              <p className={`font-semibold ${pathProgress.completed >= pathProgress.required ? 'text-emerald-800' : 'text-amber-800'}`}>
                {pathProgress.completed >= pathProgress.required
                  ? 'Eligible to order'
                  : `${pathProgress.required - pathProgress.completed} more course(s) needed`}
              </p>
              <p className={`text-sm mt-1 ${pathProgress.completed >= pathProgress.required ? 'text-emerald-700' : 'text-amber-700'}`}>
                The {officialTitle} requires completing{' '}
                <span className="font-semibold">{pathProgress.required} courses</span> on this path.
                You have completed{' '}
                <span className="font-semibold">{pathProgress.completed} of {pathProgress.required}</span>.
                {pathProgress.completed < pathProgress.required && (
                  <> Visit the <strong>My Certificates</strong> page to track your Credential Path progress.</>
                )}
              </p>
            </div>
          </div>
        )}

        {/* Pending Order Notice */}
        {isOfficialPending && (
          <div className="mb-8 bg-amber-50 border border-amber-200 rounded-lg p-4 flex items-start gap-3">
            <Clock className="h-5 w-5 text-amber-600 mt-0.5 shrink-0" />
            <div>
              <p className="font-semibold text-amber-800">Official Certificate Order Pending</p>
              <p className="text-sm text-amber-700 mt-1">
                Your order for the {officialTitle} was submitted on {formatDate(certificate.officialOrder!.createdAt)}.
                We are verifying your payment and will approve it shortly. You will be able to download your official certificate once approved.
              </p>
            </div>
          </div>
        )}

        {/* Rejected Order Notice */}
        {isOfficialRejected && (
          <div className="mb-8 bg-red-50 border border-red-200 rounded-lg p-4 flex items-start gap-3">
            <AlertCircle className="h-5 w-5 text-red-600 mt-0.5 shrink-0" />
            <div>
              <p className="font-semibold text-red-800">Order Not Approved</p>
              <p className="text-sm text-red-700 mt-1">
                Your order for the {officialTitle} was not approved.
                {certificate.officialOrder?.adminNote && (
                  <span> Reason: {certificate.officialOrder.adminNote}</span>
                )}
                You can submit a new order with a valid payment reference.
              </p>
            </div>
          </div>
        )}

        {/* ========== CERTIFICATE PREVIEW ========== */}
        <div className="flex justify-center">
          <div className="w-full max-w-4xl">
            <div
              className="relative w-full overflow-hidden rounded-lg shadow-2xl"
              style={{
                aspectRatio: '297/210',
                background: 'linear-gradient(135deg, #fffbeb 0%, #ffffff 20%, #fefce8 45%, #ffffff 70%, #fffbeb 100%)',
              }}
            >
              {/* Full-bleed gold outer border */}
              <div
                className="absolute inset-0"
                style={{
                  border: '10px solid',
                  borderImage: 'linear-gradient(135deg, #b45309, #d97706, #f59e0b, #fbbf24, #f59e0b, #d97706, #b45309) 1',
                }}
              />

              {/* Second decorative border */}
              <div
                className="absolute inset-4"
                style={{
                  border: '3px solid',
                  borderImage: 'linear-gradient(135deg, #92400e, #b45309, #d97706, #f59e0b, #d97706, #b45309, #92400e) 1',
                }}
              />

              {/* Third inner border */}
              <div
                className="absolute inset-7"
                style={{
                  border: '1px solid',
                  borderImage: 'linear-gradient(135deg, #d97706, #f59e0b, #fbbf24, #f59e0b, #d97706) 1',
                }}
              />

              {/* Corner flourishes - top left */}
              <div className="absolute top-9 left-9 w-14 h-14 border-t-[3px] border-l-[3px] border-amber-600" />
              <div className="absolute top-12 left-12 w-8 h-8 border-t-2 border-l-2 border-amber-400" />

              {/* Corner flourishes - top right */}
              <div className="absolute top-9 right-9 w-14 h-14 border-t-[3px] border-r-[3px] border-amber-600" />
              <div className="absolute top-12 right-12 w-8 h-8 border-t-2 border-r-2 border-amber-400" />

              {/* Corner flourishes - bottom left */}
              <div className="absolute bottom-9 left-9 w-14 h-14 border-b-[3px] border-l-[3px] border-amber-600" />
              <div className="absolute bottom-12 left-12 w-8 h-8 border-b-2 border-l-2 border-amber-400" />

              {/* Corner flourishes - bottom right */}
              <div className="absolute bottom-9 right-9 w-14 h-14 border-b-[3px] border-r-[3px] border-amber-600" />
              <div className="absolute bottom-12 right-12 w-8 h-8 border-b-2 border-r-2 border-amber-400" />

              {/* Certificate Content */}
              <div className="absolute inset-10 flex flex-col items-center justify-between text-center px-4 sm:px-16 py-4 sm:py-6">
                {/* Top: Logo + Institution */}
                <div className="flex flex-col items-center">
                  <div className="flex items-center gap-3 mb-1">
                    <img
                      src="/logo.png"
                      alt="DreamCraft"
                      className="h-10 w-10 sm:h-14 sm:w-14 rounded-full object-cover shadow-md"
                    />
                    <div className="text-left">
                      <span className="text-sm sm:text-xl font-bold tracking-[0.25em] text-amber-800 uppercase block leading-tight">
                        DreamCraft
                      </span>
                      <span className="text-xs sm:text-base font-bold tracking-[0.3em] text-amber-900 uppercase leading-tight">
                        Christian Institute
                      </span>
                    </div>
                  </div>
                  <div className="flex items-center gap-2 w-full max-w-lg mt-2">
                    <div className="flex-1 h-px bg-gradient-to-r from-transparent via-amber-500 to-transparent" />
                    <div className="w-2 h-2 rotate-45 bg-amber-500" />
                    <div className="flex-1 h-px bg-gradient-to-r from-transparent via-amber-500 to-transparent" />
                  </div>
                </div>

                {/* Middle: Main Certificate Body */}
                <div className="flex flex-col items-center">
                  <h1
                    className="text-2xl sm:text-4xl md:text-5xl font-bold mb-2"
                    style={{
                      background: 'linear-gradient(135deg, #78350f, #92400e, #b45309, #d97706)',
                      WebkitBackgroundClip: 'text',
                      WebkitTextFillColor: 'transparent',
                      backgroundClip: 'text',
                    }}
                  >
                    Certificate of Completion
                  </h1>

                  <p className="text-xs sm:text-sm text-stone-500 tracking-[0.2em] uppercase mb-3 sm:mb-4">
                    This is to certify that
                  </p>

                  <h3
                    className="text-2xl sm:text-3xl md:text-4xl font-serif font-bold text-foreground mb-2"
                    style={{ fontFamily: 'Georgia, "Times New Roman", serif' }}
                  >
                    {certificate.user?.name || currentUser?.name || 'Student'}
                  </h3>

                  <div className="flex items-center gap-1 mb-3 sm:mb-4 w-full max-w-[300px] sm:max-w-[400px]">
                    <div className="flex-1 h-px bg-gradient-to-r from-transparent via-amber-500 to-transparent" />
                    <div className="w-1.5 h-1.5 rotate-45 bg-amber-500" />
                    <div className="flex-1 h-px bg-gradient-to-r from-transparent via-amber-500 to-transparent" />
                  </div>

                  <p className="text-xs sm:text-sm text-stone-500 tracking-wider mb-2">
                    has successfully completed the course
                  </p>

                  <h4
                    className="text-lg sm:text-xl md:text-2xl font-semibold text-foreground mb-4"
                    style={{ fontFamily: 'Georgia, "Times New Roman", serif' }}
                  >
                    {certificate.course?.title || 'Course'}
                  </h4>

                  <div className="flex items-center gap-4">
                    <div className="flex items-center gap-2">
                      <GraduationCap className="h-5 w-5 text-amber-600" />
                      <span className="text-lg sm:text-xl font-bold text-amber-700">
                        {certificate.finalGrade}%
                      </span>
                    </div>
                    <Badge className={`${getGradeBgColor(letterGrade)} text-sm sm:text-base font-bold px-3 py-1`}>
                      {letterGrade}
                    </Badge>
                    <Badge variant="outline" className="text-xs sm:text-sm">
                      {getGradeLabel(letterGrade)}
                    </Badge>
                  </div>
                </div>

                {/* Bottom: Date, Certificate Number, Signatures */}
                <div className="w-full">
                  <div className="flex items-center gap-2 w-full max-w-lg mx-auto mb-3 sm:mb-4">
                    <div className="flex-1 h-px bg-gradient-to-r from-transparent via-amber-400 to-transparent" />
                    <BookOpen className="h-4 w-4 text-amber-500" />
                    <div className="flex-1 h-px bg-gradient-to-r from-transparent via-amber-400 to-transparent" />
                  </div>

                  <div className="flex items-center justify-center gap-6 sm:gap-10 mb-4 sm:mb-5 text-xs sm:text-sm text-stone-500">
                    <div className="flex items-center gap-1.5">
                      <CheckCircle2 className="h-3.5 w-3.5 text-emerald-500" />
                      <span>
                        Issued: {formatDate(certificate.completedAt || certificate.issuedAt)}
                      </span>
                    </div>
                    <span className="text-amber-400">•</span>
                    <span className="font-mono text-amber-700 font-semibold">
                      {certificate.certificateNumber}
                    </span>
                  </div>

                  <div className="flex items-end justify-center gap-8 sm:gap-16">
                    <div className="text-center">
                      {/* Signature Image */}
                      {signatureUrl ? (
                        <div className="mb-1 flex justify-center">
                          <img
                            src={signatureUrl}
                            alt="Director Signature"
                            className="h-8 sm:h-10 max-w-[120px] sm:max-w-[160px] object-contain"
                          />
                        </div>
                      ) : (
                        <div className="mb-1 h-8 sm:h-10" />
                      )}
                      <div className="w-28 sm:w-40 border-b-2 border-stone-300 mb-1.5" />
                      <p className="text-[10px] sm:text-xs text-stone-500 tracking-wider font-medium">
                        {directorName}
                      </p>
                      {directorTitle && (
                        <p className="text-[8px] sm:text-[10px] text-stone-400 tracking-wider">
                          {directorTitle}
                        </p>
                      )}
                    </div>
                    <div className="text-center">
                      {/* Seal Image */}
                      {sealUrl ? (
                        <div className="mb-1 flex justify-center">
                          <img
                            src={sealUrl}
                            alt="Institute Seal"
                            className="h-10 sm:h-12 w-10 sm:w-12 rounded-full object-contain"
                          />
                        </div>
                      ) : (
                        <div className="mb-1 h-10 sm:h-12" />
                      )}
                      <div className="w-28 sm:w-40 border-b-2 border-stone-300 mb-1.5" />
                      <p className="text-[10px] sm:text-xs text-stone-500 tracking-wider font-medium">
                        Institute Seal
                      </p>
                    </div>
                  </div>

                  <p className="text-[9px] sm:text-[10px] text-stone-400 mt-2 sm:mt-3 tracking-wider">
                    Verify at dreamcraftinstitute.org/verify/{certificate.certificateNumber}
                  </p>
                </div>
              </div>
            </div>
          </div>
        </div>

        {/* Info Section */}
        <div className="mt-8 max-w-4xl mx-auto">
          <div className="bg-gradient-to-r from-amber-50 to-emerald-50 rounded-lg border border-amber-200/50 p-6">
            <h3 className="text-lg font-semibold text-foreground mb-4 flex items-center gap-2">
              <Info className="h-5 w-5 text-amber-600" />
              About Your Certificates
            </h3>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
              <div className="flex items-start gap-3">
                <div className="flex-shrink-0 flex h-8 w-8 items-center justify-center rounded-lg bg-primary/10">
                  <Download className="h-4 w-4 text-primary" />
                </div>
                <div>
                  <p className="font-semibold text-sm text-foreground">Completion Certificate</p>
                  <p className="text-xs text-muted-foreground">Free PDF download — available immediately</p>
                </div>
              </div>
              <div className="flex items-start gap-3">
                <div className="flex-shrink-0 flex h-8 w-8 items-center justify-center rounded-lg bg-amber-100">
                  <Crown className="h-4 w-4 text-amber-700" />
                </div>
                <div>
                  <p className="font-semibold text-sm text-foreground">Official {officialTitle}</p>
                  <p className="text-xs text-muted-foreground">Premium credential — ${priceUSD} / MK {priceMWK.toLocaleString()}</p>
                </div>
              </div>
              <div className="flex items-start gap-3">
                <div className="flex-shrink-0 flex h-8 w-8 items-center justify-center rounded-lg bg-emerald-100">
                  <Shield className="h-4 w-4 text-emerald-700" />
                </div>
                <div>
                  <p className="font-semibold text-sm text-foreground">Verifiable</p>
                  <p className="text-xs text-muted-foreground">Certificate number can be verified online</p>
                </div>
              </div>
              <div className="flex items-start gap-3">
                <div className="flex-shrink-0 flex h-8 w-8 items-center justify-center rounded-lg bg-blue-100">
                  <CheckCircle2 className="h-4 w-4 text-blue-700" />
                </div>
                <div>
                  <p className="font-semibold text-sm text-foreground">Landscape PDF</p>
                  <p className="text-xs text-muted-foreground">Full A4 landscape — professional quality</p>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  )
}
