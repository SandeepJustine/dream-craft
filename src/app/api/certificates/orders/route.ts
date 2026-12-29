import { NextRequest, NextResponse } from 'next/server'
import { db } from '@/lib/db'

/**
 * GET /api/certificates/orders
 * Admin: Get all official certificate orders
 */
export async function GET(request: NextRequest) {
  try {
    const searchParams = request.nextUrl.searchParams
    const status = searchParams.get('status')

    const where = status ? { status } : {}

    const orders = await db.officialCertOrder.findMany({
      where,
      include: {
        user: {
          select: { id: true, name: true, email: true, phone: true },
        },
        certificate: {
          select: {
            id: true,
            certificateNumber: true,
            type: true,
            finalGrade: true,
            letterGrade: true,
            issuedAt: true,
            enrollment: {
              select: {
                course: {
                  select: { id: true, title: true, category: true, level: true, instructor: true },
                },
              },
            },
          },
        },
      },
      orderBy: { createdAt: 'desc' },
    })

    // Get summary stats
    const allOrders = await db.officialCertOrder.findMany()
    const stats = {
      total: allOrders.length,
      pending: allOrders.filter(o => o.status === 'pending').length,
      approved: allOrders.filter(o => o.status === 'approved').length,
      rejected: allOrders.filter(o => o.status === 'rejected').length,
      totalRevenueMWK: allOrders.filter(o => o.status === 'approved').reduce((sum, o) => sum + o.amountMWK, 0),
    }

    return NextResponse.json({ orders, stats })
  } catch (error) {
    console.error('Error fetching official cert orders:', error)
    return NextResponse.json({ error: 'Failed to fetch orders' }, { status: 500 })
  }
}

/**
 * PATCH /api/certificates/orders
 * Admin: Approve or reject an official certificate order
 */
export async function PATCH(request: NextRequest) {
  try {
    const body = await request.json()
    const { orderId, action, adminNote } = body

    if (!orderId || !action) {
      return NextResponse.json(
        { error: 'orderId and action (approve/reject) are required' },
        { status: 400 }
      )
    }

    if (!['approve', 'reject'].includes(action)) {
      return NextResponse.json(
        { error: 'Action must be "approve" or "reject"' },
        { status: 400 }
      )
    }

    const order = await db.officialCertOrder.findUnique({
      where: { id: orderId },
    })

    if (!order) {
      return NextResponse.json({ error: 'Order not found' }, { status: 404 })
    }

    if (order.status !== 'pending') {
      return NextResponse.json(
        { error: `Order is already ${order.status}` },
        { status: 400 }
      )
    }

    const updatedOrder = await db.officialCertOrder.update({
      where: { id: orderId },
      data: {
        status: action === 'approve' ? 'approved' : 'rejected',
        reviewedAt: new Date(),
        adminNote: adminNote || null,
      },
    })

    return NextResponse.json({
      order: updatedOrder,
      message: action === 'approve'
        ? 'Official certificate order approved. The student can now download their official certificate.'
        : 'Official certificate order rejected.',
    })
  } catch (error) {
    console.error('Error updating official cert order:', error)
    return NextResponse.json({ error: 'Failed to update order' }, { status: 500 })
  }
}
