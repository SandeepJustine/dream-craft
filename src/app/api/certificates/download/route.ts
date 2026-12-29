import { NextRequest, NextResponse } from 'next/server'
import { db } from '@/lib/db'
import { jsPDF } from 'jspdf'
import fs from 'fs'
import path from 'path'

function calculateLetterGrade(percentage: number): string {
  if (percentage >= 97) return 'A+'
  if (percentage >= 93) return 'A'
  if (percentage >= 90) return 'A-'
  if (percentage >= 87) return 'B+'
  if (percentage >= 83) return 'B'
  if (percentage >= 80) return 'B-'
  if (percentage >= 77) return 'C+'
  if (percentage >= 73) return 'C'
  if (percentage >= 70) return 'C-'
  if (percentage >= 67) return 'D+'
  if (percentage >= 63) return 'D'
  if (percentage >= 60) return 'D-'
  return 'F'
}

function getGradeLabel(grade: string): string {
  if (grade.startsWith('A')) return 'Distinction'
  if (grade.startsWith('B')) return 'Merit'
  if (grade.startsWith('C')) return 'Pass'
  if (grade.startsWith('D')) return 'Conditional Pass'
  return 'Fail'
}

/**
 * Convert a base64 data URL to a Buffer
 */
function dataUrlToBuffer(dataUrl: string): Buffer | null {
  try {
    const matches = dataUrl.match(/^data:image\/\w+;base64,(.+)$/)
    if (!matches || !matches[1]) return null
    return Buffer.from(matches[1], 'base64')
  } catch {
    return null
  }
}

/**
 * Get the image type from a data URL
 */
function getImageType(dataUrl: string): string {
  const match = dataUrl.match(/^data:image\/(\w+);base64,/)
  return match?.[1]?.toUpperCase() || 'PNG'
}

/**
 * Brand colours for DreamCraft Christian Institute
 * Dark Brown:   #4A1E1E  -> rgb(74, 30, 30)
 * Golden Brown: #C19A6B  -> rgb(193, 154, 107)
 * Cream:        #F5F0E6  -> rgb(245, 240, 230)
 */
const BRAND = {
  darkBrown: [74, 30, 30] as [number, number, number],
  goldenBrown: [193, 154, 107] as [number, number, number],
  cream: [245, 240, 230] as [number, number, number],
  creamLight: [252, 249, 242] as [number, number, number],
  goldDeep: [154, 112, 58] as [number, number, number],
  goldLight: [222, 198, 162] as [number, number, number],
  textMuted: [107, 99, 92] as [number, number, number],
  textDark: [44, 28, 22] as [number, number, number],
}

export async function GET(request: NextRequest) {
  try {
    const certificateId = request.nextUrl.searchParams.get('certificateId')
    const isOfficial = request.nextUrl.searchParams.get('official') === 'true'
    if (!certificateId) {
      return NextResponse.json({ error: 'certificateId is required' }, { status: 400 })
    }

    const certificate = await db.certificate.findUnique({
      where: { id: certificateId },
      include: {
        user: { select: { id: true, name: true, email: true } },
        enrollment: {
          select: {
            // Course-completion date — shown as the Issued date on the PDF
            completedAt: true,
            course: {
              select: { id: true, title: true, category: true, level: true, duration: true, instructor: true },
            },
          },
        },
        officialOrder: true,
      },
    })

    if (!certificate) {
      return NextResponse.json({ error: 'Certificate not found' }, { status: 404 })
    }

    // If requesting official certificate, verify the order is approved
    if (isOfficial && (!certificate.officialOrder || certificate.officialOrder.status !== 'approved')) {
      return NextResponse.json({ error: 'Official certificate not yet approved. Please wait for payment verification.' }, { status: 403 })
    }

    // Load certificate settings (signature, seal, director info)
    const settingKeys = ['certificate_signature', 'certificate_seal', 'certificate_director_name', 'certificate_director_title']
    const settings = await db.siteSetting.findMany({
      where: { key: { in: settingKeys } },
    })
    const settingsMap = Object.fromEntries(settings.map((s) => [s.key, s.value]))
    const signatureDataUrl = settingsMap['certificate_signature'] || null
    const sealDataUrl = settingsMap['certificate_seal'] || null
    const directorName = settingsMap['certificate_director_name'] || 'Director of Education'
    const directorTitle = settingsMap['certificate_director_title'] || ''

    const course = certificate.enrollment?.course
    const studentName = certificate.user?.name || 'Student'
    const courseTitle = course?.title || 'Course'
    const letterGrade = certificate.letterGrade || calculateLetterGrade(certificate.finalGrade)
    const gradeLabel = getGradeLabel(letterGrade)
    const certNumber = certificate.certificateNumber
    const certType = certificate.type || 'certificate'
    // Official certificates: "Certificate in Ministry" / "Diploma in Ministry" / "Degree in Ministry" / "Certificate in Life Coaching"
    // Completion certificates: "Certificate of Completion"
    const certTitle = isOfficial
      ? (certType === 'degree'
          ? 'Degree in Ministry'
          : certType === 'diploma'
            ? 'Diploma in Ministry'
            : certType === 'life_coaching'
              ? 'Certificate in Life Coaching'
              : 'Certificate in Ministry')
      : 'Certificate of Completion'
    // The Issued date printed on the certificate must be the day the
    // student COMPLETED the entire course — not the day the certificate
    // record was claimed/generated. Fall back to the stored issuedAt for
    // old rows that never had an enrollment completion date.
    const issuedDate = new Date(
      certificate.enrollment?.completedAt ?? certificate.issuedAt
    ).toLocaleDateString('en-US', {
      year: 'numeric',
      month: 'long',
      day: 'numeric',
    })

    // Load the institute logo from the public folder for use as a faint watermark
    let logoBuffer: Buffer | null = null
    try {
      const logoPath = path.join(process.cwd(), 'public', 'logo.png')
      if (fs.existsSync(logoPath)) {
        logoBuffer = fs.readFileSync(logoPath)
      }
    } catch (logoErr) {
      console.error('Failed to load logo for watermark:', logoErr)
    }

    // Create landscape A4 PDF
    const pdf = new jsPDF({
      orientation: 'landscape',
      unit: 'mm',
      format: 'a4',
    })

    const pageW = 297
    const pageH = 210
    const cx = pageW / 2

    // ===== BACKGROUND — cream base =====
    pdf.setFillColor(...BRAND.cream)
    pdf.rect(0, 0, pageW, pageH, 'F')

    // subtle lighter inner panel
    pdf.setFillColor(...BRAND.creamLight)
    pdf.rect(12, 12, pageW - 24, pageH - 24, 'F')

    // ===== FAINT LOGO WATERMARK (behind everything) =====
    // Place a large, very faint version of the institute crest in the centre so
    // it sits behind the certificate text without overpowering it.
    if (logoBuffer) {
      try {
        const wmSize = 130 // mm — large enough to sit behind the main text block
        const wmX = cx - wmSize / 2
        const wmY = pageH / 2 - wmSize / 2 - 3
        // Set a low opacity so the crest reads as a watermark, not a foreground image.
        // jsPDF's GState is a factory method on the instance (not a constructor).
        const watermarkGState = (pdf as unknown as { GState: (p: { opacity: number }) => unknown }).GState({ opacity: 0.12 })
        pdf.setGState(watermarkGState as never)
        // addImage accepts a Uint8Array/Buffer directly (addImageFile does not exist in jsPDF 4.x)
        pdf.addImage(new Uint8Array(logoBuffer), 'PNG', wmX, wmY, wmSize, wmSize)
        // restore full opacity for all subsequent drawing
        const fullGState = (pdf as unknown as { GState: (p: { opacity: number }) => unknown }).GState({ opacity: 1 })
        pdf.setGState(fullGState as never)
      } catch (wmErr) {
        console.error('Failed to add logo watermark to PDF:', wmErr)
        // make sure opacity is reset even if the image failed
        try {
          const resetGState = (pdf as unknown as { GState: (p: { opacity: number }) => unknown }).GState({ opacity: 1 })
          pdf.setGState(resetGState as never)
        } catch {
          /* ignore */
        }
      }
    }

    // ===== OUTER DARK-BROWN BORDER (thick) =====
    pdf.setDrawColor(...BRAND.darkBrown)
    pdf.setLineWidth(3)
    pdf.rect(4, 4, pageW - 8, pageH - 8)

    // ===== GOLDEN-BROWN MIDDLE BORDER =====
    pdf.setDrawColor(...BRAND.goldenBrown)
    pdf.setLineWidth(1.5)
    pdf.rect(9, 9, pageW - 18, pageH - 18)

    // ===== INNER THIN GOLD BORDER =====
    pdf.setDrawColor(...BRAND.goldDeep)
    pdf.setLineWidth(0.4)
    pdf.rect(13, 13, pageW - 26, pageH - 26)

    // ===== ORNATE CORNER FLOURISHES =====
    const drawCornerFlourish = (originX: number, originY: number, flipX: boolean, flipY: boolean) => {
      const sx = flipX ? -1 : 1
      const sy = flipY ? -1 : 1
      pdf.setDrawColor(...BRAND.goldDeep)
      pdf.setLineWidth(1.2)
      // L-shaped corner accent
      pdf.line(originX, originY, originX + sx * 14, originY)
      pdf.line(originX, originY, originX, originY + sy * 14)
      // inner gold highlight
      pdf.setDrawColor(...BRAND.goldenBrown)
      pdf.setLineWidth(0.5)
      pdf.line(originX + sx * 3, originY + sy * 3, originX + sx * 10, originY + sy * 3)
      pdf.line(originX + sx * 3, originY + sy * 3, originX + sx * 3, originY + sy * 10)
      // small ornamental dot
      pdf.setFillColor(...BRAND.goldDeep)
      pdf.circle(originX + sx * 6, originY + sy * 6, 0.8, 'F')
    }

    const cornerInset = 16
    drawCornerFlourish(cornerInset, cornerInset, false, false) // top-left
    drawCornerFlourish(pageW - cornerInset, cornerInset, true, false) // top-right
    drawCornerFlourish(cornerInset, pageH - cornerInset, false, true) // bottom-left
    drawCornerFlourish(pageW - cornerInset, pageH - cornerInset, true, true) // bottom-right

    // ===== DECORATIVE DIAMOND + LINE SEPARATOR =====
    const drawDiamondSep = (y: number, width: number) => {
      const startX = (pageW - width) / 2
      const endX = startX + width
      pdf.setDrawColor(...BRAND.goldenBrown)
      pdf.setLineWidth(0.4)
      // left line
      pdf.line(startX, y, cx - 4, y)
      // right line
      pdf.line(cx + 4, y, endX, y)
      // centre diamond
      pdf.setFillColor(...BRAND.goldDeep)
      pdf.triangle(cx, y - 2, cx - 2, y, cx, y + 2, 'F')
      pdf.triangle(cx, y - 2, cx + 2, y, cx, y + 2, 'F')
      // small flanking dots
      pdf.setFillColor(...BRAND.goldenBrown)
      pdf.circle(startX - 1.5, y, 0.6, 'F')
      pdf.circle(endX + 1.5, y, 0.6, 'F')
    }

    // ===== INSTITUTION NAME =====
    pdf.setFont('times', 'bold')
    pdf.setFontSize(20)
    pdf.setTextColor(...BRAND.darkBrown)
    pdf.text('DREAMCRAFT CHRISTIAN INSTITUTE', cx, 38, { align: 'center' })

    drawDiamondSep(45, 140)

    // ===== CERTIFICATE TITLE =====
    pdf.setFont('times', 'bolditalic')
    pdf.setFontSize(34)
    pdf.setTextColor(...BRAND.darkBrown)
    pdf.text(certTitle, cx, 60, { align: 'center' })

    // ===== SUBTITLE =====
    pdf.setFont('times', 'italic')
    pdf.setFontSize(11)
    pdf.setTextColor(...BRAND.textMuted)
    pdf.text('This is to certify that', cx, 70, { align: 'center' })

    // ===== STUDENT NAME =====
    pdf.setFont('times', 'bolditalic')
    pdf.setFontSize(32)
    pdf.setTextColor(...BRAND.textDark)
    pdf.text(studentName.toUpperCase(), cx, 84, { align: 'center' })

    // decorative underline beneath the student name
    const nameW = pdf.getTextWidth(studentName.toUpperCase())
    const ulW = Math.min(nameW + 24, 170)
    pdf.setDrawColor(...BRAND.goldenBrown)
    pdf.setLineWidth(0.6)
    pdf.line((pageW - ulW) / 2, 87, (pageW + ulW) / 2, 87)
    // tiny centre diamond on the underline
    pdf.setFillColor(...BRAND.goldDeep)
    pdf.triangle(cx, 85.8, cx - 1.5, 87, cx, 88.2, 'F')
    pdf.triangle(cx, 85.8, cx + 1.5, 87, cx, 88.2, 'F')

    // ===== DESCRIPTION =====
    pdf.setFont('times', 'italic')
    pdf.setFontSize(12)
    pdf.setTextColor(...BRAND.textMuted)
    pdf.text('has successfully completed the course of study', cx, 96, { align: 'center' })

    // ===== COURSE TITLE =====
    pdf.setFont('times', 'bolditalic')
    pdf.setFontSize(22)
    pdf.setTextColor(...BRAND.darkBrown)
    pdf.text(courseTitle, cx, 108, { align: 'center' })

    // ===== GRADE PANEL =====
    // A subtle gold-bordered pill containing only the Final Score and the Grade,
    // both centred so they fit neatly inside the rectangle.
    const gradeY = 122
    const gradeBoxW = 110
    const gradeBoxH = 14
    const gradeBoxX = cx - gradeBoxW / 2
    pdf.setFillColor(...BRAND.creamLight)
    pdf.setDrawColor(...BRAND.goldenBrown)
    pdf.setLineWidth(0.4)
    pdf.roundedRect(gradeBoxX, gradeY - 7, gradeBoxW, gradeBoxH, 2, 2, 'FD')

    // two columns: left = Final Score, right = Grade
    const scoreColX = cx - 26
    const gradeColX = cx + 26

    // subtle vertical divider between the two columns
    pdf.setDrawColor(...BRAND.goldLight)
    pdf.setLineWidth(0.3)
    pdf.line(cx, gradeY - 4, cx, gradeY + 4)

    // Final Score (left column, centred)
    pdf.setFont('times', 'bold')
    pdf.setFontSize(15)
    pdf.setTextColor(...BRAND.darkBrown)
    pdf.text(`${certificate.finalGrade}%`, scoreColX, gradeY + 1, { align: 'center' })

    pdf.setFont('times', 'italic')
    pdf.setFontSize(9)
    pdf.setTextColor(...BRAND.textMuted)
    pdf.text('Final Score', scoreColX, gradeY + 5, { align: 'center' })

    // Grade (right column, centred)
    pdf.setFont('times', 'bold')
    pdf.setFontSize(15)
    pdf.setTextColor(...BRAND.darkBrown)
    pdf.text(letterGrade, gradeColX, gradeY + 1, { align: 'center' })

    pdf.setFont('times', 'italic')
    pdf.setFontSize(9)
    pdf.setTextColor(...BRAND.textMuted)
    pdf.text(`Grade • ${gradeLabel}`, gradeColX, gradeY + 5, { align: 'center' })

    // ===== BOTTOM SEPARATOR =====
    drawDiamondSep(138, 120)

    // ===== DATE AND CERT NUMBER =====
    pdf.setFont('times', 'italic')
    pdf.setFontSize(10)
    pdf.setTextColor(...BRAND.textMuted)
    pdf.text(`Issued on ${issuedDate}`, cx - 38, 146)

    pdf.setFont('times', 'bold')
    pdf.setTextColor(...BRAND.goldDeep)
    pdf.text('|', cx, 146)

    pdf.setFont('courier', 'bold')
    pdf.setFontSize(10)
    pdf.setTextColor(...BRAND.darkBrown)
    pdf.text(certNumber, cx + 4, 146)

    // ===== SIGNATURE & SEAL AREA =====
    // Director Signature (left side)
    const sigCenterX = cx - 48
    const sigLineY = 172

    if (signatureDataUrl) {
      try {
        const sigBuffer = dataUrlToBuffer(signatureDataUrl)
        const sigType = getImageType(signatureDataUrl)
        if (sigBuffer) {
          // Place signature image above the line, centered
          const sigW = 45 // width in mm
          const sigH = 15 // height in mm
          const sigX = sigCenterX - sigW / 2
          const sigY = sigLineY - sigH - 1
          pdf.addImage(new Uint8Array(sigBuffer), sigType, sigX, sigY, sigW, sigH)
        }
      } catch (sigErr) {
        console.error('Failed to add signature to PDF:', sigErr)
      }
    }

    // Signature line
    pdf.setDrawColor(...BRAND.goldDeep)
    pdf.setLineWidth(0.4)
    pdf.line(sigCenterX - 30, sigLineY, sigCenterX + 30, sigLineY)

    // Director name & title under signature
    pdf.setFont('times', 'bold')
    pdf.setFontSize(9)
    pdf.setTextColor(...BRAND.darkBrown)
    pdf.text(directorName, sigCenterX, sigLineY + 4, { align: 'center' })
    if (directorTitle) {
      pdf.setFont('times', 'italic')
      pdf.setFontSize(8)
      pdf.setTextColor(...BRAND.textMuted)
      pdf.text(directorTitle, sigCenterX, sigLineY + 7.5, { align: 'center' })
    }

    // Institute Seal (right side)
    const sealCenterX = cx + 48
    const sealLineY = 172

    if (sealDataUrl) {
      try {
        const sealBuffer = dataUrlToBuffer(sealDataUrl)
        const sealType = getImageType(sealDataUrl)
        if (sealBuffer) {
          // Place seal image above the line, centered
          const sealSize = 22 // width & height in mm (circular seal)
          const sealX = sealCenterX - sealSize / 2
          const sealY = sealLineY - sealSize - 1
          pdf.addImage(new Uint8Array(sealBuffer), sealType, sealX, sealY, sealSize, sealSize)
        }
      } catch (sealErr) {
        console.error('Failed to add seal to PDF:', sealErr)
      }
    } else {
      // No seal image uploaded yet — leave the seal section blank so the
      // seal uploaded from the admin Settings can appear here later.
    }

    // Seal line
    pdf.setDrawColor(...BRAND.goldDeep)
    pdf.setLineWidth(0.4)
    pdf.line(sealCenterX - 30, sealLineY, sealCenterX + 30, sealLineY)

    pdf.setFont('times', 'italic')
    pdf.setFontSize(8)
    pdf.setTextColor(...BRAND.textMuted)
    pdf.text('Official Institute Seal', sealCenterX, sealLineY + 4, { align: 'center' })

    // ===== CENTRE EMBLEM BETWEEN SIGNATURE & SEAL (small decorative star) =====
    pdf.setFillColor(...BRAND.goldDeep)
    pdf.circle(cx, sealLineY - 6, 1.2, 'F')
    pdf.setFillColor(...BRAND.goldenBrown)
    pdf.circle(cx, sealLineY - 6, 0.6, 'F')

    // ===== VERIFICATION TEXT =====
    pdf.setFont('times', 'italic')
    pdf.setFontSize(7.5)
    pdf.setTextColor(...BRAND.textMuted)
    pdf.text(`Verify authenticity at dreamcraftinstitute.org/verify/${certNumber}`, cx, 188, { align: 'center' })

    // tiny brand footer line
    pdf.setDrawColor(...BRAND.goldenBrown)
    pdf.setLineWidth(0.3)
    pdf.line(cx - 30, 191, cx + 30, 191)
    pdf.setFont('times', 'italic')
    pdf.setFontSize(6.5)
    pdf.setTextColor(...BRAND.goldDeep)
    pdf.text('DreamCraft Christian Institute  •  Malawi', cx, 194, { align: 'center' })

    // ===== GENERATE AND RETURN =====
    const pdfBuffer = Buffer.from(pdf.output('arraybuffer'))
    const fileName = isOfficial
      ? (certType === 'degree'
          ? `DreamCraft_Degree_in_Ministry_${certNumber}.pdf`
          : certType === 'diploma'
            ? `DreamCraft_Diploma_in_Ministry_${certNumber}.pdf`
            : certType === 'life_coaching'
              ? `DreamCraft_Certificate_in_Life_Coaching_${certNumber}.pdf`
              : `DreamCraft_Certificate_in_Ministry_${certNumber}.pdf`)
      : `DreamCraft_Completion_Certificate_${certNumber}.pdf`

    return new NextResponse(pdfBuffer, {
      status: 200,
      headers: {
        'Content-Type': 'application/pdf',
        'Content-Disposition': `attachment; filename="${fileName}"`,
        'Content-Length': pdfBuffer.length.toString(),
      },
    })
  } catch (error) {
    console.error('Error generating certificate PDF:', error)
    return NextResponse.json({ error: 'Failed to generate PDF' }, { status: 500 })
  }
}
