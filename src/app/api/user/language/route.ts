import { NextRequest, NextResponse } from 'next/server'
import { db } from '@/lib/db'
import { isValidLanguageCode } from '@/lib/languages'

// GET /api/user/language?userId=...
//   -> { preferredLanguage: 'en' | 'ny' | ... }
export async function GET(request: NextRequest) {
  try {
    const userId = request.nextUrl.searchParams.get('userId')
    if (!userId) {
      return NextResponse.json(
        { error: 'userId is required' },
        { status: 400 }
      )
    }

    const user = await db.user.findUnique({
      where: { id: userId },
      select: { preferredLanguage: true },
    })

    if (!user) {
      return NextResponse.json({ error: 'User not found' }, { status: 404 })
    }

    return NextResponse.json({ preferredLanguage: user.preferredLanguage || 'en' })
  } catch (error) {
    console.error('Error fetching preferred language:', error)
    return NextResponse.json(
      { error: 'Failed to fetch preferred language' },
      { status: 500 }
    )
  }
}

// POST /api/user/language  { userId, language }
//   -> { preferredLanguage }
export async function POST(request: NextRequest) {
  try {
    const body = await request.json()
    const userId = typeof body.userId === 'string' ? body.userId : ''
    const language = typeof body.language === 'string' ? body.language : ''

    if (!userId) {
      return NextResponse.json({ error: 'userId is required' }, { status: 400 })
    }
    if (!language || !isValidLanguageCode(language)) {
      return NextResponse.json(
        { error: 'A valid language code is required' },
        { status: 400 }
      )
    }

    const updated = await db.user.update({
      where: { id: userId },
      data: { preferredLanguage: language },
      select: { preferredLanguage: true },
    })

    return NextResponse.json({ preferredLanguage: updated.preferredLanguage })
  } catch (error) {
    console.error('Error updating preferred language:', error)
    return NextResponse.json(
      { error: 'Failed to update preferred language' },
      { status: 500 }
    )
  }
}
