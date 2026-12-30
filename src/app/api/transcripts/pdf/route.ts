import { NextRequest, NextResponse } from 'next/server'
import fs from 'fs'
import path from 'path'
import { db } from '@/lib/db'
import { loadCourseGradebook, calculateLetterGrade, getGradeLabel, GRADE_SCALE } from '@/lib/grading'

// ─── GET /api/transcripts/pdf?userId=…&courseId=…[&download=1] ───────────────
// Beautiful branded A4 transcript PDF (pdf-lib, pure JS — no native deps).
// Layout: maroon header band, gold rules, student info grid, final-grade
// banner, module-by-module assessment table, the official DreamCraft grading
// scale, the Director of Education AUTOMATED SIGNATURE (script font, or the
// uploaded signature image from Admin → Settings — no seal), and the
// DreamCraft logo rendered large + faint as a page WATERMARK.
// Generated live from grade data — available automatically for every course
// the student has completed.

const MAROON = { r: 74 / 255, g: 30 / 255, b: 30 / 255 }
const GOLD = { r: 193 / 255, g: 154 / 255, b: 107 / 255 }
const CREAM = { r: 245 / 255, g: 240 / 255, b: 230 / 255 }
const INK = { r: 0.18, g: 0.14, b: 0.13 }
const SOFT = { r: 0.45, g: 0.4, b: 0.38 }
const ROW_ALT = { r: 0.965, g: 0.945, b: 0.91 }

const PAGE_W = 595.28 // A4
const PAGE_H = 841.89
const M = 48 // side margin

function truncate(text: string, maxWidth: number, size: number, bold: boolean): string {
  // widthOfTextAtSize is attached by the caller; simple char-based fallback
  const approx = bold ? size * 0.56 : size * 0.5
  const maxChars = Math.max(8, Math.floor(maxWidth / approx))
  return text.length > maxChars ? `${text.slice(0, maxChars - 1)}…` : text
}

function fmtDate(d: Date | string | null): string {
  if (!d) return '—'
  return new Date(d).toLocaleDateString('en-US', { year: 'numeric', month: 'long', day: 'numeric' })
}

export async function GET(request: NextRequest) {
  try {
    const sp = request.nextUrl.searchParams
    const userId = sp.get('userId') || ''
    const courseId = sp.get('courseId') || ''
    const download = sp.get('download') === '1'
    if (!userId || !courseId) {
      return NextResponse.json({ error: 'userId and courseId are required' }, { status: 400 })
    }

    const user = await db.user.findUnique({
      where: { id: userId },
      select: { id: true, name: true, email: true, studentId: true, country: true },
    })
    if (!user) return NextResponse.json({ error: 'User not found' }, { status: 404 })

    const enrollment = await db.enrollment.findUnique({
      where: { userId_courseId: { userId, courseId } },
      select: { id: true, status: true, completedAt: true },
    })
    if (!enrollment) return NextResponse.json({ error: 'Not enrolled in this course' }, { status: 404 })
    if (enrollment.status !== 'completed' && !enrollment.completedAt) {
      return NextResponse.json(
        { error: 'Transcripts become available once the course is completed' },
        { status: 403 }
      )
    }

    const gradebook = await loadCourseGradebook(enrollment.id)
    if (!gradebook) return NextResponse.json({ error: 'Gradebook unavailable' }, { status: 404 })

    // ── Director signature settings (shared with certificates — auto-sign) ──
    // Admin → Settings manages the uploaded signature image and director
    // name/title. Transcripts are signed AUTOMATICALLY from these records:
    // if a signature image exists it is embedded; otherwise the system
    // renders an elegant script signature of the director's name. No seal.
    const sigSettings = await db.siteSetting.findMany({
      where: { key: { in: ['certificate_signature', 'certificate_director_name', 'certificate_director_title'] } },
    })
    const sigSettingsMap = Object.fromEntries(sigSettings.map((s) => [s.key, s.value]))
    const signatureImageValue = (sigSettingsMap['certificate_signature'] || '').trim()
    const directorNameSetting = (sigSettingsMap['certificate_director_name'] || '').trim()
    const directorTitleSetting = (sigSettingsMap['certificate_director_title'] || '').trim()
    const signatureName = directorNameSetting || 'Director of Education'
    const signatureTitle = directorTitleSetting || 'Director of Education'

    const { PDFDocument, StandardFonts, rgb } = await import('pdf-lib')
    const pdf = await PDFDocument.create()
    pdf.setTitle(`Academic Transcript — ${gradebook.title}`)
    pdf.setAuthor('DreamCraft Christian Institute')
    pdf.setSubject('Official Academic Transcript')
    pdf.setCreator('DreamCraft LMS')

    const timesBold = await pdf.embedFont(StandardFonts.TimesRomanBold)
    const timesItalic = await pdf.embedFont(StandardFonts.TimesRomanItalic)
    const times = await pdf.embedFont(StandardFonts.TimesRoman)
    const helvBold = await pdf.embedFont(StandardFonts.HelveticaBold)
    const helv = await pdf.embedFont(StandardFonts.Helvetica)

    // ── Script signature font (Great Vibes — handwriting style, subset) ──
    let scriptFont: import('pdf-lib').PDFFont | null = null
    try {
      const sigFontPath = path.join(process.cwd(), 'public', 'fonts', 'GreatVibes-Regular.ttf')
      if (fs.existsSync(sigFontPath)) {
        const fkModule = await import('@pdf-lib/fontkit')
        const fontkit = ((fkModule as { default?: typeof fkModule }).default ?? fkModule) as typeof fkModule
        pdf.registerFontkit(fontkit)
        const sigFontBytes = fs.readFileSync(sigFontPath)
        try {
          scriptFont = await pdf.embedFont(sigFontBytes, { subset: true })
        } catch {
          scriptFont = await pdf.embedFont(sigFontBytes, { subset: false })
        }
      }
    } catch (fontError) {
      console.error('Transcript signature font failed to load:', fontError)
    }

    // ── Uploaded Director signature image (if provided in Admin settings) ──
    let signatureImg: import('pdf-lib').PDFImage | null = null
    if (signatureImageValue) {
      try {
        if (signatureImageValue.startsWith('data:image/')) {
          const base64Part = signatureImageValue.split(',')[1] || ''
          const imgBytes = Buffer.from(base64Part, 'base64')
          if (/data:image\/(png|x-ms-bmp|svg\+xml)/i.test(signatureImageValue)) {
            signatureImg = await pdf.embedPng(imgBytes)
          } else {
            signatureImg = await pdf.embedJpg(imgBytes)
          }
        } else {
          // Absolute web path served from /public (e.g. /uploads/...)
          const rel = signatureImageValue.replace(/^\/+/, '')
          const imgPath = path.join(process.cwd(), 'public', rel)
          if (fs.existsSync(imgPath)) {
            const imgBytes = fs.readFileSync(imgPath)
            try {
              signatureImg = await pdf.embedPng(imgBytes)
            } catch {
              signatureImg = await pdf.embedJpg(imgBytes)
            }
          }
        }
      } catch (sigError) {
        console.error('Transcript signature image failed to embed:', sigError)
        signatureImg = null
      }
    }

    // ── Watermark logo (large, faint, centered) ──
    let watermark: Awaited<ReturnType<typeof pdf.embedPng>> | null = null
    try {
      const logoPath = path.join(process.cwd(), 'public', 'logo.png')
      if (fs.existsSync(logoPath)) {
        watermark = await pdf.embedPng(fs.readFileSync(logoPath))
      }
    } catch (logoError) {
      console.error('Transcript watermark logo failed to load:', logoError)
    }

    const drawWatermark = (page: import('pdf-lib').PDFPage) => {
      if (!watermark) return
      const size = 340
      page.drawImage(watermark, {
        x: (PAGE_W - size) / 2,
        y: (PAGE_H - size) / 2 - 20,
        width: size,
        height: size,
        opacity: 0.07,
      })
    }

    let page = pdf.addPage([PAGE_W, PAGE_H])
    drawWatermark(page)

    // ── Header band ──
    const BAND_H = 108
    page.drawRectangle({ x: 0, y: PAGE_H - BAND_H, width: PAGE_W, height: BAND_H, color: rgb(MAROON.r, MAROON.g, MAROON.b) })

    // Logo chip inside the band
    let headerLogo: Awaited<ReturnType<typeof pdf.embedPng>> | null = null
    try {
      const logoPath = path.join(process.cwd(), 'public', 'logo.png')
      if (fs.existsSync(logoPath)) headerLogo = await pdf.embedPng(fs.readFileSync(logoPath))
    } catch {
      headerLogo = null
    }
    if (headerLogo) {
      const chip = 62
      page.drawRectangle({
        x: M,
        y: PAGE_H - BAND_H + (BAND_H - chip) / 2,
        width: chip,
        height: chip,
        color: rgb(1, 1, 1),
        opacity: 0.94,
      })
      page.drawImage(headerLogo, {
        x: M + 7,
        y: PAGE_H - BAND_H + (BAND_H - chip) / 2 + 7,
        width: chip - 14,
        height: chip - 14,
      })
    }

    const bandCenter = PAGE_H - BAND_H / 2 - 6
    page.drawText('DREAMCRAFT CHRISTIAN INSTITUTE', { x: M + 78, y: bandCenter + 16, size: 16, font: helvBold, color: rgb(1, 1, 1) })
    page.drawText('OFFICIAL ACADEMIC TRANSCRIPT', { x: M + 78, y: bandCenter - 4, size: 10.5, font: helvBold, color: rgb(GOLD.r, GOLD.g, GOLD.b) })
    page.drawText('Free Christian Education for All · Equipping Believers Worldwide', { x: M + 78, y: bandCenter - 20, size: 8.5, font: helv, color: rgb(0.92, 0.88, 0.84) })

    page.drawRectangle({ x: 0, y: PAGE_H - BAND_H - 4, width: PAGE_W, height: 4, color: rgb(GOLD.r, GOLD.g, GOLD.b) })

    // ── Student info grid ──
    let y = PAGE_H - BAND_H - 34
    const infoRows: [string, string][][] = [
      [
        ['Student', user.name || 'Student'],
        ['Student ID', user.studentId || user.email],
      ],
      [
        ['Course', gradebook.title],
        ['Instructor', gradebook.instructor || '—'],
      ],
      [
        ['Category', gradebook.category],
        ['Date Completed', fmtDate(gradebook.completedAt)],
      ],
    ]
    for (const row of infoRows) {
      page.drawText(row[0][0].toUpperCase(), { x: M, y, size: 7.5, font: helvBold, color: rgb(GOLD.r, GOLD.g, GOLD.b) })
      page.drawText(truncate(row[0][1], 210, 11, false), { x: M, y: y - 13, size: 11, font: helv, color: rgb(INK.r, INK.g, INK.b) })
      page.drawText(row[1][0].toUpperCase(), { x: M + 250, y, size: 7.5, font: helvBold, color: rgb(GOLD.r, GOLD.g, GOLD.b) })
      page.drawText(truncate(row[1][1], 250, 11, false), { x: M + 250, y: y - 13, size: 11, font: helv, color: rgb(INK.r, INK.g, INK.b) })
      y -= 34
    }

    // ── Final grade banner ──
    y -= 8
    const bannerH = 64
    page.drawRectangle({ x: M, y: y - bannerH, width: PAGE_W - 2 * M, height: bannerH, color: rgb(CREAM.r, CREAM.g, CREAM.b), borderColor: rgb(GOLD.r, GOLD.g, GOLD.b), borderWidth: 1.2 })
    const finalPct = gradebook.finalGrade?.percentage ?? gradebook.runningTotal?.percentage ?? 0
    const finalLetter = gradebook.finalGrade?.letter ?? gradebook.runningTotal?.letter ?? calculateLetterGrade(finalPct)
    page.drawText('FINAL COURSE GRADE', { x: M + 20, y: y - 24, size: 8.5, font: helvBold, color: rgb(MAROON.r, MAROON.g, MAROON.b) })
    page.drawText(`${finalPct.toFixed(1)}% · ${getGradeLabel(finalLetter)}`, { x: M + 20, y: y - 46, size: 13, font: helvBold, color: rgb(INK.r, INK.g, INK.b) })
    page.drawText(`${finalLetter}`, { x: PAGE_W - M - 130, y: y - 52, size: 40, font: timesBold, color: rgb(MAROON.r, MAROON.g, MAROON.b) })
    if (gradebook.finalGrade?.certificateNumber) {
      page.drawText(`Certificate No. ${gradebook.finalGrade.certificateNumber}`, { x: M + 20, y: y - bannerH + 10, size: 8, font: helv, color: rgb(SOFT.r, SOFT.g, SOFT.b) })
    }
    y -= bannerH + 26

    // ── Assessment table ──
    page.drawText('ACADEMIC PERFORMANCE BY MODULE', { x: M, y, size: 10, font: helvBold, color: rgb(MAROON.r, MAROON.g, MAROON.b) })
    y -= 12

    const R = PAGE_W - M // table right edge
    const colX = { grade: R - 200, range: R - 148, pct: R - 92, letter: R - 44 }
    const tableHeaderY = y
    page.drawRectangle({ x: M, y: tableHeaderY - 18, width: PAGE_W - 2 * M, height: 20, color: rgb(MAROON.r, MAROON.g, MAROON.b) })
    page.drawText('ASSESSMENT', { x: M + 10, y: tableHeaderY - 13, size: 8, font: helvBold, color: rgb(1, 1, 1) })
    page.drawText('GRADE', { x: colX.grade, y: tableHeaderY - 13, size: 8, font: helvBold, color: rgb(1, 1, 1) })
    page.drawText('RANGE', { x: colX.range, y: tableHeaderY - 13, size: 8, font: helvBold, color: rgb(1, 1, 1) })
    page.drawText('PERCENT', { x: colX.pct, y: tableHeaderY - 13, size: 8, font: helvBold, color: rgb(1, 1, 1) })
    page.drawText('LETTER', { x: colX.letter, y: tableHeaderY - 13, size: 8, font: helvBold, color: rgb(1, 1, 1) })
    y -= 18

    const drawHeaderOnNewPage = () => {
      page = pdf.addPage([PAGE_W, PAGE_H])
      drawWatermark(page)
      y = PAGE_H - 60
      page.drawRectangle({ x: M, y: y - 16, width: PAGE_W - 2 * M, height: 20, color: rgb(MAROON.r, MAROON.g, MAROON.b) })
      page.drawText('ACADEMIC PERFORMANCE BY MODULE (CONTINUED)', { x: M + 10, y: y - 11, size: 8, font: helvBold, color: rgb(1, 1, 1) })
      page.drawText('GRADE', { x: colX.grade, y: y - 11, size: 8, font: helvBold, color: rgb(1, 1, 1) })
      page.drawText('RANGE', { x: colX.range, y: y - 11, size: 8, font: helvBold, color: rgb(1, 1, 1) })
      page.drawText('PERCENT', { x: colX.pct, y: y - 11, size: 8, font: helvBold, color: rgb(1, 1, 1) })
      page.drawText('LETTER', { x: colX.letter, y: y - 11, size: 8, font: helvBold, color: rgb(1, 1, 1) })
      y -= 16
    }

    for (const mod of gradebook.modules) {
      if (y < 170) drawHeaderOnNewPage()

      // Module row (shaded)
      page.drawRectangle({ x: M, y: y - 17, width: PAGE_W - 2 * M, height: 18, color: rgb(0.93, 0.885, 0.83) })
      page.drawText(truncate(mod.moduleTitle.toUpperCase(), 260, 8.5, true), { x: M + 10, y: y - 12, size: 8.5, font: helvBold, color: rgb(MAROON.r, MAROON.g, MAROON.b) })
      page.drawText(mod.percentage !== null ? `Module grade: ${mod.percentage.toFixed(1)}%  (${mod.letter})` : 'No graded assessments', {
        x: M + 280,
        y: y - 12,
        size: 8.5,
        font: helvBold,
        color: rgb(MAROON.r, MAROON.g, MAROON.b),
      })
      y -= 17

      for (const item of mod.items) {
        if (y < 150) drawHeaderOnNewPage()
        const kindLabel = item.type === 'final_exam' ? 'FINAL EXAM' : item.type === 'assignment' ? 'ASSIGNMENT' : 'QUIZ'
        page.drawText(kindLabel, { x: M + 18, y: y - 12, size: 6.5, font: helvBold, color: rgb(GOLD.r, GOLD.g, GOLD.b) })
        page.drawText(truncate(item.name, 250, 9.5, false), { x: M + 70, y: y - 12, size: 9.5, font: helv, color: rgb(INK.r, INK.g, INK.b) })
        const graded = item.graded && item.percentage !== null
        page.drawText(graded ? `${item.bestScore}/${item.maxPoints}` : '—', { x: colX.grade, y: y - 12, size: 9.5, font: helv, color: rgb(INK.r, INK.g, INK.b) })
        page.drawText(`0–${item.maxPoints}`, { x: colX.range, y: y - 12, size: 9.5, font: helv, color: rgb(SOFT.r, SOFT.g, SOFT.b) })
        page.drawText(graded ? `${item.percentage!.toFixed(1)}%` : '—', { x: colX.pct, y: y - 12, size: 9.5, font: helv, color: rgb(INK.r, INK.g, INK.b) })
        page.drawText(graded ? item.letter! : '—', { x: colX.letter, y: y - 12, size: 9.5, font: helvBold, color: graded ? rgb(MAROON.r, MAROON.g, MAROON.b) : rgb(SOFT.r, SOFT.g, SOFT.b) })
        y -= 17
      }
      y -= 4
    }

    // Course total row
    if (y < 120) drawHeaderOnNewPage()
    page.drawRectangle({ x: M, y: y - 20, width: PAGE_W - 2 * M, height: 21, color: rgb(GOLD.r, GOLD.g, GOLD.b), opacity: 0.25, borderColor: rgb(GOLD.r, GOLD.g, GOLD.b), borderWidth: 1 })
    page.drawText('COURSE TOTAL', { x: M + 10, y: y - 15, size: 9.5, font: helvBold, color: rgb(MAROON.r, MAROON.g, MAROON.b) })
    page.drawText(`${finalPct.toFixed(1)}%`, { x: colX.pct, y: y - 15, size: 9.5, font: helvBold, color: rgb(MAROON.r, MAROON.g, MAROON.b) })
    page.drawText(`${finalLetter}`, { x: colX.letter, y: y - 15, size: 9.5, font: helvBold, color: rgb(MAROON.r, MAROON.g, MAROON.b) })
    y -= 34

    // ── Grading scale legend (official DreamCraft grading system) ──
    // Keep enough room for the grading scale AND the signature block below.
    if (y < 272) {
      page = pdf.addPage([PAGE_W, PAGE_H])
      drawWatermark(page)
      y = PAGE_H - 90
    }
    page.drawText('DREAMCRAFT CHRISTIAN INSTITUTE GRADING SYSTEM', { x: M, y, size: 8.5, font: helvBold, color: rgb(MAROON.r, MAROON.g, MAROON.b) })
    y -= 14
    const perRow = 4
    for (let i = 0; i < GRADE_SCALE.length; i += perRow) {
      const slice = GRADE_SCALE.slice(i, i + perRow)
      const parts = slice.map((s) => `${s.grade} ${s.range} (${s.label})`)
      page.drawText(parts.join('    '), { x: M, y, size: 8, font: helv, color: rgb(SOFT.r, SOFT.g, SOFT.b) })
      y -= 13
    }

    // ── Official signature block — Director of Education (auto-signed, no seal) ──
    if (y < 210) {
      page = pdf.addPage([PAGE_W, PAGE_H])
      drawWatermark(page)
      y = PAGE_H - 90
    }
    y -= 18
    page.drawRectangle({ x: M, y, width: PAGE_W - 2 * M, height: 1, color: rgb(GOLD.r, GOLD.g, GOLD.b) })

    const SIG_LINE_W = 216
    const sigLineY = y - 76
    if (signatureImg) {
      // Embedded admin-uploaded signature image sits above the line
      const maxW = 200
      const maxH = 54
      const scale = Math.min(maxW / signatureImg.width, maxH / signatureImg.height, 1)
      const w = signatureImg.width * scale
      const h = signatureImg.height * scale
      page.drawImage(signatureImg, { x: M + 4, y: sigLineY + 6, width: w, height: h })
    } else if (scriptFont) {
      // Automated system signature — handwriting-style script of the director's name
      const sigInk = rgb(0.23, 0.1, 0.1)
      let sigSize = 30
      let nameWidth = scriptFont.widthOfTextAtSize(signatureName, sigSize)
      while (nameWidth > SIG_LINE_W + 30 && sigSize > 14) {
        sigSize -= 2
        nameWidth = scriptFont.widthOfTextAtSize(signatureName, sigSize)
      }
      page.drawText(signatureName, { x: M + 4, y: sigLineY + 12, size: sigSize, font: scriptFont, color: sigInk })
    } else {
      // Fallback: formal italic (script font unavailable)
      page.drawText(signatureName, { x: M + 4, y: sigLineY + 12, size: 13, font: timesItalic, color: rgb(INK.r, INK.g, INK.b) })
    }
    // Signature line + caption
    page.drawRectangle({ x: M, y: sigLineY, width: SIG_LINE_W, height: 1, color: rgb(INK.r, INK.g, INK.b) })
    page.drawText(signatureTitle.toUpperCase(), { x: M, y: sigLineY - 13, size: 8.5, font: helvBold, color: rgb(MAROON.r, MAROON.g, MAROON.b) })
    if (signatureTitle.toUpperCase() !== 'DREAMCRAFT CHRISTIAN INSTITUTE') {
      page.drawText('DreamCraft Christian Institute', { x: M, y: sigLineY - 25, size: 7.5, font: helv, color: rgb(SOFT.r, SOFT.g, SOFT.b) })
    }

    // Right column — issue date
    const issueDate = fmtDate(new Date())
    page.drawText('DATE ISSUED', { x: M + 270, y: y - 20, size: 7.5, font: helvBold, color: rgb(GOLD.r, GOLD.g, GOLD.b) })
    page.drawText(issueDate, { x: M + 270, y: y - 35, size: 10, font: helv, color: rgb(INK.r, INK.g, INK.b) })
    page.drawText('OFFICE OF THE DIRECTOR OF EDUCATION', { x: M + 270, y: y - 49, size: 7, font: helvBold, color: rgb(SOFT.r, SOFT.g, SOFT.b) })

    // Automated-signature microcopy
    page.drawText(`Digitally signed by DreamCraft LMS on ${issueDate}`, {
      x: M, y: sigLineY - 42, size: 7.5, font: helv, color: rgb(SOFT.r, SOFT.g, SOFT.b),
    })

    // ── Footer ──
    const footY = 56
    page.drawRectangle({ x: 0, y: footY + 18, width: PAGE_W, height: 1.4, color: rgb(GOLD.r, GOLD.g, GOLD.b) })
    page.drawText('This transcript was generated automatically by DreamCraft LMS from verified course records.', {
      x: M, y: footY + 6, size: 7.5, font: helv, color: rgb(SOFT.r, SOFT.g, SOFT.b),
    })
    page.drawText(`Generated ${new Date().toLocaleDateString('en-US', { year: 'numeric', month: 'long', day: 'numeric' })} · DreamCraft Christian Institute — Free Online Christian Education`, {
      x: M, y: footY - 6, size: 7.5, font: helv, color: rgb(GOLD.r, GOLD.g, GOLD.b),
    })

    const bytes = await pdf.save()
    const fileName = `transcript-${(gradebook.finalGrade?.certificateNumber || gradebook.courseId).replace(/[^\w-]/g, '')}.pdf`

    return new NextResponse(Buffer.from(bytes), {
      status: 200,
      headers: {
        'Content-Type': 'application/pdf',
        'Content-Disposition': `${download ? 'attachment' : 'inline'}; filename="${fileName}"`,
        'Cache-Control': 'no-store',
      },
    })
  } catch (error) {
    console.error('Error generating transcript PDF:', error)
    return NextResponse.json({ error: 'Failed to generate transcript PDF' }, { status: 500 })
  }
}
