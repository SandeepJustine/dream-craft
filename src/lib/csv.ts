/**
 * csv.ts — tiny CSV helpers shared by the admin + instructor dashboards.
 *
 * Used by:
 *   - src/components/lms/AdminDashboard.tsx     (Users export + per-course
 *     "Students CSV" export on the Courses page)
 *   - src/components/lms/InstructorDashboard.tsx (Students page export)
 *   - src/app/api/instructor/students-export/route.ts (server-side CSV)
 *
 * Output follows RFC 4180: cells containing quotes / commas / newlines are
 * double-quoted (quotes doubled), rows end with CRLF. A UTF-8 BOM is
 * prepended so Excel opens the file with correct encoding (names like
 * "Chikondi Mwale" or "応答" render instead of mojibake).
 */

export type CSVCell = string | number | null | undefined

/** Escape a single CSV cell (RFC 4180). null/undefined → empty cell. */
function csvEscape(value: CSVCell): string {
  if (value === null || value === undefined) return ''
  const s = typeof value === 'number' ? String(value) : value
  if (/[",\r\n]/.test(s)) return `"${s.replace(/"/g, '""')}"`
  return s
}

/**
 * Build a complete CSV document from headers + rows.
 * The returned string includes the UTF-8 BOM and CRLF line endings.
 */
export function buildCSV(headers: string[], rows: CSVCell[][]): string {
  const lines = [
    headers.map(csvEscape).join(','),
    ...rows.map((row) => row.map(csvEscape).join(',')),
  ]
  return '\uFEFF' + lines.join('\r\n') + '\r\n'
}

/** Trigger a browser download of a CSV string. Client-side only. */
export function downloadCSVFile(filename: string, csv: string): void {
  const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' })
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = filename
  document.body.appendChild(a)
  a.click()
  document.body.removeChild(a)
  URL.revokeObjectURL(url)
}

/** Format an ISO date as "YYYY-MM-DD HH:mm" (local time). '' when empty/invalid. */
export function csvDateTime(iso?: string | null): string {
  if (!iso) return ''
  const d = new Date(iso)
  if (isNaN(d.getTime())) return ''
  const pad = (n: number) => String(n).padStart(2, '0')
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}`
}

/** Today as "YYYY-MM-DD" — used in export filenames. */
export function csvToday(): string {
  const d = new Date()
  const pad = (n: number) => String(n).padStart(2, '0')
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`
}

/** "Foundations of Christian Faith" → "foundations-of-christian-faith" (≤40 chars). */
export function slugify(text: string): string {
  return (
    text
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '')
      .slice(0, 40) || 'export'
  )
}
