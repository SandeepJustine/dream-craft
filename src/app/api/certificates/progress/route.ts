import { NextRequest, NextResponse } from 'next/server'
import { db } from '@/lib/db'
import {
  CERT_REQUIRED_COURSES,
  DIPLOMA_REQUIRED_COURSES,
  DEGREE_REQUIRED_COURSES,
  PATH_LABELS,
  PATH_DESCRIPTIONS,
  getPriceUSD,
  getPriceMWK,
  type CredentialPathType,
} from '@/lib/credentialPaths'

/**
 * GET /api/certificates/progress?userId=<id>
 *
 * Returns the student's progress toward each official ministry credential:
 *   • Certificate in Ministry  (7 courses)
 *   • Diploma in Ministry      (15 courses)
 *   • Degree in Ministry       (21 courses)
 *
 * For each path we return:
 *   - required   : number of courses needed
 *   - completed  : number of path courses the student has completed
 *   - eligible   : boolean (completed >= required)
 *   - hasOrdered : whether the student already has an official order of this type
 *   - courses    : list of completed courses on this path (title + issued date)
 */
export async function GET(request: NextRequest) {
  try {
    const userId = request.nextUrl.searchParams.get('userId')
    if (!userId) {
      return NextResponse.json(
        { error: 'userId query parameter is required' },
        { status: 400 }
      )
    }

    // Fetch every completion certificate the student has, along with the
    // course path flags so we can bucket them per path.
    const certificates = await db.certificate.findMany({
      where: { userId },
      include: {
        enrollment: {
          select: {
            // Course-completion date — shown as the earned date per path
            completedAt: true,
            course: {
              select: {
                id: true,
                title: true,
                certPath: true,
                diplomaPath: true,
                degreePath: true,
              },
            },
          },
        },
      },
      orderBy: { issuedAt: 'desc' },
    })

    // Fetch the student's official cert orders so we know which credentials
    // they have already ordered / had approved.
    const orders = await db.officialCertOrder.findMany({
      where: { userId },
      select: { type: true, status: true },
    })

    const orderStatusByType = new Map<string, string>()
    for (const o of orders) {
      // keep the most significant status (approved > pending > rejected)
      const prev = orderStatusByType.get(o.type)
      if (prev === 'approved') continue
      if (o.status === 'approved' || !prev) {
        orderStatusByType.set(o.type, o.status)
      }
    }

    const paths: CredentialPathType[] = ['certificate', 'diploma', 'degree']
    const requiredByType: Record<CredentialPathType, number> = {
      certificate: CERT_REQUIRED_COURSES,
      diploma: DIPLOMA_REQUIRED_COURSES,
      degree: DEGREE_REQUIRED_COURSES,
    }

    const result = paths.map((type) => {
      const required = requiredByType[type]
      // Bucket completed courses on this path (dedupe by courseId in case a
      // student re-completed a course).
      const seenCourseIds = new Set<string>()
      const pathCourses: Array<{ courseId: string; title: string; issuedAt: string }> = []
      for (const cert of certificates) {
        const course = cert.enrollment?.course
        if (!course) continue
        const onPath =
          (type === 'certificate' && course.certPath) ||
          (type === 'diploma' && course.diplomaPath) ||
          (type === 'degree' && course.degreePath)
        if (!onPath) continue
        if (seenCourseIds.has(course.id)) continue
        seenCourseIds.add(course.id)
        pathCourses.push({
          courseId: course.id,
          title: course.title,
          issuedAt: (cert.enrollment?.completedAt ?? cert.issuedAt).toISOString(),
        })
      }
      const completed = pathCourses.length
      const orderStatus = orderStatusByType.get(type) || null
      return {
        type,
        label: PATH_LABELS[type],
        description: PATH_DESCRIPTIONS[type],
        required,
        completed,
        eligible: completed >= required,
        orderStatus, // null | 'pending' | 'approved' | 'rejected'
        priceUSD: getPriceUSD(type),
        priceMWK: getPriceMWK(type),
        courses: pathCourses,
      }
    })

    return NextResponse.json({ paths: result })
  } catch (error) {
    console.error('Error fetching credential path progress:', error)
    return NextResponse.json(
      { error: 'Failed to fetch credential path progress' },
      { status: 500 }
    )
  }
}
