import { NextRequest, NextResponse } from 'next/server'
import { db } from '@/lib/db'

// ─── GET Handlers ────────────────────────────────────────────────────────────

export async function GET(request: NextRequest) {
  try {
    const searchParams = request.nextUrl.searchParams
    const action = searchParams.get('action')

    // List all subscribers (with optional isActive filter)
    if (action === 'subscribers') {
      const isActiveParam = searchParams.get('isActive')
      const where: Record<string, unknown> = {}

      if (isActiveParam !== null) {
        where.isActive = isActiveParam === 'true'
      }

      const subscribers = await db.newsletterSubscriber.findMany({
        where,
        include: {
          user: {
            select: { id: true, name: true, email: true, role: true },
          },
        },
        orderBy: { createdAt: 'desc' },
      })

      return NextResponse.json({ subscribers })
    }

    // List all newsletter messages (with sender info)
    if (action === 'messages') {
      const status = searchParams.get('status')
      const where: Record<string, unknown> = {}

      if (status) {
        where.status = status
      }

      const messages = await db.newsletterMessage.findMany({
        where,
        include: {
          sender: {
            select: { id: true, name: true, email: true, role: true },
          },
        },
        orderBy: { createdAt: 'desc' },
      })

      return NextResponse.json({ messages })
    }

    // Get newsletter stats
    if (action === 'stats') {
      const [
        totalSubscribers,
        activeSubscribers,
        inactiveSubscribers,
        totalMessagesSent,
        totalDrafts,
        websiteSourceCount,
        manualSourceCount,
        importSourceCount,
        lastMessage,
      ] = await Promise.all([
        db.newsletterSubscriber.count(),
        db.newsletterSubscriber.count({ where: { isActive: true } }),
        db.newsletterSubscriber.count({ where: { isActive: false } }),
        db.newsletterMessage.count({ where: { status: 'sent' } }),
        db.newsletterMessage.count({ where: { status: 'draft' } }),
        db.newsletterSubscriber.count({ where: { source: 'website' } }),
        db.newsletterSubscriber.count({ where: { source: 'manual' } }),
        db.newsletterSubscriber.count({ where: { source: 'import' } }),
        db.newsletterMessage.findFirst({
          where: { status: 'sent' },
          orderBy: { sentAt: 'desc' },
          select: {
            id: true,
            subject: true,
            sentAt: true,
            recipientCount: true,
            sender: { select: { id: true, name: true, email: true } },
          },
        }),
      ])

      // Total recipients reached across all sent messages
      const totalRecipientsResult = await db.newsletterMessage.aggregate({
        _sum: { recipientCount: true },
        where: { status: 'sent' },
      })

      return NextResponse.json({
        stats: {
          totalSubscribers,
          activeSubscribers,
          inactiveSubscribers,
          totalMessagesSent,
          totalDrafts,
          totalRecipientsReached: totalRecipientsResult._sum.recipientCount || 0,
          bySource: {
            website: websiteSourceCount,
            manual: manualSourceCount,
            import: importSourceCount,
          },
          lastSentMessage: lastMessage,
        },
      })
    }

    // List all students (for adding to subscriber list)
    if (action === 'students') {
      const students = await db.user.findMany({
        where: { role: 'student' },
        select: {
          id: true,
          name: true,
          email: true,
          role: true,
          createdAt: true,
          newsletterSubscription: {
            select: { id: true, isActive: true },
          },
        },
        orderBy: { name: 'asc' },
      })

      return NextResponse.json({ students })
    }

    return NextResponse.json(
      { error: 'Invalid action. Use "subscribers", "messages", "stats", or "students"' },
      { status: 400 }
    )
  } catch (error) {
    console.error('Error in newsletter GET:', error)
    return NextResponse.json({ error: 'Failed to process newsletter request' }, { status: 500 })
  }
}

// ─── POST Handlers ───────────────────────────────────────────────────────────

export async function POST(request: NextRequest) {
  try {
    const body = await request.json()
    const { action } = body

    // Subscribe an email (from website popup)
    if (action === 'subscribe') {
      const { email } = body

      if (!email || typeof email !== 'string' || !email.includes('@')) {
        return NextResponse.json(
          { error: 'A valid email address is required' },
          { status: 400 }
        )
      }

      const normalizedEmail = email.toLowerCase().trim()

      // Check if already subscribed
      const existing = await db.newsletterSubscriber.findUnique({
        where: { email: normalizedEmail },
      })

      if (existing) {
        if (existing.isActive) {
          return NextResponse.json(
            { error: 'This email is already subscribed', subscriber: existing },
            { status: 409 }
          )
        }
        // Reactivate inactive subscriber
        const reactivated = await db.newsletterSubscriber.update({
          where: { id: existing.id },
          data: { isActive: true, source: 'website' },
        })
        return NextResponse.json({
          subscriber: reactivated,
          message: 'Subscription reactivated successfully',
        })
      }

      // Check if the email belongs to an existing student user
      const matchingUser = await db.user.findUnique({
        where: { email: normalizedEmail },
      })

      const subscriber = await db.newsletterSubscriber.create({
        data: {
          email: normalizedEmail,
          name: matchingUser?.name || null,
          source: 'website',
          isActive: true,
          userId: matchingUser?.id || null,
        },
        include: {
          user: { select: { id: true, name: true, email: true, role: true } },
        },
      })

      return NextResponse.json(
        { subscriber, message: 'Subscribed successfully' },
        { status: 201 }
      )
    }

    // Unsubscribe by email
    if (action === 'unsubscribe') {
      const { email } = body

      if (!email || typeof email !== 'string') {
        return NextResponse.json(
          { error: 'Email address is required' },
          { status: 400 }
        )
      }

      const normalizedEmail = email.toLowerCase().trim()

      const subscriber = await db.newsletterSubscriber.findUnique({
        where: { email: normalizedEmail },
      })

      if (!subscriber) {
        return NextResponse.json(
          { error: 'Subscriber not found' },
          { status: 404 }
        )
      }

      if (!subscriber.isActive) {
        return NextResponse.json(
          { message: 'Already unsubscribed', subscriber },
          { status: 200 }
        )
      }

      const updated = await db.newsletterSubscriber.update({
        where: { id: subscriber.id },
        data: { isActive: false },
      })

      return NextResponse.json({
        subscriber: updated,
        message: 'Unsubscribed successfully',
      })
    }

    // Manually add subscriber (admin/instructor)
    if (action === 'add-subscriber') {
      const { email, name, userId } = body

      if (!email || typeof email !== 'string' || !email.includes('@')) {
        return NextResponse.json(
          { error: 'A valid email address is required' },
          { status: 400 }
        )
      }

      const normalizedEmail = email.toLowerCase().trim()

      // Check for existing subscriber
      const existing = await db.newsletterSubscriber.findUnique({
        where: { email: normalizedEmail },
      })

      if (existing) {
        if (!existing.isActive) {
          // Reactivate and update details
          const reactivated = await db.newsletterSubscriber.update({
            where: { id: existing.id },
            data: {
              isActive: true,
              name: name || existing.name,
              source: 'manual',
              userId: userId || existing.userId,
            },
          })
          return NextResponse.json({
            subscriber: reactivated,
            message: 'Subscriber reactivated and updated',
          })
        }
        return NextResponse.json(
          { error: 'This email is already subscribed', subscriber: existing },
          { status: 409 }
        )
      }

      // Validate userId if provided
      if (userId) {
        const user = await db.user.findUnique({ where: { id: userId } })
        if (!user) {
          return NextResponse.json(
            { error: 'User not found for the provided userId' },
            { status: 404 }
          )
        }
      }

      const subscriber = await db.newsletterSubscriber.create({
        data: {
          email: normalizedEmail,
          name: name || null,
          source: 'manual',
          isActive: true,
          userId: userId || null,
        },
        include: {
          user: { select: { id: true, name: true, email: true, role: true } },
        },
      })

      return NextResponse.json(
        { subscriber, message: 'Subscriber added successfully' },
        { status: 201 }
      )
    }

    // Bulk import subscribers
    if (action === 'import-subscribers') {
      const { subscribers } = body as {
        subscribers?: Array<{ email: string; name?: string }>
      }

      if (!subscribers || !Array.isArray(subscribers) || subscribers.length === 0) {
        return NextResponse.json(
          { error: 'A non-empty subscribers array is required' },
          { status: 400 }
        )
      }

      // Validate all emails
      const invalidEntries = subscribers.filter(
        (s) => !s.email || typeof s.email !== 'string' || !s.email.includes('@')
      )
      if (invalidEntries.length > 0) {
        return NextResponse.json(
          { error: `${invalidEntries.length} entry/entries have invalid email addresses` },
          { status: 400 }
        )
      }

      const normalizedSubscribers = subscribers.map((s) => ({
        email: s.email.toLowerCase().trim(),
        name: s.name?.trim() || null,
      }))

      // Deduplicate within the import list
      const uniqueByEmail = new Map<string, { email: string; name: string | null }>()
      for (const sub of normalizedSubscribers) {
        if (!uniqueByEmail.has(sub.email)) {
          uniqueByEmail.set(sub.email, sub)
        }
      }

      const uniqueSubscribers = Array.from(uniqueByEmail.values())

      // Find existing subscribers in bulk
      const existingEmails = new Set(
        (
          await db.newsletterSubscriber.findMany({
            where: { email: { in: uniqueSubscribers.map((s) => s.email) } },
            select: { email: true, isActive: true, id: true, name: true },
          })
        ).map((s) => s.email)
      )

      const newSubscribers = uniqueSubscribers.filter((s) => !existingEmails.has(s.email))

      // Batch create new subscribers
      let created: Awaited<ReturnType<typeof db.newsletterSubscriber.create>>[] = []
      if (newSubscribers.length > 0) {
        created = await Promise.all(
          newSubscribers.map((sub) =>
            db.newsletterSubscriber.create({
              data: {
                email: sub.email,
                name: sub.name,
                source: 'import',
                isActive: true,
              },
            })
          )
        )
      }

      return NextResponse.json({
        imported: created.length,
        skipped: uniqueSubscribers.length - newSubscribers.length,
        total: uniqueSubscribers.length,
        message: `Imported ${created.length} new subscriber(s), skipped ${uniqueSubscribers.length - newSubscribers.length} existing`,
      })
    }

    // Remove/delete a subscriber
    if (action === 'remove-subscriber') {
      const { subscriberId } = body

      if (!subscriberId || typeof subscriberId !== 'string') {
        return NextResponse.json(
          { error: 'subscriberId is required' },
          { status: 400 }
        )
      }

      const subscriber = await db.newsletterSubscriber.findUnique({
        where: { id: subscriberId },
      })

      if (!subscriber) {
        return NextResponse.json(
          { error: 'Subscriber not found' },
          { status: 404 }
        )
      }

      await db.newsletterSubscriber.delete({
        where: { id: subscriberId },
      })

      return NextResponse.json({
        message: 'Subscriber removed successfully',
        deletedSubscriber: subscriber,
      })
    }

    // Create a newsletter draft
    if (action === 'create-message') {
      const { subject, content, senderId } = body

      if (!subject || typeof subject !== 'string' || subject.trim().length === 0) {
        return NextResponse.json(
          { error: 'Subject is required' },
          { status: 400 }
        )
      }

      if (!content || typeof content !== 'string' || content.trim().length === 0) {
        return NextResponse.json(
          { error: 'Content is required' },
          { status: 400 }
        )
      }

      if (!senderId || typeof senderId !== 'string') {
        return NextResponse.json(
          { error: 'senderId is required' },
          { status: 400 }
        )
      }

      // Verify sender exists
      const sender = await db.user.findUnique({ where: { id: senderId } })
      if (!sender) {
        return NextResponse.json(
          { error: 'Sender (user) not found' },
          { status: 404 }
        )
      }

      const message = await db.newsletterMessage.create({
        data: {
          subject: subject.trim(),
          content: content.trim(),
          senderId,
          status: 'draft',
        },
        include: {
          sender: { select: { id: true, name: true, email: true, role: true } },
        },
      })

      return NextResponse.json(
        { message: message, info: 'Newsletter draft created successfully' },
        { status: 201 }
      )
    }

    // Update a draft message
    if (action === 'update-message') {
      const { messageId, subject, content } = body

      if (!messageId || typeof messageId !== 'string') {
        return NextResponse.json(
          { error: 'messageId is required' },
          { status: 400 }
        )
      }

      const existingMessage = await db.newsletterMessage.findUnique({
        where: { id: messageId },
      })

      if (!existingMessage) {
        return NextResponse.json(
          { error: 'Message not found' },
          { status: 404 }
        )
      }

      if (existingMessage.status === 'sent') {
        return NextResponse.json(
          { error: 'Cannot update a message that has already been sent' },
          { status: 400 }
        )
      }

      const updateData: Record<string, unknown> = {}
      if (subject !== undefined && typeof subject === 'string') {
        updateData.subject = subject.trim()
      }
      if (content !== undefined && typeof content === 'string') {
        updateData.content = content.trim()
      }

      if (Object.keys(updateData).length === 0) {
        return NextResponse.json(
          { error: 'No fields to update. Provide subject and/or content' },
          { status: 400 }
        )
      }

      const updatedMessage = await db.newsletterMessage.update({
        where: { id: messageId },
        data: updateData,
        include: {
          sender: { select: { id: true, name: true, email: true, role: true } },
        },
      })

      return NextResponse.json({
        message: updatedMessage,
        info: 'Draft updated successfully',
      })
    }

    // Delete a draft message
    if (action === 'delete-message') {
      const { messageId } = body

      if (!messageId || typeof messageId !== 'string') {
        return NextResponse.json(
          { error: 'messageId is required' },
          { status: 400 }
        )
      }

      const existingMessage = await db.newsletterMessage.findUnique({
        where: { id: messageId },
      })

      if (!existingMessage) {
        return NextResponse.json(
          { error: 'Message not found' },
          { status: 404 }
        )
      }

      if (existingMessage.status === 'sent') {
        return NextResponse.json(
          { error: 'Cannot delete a message that has already been sent' },
          { status: 400 }
        )
      }

      await db.newsletterMessage.delete({
        where: { id: messageId },
      })

      return NextResponse.json({
        info: 'Draft deleted successfully',
        deletedMessageId: messageId,
      })
    }

    // Send a newsletter message to all active subscribers
    if (action === 'send-message') {
      const { messageId, senderId } = body

      if (!messageId || typeof messageId !== 'string') {
        return NextResponse.json(
          { error: 'messageId is required' },
          { status: 400 }
        )
      }

      if (!senderId || typeof senderId !== 'string') {
        return NextResponse.json(
          { error: 'senderId is required' },
          { status: 400 }
        )
      }

      const existingMessage = await db.newsletterMessage.findUnique({
        where: { id: messageId },
      })

      if (!existingMessage) {
        return NextResponse.json(
          { error: 'Message not found' },
          { status: 404 }
        )
      }

      if (existingMessage.status === 'sent') {
        return NextResponse.json(
          { error: 'This message has already been sent' },
          { status: 400 }
        )
      }

      // Verify the sender
      const sender = await db.user.findUnique({ where: { id: senderId } })
      if (!sender) {
        return NextResponse.json(
          { error: 'Sender (user) not found' },
          { status: 404 }
        )
      }

      // Count active subscribers
      const recipientCount = await db.newsletterSubscriber.count({
        where: { isActive: true },
      })

      // Mark the message as sent
      const sentMessage = await db.newsletterMessage.update({
        where: { id: messageId },
        data: {
          status: 'sent',
          sentAt: new Date(),
          recipientCount,
          senderId, // update sender in case it differs
        },
        include: {
          sender: { select: { id: true, name: true, email: true, role: true } },
        },
      })

      return NextResponse.json({
        message: sentMessage,
        info: `Newsletter sent to ${recipientCount} active subscriber(s)`,
        recipientCount,
      })
    }

    // Add a student as a subscriber
    if (action === 'add-student-subscriber') {
      const { userId } = body

      if (!userId || typeof userId !== 'string') {
        return NextResponse.json(
          { error: 'userId is required' },
          { status: 400 }
        )
      }

      const user = await db.user.findUnique({
        where: { id: userId },
      })

      if (!user) {
        return NextResponse.json(
          { error: 'User not found' },
          { status: 404 }
        )
      }

      if (user.role !== 'student') {
        return NextResponse.json(
          { error: 'User is not a student' },
          { status: 400 }
        )
      }

      // Check if already subscribed (via userId unique relation)
      const existingByUserId = await db.newsletterSubscriber.findUnique({
        where: { userId: user.id },
      })

      if (existingByUserId) {
        if (existingByUserId.isActive) {
          return NextResponse.json(
            { error: 'This student is already subscribed', subscriber: existingByUserId },
            { status: 409 }
          )
        }
        // Reactivate
        const reactivated = await db.newsletterSubscriber.update({
          where: { id: existingByUserId.id },
          data: { isActive: true, source: 'manual' },
          include: {
            user: { select: { id: true, name: true, email: true, role: true } },
          },
        })
        return NextResponse.json({
          subscriber: reactivated,
          message: 'Student subscription reactivated',
        })
      }

      // Also check by email in case they subscribed from the website before having an account
      const existingByEmail = await db.newsletterSubscriber.findUnique({
        where: { email: user.email },
      })

      if (existingByEmail) {
        if (existingByEmail.isActive) {
          // Link the userId to the existing subscription
          const linked = await db.newsletterSubscriber.update({
            where: { id: existingByEmail.id },
            data: { userId: user.id, name: user.name || existingByEmail.name },
            include: {
              user: { select: { id: true, name: true, email: true, role: true } },
            },
          })
          return NextResponse.json({
            subscriber: linked,
            message: 'Existing subscription linked to student account',
          })
        }
        // Reactivate and link
        const reactivated = await db.newsletterSubscriber.update({
          where: { id: existingByEmail.id },
          data: { isActive: true, userId: user.id, name: user.name || existingByEmail.name, source: 'manual' },
          include: {
            user: { select: { id: true, name: true, email: true, role: true } },
          },
        })
        return NextResponse.json({
          subscriber: reactivated,
          message: 'Student subscription reactivated and linked',
        })
      }

      // Create new subscription
      const subscriber = await db.newsletterSubscriber.create({
        data: {
          email: user.email,
          name: user.name,
          source: 'manual',
          isActive: true,
          userId: user.id,
        },
        include: {
          user: { select: { id: true, name: true, email: true, role: true } },
        },
      })

      return NextResponse.json(
        { subscriber, message: 'Student subscribed successfully' },
        { status: 201 }
      )
    }

    return NextResponse.json(
      {
        error:
          'Invalid action. Use "subscribe", "unsubscribe", "add-subscriber", "import-subscribers", "remove-subscriber", "create-message", "update-message", "delete-message", "send-message", or "add-student-subscriber"',
      },
      { status: 400 }
    )
  } catch (error) {
    console.error('Error in newsletter POST:', error)

    // Handle Prisma unique constraint errors
    if (error && typeof error === 'object' && 'code' in error && (error as { code: string }).code === 'P2002') {
      const meta = (error as { meta?: { target?: string[] } }).meta
      const target = meta?.target?.join(', ') || 'unknown field'
      return NextResponse.json(
        { error: `Duplicate entry on: ${target}` },
        { status: 409 }
      )
    }

    return NextResponse.json(
      { error: 'Failed to process newsletter request' },
      { status: 500 }
    )
  }
}
