import { NextRequest, NextResponse } from 'next/server'
import { db } from '@/lib/db'
import {
  sendEmail,
  sendWelcomeEmail,
  sendPasswordResetEmail,
  sendCourseCompletionEmail,
  sendTestEmail,
  runInactivitySweep,
} from '@/lib/email'

export async function GET(request: NextRequest) {
  try {
    const searchParams = request.nextUrl.searchParams
    const action = searchParams.get('action')

    if (action === 'logs') {
      const type = searchParams.get('type') || undefined
      const status = searchParams.get('status') || undefined
      const limit = parseInt(searchParams.get('limit') || '50')
      const offset = parseInt(searchParams.get('offset') || '0')

      const where: Record<string, string> = {}
      if (type) where.type = type
      if (status) where.status = status

      const [emails, total] = await Promise.all([
        db.emailLog.findMany({
          where,
          orderBy: { createdAt: 'desc' },
          take: limit,
          skip: offset,
          include: {
            user: {
              select: { id: true, name: true, email: true },
            },
          },
        }),
        db.emailLog.count({ where }),
      ])

      // Get stats
      const [sentCount, failedCount, welcomeCount, resetCount, completeCount, enrollWelcomeCount, nudgeCount] = await Promise.all([
        db.emailLog.count({ where: { status: 'sent' } }),
        db.emailLog.count({ where: { status: 'failed' } }),
        db.emailLog.count({ where: { type: 'welcome' } }),
        db.emailLog.count({ where: { type: 'password_reset' } }),
        db.emailLog.count({ where: { type: 'course_complete' } }),
        db.emailLog.count({ where: { type: 'enroll_welcome' } }),
        db.emailLog.count({ where: { type: 'inactivity_nudge' } }),
      ])

      return NextResponse.json({
        emails,
        total,
        stats: {
          total,
          sent: sentCount,
          failed: failedCount,
          welcome: welcomeCount,
          passwordReset: resetCount,
          courseComplete: completeCount,
          enrollWelcome: enrollWelcomeCount,
          inactivityNudge: nudgeCount,
        },
      })
    }

    return NextResponse.json({ error: 'Invalid action. Use ?action=logs' }, { status: 400 })
  } catch (error) {
    console.error('Error fetching email logs:', error)
    return NextResponse.json({ error: 'Failed to fetch email logs' }, { status: 500 })
  }
}

export async function POST(request: NextRequest) {
  try {
    const body = await request.json()
    const { action } = body

    // ── Admin actions: send test email / run inactivity sweep ──
    if (action === 'test' || action === 'sweep') {
      const { userId } = body
      if (!userId) {
        return NextResponse.json({ error: 'userId is required' }, { status: 400 })
      }

      // Verify requester is an admin (same role-check pattern as community channels)
      const requester = await db.user.findUnique({ where: { id: userId } })
      if (!requester) {
        return NextResponse.json({ error: 'User not found' }, { status: 404 })
      }
      if (requester.role !== 'admin') {
        return NextResponse.json({ error: 'Only admins can perform email actions' }, { status: 403 })
      }

      if (action === 'test') {
        const result = await sendTestEmail(requester.email)
        return NextResponse.json({
          ok: result.ok,
          status: result.status,
          to: requester.email,
          message: result.status === 'sent'
            ? 'Test email sent via SMTP'
            : result.status === 'logged'
              ? 'SMTP not configured — test email was logged only'
              : 'Test email failed to send',
        })
      }

      // action === 'sweep'
      const summary = await runInactivitySweep()
      return NextResponse.json({ ok: true, summary })
    }

    if (action === 'send-welcome') {
      const { email, name, userId } = body
      if (!email || !name) {
        return NextResponse.json({ error: 'Email and name are required' }, { status: 400 })
      }
      const result = await sendWelcomeEmail(email, name, userId)
      return NextResponse.json({ success: result, message: 'Welcome email sent' })
    }

    if (action === 'send-password-reset') {
      const { email, token, resetUrl, userId } = body
      if (!email || !token) {
        return NextResponse.json({ error: 'Email and token are required' }, { status: 400 })
      }
      const result = await sendPasswordResetEmail(email, token, resetUrl || '/reset-password', userId)
      return NextResponse.json({ success: result, message: 'Password reset email sent' })
    }

    if (action === 'send-course-complete') {
      const { email, name, courseTitle, grade, certificateNumber, userId } = body
      if (!email || !name || !courseTitle || !grade || !certificateNumber) {
        return NextResponse.json({ error: 'Email, name, courseTitle, grade, and certificateNumber are required' }, { status: 400 })
      }
      const result = await sendCourseCompletionEmail(email, name, courseTitle, grade, certificateNumber, userId)
      return NextResponse.json({ success: result, message: 'Course completion email sent' })
    }

    if (action === 'send-custom') {
      const { to, subject, body: emailBody, type, userId } = body
      if (!to || !subject || !emailBody || !type) {
        return NextResponse.json({ error: 'To, subject, body, and type are required' }, { status: 400 })
      }
      const result = await sendEmail({ to, subject, text: emailBody, type, userId })
      return NextResponse.json({ success: result, message: 'Custom email sent' })
    }

    return NextResponse.json({ error: 'Invalid action' }, { status: 400 })
  } catch (error) {
    console.error('Error sending email:', error)
    return NextResponse.json({ error: 'Failed to send email' }, { status: 500 })
  }
}
