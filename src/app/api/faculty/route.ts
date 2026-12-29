import { NextRequest, NextResponse } from 'next/server'
import { db } from '@/lib/db'

export async function GET() {
  try {
    const members = await db.facultyMember.findMany({
      orderBy: [{ order: 'asc' }, { createdAt: 'asc' }],
    })
    return NextResponse.json(members)
  } catch (error) {
    console.error('Error fetching faculty members:', error)
    return NextResponse.json({ error: 'Failed to fetch faculty members' }, { status: 500 })
  }
}

export async function POST(request: NextRequest) {
  try {
    const body = await request.json()
    const { action, id, name, title, bio, image, order } = body

    // CREATE
    if (!action || action === 'create') {
      if (!name || !title) {
        return NextResponse.json(
          { error: 'name and title are required' },
          { status: 400 }
        )
      }
      const member = await db.facultyMember.create({
        data: {
          name,
          title,
          bio: bio ?? '',
          image: image ?? null,
          order: typeof order === 'number' ? order : 0,
        },
      })
      return NextResponse.json(member, { status: 201 })
    }

    // UPDATE
    if (action === 'update') {
      if (!id) {
        return NextResponse.json({ error: 'id is required for update' }, { status: 400 })
      }
      const data: Record<string, unknown> = {}
      if (name !== undefined) data.name = name
      if (title !== undefined) data.title = title
      if (bio !== undefined) data.bio = bio
      if (image !== undefined) data.image = image
      if (order !== undefined) data.order = order
      const member = await db.facultyMember.update({ where: { id }, data })
      return NextResponse.json(member)
    }

    // DELETE
    if (action === 'delete') {
      if (!id) {
        return NextResponse.json({ error: 'id is required for delete' }, { status: 400 })
      }
      await db.facultyMember.delete({ where: { id } })
      return NextResponse.json({ success: true })
    }

    return NextResponse.json({ error: 'Unknown action' }, { status: 400 })
  } catch (error) {
    console.error('Error in faculty POST:', error)
    return NextResponse.json({ error: 'Failed to process faculty request' }, { status: 500 })
  }
}
