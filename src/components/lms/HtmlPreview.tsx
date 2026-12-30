'use client'

import React, { useEffect, useRef, useState } from 'react'

interface HtmlPreviewProps {
  html: string
  title: string
}

const MIN_HEIGHT = 120

/**
 * Renders author-pasted HTML, styles included, isolated from the app's CSS.
 *
 * Security: the sandbox must never include `allow-scripts`. `allow-same-origin`
 * is only there so the parent can measure the content height, and combining the
 * two would let the pasted page reach the LMS session.
 */
export function HtmlPreview({ html, title }: HtmlPreviewProps) {
  const frameRef = useRef<HTMLIFrameElement>(null)
  const observerRef = useRef<ResizeObserver | null>(null)
  const [height, setHeight] = useState(MIN_HEIGHT)

  const measure = () => {
    const body = frameRef.current?.contentDocument?.body
    if (!body) return
    observerRef.current?.disconnect()
    // The body, unlike the root element, can shrink below the iframe's height
    const update = () => {
      const style = body.ownerDocument.defaultView?.getComputedStyle(body)
      const margins = style ? parseFloat(style.marginTop) + parseFloat(style.marginBottom) : 0
      setHeight(Math.max(MIN_HEIGHT, Math.ceil(body.scrollHeight + margins)))
    }
    observerRef.current = new ResizeObserver(update)
    observerRef.current.observe(body)
    update()
  }

  useEffect(() => {
    // The frame may have finished loading before hydration attached onLoad
    measure()
    return () => observerRef.current?.disconnect()
  }, [])

  // Links open in a new tab instead of navigating inside the frame
  const base = '<base target="_blank">'
  const doctype = /^\s*<!DOCTYPE[^>]*>/i.exec(html)?.[0] ?? '<!DOCTYPE html>'
  const srcDoc = doctype + base + html.replace(/^\s*<!DOCTYPE[^>]*>/i, '')

  return (
    <iframe
      ref={frameRef}
      title={title}
      srcDoc={srcDoc}
      sandbox="allow-same-origin allow-popups allow-popups-to-escape-sandbox"
      referrerPolicy="no-referrer"
      onLoad={measure}
      className="my-4 block w-full rounded-lg border bg-white last:mb-0"
      style={{ height }}
    />
  )
}
