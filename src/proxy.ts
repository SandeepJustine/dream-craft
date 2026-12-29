import { NextRequest, NextResponse } from 'next/server'

/**
 * Guarantees that archive files served from public/ (e.g. the downloadable
 * source-code zips: /dreamcraft-lms-today-updates.zip, /dreamcraft-lms-full-code.zip)
 * are always treated as downloads by the browser.
 *
 * Headers set on NextResponse.next() are merged into the final response —
 * including for static files served from public/ — so adding
 * "Content-Disposition: attachment" here makes every *.zip request download
 * reliably, even when opened from the sandbox preview panel or an <a> tag.
 */
export default function proxy(request: NextRequest) {
  const response = NextResponse.next()

  if (request.nextUrl.pathname.toLowerCase().endsWith('.zip')) {
    response.headers.set('Content-Disposition', 'attachment')
  }

  return response
}

export const config = {
  matcher: ['/((?!_next/static|_next/image|favicon.ico).*)'],
}
