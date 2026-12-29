import { NextRequest, NextResponse } from 'next/server'
import { db } from '@/lib/db'

/**
 * GET /api/certificates/verify?q=<name-or-number>
 *
 * Public certificate verification endpoint.
 * Anyone can search by certificate holder name OR certificate number.
 * Returns ONLY public-safe details for every matching certificate:
 *   - fullName        (certificate holder's full name)
 *   - certificateType (human-readable certificate type)
 *   - issuedDate      (date the certificate was issued)
 *   - certificateNumber (so the searcher can confirm they found the right record)
 *
 * No grades, emails, course details, or payment info are ever exposed.
 */
export async function GET(request: NextRequest) {
  try {
    const q = request.nextUrl.searchParams.get('q')?.trim()
    if (!q || q.length < 2) {
      return NextResponse.json(
        { results: [], message: 'Please enter at least 2 characters.' },
        { status: 200 }
      )
    }

    // Fetch candidate certificates. We look for:
    //   1. certificateNumber (contains) — Prisma SQLite is case-insensitive for
    //      contains by default on the EmailAddress-like text, but to be safe we
    //      also accept the raw query.
    //   2. user.name (contains)
    const certs = await db.certificate.findMany({
      where: {
        OR: [
          { certificateNumber: { contains: q } },
          { user: { name: { contains: q } } },
        ],
      },
      include: {
        user: { select: { name: true } },
        officialOrder: { select: { id: true } },
        enrollment: {
          // Course-completion date — the publicly verified "issued" date must
          // match what is printed on the certificate (completion day).
          select: { completedAt: true },
        },
      },
      orderBy: { issuedAt: 'desc' },
      take: 50,
    })

    // Helper: translate the stored `type` + official-order presence into a
    // human-readable certificate type label.
    const typeLabel = (type: string, isOfficial: boolean): string => {
      if (!isOfficial) return 'Certificate of Completion'
      if (type === 'degree') return 'Degree in Ministry'
      if (type === 'diploma') return 'Diploma in Ministry'
      if (type === 'life_coaching') return 'Certificate in Life Coaching'
      return 'Certificate in Ministry'
    }

    const results = certs.map((c) => {
      const issuedDate = new Date(
        c.enrollment?.completedAt ?? c.issuedAt
      ).toLocaleDateString('en-US', {
        year: 'numeric',
        month: 'long',
        day: 'numeric',
      })
      return {
        fullName: c.user?.name || 'Certificate Holder',
        certificateType: typeLabel(c.type || 'certificate', !!c.officialOrder),
        issuedDate,
        certificateNumber: c.certificateNumber,
      }
    })

    return NextResponse.json({ results, count: results.length })
  } catch (error) {
    console.error('Error verifying certificate:', error)
    return NextResponse.json(
      { results: [], error: 'Failed to verify certificate. Please try again.' },
      { status: 500 }
    )
  }
}
