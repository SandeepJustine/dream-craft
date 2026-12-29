import { NextRequest, NextResponse } from 'next/server'
import { db } from '@/lib/db'

const MWK_RATE = 1750 // $1 USD = MK 1,750

export async function GET(request: NextRequest) {
  try {
    const searchParams = request.nextUrl.searchParams
    const action = searchParams.get('action')

    // List donations (admin view)
    if (action === 'list' || !action) {
      const status = searchParams.get('status')
      const paymentMethod = searchParams.get('paymentMethod')

      const where: Record<string, unknown> = {}
      if (status) where.status = status
      if (paymentMethod) where.paymentMethod = paymentMethod

      const donations = await db.donation.findMany({
        where,
        orderBy: { createdAt: 'desc' },
      })

      return NextResponse.json({ donations })
    }

    // Donation stats
    if (action === 'stats') {
      const [totalDonations, totalAmountUSD, totalAmountMWK, pendingCount, confirmedCount, failedCount] =
        await Promise.all([
          db.donation.count(),
          db.donation.aggregate({ _sum: { amount: true } }),
          db.donation.aggregate({ _sum: { amountMWK: true } }),
          db.donation.count({ where: { status: 'pending' } }),
          db.donation.count({ where: { status: 'confirmed' } }),
          db.donation.count({ where: { status: 'failed' } }),
        ])

      // Breakdown by payment method
      const byMethod = await db.donation.groupBy({
        by: ['paymentMethod'],
        _count: { id: true },
        _sum: { amount: true },
      })

      return NextResponse.json({
        stats: {
          totalDonations,
          totalAmountUSD: totalAmountUSD._sum.amount || 0,
          totalAmountMWK: totalAmountMWK._sum.amountMWK || 0,
          pendingCount,
          confirmedCount,
          failedCount,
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
    console.error('Error in donations GET:', error)
    return NextResponse.json({ error: 'Failed to process donation request' }, { status: 500 })
  }
}

export async function POST(request: NextRequest) {
  try {
    const body = await request.json()
    const { action } = body

    // Create a new donation
    if (action === 'create') {
      const { donorName, donorEmail, amount, currency, amountMWK, message, paymentMethod } = body

      if (!donorName || !donorEmail || !amount) {
        return NextResponse.json(
          { error: 'donorName, donorEmail, and amount are required' },
          { status: 400 }
        )
      }

      const donationCurrency = currency || 'USD'
      const calculatedMWK = amountMWK || (donationCurrency === 'USD' ? amount * MWK_RATE : null)
      const donationPaymentMethod = paymentMethod || 'bank_transfer'

      const validMethods = ['bank_transfer', 'airtel_money', 'tnm_mpamba']
      if (!validMethods.includes(donationPaymentMethod)) {
        return NextResponse.json(
          { error: `Invalid payment method. Must be one of: ${validMethods.join(', ')}` },
          { status: 400 }
        )
      }

      const donation = await db.donation.create({
        data: {
          donorName,
          donorEmail,
          amount: parseFloat(String(amount)),
          currency: donationCurrency,
          amountMWK: calculatedMWK ? parseFloat(String(calculatedMWK)) : null,
          message: message || null,
          paymentMethod: donationPaymentMethod,
          status: 'pending',
        },
      })

      return NextResponse.json({ donation, message: 'Donation recorded successfully' }, { status: 201 })
    }

    // Update donation status
    if (action === 'update-status') {
      const { donationId, status } = body

      if (!donationId || !status) {
        return NextResponse.json(
          { error: 'donationId and status are required' },
          { status: 400 }
        )
      }

      const validStatuses = ['pending', 'confirmed', 'failed']
      if (!validStatuses.includes(status)) {
        return NextResponse.json(
          { error: `Invalid status. Must be one of: ${validStatuses.join(', ')}` },
          { status: 400 }
        )
      }

      const donation = await db.donation.findUnique({ where: { id: donationId } })
      if (!donation) {
        return NextResponse.json({ error: 'Donation not found' }, { status: 404 })
      }

      const updatedDonation = await db.donation.update({
        where: { id: donationId },
        data: { status },
      })

      return NextResponse.json({ donation: updatedDonation, message: 'Donation status updated' })
    }

    return NextResponse.json(
      { error: 'Invalid action. Use "create" or "update-status"' },
      { status: 400 }
    )
  } catch (error) {
    console.error('Error in donations POST:', error)
    return NextResponse.json({ error: 'Failed to process donation request' }, { status: 500 })
  }
}
