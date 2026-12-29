import { NextRequest, NextResponse } from 'next/server'
import { promises as fs } from 'fs'
import path from 'path'
import crypto from 'crypto'

// ─── /api/upload ──────────────────────────────────────────────────────────────
// Multipart file upload used by the lesson editor (video/audio/pdf/slides/
// resources), the profile avatar picker and the RichTextEditor image button
// (announcements, course/module/quiz descriptions).
//
// Contract: POST FormData { file } → { url: '/uploads/<uuid>-<name>.<ext>' }
// Files are written into public/uploads so they are served statically.

const UPLOAD_DIR = path.join(process.cwd(), 'public', 'uploads')

// 200 MB cap — generous enough for lesson videos, small enough to block abuse.
const MAX_FILE_SIZE = 200 * 1024 * 1024

// Whitelist of extensions the LMS actually uses.
const ALLOWED_EXTENSIONS = new Set([
  // images
  'jpg', 'jpeg', 'png', 'gif', 'webp', 'svg', 'avif',
  // video
  'mp4', 'webm', 'mov', 'm4v',
  // audio
  'mp3', 'wav', 'm4a', 'ogg', 'aac',
  // documents / resources
  'pdf', 'doc', 'docx', 'ppt', 'pptx', 'xls', 'xlsx', 'txt', 'zip',
])

/** Strips anything that could escape the uploads dir or break URLs. */
function sanitizeFilename(name: string): string {
  const base = path.basename(name)
  return (
    base
      .replace(/[^a-zA-Z0-9._-]+/g, '-')
      .replace(/-+/g, '-')
      .replace(/^[-.]+|[-.]+$/g, '')
      .slice(0, 120) || 'file'
  )
}

export async function POST(request: NextRequest) {
  try {
    const formData = await request.formData()
    const file = formData.get('file')

    if (!file || typeof file === 'string') {
      return NextResponse.json({ error: 'No file provided' }, { status: 400 })
    }

    const blob = file as File

    if (!blob.size) {
      return NextResponse.json({ error: 'Uploaded file is empty' }, { status: 400 })
    }
    if (blob.size > MAX_FILE_SIZE) {
      return NextResponse.json(
        { error: `File too large (max ${Math.round(MAX_FILE_SIZE / (1024 * 1024))} MB)` },
        { status: 413 }
      )
    }

    const ext = path.extname(blob.name).replace('.', '').toLowerCase()
    if (!ext || !ALLOWED_EXTENSIONS.has(ext)) {
      return NextResponse.json(
        { error: `File type ".${ext || '?'}" is not allowed` },
        { status: 415 }
      )
    }

    // Ensure the uploads directory exists, then write <uuid>-<name>.<ext>
    await fs.mkdir(UPLOAD_DIR, { recursive: true })
    const safeName = sanitizeFilename(blob.name.replace(/\.[^.]+$/, ''))
    const filename = `${crypto.randomUUID()}-${safeName}.${ext}`
    const buffer = Buffer.from(await blob.arrayBuffer())
    await fs.writeFile(path.join(UPLOAD_DIR, filename), buffer)

    return NextResponse.json({ url: `/uploads/${filename}` }, { status: 201 })
  } catch (error) {
    console.error('Error uploading file:', error)
    return NextResponse.json({ error: 'Failed to upload file' }, { status: 500 })
  }
}
