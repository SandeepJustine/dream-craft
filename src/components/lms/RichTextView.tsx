'use client'

// ─── RichTextView ──────────────────────────────────────────────────────────────
//
// Renders formatted descriptions (markdown written with RichTextEditor)
// with clean, professional typography — headings, bold/italic/underline,
// lists, quotes, tables, links, inline code, and paragraph alignment
// (left/center/right/justify stored as :::align directives by the editor).
//
// Also exports:
//   • stripRichText(text, maxLen?) — plain-text summary for small surfaces
//     (course cards, module accordion summaries) where markdown syntax
//     would look messy.
//
// Legacy plain-text descriptions (written before the editor existed) are
// detected automatically and their single line-breaks are preserved.
//
// HTML entities (e.g. `&#x20;`, `&amp;`, `&nbsp;`) are decoded before
// processing so legacy encoded text renders as intended instead of showing
// the raw entity syntax.

import * as React from 'react'
import ReactMarkdown from 'react-markdown'
import remarkGfm from 'remark-gfm'
import rehypeRaw from 'rehype-raw'
import remarkDirective from 'remark-directive'

// ─── HTML entity decoding ─────────────────────────────────────────────────────
//
// Legacy descriptions (and some editor output) contain HTML entities like
// `&#x20;`, `&amp;`, `&nbsp;`, `&#39;`. Markdown renders these literally,
// so decode them before processing. Uses the DOM in the browser and a small
// regex fallback on the server (where `document` is unavailable).

const NAMED_ENTITIES: Record<string, string> = {
  amp: '&',
  lt: '<',
  gt: '>',
  quot: '"',
  apos: "'",
  nbsp: '\u00A0',
  ndash: '–',
  mdash: '—',
  hellip: '…',
  lsquo: '‘',
  rsquo: '’',
  ldquo: '“',
  rdquo: '”',
}

function decodeHtmlEntities(text: string): string {
  if (!text) return text

  // Browser: let the DOM do the work (handles every named + numeric entity).
  if (typeof document !== 'undefined') {
    const textarea = document.createElement('textarea')
    textarea.innerHTML = text
    return textarea.value
  }

  // Server fallback: numeric entities + common named entities.
  return text
    .replace(/&#x([0-9a-f]+);/gi, (_, hex) => String.fromCodePoint(parseInt(hex, 16)))
    .replace(/&#(\d+);/g, (_, dec) => String.fromCodePoint(parseInt(dec, 10)))
    .replace(/&([a-z]+);/gi, (match, name) => NAMED_ENTITIES[name.toLowerCase()] ?? match)
}

// ─── Markdown preparation (legacy plain-text compatibility) ───────────────────

/** Any markdown block/inline signal — headings, lists, quotes, tables, bold… */
const MARKDOWN_HINT =
  /(^|\n)\s*(#{1,6}\s+|[-*+]\s+|\d+[.)]\s+|>\s*|\||:::)|(\*\*|__|~~|`|\*)/

/**
 * Prepares stored description text for markdown rendering.
 * Rich editor content passes through untouched; legacy plain text gets its
 * single new-lines upgraded to hard line breaks so multi-line descriptions
 * written in the old textarea still look the way their author intended.
 */
export function prepareRichMarkdown(raw: string | null | undefined): string {
  if (!raw) return ''
  // Decode entities first so `&#x20;` etc. don't leak into the rendered output.
  const text = decodeHtmlEntities(String(raw))
  if (MARKDOWN_HINT.test(text)) return text
  return text.replace(/\n/g, '  \n')
}

/**
 * Strips markdown/html formatting down to clean plain text — for one-line
 * summaries (catalog cards, accordion headers) where syntax like `**`
 * would be visible clutter. Optionally truncates with an ellipsis.
 */
export function stripRichText(raw: string | null | undefined, maxLen?: number): string {
  if (!raw) return ''
  let text = decodeHtmlEntities(String(raw))
    .replace(/!\[([^\]]*)\]\([^)]*\)/g, '$1') // images → alt text
    .replace(/\[([^\]]*)\]\(([^)]*)\)/g, '$1') // links → label
    .replace(/^\s*:{2,4}\s*[\w-]*\s*(\{[^}]*\})?\s*$/gm, ' ') // :::align{…} / ::: directive fences
    .replace(/^\s*#{1,6}\s+/gm, '') // headings
    .replace(/^\s*>+\s?/gm, '') // blockquotes
    .replace(/^\s*[-*+]\s+/gm, '') // bullet items
    .replace(/^\s*\d+[.)]\s+/gm, '') // ordered items
    .replace(/^\s*\|[^|]*\|\s*$/gm, ' ') // table rows
    .replace(/^\s*:?-{3,}:?\s*$/gm, ' ') // table separators / rules
    .replace(/<br\s*\/?>/gi, ' ')
    .replace(/<\/?(u|sup|sub|b|i|em|strong|s|span|div|p)[^>]*>/gi, '')
    .replace(/\*\*(.*?)\*\*/g, '$1')
    .replace(/__(.*?)__/g, '$1')
    .replace(/\*(.*?)\*/g, '$1')
    .replace(/_(.*?)_/g, '$1')
    .replace(/~~(.*?)~~/g, '$1')
    .replace(/`([^`]*)`/g, '$1')
    .replace(/\s*\n\s*/g, ' ')
    .replace(/[ \t]{2,}/g, ' ')
    .trim()
  if (maxLen && text.length > maxLen) {
    text = text.slice(0, maxLen - 1).trimEnd() + '…'
  }
  return text
}

// ─── Paragraph alignment (:::align directives) ────────────────────────────────────────────

const VALID_ALIGNMENTS = new Set(['left', 'center', 'right', 'justify'])
const DIRECTIVE_NODE_TYPES = new Set(['containerDirective', 'leafDirective', 'textDirective'])

/**
 * remark plugin that turns `:::align{align=center}` directives (written by the
 * RichTextEditor alignment buttons) into divs with an `md-align-*` class, and
 * unwraps any other directive into its children so unknown/legacy directives
 * never leak raw syntax into the page.
 */
function remarkAlignDirectives(): (tree: unknown) => void {
  const transform = (node: unknown): void => {
    const parent = node as { children?: Array<Record<string, unknown>> } | null
    if (!parent || !Array.isArray(parent.children)) return
    const nextChildren: Array<Record<string, unknown>> = []
    for (const child of parent.children) {
      if (DIRECTIVE_NODE_TYPES.has(String(child.type))) {
        transform(child)
        const isAlign = child.type === 'containerDirective' && child.name === 'align'
        const align = String((child.attributes as Record<string, unknown> | undefined)?.align ?? '')
        if (isAlign && VALID_ALIGNMENTS.has(align)) {
          child.data = {
            ...(child.data as Record<string, unknown> | undefined),
            hName: 'div',
            hProperties: { className: [`md-align-${align}`] },
          }
          nextChildren.push(child)
        } else {
          // Unknown / non-align directive — splice its children in place.
          nextChildren.push(...((child.children as Array<Record<string, unknown>>) ?? []))
        }
      } else {
        transform(child)
        nextChildren.push(child)
      }
    }
    parent.children = nextChildren
  }
  return (tree) => transform(tree)
}

// ─── Typographic component maps ────────────────────────────────────────────────

const baseComponents = {
  h1: ({ children }) => (
    <h1 className="mt-6 mb-3 text-2xl font-bold text-foreground first:mt-0">{children}</h1>
  ),
  h2: ({ children }) => (
    <h2 className="mt-5 mb-2.5 text-xl font-semibold text-foreground first:mt-0">{children}</h2>
  ),
  h3: ({ children }) => (
    <h3 className="mt-4 mb-2 text-lg font-semibold text-foreground first:mt-0">{children}</h3>
  ),
  h4: ({ children }) => (
    <h4 className="mt-4 mb-2 text-base font-semibold text-foreground first:mt-0">{children}</h4>
  ),
  p: ({ children }) => <p className="mb-4 leading-relaxed last:mb-0">{children}</p>,
  ul: ({ children }) => <ul className="mb-4 list-disc space-y-1.5 pl-6 last:mb-0">{children}</ul>,
  ol: ({ children }) => <ol className="mb-4 list-decimal space-y-1.5 pl-6 last:mb-0">{children}</ol>,
  li: ({ children }) => <li className="leading-relaxed">{children}</li>,
  blockquote: ({ children }) => (
    <blockquote className="my-4 rounded-r-lg border-l-4 border-primary/30 bg-primary/5 py-2 pl-4 pr-3 italic last:my-0">
      {children}
    </blockquote>
  ),
  hr: () => <hr className="my-5 border-border/70" />,
  strong: ({ children }) => <strong className="font-semibold text-foreground">{children}</strong>,
  em: ({ children }) => <em className="text-foreground/90">{children}</em>,
  u: ({ children }) => <u className="underline underline-offset-2">{children}</u>,
  del: ({ children }) => <del className="text-muted-foreground line-through">{children}</del>,
  sup: ({ children }) => <sup className="text-xs">{children}</sup>,
  sub: ({ children }) => <sub className="text-xs">{children}</sub>,
  code: ({ children }) => (
    <code className="rounded bg-muted px-1.5 py-0.5 font-mono text-[0.85em] text-foreground/90">{children}</code>
  ),
  pre: ({ children }) => (
    <pre className="my-4 overflow-x-auto rounded-lg bg-muted/70 p-4 font-mono text-sm leading-relaxed last:mb-0">
      {children}
    </pre>
  ),
  a: ({ children, href }) => (
    <a
      href={href}
      target="_blank"
      rel="noopener noreferrer"
      className="font-medium text-primary underline underline-offset-2 transition-colors hover:text-primary/80"
    >
      {children}
    </a>
  ),
  img: ({ src, alt }) => (
    <img src={typeof src === 'string' ? src : undefined} alt={alt || ''} className="my-4 max-w-full rounded-lg" />
  ),
}

/** Full-size rendering (course detail page) */
const defaultComponents = {
  ...baseComponents,
  table: ({ children }) => (
    <div className="mb-4 overflow-x-auto rounded-lg border border-border/70 last:mb-0">
      <table className="w-full border-collapse text-sm">{children}</table>
    </div>
  ),
  thead: ({ children }) => <thead className="bg-muted/60">{children}</thead>,
  th: ({ children }) => (
    <th className="border-b border-border/70 px-3 py-2 text-left font-semibold text-foreground">{children}</th>
  ),
  td: ({ children }) => <td className="border-b border-border/50 px-3 py-2 align-top">{children}</td>,
}

/** Compact rendering (quiz intro card, dialogs) */
const compactComponents = {
  ...baseComponents,
  h1: ({ children }) => <h1 className="mb-2 text-lg font-bold text-foreground first:mt-0">{children}</h1>,
  h2: ({ children }) => <h2 className="mb-2 text-base font-semibold text-foreground first:mt-0">{children}</h2>,
  h3: ({ children }) => <h3 className="mb-1.5 text-sm font-semibold text-foreground first:mt-0">{children}</h3>,
  h4: ({ children }) => <h4 className="mb-1.5 text-sm font-semibold text-foreground first:mt-0">{children}</h4>,
  p: ({ children }) => <p className="mb-3 text-sm leading-relaxed last:mb-0">{children}</p>,
  ul: ({ children }) => <ul className="mb-3 list-disc space-y-1 pl-5 text-sm last:mb-0">{children}</ul>,
  ol: ({ children }) => <ol className="mb-3 list-decimal space-y-1 pl-5 text-sm last:mb-0">{children}</ol>,
  li: ({ children }) => <li className="leading-relaxed">{children}</li>,
  blockquote: ({ children }) => (
    <blockquote className="my-3 rounded-r-lg border-l-4 border-primary/30 bg-primary/5 py-1.5 pl-3 pr-2 text-sm italic last:my-0">
      {children}
    </blockquote>
  ),
  table: ({ children }) => (
    <div className="mb-3 overflow-x-auto rounded-lg border border-border/70 text-sm last:mb-0">
      <table className="w-full border-collapse text-xs">{children}</table>
    </div>
  ),
  th: ({ children }) => (
    <th className="border-b border-border/70 px-2.5 py-1.5 text-left font-semibold text-foreground">{children}</th>
  ),
  td: ({ children }) => <td className="border-b border-border/50 px-2.5 py-1.5 align-top">{children}</td>,
}

export interface RichTextViewProps {
  content: string | null | undefined
  /** compact = smaller type/margins for cards & dialogs */
  compact?: boolean
  className?: string
}

export function RichTextView({ content, compact = false, className = '' }: RichTextViewProps) {
  const markdown = prepareRichMarkdown(content)
  if (!markdown) return null

  return (
    <div className={`rich-text-view ${compact ? 'rich-text-view-compact' : ''} ${className}`}>
      <ReactMarkdown
        remarkPlugins={[remarkGfm, remarkDirective, remarkAlignDirectives]}
        rehypePlugins={[rehypeRaw]}
        components={compact ? compactComponents : defaultComponents}
        disallowedElements={['script', 'style', 'iframe', 'object', 'embed', 'form', 'input', 'button', 'link', 'meta']}
      >
        {markdown}
      </ReactMarkdown>
    </div>
  )
}
