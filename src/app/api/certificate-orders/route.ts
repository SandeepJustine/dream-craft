import { NextRequest, NextResponse } from 'next/server'
import { db } from '@/lib/db'

const MWK_RATE = 1750 // $1 USD = MK 1,750

export async function GET(request: NextRequest) {
  try {
    const searchParams = request.nextUrl.searchParams
    const action = searchParams.get('action')

    // List certificate/diploma orders
    if (action === 'list' || !action) {
      const userId = searchParams.get('userId')
      const status = searchParams.get('status')
      const type = searchParams.get('type')

      const where: Record<string, unknown> = {}
      if (userId) where.userId = userId
      if (status) where.status = status
      if (type) where.type = type

      const orders = await db.certificateOrder.findMany({
        where,
        include: {
          // We don't have a direct user relation, but we can fetch user separately
        },
        orderBy: { createdAt: 'desc' },
      })

      // Enrich with user data
      const enrichedOrders = await Promise.all(
        orders.map(async (order) => {
          const user = await db.user.findUnique({
            where: { id: order.userId },
            select: { id: true, name: true, email: true, avatar: true },
          })
          return { ...order, user }
        })
      )

      return NextResponse.json({ orders: enrichedOrders })
    }

    // Certificate order stats
    if (action === 'stats') {
      const [totalOrders, pendingCount, confirmedCount, processingCount, issuedCount, failedCount] =
        await Promise.all([
          db.certificateOrder.count(),
          db.certificateOrder.count({ where: { status: 'pending' } }),
          db.certificateOrder.count({ where: { status: 'confirmed' } }),
          db.certificateOrder.count({ where: { status: 'processing' } }),
          db.certificateOrder.count({ where: { status: 'issued' } }),
          db.certificateOrder.count({ where: { status: 'failed' } }),
        ])

      const certCount = await db.certificateOrder.count({ where: { type: 'certificate' } })
      const diplomaCount = await db.certificateOrder.count({ where: { type: 'diploma' } })

      const totalRevenue = await db.certificateOrder.aggregate({
        _sum: { amount: true },
        where: { status: { in: ['confirmed', 'processing', 'issued'] } },
      })

      const totalRevenueMWK = await db.certificateOrder.aggregate({
        _sum: { amountMWK: true },
        where: { status: { in: ['confirmed', 'processing', 'issued'] } },
      })

      // Breakdown by payment method
      const byMethod = await db.certificateOrder.groupBy({
        by: ['paymentMethod'],
        _count: { id: true },
        _sum: { amount: true },
      })

      return NextResponse.json({
        stats: {
          totalOrders,
          pendingCount,
          confirmedCount,
          processingCount,
          issuedCount,
          failedCount,
          certificateCount: certCount,
          diplomaCount,
          totalRevenueUSD: totalRevenue._sum.amount || 0,
          totalRevenueMWK: totalRevenueMWK._sum.amountMWK || 0,
          byPaymentMethod: byMethod.map((m) => ({
            method: m.paymentMethod,
            count: m._count.id,
            totalUSD: m._sum.amount || 0,
          })),
        },
      })
    }

    return NextResponse.json({ error: 'Invalid action. Use "list" or "stats"' }, { status: 400 })
  } catch (error) {
    console.error('Error in certificate-orders GET:', error)
    return NextResponse.json({ error: 'Failed to process certificate order request' }, { status: 500 })
  }
}

export async function POST(request: NextRequest) {
  try {
    const body = await request.json()
    const { action } = body

    // Create a certificate/diploma order
    if (action === 'create') {
      const { userId, type, amount, currency, amountMWK, paymentMethod, notes } = body

      if (!userId || !type || !amount) {
        return NextResponse.json(
          { error: 'userId, type, and amount are required' },
          { status: 400 }
        )
      }

      const validTypes = ['certificate', 'diploma']
      if (!validTypes.includes(type)) {
        return NextResponse.json(
          { error: `Invalid type. Must be one of: ${validTypes.join(', ')}` },
          { status: 400 }
        )
      }

      // Verify user exists
      const user = await db.user.findUnique({ where: { id: userId } })
      if (!user) {
        return NextResponse.json({ error: 'User not found' }, { status: 404 })
      }

      const orderCurrency = currency || 'USD'
      const calculatedMWK = amountMWK || (orderCurrency === 'USD' ? amount * MWK_RATE : null)
      const orderPaymentMethod = paymentMethod || 'bank_transfer'

      const validMethods = ['bank_transfer', 'airtel_money', 'tnm_mpamba']
      if (!validMethods.includes(orderPaymentMethod)) {
        return NextResponse.json(
          { error: `Invalid payment method. Must be one of: ${validMethods.join(', ')}` },
          { status: 400 }
        )
      }

      const order = await db.certificateOrder.create({
        data: {
          userId,
          type,
          amount: parseFloat(String(amount)),
          currency: orderCurrency,
          amountMWK: calculatedMWK ? parseFloat(String(calculatedMWK)) : null,
          paymentMethod: orderPaymentMethod,
          notes: notes || null,
          status: 'pending',
        },
      })

      return NextResponse.json({ order, message: 'Certificate order created successfully' }, { status: 201 })
    }

    // Update order status
    if (action === 'update-status') {
      const { orderId, status } = body

      if (!orderId || !status) {
        return NextResponse.json(
          { error: 'orderId and status are required' },
          { status: 400 }
        )
      }

      const validStatuses = ['pending', 'confirmed', 'processing', 'issued', 'failed']
      if (!validStatuses.includes(status)) {
        return NextResponse.json(
          { error: `Invalid status. Must be one of: ${validStatuses.join(', ')}` },
          { status: 400 }
        )
      }

      const order = await db.certificateOrder.findUnique({ where: { id: orderId } })
      if (!order) {
        return NextResponse.json({ error: 'Order not found' }, { status: 404 })
      }

      const updatedOrder = await db.certificateOrder.update({
        where: { id: orderId },
        data: { status },
      })

      return NextResponse.json({ order: updatedOrder, message: 'Order status updated' })
    }

    return NextResponse.json(
      { error: 'Invalid action. Use "create" or "update-status"' },
      { status: 400 }
    )
  } catch (error) {
    console.error('Error in certificate-orders POST:', error)
    return NextResponse.json({ error: 'Failed to process certificate order request' }, { status: 500 })
  }
}
