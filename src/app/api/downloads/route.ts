import { NextResponse } from 'next/server'
import { listProjectZips } from '@/lib/downloads'

export const dynamic = 'force-dynamic'

/**
 * GET /api/downloads
 * Lists every .zip archive in the project workspace (public packages,
 * archive patches, legacy project archives) with working download URLs.
 */
export async function GET() {
  try {
    const files = await listProjectZips()
    const totalBytes = files.reduce((sum, f) => sum + f.sizeBytes, 0)
    return NextResponse.json(
      {
        ok: true,
        count: files.length,
        totalBytes,
        files,
      },
      { headers: { 'Cache-Control': 'no-store' } }
    )
  } catch (error) {
    console.error('[api/downloads] list failed:', error)
    return NextResponse.json({ ok: false, error: 'Failed to list downloads' }, { status: 500 })
  }
}
