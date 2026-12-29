import { NextRequest, NextResponse } from 'next/server'
import { db } from '@/lib/db'
import {
  MWK_RATE,
  CERT_PRICE_USD,
  LIFE_COACHING_PRICE_USD,
  DIPLOMA_PRICE_USD,
  DEGREE_PRICE_USD,
  PATH_LABELS,
  getRequiredCount,
  getPriceUSD,
} from '@/lib/credentialPaths'

/**
 * Count how many distinct courses the student has completed (earned a
 * certificate for) on the given path.
 */
async function countCompletedOnPath(userId: string, path: 'certPath' | 'diplomaPath' | 'degreePath'): Promise<number> {
  const certs = await db.certificate.findMany({
    where: { userId },
    include: {
      enrollment: {
        select: {
          course: {
            select: { id: true, [path]: true },
          },
        },
      },
    },
  })
  const seen = new Set<string>()
  for (const c of certs) {
    const course = c.enrollment?.course as { id: string; certPath?: boolean; diplomaPath?: boolean; degreePath?: boolean } | undefined
    if (course && (course[path] as boolean) && !seen.has(course.id)) {
      seen.add(course.id)
    }
  }
  return seen.size
}

/**
 * Find the student's most recent completion certificate that sits on the given
 * path. Used as the "anchor" certificate for a path-based official order.
 */
async function findLatestCertificateOnPath(
  userId: string,
  path: 'certPath' | 'diplomaPath' | 'degreePath'
): Promise<{ id: string; courseId: string; enrollmentId: string } | null> {
  const certs = await db.certificate.findMany({
    where: { userId },
    include: {
      enrollment: {
        select: {
          course: {
            select: { id: true, [path]: true },
          },
        },
      },
    },
    orderBy: { issuedAt: 'desc' },
  })
  for (const c of certs) {
    const course = c.enrollment?.course as { id: string; certPath?: boolean; diplomaPath?: boolean; degreePath?: boolean } | undefined
    if (course && (course[path] as boolean)) {
      return { id: c.id, courseId: course.id, enrollmentId: c.enrollmentId }
    }
  }
  return null
}

/**
 * POST /api/certificates/order
 *
 * A student orders an official credential. Two flows are supported:
 *
 *  1. Path-based order (recommended):
 *       body: { userId, path: 'certificate'|'diploma'|'degree', paymentMethod, paymentRef }
 *     The student must have completed the required number of courses on that
 *     path (7 / 15 / 21). The order is anchored to their most recent
 *     completion certificate on that path.
 *
 *  2. Certificate-based order (legacy / per-course):
 *       body: { userId, courseId, enrollmentId, certificateId, paymentMethod, paymentRef }
 *     The credential type is derived from the course's path flags. The same
 *     path-completion requirement is enforced: e.g. ordering a "Degree" still
 *     requires 21 completed degree-path courses.
 *
 * In both flows, Certificate in Life Coaching remains a single-course
 * credential (1 course required) and is unaffected by the multi-course rules.
 */
export async function POST(request: NextRequest) {
  try {
    const body = await request.json()
    const { userId, paymentMethod, paymentRef } = body
    const path: string | undefined = body.path

    if (!userId || !paymentMethod) {
      return NextResponse.json(
        { error: 'userId and paymentMethod are required' },
        { status: 400 }
      )
    }

    // ── Determine the credential type, price, and anchor certificate ──
    let certType: string
    let priceUSD: number
    let priceMWK: number
    let courseId: string
    let enrollmentId: string
    let certificateId: string

    if (path) {
      // Path-based order
      if (!['certificate', 'diploma', 'degree'].includes(path)) {
        return NextResponse.json(
          { error: 'Invalid path. Must be one of: certificate, diploma, degree.' },
          { status: 400 }
        )
      }
      certType = path
      priceUSD = getPriceUSD(certType)
      priceMWK = priceUSD * MWK_RATE

      const pathField = certType === 'degree' ? 'degreePath' : certType === 'diploma' ? 'diplomaPath' : 'certPath'
      const required = getRequiredCount(certType)
      const completed = await countCompletedOnPath(userId, pathField as 'certPath' | 'diplomaPath' | 'degreePath')

      if (completed < required) {
        return NextResponse.json(
          {
            error: `You need to complete ${required} courses on the ${PATH_LABELS[certType]} path to order this credential. You have completed ${completed} so far.`,
            required,
            completed,
            shortfall: required - completed,
          },
          { status: 403 }
        )
      }

      // Anchor the order to the student's most recent completion certificate
      // on this path.
      const anchor = await findLatestCertificateOnPath(userId, pathField as 'certPath' | 'diplomaPath' | 'degreePath')
      if (!anchor) {
        return NextResponse.json(
          { error: 'Could not find a completed course on this path to anchor your order. Please complete at least one course first.' },
          { status: 404 }
        )
      }
      courseId = anchor.courseId
      enrollmentId = anchor.enrollmentId
      certificateId = anchor.id
    } else {
      // Certificate-based (legacy) order
      const { courseId: cId, enrollmentId: eId, certificateId: certId } = body
      if (!cId || !eId || !certId) {
        return NextResponse.json(
          { error: 'Either provide a "path" or all of courseId, enrollmentId, and certificateId.' },
          { status: 400 }
        )
      }
      courseId = cId
      enrollmentId = eId
      certificateId = certId

      // Verify the certificate exists and belongs to this user
      const certificate = await db.certificate.findUnique({
        where: { id: certificateId },
        include: {
          enrollment: {
            select: {
              course: {
                select: { id: true, title: true, certPath: true, diplomaPath: true, degreePath: true, lifeCoachingPath: true },
              },
            },
          },
        },
      })

      if (!certificate || certificate.userId !== userId) {
        return NextResponse.json({ error: 'Certificate not found or does not belong to you' }, { status: 404 })
      }

      // Determine type from the course's path flags
      // Priority: degree > diploma > life_coaching > certificate
      const c = certificate.enrollment?.course
      certType = c?.degreePath
        ? 'degree'
        : c?.diplomaPath
          ? 'diploma'
          : c?.lifeCoachingPath
            ? 'life_coaching'
            : 'certificate'

      priceUSD = certType === 'degree'
        ? DEGREE_PRICE_USD
        : certType === 'diploma'
          ? DIPLOMA_PRICE_USD
          : certType === 'life_coaching'
            ? LIFE_COACHING_PRICE_USD
            : CERT_PRICE_USD
      priceMWK = priceUSD * MWK_RATE

      // Enforce the multi-course requirement for ministry credentials.
      // (Life Coaching stays a single-course credential.)
      if (certType !== 'life_coaching') {
        const pathField = certType === 'degree' ? 'degreePath' : certType === 'diploma' ? 'diplomaPath' : 'certPath'
        const required = getRequiredCount(certType)
        const completed = await countCompletedOnPath(userId, pathField as 'certPath' | 'diplomaPath' | 'degreePath')
        if (completed < required) {
          return NextResponse.json(
            {
              error: `To order the ${PATH_LABELS[certType]} you must complete ${required} courses on this path. You have completed ${completed} so far.`,
              required,
              completed,
              shortfall: required - completed,
            },
            { status: 403 }
          )
        }
      }
    }

    // Check if an order already exists for this anchor certificate
    const existingOrder = await db.officialCertOrder.findUnique({
      where: { certificateId },
    })

    if (existingOrder) {
      if (existingOrder.status === 'pending') {
        return NextResponse.json(
          { error: 'You already have a pending order for this credential', order: existingOrder },
          { status: 409 }
        )
      }
      if (existingOrder.status === 'approved') {
        return NextResponse.json(
          { error: 'You already have an approved official credential for this path', order: existingOrder },
          { status: 409 }
        )
      }
      // If rejected, allow re-ordering by deleting the old order
      await db.officialCertOrder.delete({ where: { id: existingOrder.id } })
    }

    // Create the order
    const order = await db.officialCertOrder.create({
      data: {
        userId,
        courseId,
        enrollmentId,
        certificateId,
        type: certType,
        paymentMethod,
        paymentRef: paymentRef || null,
        amountUSD: priceUSD,
        amountMWK: priceMWK,
        status: 'pending',
      },
    })

    return NextResponse.json({
      order,
      message: 'Official certificate order submitted successfully. We will review your payment and approve your certificate shortly.',
      pricing: {
        type: certType,
        title: PATH_LABELS[certType] || 'Certificate in Ministry',
        priceUSD,
        priceMWK,
      },
    }, { status: 201 })
  } catch (error) {
    console.error('Error creating official cert order:', error)
    return NextResponse.json({ error: 'Failed to submit order' }, { status: 500 })
  }
}

/**
 * GET /api/certificates/order
 * Check if a student has an official cert order for a specific certificate
 */
export async function GET(request: NextRequest) {
  try {
    const searchParams = request.nextUrl.searchParams
    const certificateId = searchParams.get('certificateId')
    const userId = searchParams.get('userId')

    if (certificateId) {
      const order = await db.officialCertOrder.findUnique({
        where: { certificateId },
      })
      return NextResponse.json({ order })
    }

    if (userId) {
      const orders = await db.officialCertOrder.findMany({
        where: { userId },
        include: {
          certificate: {
            select: {
              id: true,
              certificateNumber: true,
              type: true,
              finalGrade: true,
              letterGrade: true,
              enrollment: {
                select: {
                  course: {
                    select: { id: true, title: true, category: true, level: true },
                  },
                },
              },
            },
          },
        },
        orderBy: { createdAt: 'desc' },
      })
      return NextResponse.json({ orders })
    }

    return NextResponse.json(
      { error: 'certificateId or userId query parameter is required' },
      { status: 400 }
    )
  } catch (error) {
    console.error('Error fetching official cert orders:', error)
    return NextResponse.json({ error: 'Failed to fetch orders' }, { status: 500 })
  }
}
