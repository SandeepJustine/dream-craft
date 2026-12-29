import { db } from '@/lib/db'

/**
 * Send an email by logging it to the EmailLog table.
 * In production, this would use an SMTP service (SendGrid, Mailgun, etc.).
 * For this demo, emails are stored in the database and visible in the admin dashboard.
 */
export async function sendEmail({ to, subject, body, type, userId }: {
  to: string
  subject: string
  body: string
  type: string
  userId?: string
}) {
  try {
    // Log the email in the database
    await db.emailLog.create({
      data: { to, subject, body, type, userId: userId || null, status: 'sent' }
    })

    // In production, this would use an SMTP service or SendGrid/Mailgun
    // For this demo, we log it and it appears in the admin dashboard
    console.log(`[EMAIL] Type: ${type} | To: ${to} | Subject: ${subject}`)
    return true
  } catch (error) {
    console.error('[EMAIL] Failed to send email:', error)

    // Try to log as failed
    try {
      await db.emailLog.create({
        data: { to, subject, body, type, userId: userId || null, status: 'failed' }
      })
    } catch {
      // If even logging fails, just console log
      console.error('[EMAIL] Failed to log email failure')
    }

    return false
  }
}

/**
 * Send a welcome email to a newly registered user
 */
export async function sendWelcomeEmail(email: string, name: string, userId?: string) {
  return sendEmail({
    to: email,
    subject: 'Welcome to DreamCraft Christian Institute!',
    body: `Dear ${name},

Welcome to DreamCraft Christian Institute! We are thrilled to have you join our community of learners dedicated to growing in faith and knowledge.

Your account has been successfully created. Here's what you can do next:

1. Browse our course catalog and enroll in courses that interest you
2. Complete your profile to help us personalize your experience
3. Explore our library of resources and study materials
4. Connect with instructors and fellow students

We believe that education is a powerful tool for transformation, and we're committed to supporting you every step of the way.

May God bless your journey of learning and growth!

With gratitude,
The DreamCraft Christian Institute Team`,
    type: 'welcome',
    userId,
  })
}

/**
 * Send a password reset email
 */
export async function sendPasswordResetEmail(email: string, token: string, resetUrl: string, userId?: string) {
  return sendEmail({
    to: email,
    subject: 'Password Reset Request - DreamCraft Christian Institute',
    body: `Hello,

We received a request to reset your password for your DreamCraft Christian Institute account.

To reset your password, please use the following token:

Reset Token: ${token}

Or click the link below:
${resetUrl}?token=${token}

This token will expire in 30 minutes for security purposes.

If you did not request this password reset, please ignore this email. Your account is safe and no changes have been made.

God bless,
The DreamCraft Christian Institute Team`,
    type: 'password_reset',
    userId,
  })
}

/**
 * Send a course completion email
 */
export async function sendCourseCompletionEmail(
  email: string,
  name: string,
  courseTitle: string,
  grade: string,
  certificateNumber: string,
  userId?: string
) {
  return sendEmail({
    to: email,
    subject: `Congratulations! You completed ${courseTitle} - DreamCraft Christian Institute`,
    body: `Dear ${name},

Congratulations on completing ${courseTitle} with a grade of ${grade}! 🎉

Your dedication and hard work have paid off, and we are proud of your accomplishment.

Certificate Details:
- Course: ${courseTitle}
- Grade: ${grade}
- Certificate Number: ${certificateNumber}

Your certificate of completion is now available in your dashboard. You can view and download it at any time.

We encourage you to:
1. Share your achievement with your community
2. Leave feedback about the course to help future students
3. Continue your learning journey with our other courses

"Commit to the Lord whatever you do, and he will establish your plans." - Proverbs 16:3

May God continue to bless your journey of learning and growth!

With celebration,
The DreamCraft Christian Institute Team`,
    type: 'course_complete',
    userId,
  })
}
