import nodemailer from 'nodemailer'
import { db } from '@/lib/db'

/**
 * DreamCraft Christian Institute — Automated Email System
 *
 * Every email goes through sendEmail(), which:
 *   1. Resolves SMTP configuration from SiteSetting (cached for 60s)
 *   2. Sends via nodemailer when SMTP is configured (status: 'sent' | 'failed')
 *   3. Otherwise records the email in EmailLog only (status: 'logged')
 *   4. Always writes an EmailLog row and NEVER throws
 *
 * Brand colors: primary #4A1E1E (deep maroon), accent #C19A6B (gold),
 * background #F5F0E6.
 */

// ─── Constants ───────────────────────────────────────────────────────────────

const BRAND_NAME = 'DreamCraft Christian Institute'
const DEFAULT_SITE_URL = 'https://dreamcraft-lms-jdo0.zai-ai.site'
const FOOTER_ADDRESS_LINE = 'DreamCraft Christian Institute — Free Online Christian Education'
const FOOTER_TAGLINE = 'Free Christian Education for All · Equipping Believers Worldwide'
const SETTINGS_CACHE_TTL_MS = 60_000
const SMTP_CONNECTION_TIMEOUT_MS = 15_000
const DAY_MS = 86_400_000

// ─── Types ───────────────────────────────────────────────────────────────────

export interface SmtpConfig {
  host: string
  port: number
  secure: boolean
  user: string
  pass: string
  fromEmail: string
  fromName: string
  siteUrl: string
}

export interface SendEmailResult {
  ok: boolean
  status: 'sent' | 'logged' | 'failed'
}

export interface BrandedEmailInput {
  heading: string
  introLines: string[]
  cta?: { label: string; href: string }
  verse?: { text: string; ref: string }
  footerNote?: string
}

interface RecipientUser {
  id: string
  email: string
  name: string
}

interface CourseRef {
  id: string
  title: string
}

export interface InactivitySweepSummary {
  skipped?: boolean
  reason?: string
  checked: number
  sent: number
  skippedCount: number
}

// ─── HTML escaping helper ────────────────────────────────────────────────────

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;')
}

// ─── Site settings cache (in-module, 60s) ────────────────────────────────────

let settingsCache: { data: Record<string, string>; fetchedAt: number } | null = null

async function loadSiteSettings(): Promise<Record<string, string>> {
  const now = Date.now()
  if (settingsCache && now - settingsCache.fetchedAt < SETTINGS_CACHE_TTL_MS) {
    return settingsCache.data
  }
  try {
    const rows = await db.siteSetting.findMany({ select: { key: true, value: true } })
    const data: Record<string, string> = {}
    for (const row of rows) data[row.key] = row.value
    settingsCache = { data, fetchedAt: now }
    return data
  } catch (error) {
    console.error('[EMAIL] Failed to load site settings:', error)
    // Serve stale cache when available so sending keeps working
    return settingsCache?.data ?? {}
  }
}

/** Clear the in-module settings cache (call after saving SMTP settings). */
export function invalidateEmailSettingsCache(): void {
  settingsCache = null
}

function resolveSiteUrlFrom(settings: Record<string, string>): string {
  return (settings.site_url?.trim() || DEFAULT_SITE_URL).replace(/\/+$/, '')
}

/** Resolve the public site URL from cached settings (default included). */
export async function resolveSiteUrl(): Promise<string> {
  const settings = await loadSiteSettings()
  return resolveSiteUrlFrom(settings)
}

/**
 * Resolve SMTP configuration from SiteSetting keys:
 * smtp_host, smtp_port, smtp_user, smtp_pass, smtp_secure, smtp_from_email,
 * smtp_from_name, site_url, email_enabled.
 * Returns null when host/user/pass are missing or email_enabled === "false".
 */
export async function getSmtpConfig(): Promise<SmtpConfig | null> {
  const settings = await loadSiteSettings()

  if ((settings.email_enabled ?? 'true').trim().toLowerCase() === 'false') {
    return null
  }

  const host = settings.smtp_host?.trim()
  const user = settings.smtp_user?.trim()
  const pass = settings.smtp_pass?.trim()
  if (!host || !user || !pass) return null

  const port = parseInt(settings.smtp_port?.trim() || '465', 10) || 465
  const secureRaw = (settings.smtp_secure ?? '').trim().toLowerCase()
  const secure = secureRaw === '' ? port === 465 : secureRaw === 'true'

  const fromEmail = settings.smtp_from_email?.trim() || user
  const fromName = settings.smtp_from_name?.trim() || BRAND_NAME
  const siteUrl = resolveSiteUrlFrom(settings)

  return { host, port, secure, user, pass, fromEmail, fromName, siteUrl }
}

// ─── Core sender ─────────────────────────────────────────────────────────────

export async function sendEmail({
  to,
  subject,
  text,
  html,
  body, // legacy alias for `text`
  type = 'general',
  userId,
}: {
  to: string
  subject: string
  text?: string
  html?: string
  body?: string
  type?: string
  userId?: string
}): Promise<SendEmailResult> {
  const plainText = text ?? body ?? ''
  let status: SendEmailResult['status'] = 'logged'
  let errorMessage: string | null = null

  // 1. Attempt SMTP delivery when a configuration is available.
  try {
    const config = await getSmtpConfig()

    if (config) {
      // Create a fresh transport per send — cheap and avoids stale pools.
      try {
        const transporter = nodemailer.createTransport({
          host: config.host,
          port: config.port,
          secure: config.secure,
          auth: { user: config.user, pass: config.pass },
          connectionTimeout: SMTP_CONNECTION_TIMEOUT_MS,
        })
        await transporter.sendMail({
          from: `"${config.fromName}" <${config.fromEmail}>`,
          to,
          subject,
          text: plainText || undefined,
          html: html || undefined,
        })
        status = 'sent'
      } catch (smtpError) {
        status = 'failed'
        errorMessage = smtpError instanceof Error ? smtpError.message : String(smtpError)
        console.error(`[EMAIL] SMTP send failed (${type} → ${to}):`, errorMessage)
      }
    }
  } catch (configError) {
    // Config lookup failed — fall through and record as 'logged'
    console.error('[EMAIL] Failed to resolve SMTP configuration:', configError)
  }

  // 2. Always record the email in the log (never throw).
  try {
    await db.emailLog.create({
      data: {
        to,
        subject,
        body: plainText,
        html: html || null,
        type,
        userId: userId || null,
        status,
        error: errorMessage,
      },
    })

    console.log(`[EMAIL] ${status.toUpperCase()} | Type: ${type} | To: ${to} | Subject: ${subject}`)
    return { ok: status !== 'failed', status }
  } catch (logError) {
    console.error('[EMAIL] Failed to log email:', logError)
    return { ok: status === 'sent', status: status === 'sent' ? 'sent' : 'failed' }
  }
}

// ─── Branded HTML builder (table-based, email-client safe) ───────────────────

export function renderBrandedEmail({ heading, introLines, cta, verse, footerNote }: BrandedEmailInput): string {
  const esc = escapeHtml

  // Body rows: lines starting with "- " render as gold bullets, others as paragraphs
  const bodyRows = introLines
    .map((line) => {
      const trimmed = line.trim()
      if (trimmed.length === 0) return ''
      if (trimmed.startsWith('- ')) {
        const bullet = esc(trimmed.slice(2))
        return `<tr><td style="padding:0 40px;"><table role="presentation" cellpadding="0" cellspacing="0" border="0" width="100%"><tr><td width="22" valign="top" style="color:#C19A6B;font-size:15px;line-height:24px;padding:0;">&#8226;</td><td style="color:#3d2b2b;font-size:15px;line-height:24px;padding:0 0 10px 0;font-family:Georgia,'Times New Roman',serif;">${bullet}</td></tr></table></td></tr><tr><td style="height:2px;font-size:2px;line-height:2px;">&nbsp;</td></tr>`
      }
      return `<tr><td style="padding:0 40px 16px 40px;color:#3d2b2b;font-size:15px;line-height:25px;font-family:Georgia,'Times New Roman',serif;">${esc(trimmed)}</td></tr>`
    })
    .join('')

  const ctaRow =
    cta && cta.href && cta.label
      ? `<tr><td style="padding:10px 40px 24px 40px;" align="left"><table role="presentation" cellpadding="0" cellspacing="0" border="0"><tr><td align="center" bgcolor="#4A1E1E" style="border-radius:30px;border:2px solid #C19A6B;"><a href="${esc(cta.href)}" target="_blank" style="display:inline-block;padding:13px 34px;font-family:Georgia,'Times New Roman',serif;font-size:15px;font-weight:bold;color:#ffffff;text-decoration:none;letter-spacing:0.5px;">${esc(cta.label)}</a></td></tr></table></td></tr>`
      : ''

  const verseRow = verse
    ? `<tr><td style="padding:6px 40px 26px 40px;"><table role="presentation" cellpadding="0" cellspacing="0" border="0" width="100%"><tr><td style="border-left:4px solid #C19A6B;padding:10px 0 10px 18px;"><p style="margin:0;font-family:Georgia,'Times New Roman',serif;font-style:italic;font-size:15px;line-height:24px;color:#5a4636;">&ldquo;${esc(verse.text)}&rdquo;</p><p style="margin:6px 0 0 0;font-family:Georgia,'Times New Roman',serif;font-size:13px;color:#C19A6B;font-weight:bold;">&mdash; ${esc(verse.ref)}</p></td></tr></table></td></tr>`
    : ''

  const footerNoteRow = footerNote
    ? `<tr><td style="padding:0 40px 18px 40px;"><p style="margin:0;font-family:Georgia,'Times New Roman',serif;font-size:12px;line-height:19px;color:#8a7566;">${esc(footerNote)}</p></td></tr>`
    : ''

  return `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8" />
<meta name="viewport" content="width=device-width, initial-scale=1.0" />
<title>${esc(heading)}</title>
</head>
<body style="margin:0;padding:0;background-color:#F5F0E6;">
<table role="presentation" cellpadding="0" cellspacing="0" border="0" width="100%" bgcolor="#F5F0E6" style="background-color:#F5F0E6;">
<tr><td align="center" style="padding:32px 12px;">
  <table role="presentation" cellpadding="0" cellspacing="0" border="0" width="600" style="width:600px;max-width:100%;background-color:#ffffff;border-radius:12px;overflow:hidden;box-shadow:0 2px 10px rgba(74,30,30,0.12);">
    <!-- Header band -->
    <tr><td bgcolor="#4A1E1E" style="background-color:#4A1E1E;padding:30px 40px;" align="center">
      <p style="margin:0;font-family:Georgia,'Times New Roman',serif;font-size:20px;font-weight:bold;color:#ffffff;letter-spacing:0.5px;">DreamCraft Christian Institute</p>
      <p style="margin:6px 0 0 0;font-family:Georgia,'Times New Roman',serif;font-size:12px;color:#C19A6B;letter-spacing:2px;text-transform:uppercase;">Growing in Faith &amp; Knowledge</p>
    </td></tr>
    <!-- Gold divider -->
    <tr><td bgcolor="#C19A6B" style="background-color:#C19A6B;height:4px;line-height:4px;font-size:4px;">&nbsp;</td></tr>
    <!-- Heading -->
    <tr><td style="padding:34px 40px 18px 40px;">
      <h1 style="margin:0;font-family:Georgia,'Times New Roman',serif;font-size:24px;line-height:32px;color:#4A1E1E;font-weight:bold;">${esc(heading)}</h1>
    </td></tr>
    <!-- Body -->
    ${bodyRows}
    <!-- CTA -->
    ${ctaRow}
    <!-- Scripture verse -->
    ${verseRow}
    <!-- Footer -->
    <tr><td style="padding:26px 40px 0 40px;"><div style="border-top:1px solid #e8dfd2;">&nbsp;</div></td></tr>
    ${footerNoteRow}
    <tr><td style="padding:0 40px 30px 40px;" align="center">
      <p style="margin:0;font-family:Georgia,'Times New Roman',serif;font-size:12px;line-height:19px;color:#8a7566;">${esc(FOOTER_ADDRESS_LINE)}</p>
      <p style="margin:4px 0 0 0;font-family:Georgia,'Times New Roman',serif;font-size:12px;line-height:19px;color:#C19A6B;">${esc(FOOTER_TAGLINE)}</p>
    </td></tr>
  </table>
</td></tr>
</table>
</body>
</html>`
}

/** Plain-text rendition of the branded email (stored in EmailLog.body). */
function renderPlainText({ heading, introLines, cta, verse, footerNote }: BrandedEmailInput): string {
  const lines: string[] = [heading, '']
  for (const line of introLines) lines.push(line)
  if (cta?.href) {
    lines.push('')
    lines.push(`${cta.label}: ${cta.href}`)
  }
  if (verse) {
    lines.push('')
    lines.push(`"${verse.text}" — ${verse.ref}`)
  }
  if (footerNote) {
    lines.push('')
    lines.push(footerNote)
  }
  lines.push('')
  lines.push(FOOTER_ADDRESS_LINE)
  lines.push(FOOTER_TAGLINE)
  return lines.join('\n')
}

// ─── Branded send helper ─────────────────────────────────────────────────────

interface BrandedSendOptions extends BrandedEmailInput {
  to: string
  subject: string
  type: string
  userId?: string
}

async function sendBrandedEmail({
  to,
  subject,
  type,
  userId,
  ...branded
}: BrandedSendOptions): Promise<SendEmailResult> {
  const html = renderBrandedEmail(branded)
  const text = renderPlainText(branded)
  return sendEmail({ to, subject, text, html, type, userId })
}

// ─── Automated emails ────────────────────────────────────────────────────────

/**
 * Welcome email for brand-new signups (fired from the register action).
 */
export async function sendSignupWelcomeEmail(user: { id: string; email: string; name: string; studentId?: string | null }): Promise<SendEmailResult> {
  const base = await resolveSiteUrl()
  return sendBrandedEmail({
    to: user.email,
    subject: 'Welcome to DreamCraft Christian Institute — Your Journey Begins',
    type: 'welcome',
    userId: user.id,
    heading: `Welcome, ${user.name || 'Student'}!`,
    introLines: [
      `We are delighted you have joined DreamCraft Christian Institute — a community of learners growing in faith and knowledge, one lesson at a time.`,
      `Your official Student ID is ${user.studentId || 'on its way'} — it identifies you on your certificates and transcripts, so please keep it safe.`,
      `You have taken the first step of your learning journey. Now let's make the most of it! Here are three quick ways to get started:`,
      `- Browse the course catalog and enroll in courses that spark your calling.`,
      `- Visit your My Learning dashboard to track lessons, quizzes, and progress.`,
      `- Meet instructors and fellow students in the Community.`,
      `Every great story starts with a single step — and yours starts today. May God bless everything you learn and build here!`,
    ],
    cta: { label: 'Begin Your Journey', href: `${base}/` },
    verse: {
      text: 'For I know the plans I have for you, declares the Lord, plans to prosper you and not to harm you, plans to give you hope and a future.',
      ref: 'Jeremiah 29:11',
    },
    footerNote: 'You are receiving this email because you just created an account at DreamCraft Christian Institute.',
  })
}

/**
 * Welcome email sent right after a student is enrolled in a course.
 */
export async function sendEnrollmentWelcomeEmail(
  student: { id: string; email: string; name: string },
  course: { id: string; title: string }
): Promise<SendEmailResult> {
  const base = await resolveSiteUrl()
  return sendBrandedEmail({
    to: student.email,
    subject: `Welcome to ${course.title} — Let's Begin!`,
    type: 'enroll_welcome',
    userId: student.id,
    heading: `You're enrolled in ${course.title}!`,
    introLines: [
      `Hello ${student.name || 'Student'},`,
      `Your place in ${course.title} is confirmed. Here is what you can do right now:`,
      `- Work through the lessons at your own pace — every step is saved.`,
      `- Test your knowledge with module quizzes as you go.`,
      `- Complete assignments to deepen what you are learning.`,
      `We are praying this course equips you for the good work God has prepared for you. Happy learning!`,
    ],
    cta: { label: 'Start Learning', href: `${base}/dashboard` },
    verse: {
      text: 'The heart of the discerning acquires knowledge, for the ears of the wise seek it out.',
      ref: 'Proverbs 18:15',
    },
    footerNote: `You are receiving this email because you were enrolled in "${course.title}" at DreamCraft Christian Institute.`,
  })
}

/**
 * Gentle "we miss you" encouragement for inactive students (no guilt).
 */
export async function sendInactivityNudgeEmail(
  student: { id: string; email: string; name: string },
  course: { id: string; title: string },
  daysInactive: number
): Promise<SendEmailResult> {
  const base = await resolveSiteUrl()
  return sendBrandedEmail({
    to: student.email,
    subject: `We miss you, ${student.name || 'Student'}! Continue your journey in ${course.title}`,
    type: 'inactivity_nudge',
    userId: student.id,
    heading: `We miss you, ${student.name || 'Student'}!`,
    introLines: [
      `It has been ${daysInactive} days since you last worked on ${course.title} — and we wanted to check in.`,
      `No guilt here. Life gets busy, and God's timing is never wasted. Simply know that your progress is saved and waiting for you.`,
      `Whenever you are ready, you can pick up right where you left off. Even one small step forward counts.`,
      `We would love to see you back in the course soon!`,
    ],
    cta: { label: 'Continue Learning', href: `${base}/dashboard` },
    verse: {
      text: 'Let us not become weary in doing good, for at the proper time we will reap a harvest if we do not give up.',
      ref: 'Galatians 6:9',
    },
    footerNote: `You are receiving this gentle reminder because you are enrolled in "${course.title}" at DreamCraft Christian Institute.`,
  })
}

/**
 * Friendly test email used by the admin Email Center.
 */
export async function sendTestEmail(toEmail: string): Promise<SendEmailResult> {
  const config = await getSmtpConfig()
  const viaSmtp = config ? ' SMTP is configured correctly, and outgoing email is working.' : ''
  return sendBrandedEmail({
    to: toEmail,
    subject: 'Test Email — DreamCraft Christian Institute',
    type: 'test',
    heading: 'Email System Test',
    introLines: [
      `This is a test email sent from the DreamCraft Christian Institute Email Center.`,
      `If you are reading this, the automated email system is working.${viaSmtp}`,
      `Automated emails you can expect: signup welcomes, enrollment welcomes, course updates, and gentle inactivity encouragements.`,
    ],
    footerNote: 'This test email was triggered by an administrator and requires no action.',
  })
}

/**
 * Inactivity sweep — finds active, incomplete enrollments that have been quiet
 * for 3+ days and sends a gentle encouragement email (max twice a week per
 * enrollment: a new nudge requires 3.5 days since the previous one).
 * Safe to run on a schedule; never throws.
 */
export async function runInactivitySweep(): Promise<InactivitySweepSummary> {
  const summary: InactivitySweepSummary = { checked: 0, sent: 0, skippedCount: 0 }

  try {
    const config = await getSmtpConfig()
    if (!config) {
      console.log('[SWEEP] Skipped — SMTP is not configured or email sending is disabled')
      return { ...summary, skipped: true, reason: 'SMTP is not configured or email sending is disabled (emails would only be logged)' }
    }

    const now = Date.now()
    const NUDGE_AFTER_DAYS = 3
    const NUDGE_REPEAT_AFTER_MS = 3.5 * DAY_MS

    const enrollments = await db.enrollment.findMany({
      where: { status: 'active', completedAt: null },
      select: {
        id: true,
        lastAccessedAt: true,
        lastNudgeSentAt: true,
        user: { select: { id: true, email: true, name: true, lastActiveAt: true } },
        course: { select: { id: true, title: true } },
        lessonProgress: {
          orderBy: { completedAt: 'desc' },
          take: 1,
          select: { completedAt: true },
        },
        quizAttempts: {
          orderBy: { startedAt: 'desc' },
          take: 1,
          select: { startedAt: true, completedAt: true },
        },
      },
    })

    summary.checked = enrollments.length

    for (const enrollment of enrollments) {
      try {
        if (!enrollment.user?.email) {
          summary.skippedCount += 1
          continue
        }

        // Latest course activity: enrollment access, lesson progress, quiz
        // attempts, or the user's platform-wide heartbeat, whichever is newest.
        const latestLessonAt = enrollment.lessonProgress[0]?.completedAt ?? null
        const latestQuiz = enrollment.quizAttempts[0] ?? null
        const latestQuizAt = latestQuiz ? (latestQuiz.completedAt ?? latestQuiz.startedAt) : null
        const candidates = [
          enrollment.lastAccessedAt?.getTime() ?? 0,
          latestLessonAt ? latestLessonAt.getTime() : 0,
          latestQuizAt ? latestQuizAt.getTime() : 0,
          enrollment.user.lastActiveAt?.getTime() ?? 0,
        ]
        const lastActivity = Math.max(...candidates, 0)
        if (lastActivity <= 0) {
          summary.skippedCount += 1
          continue
        }

        const daysInactive = Math.floor((now - lastActivity) / DAY_MS)
        if (daysInactive < NUDGE_AFTER_DAYS) {
          summary.skippedCount += 1
          continue
        }

        const lastNudge = enrollment.lastNudgeSentAt ? enrollment.lastNudgeSentAt.getTime() : null
        if (lastNudge !== null && now - lastNudge < NUDGE_REPEAT_AFTER_MS) {
          summary.skippedCount += 1
          continue
        }

        const result = await sendInactivityNudgeEmail(
          { id: enrollment.user.id, email: enrollment.user.email, name: enrollment.user.name || 'Student' },
          { id: enrollment.course.id, title: enrollment.course.title },
          daysInactive
        )

        if (result.ok) {
          summary.sent += 1
          await db.enrollment.update({
            where: { id: enrollment.id },
            data: { lastNudgeSentAt: new Date() },
          })
        } else {
          summary.skippedCount += 1
        }
      } catch (rowError) {
        // One bad enrollment must never break the whole sweep
        console.error('[SWEEP] Failed to process enrollment:', rowError)
        summary.skippedCount += 1
      }
    }

    console.log(`[SWEEP] Done — checked: ${summary.checked}, sent: ${summary.sent}, skipped: ${summary.skippedCount}`)
    return summary
  } catch (error) {
    console.error('[SWEEP] Inactivity sweep failed:', error)
    return { ...summary, skipped: true, reason: error instanceof Error ? error.message : 'Sweep failed' }
  }
}

// ─── Legacy API (signatures preserved, now fully branded) ────────────────────

/**
 * Send a welcome email to a user (legacy entry point, still used by the
 * /api/email admin actions). Upgraded to the branded template.
 */
export async function sendWelcomeEmail(email: string, name: string, userId?: string) {
  const base = await resolveSiteUrl()
  const safeName = name || 'Student'
  return sendBrandedEmail({
    to: email,
    subject: 'Welcome to DreamCraft Christian Institute!',
    type: 'welcome',
    userId,
    heading: `Welcome, ${safeName}!`,
    introLines: [
      `We are thrilled to have you join DreamCraft Christian Institute — a community of learners dedicated to growing in faith and knowledge.`,
      `Your account has been created, and a whole catalog of free courses is waiting for you.`,
      `Here is how to make a strong start:`,
      `- Browse the course catalog and enroll in courses that interest you.`,
      `- Check your My Learning dashboard to follow your progress.`,
      `- Explore the library resources and connect with instructors and fellow students.`,
      `We believe education is a powerful tool for transformation, and we are committed to supporting you every step of the way. May God bless your journey of learning and growth!`,
    ],
    cta: { label: 'Begin Your Journey', href: `${base}/` },
    verse: {
      text: 'For I know the plans I have for you, declares the Lord, plans to prosper you and not to harm you, plans to give you hope and a future.',
      ref: 'Jeremiah 29:11',
    },
    footerNote: 'You are receiving this email because an account was just created for you at DreamCraft Christian Institute.',
  })
}

/**
 * Send a password reset email (plain security text, HTML-wrapped, no CTA).
 */
export async function sendPasswordResetEmail(email: string, token: string, resetUrl: string, userId?: string) {
  const resetLink = `${resetUrl}?token=${encodeURIComponent(token)}`
  const text = `Hello,

We received a request to reset your password for your DreamCraft Christian Institute account.

To reset your password, please use the following token:

Reset Token: ${token}

Or click the link below:
${resetLink}

This token will expire in 30 minutes for security purposes.

If you did not request this password reset, please ignore this email. Your account is safe and no changes have been made.

God bless,
The DreamCraft Christian Institute Team`

  const html = renderBrandedEmail({
    heading: 'Password Reset Request',
    introLines: [
      'We received a request to reset the password for your DreamCraft Christian Institute account.',
      `Your reset token is: ${token}`,
      'Or open this link in your browser:',
      `- ${resetLink}`,
      'This token will expire in 30 minutes for security purposes.',
      'If you did not request this password reset, please ignore this email — your account is safe and no changes have been made.',
    ],
    footerNote: 'For your security, never share this token with anyone.',
  })

  return sendEmail({ to: email, subject: 'Password Reset Request - DreamCraft Christian Institute', text, html, type: 'password_reset', userId })
}

/**
 * Send a course completion email (legacy entry point, upgraded to branded).
 * Fired AUTOMATICALLY from all three certificate-issuing paths (lesson
 * progress completion, final quiz pass, manual claim) so the student gets a
 * congratulatory message pointing them to download their certificate,
 * diploma, or degree from their student dashboard.
 */
export async function sendCourseCompletionEmail(
  email: string,
  name: string,
  courseTitle: string,
  grade: string,
  certificateNumber: string,
  userId?: string,
  certType?: string // "certificate" | "diploma" | "degree" | "life_coaching"
) {
  const base = await resolveSiteUrl()
  const safeName = name || 'Student'
  const certLabel =
    certType === 'degree'
      ? 'Degree'
      : certType === 'diploma'
        ? 'Diploma'
        : certType === 'life_coaching'
          ? 'Life Coaching Certificate'
          : 'Certificate of Completion'
  return sendBrandedEmail({
    to: email,
    subject: `Congratulations! You completed ${courseTitle} - DreamCraft Christian Institute`,
    type: 'course_complete',
    userId,
    heading: `Congratulations, ${safeName}!`,
    introLines: [
      `You completed ${courseTitle} with a grade of ${grade}. Your dedication and hard work have paid off, and we are proud of your accomplishment.`,
      `- Course: ${courseTitle}`,
      `- Grade: ${grade}`,
      `- Certificate Number: ${certificateNumber}`,
      `Your ${certLabel} is ready! Log in to your student dashboard to view and download it at any time — it is waiting for you under My Learning → Certificates.`,
      `We encourage you to share your achievement with your community, leave feedback to help future students, and continue your learning journey with our other courses.`,
      `May God continue to bless your journey of learning and growth!`,
    ],
    cta: { label: `Download Your ${certLabel}`, href: `${base}/certificates` },
    verse: {
      text: 'Commit to the Lord whatever you do, and he will establish your plans.',
      ref: 'Proverbs 16:3',
    },
    footerNote: `Certificate ${certificateNumber} was issued for "${courseTitle}" at DreamCraft Christian Institute.`,
  })
}
