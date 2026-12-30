import { NextRequest, NextResponse } from 'next/server'
import { createReadStream } from 'fs'
import { Readable } from 'stream'
import { resolveZipFile } from '@/lib/downloads'

export const dynamic = 'force-dynamic'

/**
 * GET /api/downloads/file?file=<project-relative path>
 *
 * Streams ANY zip archive in the workspace with a forced
 * `Content-Disposition: attachment` header, so the browser always performs a
 * real download — this is the bulletproof fallback for the two key packages
 * (dreamcraft-lms-today-updates.zip / dreamcraft-lms-full-code.zip) even if
 * static file serving or the preview panel misbehaves.
 *
 * Only files enumerated by the shared scanner can be served, which makes
 * path traversal impossible.
 */
export async function GET(request: NextRequest) {
  const rel = request.nextUrl.searchParams.get('file') ?? ''
  const resolved = await resolveZipFile(rel)
  if (!resolved) {
    return NextResponse.json({ ok: false, error: 'File not found' }, { status: 404 })
  }

  const { abs, name, size } = resolved
  const nodeStream = createReadStream(abs)
  const webStream = Readable.toWeb(nodeStream) as unknown as ReadableStream<Uint8Array>

  return new NextResponse(webStream, {
    status: 200,
    headers: {
      'Content-Type': 'application/zip',
      'Content-Length': String(size),
      'Content-Disposition': `attachment; filename="${name}"`,
      'Cache-Control': 'no-store',
      'X-Content-Type-Options': 'nosniff',
    },
  })
}
