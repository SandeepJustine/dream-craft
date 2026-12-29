'use client'

// ─── RichTextEditor ────────────────────────────────────────────────────────────
//
// A professional WYSIWYG editor for course / module / quiz descriptions,
// announcements and forum posts.
// Formatting toolbar: undo/redo, block type (paragraph · H1–H3 · quote),
// bold · italic · underline · strikethrough · superscript · subscript ·
// inline code, bullet & numbered lists, paragraph alignment
// (left · center · right · justify), tables and links — so instructors
// can stop pasting flat one-paragraph text.
//
// The stored format is Markdown (safe, portable, round-trips through the
// editor). Display it everywhere with <RichTextView content={…} /> so the
// formatting survives to the student-facing pages.
//
// MDXEditor touches the DOM, so the real editor is dynamically imported
// with ssr:false — the outer component stays SSR-safe inside any dialog.

import * as React from 'react'
import dynamic from 'next/dynamic'
import { normalizeAlignMarkers } from './rich-text/normalizeAlign'

const MdxEditorInner = dynamic(() => import('./rich-text/MdxEditorInner'), {
  ssr: false,
  loading: () => (
    <div className="flex h-[96px] w-full items-center justify-center rounded-b-md bg-muted/40">
      <span className="text-xs text-muted-foreground">Loading editor…</span>
    </div>
  ),
})

export interface RichTextEditorProps {
  /** Current markdown value (controlled by the parent dialog state) */
  value: string
  /** Called on every keystroke with the up-to-date markdown */
  onChange: (markdown: string) => void
  placeholder?: string
  /** Minimum height of the typing area in px (default 120) */
  minHeight?: number
}

export function RichTextEditor({ value, onChange, placeholder, minHeight = 120 }: RichTextEditorProps) {
  return (
    <div className="rich-editor-shell w-full overflow-hidden rounded-md border border-input bg-background shadow-sm transition-colors focus-within:border-ring focus-within:ring-2 focus-within:ring-ring/40">
      <MdxEditorInner
        markdown={normalizeAlignMarkers(value || '')}
        onChange={onChange}
        placeholder={placeholder}
        minHeight={minHeight}
      />
    </div>
  )
}
