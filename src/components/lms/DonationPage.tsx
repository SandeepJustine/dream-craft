'use client'

import { useEffect, useState } from 'react'
import { useAppStore } from '@/lib/store'
import { Button } from '@/components/ui/button'
import { Card, CardContent } from '@/components/ui/card'
import { Badge } from '@/components/ui/badge'
import { Input } from '@/components/ui/input'
import { Textarea } from '@/components/ui/textarea'
import {
  Heart,
  BookOpen,
  Users,
  Globe,
  GraduationCap,
  Sparkles,
  HandHeart,
  CreditCard,
  Smartphone,
  Banknote,
  CheckCircle,
  Loader2,
  ArrowRight,
  Quote,
  Gift,
  ShieldCheck,
} from 'lucide-react'

/**
 * Payment details shown to donors (bank account, mobile-money numbers and the
 * USD→MWK rate). Defaults mirror the values currently published on the Donate
 * page; the admin can override every one of them from Admin → Settings →
 * "Donation Payment Details" (stored in the SiteSetting table and served by
 * /api/settings). Blank/missing settings always fall back to these defaults.
 */
const DEFAULT_PAYMENT = {
  donation_bank_name: 'National Bank of Malawi',
  donation_account_name: 'DreamCraft Christian Institute',
  donation_account_number: '7123456789',
  donation_airtel_number: '+265 888 123 456',
  donation_airtel_name: 'DreamCraft Christian Institute',
  donation_tnm_number: '+265 999 123 456',
  donation_tnm_name: 'DreamCraft Christian Institute',
  donation_mwk_rate: '1750',
}

const PRESET_AMOUNTS = [10, 25, 50, 100]

interface DonationFormData {
  amount: number | null
  customAmount: string
  donorName: string
  donorEmail: string
  message: string
  paymentMethod: string
}

export function DonationPage() {
  const { currentUser } = useAppStore()
  const [step, setStep] = useState<'form' | 'payment' | 'success'>('form')
  const [submitting, setSubmitting] = useState(false)
  const [pay, setPay] = useState(DEFAULT_PAYMENT)
  const [form, setForm] = useState<DonationFormData>({
    amount: 25,
    customAmount: '',
    donorName: currentUser?.name || '',
    donorEmail: currentUser?.email || '',
    message: '',
    paymentMethod: 'bank_transfer',
  })

  // Fetch editable payment details from the site settings API.
  useEffect(() => {
    let cancelled = false
    fetch('/api/settings')
      .then((res) => (res.ok ? res.json() : []))
      .then((data: Array<{ key: string; value: string }>) => {
        if (cancelled || !Array.isArray(data)) return
        setPay((prev) => {
          const next = { ...prev }
          data.forEach((d) => {
            if (d.key in next && d.value && d.value.trim() !== '') {
              next[d.key as keyof typeof next] = d.value.trim()
            }
          })
          return next
        })
      })
      .catch(() => {
        // silently ignore — defaults remain visible
      })
    return () => {
      cancelled = true
    }
  }, [])

  const selectedAmount = form.customAmount ? parseFloat(form.customAmount) : form.amount
  const mwkRate = parseFloat(pay.donation_mwk_rate) || 1750
  const amountMWK = selectedAmount ? selectedAmount * mwkRate : 0

  const handleAmountSelect = (amount: number) => {
    setForm(prev => ({ ...prev, amount, customAmount: '' }))
  }

  const handleSubmit = async () => {
    if (!selectedAmount || !form.donorName || !form.donorEmail) return

    setSubmitting(true)
    try {
      const res = await fetch('/api/donations', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'create',
          donorName: form.donorName,
          donorEmail: form.donorEmail,
          amount: selectedAmount,
          currency: 'USD',
          amountMWK,
          message: form.message || undefined,
          paymentMethod: form.paymentMethod,
        }),
      })
      if (res.ok) {
        setStep('success')
      }
    } catch (err) {
      console.error('Error submitting donation:', err)
    } finally {
      setSubmitting(false)
    }
  }

  const impactItems = [
    {
      icon: GraduationCap,
      title: 'Scholarships',
      description: 'Fund scholarships for students who cannot afford tuition, giving them access to quality Christian education.',
      color: 'bg-amber-100 text-amber-700',
    },
    {
      icon: BookOpen,
      title: 'Learning Resources',
      description: 'Provide textbooks, digital resources, and course materials for students across Malawi and beyond.',
      color: 'bg-emerald-100 text-emerald-700',
    },
    {
      icon: Users,
      title: 'Community Programs',
      description: 'Support community outreach, mentoring programs, and faith-based initiatives that transform lives.',
      color: 'bg-rose-100 text-rose-700',
    },
    {
      icon: Globe,
      title: 'Global Access',
      description: 'Expand our online platform to reach students in remote areas with internet connectivity challenges.',
      color: 'bg-purple-100 text-purple-700',
    },
  ]

  const testimonials = [
    {
      name: 'Grace Banda',
      role: 'Scholarship Recipient',
      quote: 'Thanks to the generous donors, I was able to complete my Certificate in Leadership. The program transformed my understanding of servant leadership.',
    },
    {
      name: 'Rev. James Mphatso',
      role: 'Community Leader',
      quote: 'The community programs funded by donations have helped us establish mentoring groups in 12 villages. The impact is immeasurable.',
    },
    {
      name: 'Mercy Chirwa',
      role: 'Ministry Graduate',
      quote: 'I never thought I could afford theological education. DreamCraft made it possible, and now I serve my community with knowledge and faith.',
    },
  ]

  return (
    <div className="min-h-screen">
      {/* Hero Section */}
      <div className="relative bg-gradient-to-br from-rose-600 via-rose-500 to-amber-500 py-16 sm:py-24 overflow-hidden">
        <div className="absolute inset-0 bg-[url('/hero-image.png')] bg-cover bg-center opacity-10" />
        <div className="absolute inset-0 bg-gradient-to-br from-rose-900/40 to-amber-900/20" />
        <div className="relative container mx-auto px-4 sm:px-6 lg:px-8 text-center">
          <div className="flex justify-center mb-6">
            <div className="flex h-20 w-20 items-center justify-center rounded-3xl bg-white/20 backdrop-blur-sm shadow-xl">
              <Heart className="h-10 w-10 text-white" />
            </div>
          </div>
          <h1 className="text-3xl sm:text-5xl font-bold text-white mb-4">
            Support DreamCraft Christian Institute
          </h1>
          <p className="text-lg sm:text-xl text-white/90 max-w-2xl mx-auto mb-8">
            Your generosity transforms lives through faith-based education. Every donation helps train the next generation of Christian leaders.
          </p>
          <div className="flex flex-wrap gap-6 justify-center text-white/90">
            <div className="flex items-center gap-2">
              <ShieldCheck className="h-5 w-5" />
              <span className="text-sm">Secure Payments</span>
            </div>
            <div className="flex items-center gap-2">
              <Globe className="h-5 w-5" />
              <span className="text-sm">Global Impact</span>
            </div>
            <div className="flex items-center gap-2">
              <Heart className="h-5 w-5" />
              <span className="text-sm">Tax Deductible</span>
            </div>
          </div>
        </div>
      </div>

      {/* Impact Section */}
      <div className="bg-gradient-to-b from-white to-amber-50/30 py-16">
        <div className="container mx-auto px-4 sm:px-6 lg:px-8">
          <div className="text-center mb-12">
            <Badge className="bg-rose-100 text-rose-800 mb-4">
              <Sparkles className="h-3 w-3 mr-1" />
              Your Impact
            </Badge>
            <h2 className="text-2xl sm:text-3xl font-bold text-foreground mb-3">
              What Your Donation Funds
            </h2>
            <p className="text-muted-foreground max-w-xl mx-auto">
              Every contribution, no matter the size, makes a meaningful difference in the lives of our students and communities.
            </p>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6">
            {impactItems.map((item) => (
              <Card key={item.title} className="border-border/50 text-center card-hover">
                <CardContent className="p-6">
                  <div className={`flex h-14 w-14 items-center justify-center rounded-2xl ${item.color} mx-auto mb-4`}>
                    <item.icon className="h-7 w-7" />
                  </div>
                  <h3 className="font-bold text-foreground mb-2">{item.title}</h3>
                  <p className="text-sm text-muted-foreground">{item.description}</p>
                </CardContent>
              </Card>
            ))}
          </div>
        </div>
      </div>

      {/* Donation Form Section */}
      <div className="py-16 bg-white" id="donate-form">
        <div className="container mx-auto px-4 sm:px-6 lg:px-8">
          <div className="max-w-2xl mx-auto">
            {step === 'form' && (
              <Card className="border-border/50 shadow-lg">
                <div className="h-2 bg-gradient-to-r from-rose-400 to-amber-400 rounded-t-lg" />
                <CardContent className="p-6 sm:p-8">
                  <div className="text-center mb-8">
                    <div className="flex h-14 w-14 items-center justify-center rounded-2xl bg-rose-100 text-rose-600 mx-auto mb-4">
                      <HandHeart className="h-7 w-7" />
                    </div>
                    <h2 className="text-2xl font-bold text-foreground">Make a Donation</h2>
                    <p className="text-sm text-muted-foreground mt-1">Choose an amount and help transform lives</p>
                  </div>

                  {/* Amount Selection */}
                  <div className="mb-6">
                    <label className="text-sm font-semibold text-foreground mb-3 block">Select Amount</label>
                    <div className="grid grid-cols-4 gap-3 mb-3">
                      {PRESET_AMOUNTS.map((amount) => (
                        <button
                          key={amount}
                          className={`py-3 rounded-xl border-2 text-center font-bold transition-all ${
                            form.amount === amount && !form.customAmount
                              ? 'border-rose-500 bg-rose-50 text-rose-700'
                              : 'border-border/50 hover:border-rose-200 text-foreground'
                          }`}
                          onClick={() => handleAmountSelect(amount)}
                        >
                          <span className="text-lg">${amount}</span>
                          <span className="block text-[10px] font-normal text-muted-foreground">
                            MK {(amount * mwkRate).toLocaleString()}
                          </span>
                        </button>
                      ))}
                    </div>
                    <div className="relative">
                      <span className="absolute left-4 top-1/2 -translate-y-1/2 text-muted-foreground font-bold">$</span>
                      <Input
                        type="number"
                        placeholder="Custom amount"
                        value={form.customAmount}
                        onChange={(e) => setForm(prev => ({ ...prev, customAmount: e.target.value, amount: null }))}
                        className="pl-8"
                        min="1"
                      />
                    </div>
                    {selectedAmount && (
                      <p className="text-xs text-muted-foreground mt-2">
                        Equivalent: <span className="font-medium">MK {amountMWK.toLocaleString()}</span> (rate: $1 = MK {mwkRate.toLocaleString()})
                      </p>
                    )}
                  </div>

                  {/* Donor Info */}
                  <div className="space-y-4 mb-6">
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                      <div>
                        <label className="text-sm font-semibold text-foreground mb-1.5 block">Your Name</label>
                        <Input
                          placeholder="Full name"
                          value={form.donorName}
                          onChange={(e) => setForm(prev => ({ ...prev, donorName: e.target.value }))}
                        />
                      </div>
                      <div>
                        <label className="text-sm font-semibold text-foreground mb-1.5 block">Email</label>
                        <Input
                          type="email"
                          placeholder="email@example.com"
                          value={form.donorEmail}
                          onChange={(e) => setForm(prev => ({ ...prev, donorEmail: e.target.value }))}
                        />
                      </div>
                    </div>
                    <div>
                      <label className="text-sm font-semibold text-foreground mb-1.5 block">Message (optional)</label>
                      <Textarea
                        placeholder="Share why you're donating or a word of encouragement..."
                        value={form.message}
                        onChange={(e) => setForm(prev => ({ ...prev, message: e.target.value }))}
                        rows={3}
                      />
                    </div>
                  </div>

                  {/* Payment Method */}
                  <div className="mb-6">
                    <label className="text-sm font-semibold text-foreground mb-3 block">Payment Method</label>
                    <div className="space-y-2">
                      {[
                        { id: 'bank_transfer', label: 'Bank Transfer', icon: Banknote, desc: pay.donation_bank_name },
                        { id: 'airtel_money', label: 'Airtel Money', icon: Smartphone, desc: pay.donation_airtel_number },
                        { id: 'tnm_mpamba', label: 'TNM Mpamba', icon: Smartphone, desc: pay.donation_tnm_number },
                      ].map((method) => (
                        <button
                          key={method.id}
                          className={`w-full flex items-center gap-3 p-4 rounded-xl border-2 transition-all text-left ${
                            form.paymentMethod === method.id
                              ? 'border-rose-500 bg-rose-50'
                              : 'border-border/50 hover:border-rose-200'
                          }`}
                          onClick={() => setForm(prev => ({ ...prev, paymentMethod: method.id }))}
                        >
                          <method.icon className={`h-5 w-5 ${form.paymentMethod === method.id ? 'text-rose-600' : 'text-muted-foreground'}`} />
                          <div className="flex-1">
                            <p className="text-sm font-medium text-foreground">{method.label}</p>
                            <p className="text-xs text-muted-foreground">{method.desc}</p>
                          </div>
                          {form.paymentMethod === method.id && <CheckCircle className="h-5 w-5 text-rose-500" />}
                        </button>
                      ))}
                    </div>
                  </div>

                  {/* Payment Instructions */}
                  {form.paymentMethod && selectedAmount && (
                    <Card className="border-amber-200 bg-amber-50/50 mb-6">
                      <CardContent className="p-4">
                        <h4 className="text-sm font-semibold text-foreground mb-2 flex items-center gap-2">
                          <Gift className="h-4 w-4 text-amber-600" />
                          Payment Instructions
                        </h4>
                        {form.paymentMethod === 'bank_transfer' && (
                          <div className="space-y-1.5 text-sm">
                            <div className="flex justify-between">
                              <span className="text-muted-foreground">Bank:</span>
                              <span className="font-medium">{pay.donation_bank_name}</span>
                            </div>
                            <div className="flex justify-between">
                              <span className="text-muted-foreground">Account:</span>
                              <span className="font-medium">{pay.donation_account_name}</span>
                            </div>
                            <div className="flex justify-between">
                              <span className="text-muted-foreground">Account #:</span>
                              <span className="font-medium font-mono">{pay.donation_account_number}</span>
                            </div>
                            <div className="flex justify-between border-t border-amber-200 pt-1.5 mt-1.5">
                              <span className="text-muted-foreground">Amount:</span>
                              <span className="font-bold text-foreground">MK {amountMWK.toLocaleString()}</span>
                            </div>
                          </div>
                        )}
                        {form.paymentMethod === 'airtel_money' && (
                          <div className="space-y-1.5 text-sm">
                            <div className="flex justify-between">
                              <span className="text-muted-foreground">Number:</span>
                              <span className="font-medium font-mono">{pay.donation_airtel_number}</span>
                            </div>
                            <div className="flex justify-between">
                              <span className="text-muted-foreground">Name:</span>
                              <span className="font-medium">{pay.donation_airtel_name}</span>
                            </div>
                            <div className="flex justify-between border-t border-amber-200 pt-1.5 mt-1.5">
                              <span className="text-muted-foreground">Amount:</span>
                              <span className="font-bold text-foreground">MK {amountMWK.toLocaleString()}</span>
                            </div>
                          </div>
                        )}
                        {form.paymentMethod === 'tnm_mpamba' && (
                          <div className="space-y-1.5 text-sm">
                            <div className="flex justify-between">
                              <span className="text-muted-foreground">Number:</span>
                              <span className="font-medium font-mono">{pay.donation_tnm_number}</span>
                            </div>
                            <div className="flex justify-between">
                              <span className="text-muted-foreground">Name:</span>
                              <span className="font-medium">{pay.donation_tnm_name}</span>
                            </div>
                            <div className="flex justify-between border-t border-amber-200 pt-1.5 mt-1.5">
                              <span className="text-muted-foreground">Amount:</span>
                              <span className="font-bold text-foreground">MK {amountMWK.toLocaleString()}</span>
                            </div>
                          </div>
                        )}
                        <p className="text-xs text-muted-foreground mt-3">
                          After submitting, please send payment using the details above. Your donation will be confirmed once payment is verified.
                        </p>
                      </CardContent>
                    </Card>
                  )}

                  {/* Submit Button */}
                  <Button
                    className="w-full bg-gradient-to-r from-rose-500 to-amber-500 hover:from-rose-600 hover:to-amber-600 text-white h-12 text-base font-bold"
                    disabled={!selectedAmount || !form.donorName || !form.donorEmail || submitting}
                    onClick={handleSubmit}
                  >
                    {submitting ? (
                      <Loader2 className="h-5 w-5 mr-2 animate-spin" />
                    ) : (
                      <Heart className="h-5 w-5 mr-2" />
                    )}
                    {submitting ? 'Processing...' : `Donate $${selectedAmount || '0'} USD`}
                  </Button>

                  <p className="text-xs text-muted-foreground text-center mt-4">
                    <ShieldCheck className="h-3 w-3 inline mr-1" />
                    Your donation is secure and will be verified before confirmation.
                  </p>
                </CardContent>
              </Card>
            )}

            {step === 'success' && (
              <Card className="border-border/50 shadow-lg">
                <CardContent className="p-8 text-center">
                  <div className="flex h-20 w-20 items-center justify-center rounded-full bg-emerald-100 mx-auto mb-6">
                    <CheckCircle className="h-10 w-10 text-emerald-600" />
                  </div>
                  <h2 className="text-2xl font-bold text-foreground mb-3">Thank You for Your Generosity!</h2>
                  <p className="text-muted-foreground mb-6 max-w-md mx-auto">
                    Your donation of <span className="font-bold text-foreground">${selectedAmount} USD (MK {amountMWK.toLocaleString()})</span> has been recorded.
                    Please complete the payment using the instructions provided. Your donation will be confirmed once payment is verified.
                  </p>
                  <div className="flex flex-col sm:flex-row gap-3 justify-center">
                    <Button
                      className="bg-gradient-to-r from-rose-500 to-amber-500 hover:from-rose-600 hover:to-amber-600 text-white"
                      onClick={() => {
                        setStep('form')
                        setForm({
                          amount: 25,
                          customAmount: '',
                          donorName: currentUser?.name || '',
                          donorEmail: currentUser?.email || '',
                          message: '',
                          paymentMethod: 'bank_transfer',
                        })
                      }}
                    >
                      <Heart className="h-4 w-4 mr-2" />
                      Donate Again
                    </Button>
                    <Button variant="outline" onClick={() => window.scrollTo({ top: 0, behavior: 'smooth' })}>
                      Back to Top <ArrowRight className="h-4 w-4 ml-1" />
                    </Button>
                  </div>
                </CardContent>
              </Card>
            )}
          </div>
        </div>
      </div>

      {/* Testimonials Section */}
      <div className="py-16 bg-gradient-to-b from-amber-50/30 to-white">
        <div className="container mx-auto px-4 sm:px-6 lg:px-8">
          <div className="text-center mb-12">
            <Badge className="bg-amber-100 text-amber-800 mb-4">
              <Quote className="h-3 w-3 mr-1" />
              Testimonials
            </Badge>
            <h2 className="text-2xl sm:text-3xl font-bold text-foreground mb-3">
              How Donations Change Lives
            </h2>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-6 max-w-4xl mx-auto">
            {testimonials.map((testimonial) => (
              <Card key={testimonial.name} className="border-border/50 card-hover">
                <CardContent className="p-6">
                  <Quote className="h-8 w-8 text-rose-300 mb-3" />
                  <p className="text-sm text-muted-foreground italic mb-4 leading-relaxed">
                    &ldquo;{testimonial.quote}&rdquo;
                  </p>
                  <div className="flex items-center gap-3">
                    <div className="flex h-10 w-10 items-center justify-center rounded-full bg-rose-100 text-rose-700 text-sm font-bold">
                      {testimonial.name.split(' ').map(n => n[0]).join('')}
                    </div>
                    <div>
                      <p className="text-sm font-semibold text-foreground">{testimonial.name}</p>
                      <p className="text-xs text-muted-foreground">{testimonial.role}</p>
                    </div>
                  </div>
                </CardContent>
              </Card>
            ))}
          </div>
        </div>
      </div>

      {/* CTA Section */}
      <div className="py-16 bg-gradient-to-r from-rose-600 to-amber-500">
        <div className="container mx-auto px-4 sm:px-6 lg:px-8 text-center">
          <h2 className="text-2xl sm:text-3xl font-bold text-white mb-4">
            Every Gift Makes a Difference
          </h2>
          <p className="text-white/90 max-w-xl mx-auto mb-8">
            Whether it&apos;s $10 or $100, your donation directly impacts the lives of students seeking Christian education. Join us in building a brighter future.
          </p>
          <Button
            size="lg"
            className="bg-white text-rose-600 hover:bg-white/90 font-bold"
            onClick={() => {
              const el = document.getElementById('donate-form')
              el?.scrollIntoView({ behavior: 'smooth' })
            }}
          >
            <Heart className="h-5 w-5 mr-2" />
            Donate Now
          </Button>
        </div>
      </div>
    </div>
  )
}
