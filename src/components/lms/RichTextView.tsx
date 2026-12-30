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

import * as React from 'react'
import ReactMarkdown from 'react-markdown'
import remarkGfm from 'remark-gfm'
import rehypeRaw from 'rehype-raw'
import remarkDirective from 'remark-directive'
import { normalizeAlignMarkers } from './rich-text/normalizeAlign'
import { fontFamilyStack, isFontFamilyKey, isValidFontSize } from './rich-text/fontFamilies'
import { HtmlPreview } from './HtmlPreview'

// ─── Markdown preparation (legacy plain-text compatibility) ───────────────────

/** Any markdown block/inline signal — headings, lists, quotes, tables, bold…
 *  (also matches editor-escaped HTML like `\\<h1\\>` — see prepareRichMarkdown). */
const MARKDOWN_HINT =
  /(^|\n)\s*(#{1,6}\s+|[-*+]\s+|\d+[.)]\s+|>\s*|\||:::)|(\*\*|__|~~|`|\*|\\<)/

/** True when the string contains at least one real HTML tag. */
const LOOKS_LIKE_HTML = /<[a-zA-Z!/][^>]*>/

/**
 * Prepares stored description text for markdown rendering.
 * Rich editor content passes through untouched; legacy plain text gets its
 * single new-lines upgraded to hard line breaks so multi-line descriptions
 * written in the old textarea still look the way their author intended.
 *
 * Hand-typed / pasted `:::align{align=…}` markers (see normalizeAlign.ts) are
 * repaired into real directive fences first, so descriptions pasted from
 * other documents render justified/centered instead of printing raw markers.
 */
export function prepareRichMarkdown(raw: string | null | undefined): string {
  if (!raw) return ''
  const text = String(raw)
  let markdown = MARKDOWN_HINT.test(text) ? normalizeAlignMarkers(text) : text.replace(/\n/g, '  \n')
  // Pasted HTML that landed as escaped text (`\\<h1\\>…\\</h1\\>`) becomes real
  // tags again so rehypeRaw renders it as formatted content instead of raw
  // code. Only applied when at least one escaped tag opener is present.
  if (/\\<[a-zA-Z!/]/.test(markdown)) {
    // The editor also escapes `=` inside pasted tags (`style\="…"`,
    // `class\="…"`) — restore it too, otherwise the attribute parses as
    // `style\` (an unknown attribute) and inline styles/classes are lost.
    markdown = markdown.replace(/\\([<>])/g, '$1').replace(/\\=/g, '=')
  }
  return markdown
}

// ─── Embedded HTML documents (pasted full pages / styled fragments) ───────────

/** Full documents (DOCTYPE / <html>) and fragments that carry their own CSS. */
const EMBEDDED_HTML_START = /<!DOCTYPE|<html[\s>]|<style[\s>]/i
/** Editor-escaped (`\\<tag`) or raw HTML anywhere in the stored text. */
const EMBEDDED_HTML_PRESENT = /\\<[a-zA-Z!/]|<[a-zA-Z!/]/
const EMBEDDED_HTML_DOC_END = /<\/html\s*>\s*$/i

/**
 * Detects content that is (mostly) a pasted HTML page or a fragment with its
 * own <style> block, and returns the clean HTML string to render inside the
 * sandboxed HtmlPreview iframe. Returns null for regular markdown / prose.
 *
 * Why: MDXEditor stores pasted HTML with escaped tags (`\<!DOCTYPE html>`,
 * `<h1 style\="…"\>`). The markdown pipeline unescapes and renders fragments,
 * but <style> CSS and document-level tags (html/head/meta) are stripped for
 * safety — so a full styled page would come out flat and unstyled. Routing
 * whole documents to the locked iframe keeps the author's design AND the
 * security model (scripts can never execute inside the sandbox).
 */
export function extractEmbeddedHtmlDocument(raw: string | null | undefined): string | null {
  if (!raw) return null
  const text = String(raw)
  if (!EMBEDDED_HTML_PRESENT.test(text)) return null
  const unescaped = text
    .replace(/\\([<>])/g, '$1') // \<tag → <tag
    .replace(/\\=/g, '=') // attr\="value" → attr="value"
    // The editor encodes indentation as &#x20; entities. Inside a real HTML
    // document's <style> element they are NOT decoded (style content is raw
    // text), which turns every CSS rule into an invalid selector — decode
    // them back to spaces so pasted stylesheets work.
    .replace(/&#x20;/g, ' ')
    .replace(/&#xa0;/gi, '\u00A0')
  const start = EMBEDDED_HTML_START.exec(unescaped)
  if (!start) return null
  // A ``` fence before the document start → the author deliberately wrapped
  // the snippet in a code block (rendered live by the language-html fence
  // path); keep that behavior instead of swallowing the whole body.
  const fenceIdx = unescaped.indexOf('```')
  if (fenceIdx !== -1 && fenceIdx < start.index) return null
  // Substantial prose before the document → mixed article, not a pasted page;
  // the markdown pipeline renders it (document tags stripped by design).
  if (start.index > 200) return null
  const endMatch = EMBEDDED_HTML_DOC_END.exec(unescaped)
  const html = endMatch
    ? unescaped.slice(start.index, endMatch.index + endMatch[0].length)
    : unescaped.slice(start.index)
  return html.trim() || null
}

/**
 * Strips markdown/html formatting down to clean plain text — for one-line
 * summaries (catalog cards, accordion headers) where syntax like `**`
 * would be visible clutter. Optionally truncates with an ellipsis.
 */
export function stripRichText(raw: string | null | undefined, maxLen?: number): string {
  if (!raw) return ''
  let text = String(raw)
    .replace(/&#x20;/g, ' ') // editor-encoded leading indentation
    .replace(/```[\s\S]*?```/g, ' ') // fenced code / HTML blocks (rendered)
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
    .replace(/\\([<>])/g, '$1') // editor-escaped HTML tags
    .replace(/<\/?[a-zA-Z!/][^>]*>/g, '') // any remaining HTML tags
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
 * remark plugin that turns the rich-text editor's container directives into
 * styled divs, and unwraps any other directive into its children so
 * unknown/legacy directives never leak raw syntax into the page:
 *
 *   • `:::align{align=center}`      → div.md-align-center (text-align)
 *   • `:::typography{size family}` → div.md-typography + inline font styles
 *     (an optional align attribute reuses the .md-align-* classes)
 */
function remarkAlignDirectives(): (tree: unknown) => void {
  const transform = (node: unknown): void => {
    const parent = node as { children?: Array<Record<string, unknown>> } | null
    if (!parent || !Array.isArray(parent.children)) return
    const nextChildren: Array<Record<string, unknown>> = []
    for (const child of parent.children) {
      if (DIRECTIVE_NODE_TYPES.has(String(child.type))) {
        transform(child)
        const name = String((child as { name?: unknown }).name ?? '')
        const attrs = (child.attributes as Record<string, unknown> | undefined) ?? {}
        const align = String(attrs.align ?? '')
        const isAlign = child.type === 'containerDirective' && name === 'align'
        const isTypography = child.type === 'containerDirective' && name === 'typography'
        if (isAlign && VALID_ALIGNMENTS.has(align)) {
          child.data = {
            ...(child.data as Record<string, unknown> | undefined),
            hName: 'div',
            hProperties: { className: [`md-align-${align}`] },
          }
          nextChildren.push(child)
        } else if (isTypography) {
          // NOTE: style must be a CSS *string* — rehypeRaw serializes the hast
          // tree back through HTML, so object-valued properties are destroyed.
          // hast-util-to-jsx-runtime parses the CSS string into React styles.
          const css: string[] = []
          // Sizes are clamped to 10–96px digits; families to the preset keys —
          // hand-typed or pasted markers can never inject arbitrary CSS.
          if (isValidFontSize(attrs.size) && attrs.size !== '16') css.push(`font-size: ${attrs.size}px`)
          if (isFontFamilyKey(attrs.family)) css.push(`font-family: ${fontFamilyStack(attrs.family)}`)
          const className: string[] = ['md-typography']
          if (VALID_ALIGNMENTS.has(align)) className.push(`md-align-${align}`)
          child.data = {
            ...(child.data as Record<string, unknown> | undefined),
            hName: 'div',
            hProperties: { className, ...(css.length > 0 ? { style: css.join('; ') } : {}) },
          }
          nextChildren.push(child)
        } else {
          // Unknown / unsupported directive — splice its children in place.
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

// ─── Inline HTML hardening (rehype plugin, runs AFTER rehypeRaw) ────────────────

const DANGEROUS_URL = /^\s*(javascript|vbscript|file):/i

/**
 * rehypeRaw turns unescaped/pasted inline HTML into real elements. This
 * plugin (belt & suspenders — scripts are already impossible inside the
 * HtmlPreview iframe) scrubs every rendered tree of:
 *   • on* event-handler attributes (onclick, onerror, …)
 *   • javascript:/vbscript:/file: URLs in any attribute
 * disallowedElements (below) already removes script/style/iframe/form/…
 */
function rehypeSafeHtml(): (tree: unknown) => void {
  const visit = (node: unknown): void => {
    const n = node as { properties?: Record<string, unknown>; children?: unknown[] } | null
    if (!n) return
    if (n.properties) {
      for (const key of Object.keys(n.properties)) {
        if (/^on/i.test(key)) {
          delete n.properties[key]
          continue
        }
        const value = n.properties[key]
        if (typeof value === 'string' && DANGEROUS_URL.test(value)) {
          delete n.properties[key]
        }
      }
    }
    if (Array.isArray(n.children)) n.children.forEach(visit)
  }
  return (tree) => visit(tree)
}

// ─── HTML block extraction (```html fences) ──────────────────────────────────

/** Recursively flattens React children (the code element's text content). */
function nodeText(node: React.ReactNode): string {
  if (node === null || node === undefined || typeof node === 'boolean') return ''
  if (typeof node === 'string' || typeof node === 'number') return String(node)
  if (Array.isArray(node)) return node.map(nodeText).join('')
  if (React.isValidElement(node)) {
    return nodeText((node.props as { children?: React.ReactNode }).children)
  }
  return ''
}

// ─── Typographic component maps ────────────────────────────────────────────────

const baseComponents = {
  h1: ({ children, style }) => (
    <h1 style={style} className="mt-6 mb-3 text-2xl font-bold text-foreground first:mt-0">{children}</h1>
  ),
  h2: ({ children, style }) => (
    <h2 style={style} className="mt-5 mb-2.5 text-xl font-semibold text-foreground first:mt-0">{children}</h2>
  ),
  h3: ({ children, style }) => (
    <h3 style={style} className="mt-4 mb-2 text-lg font-semibold text-foreground first:mt-0">{children}</h3>
  ),
  h4: ({ children, style }) => (
    <h4 style={style} className="mt-4 mb-2 text-base font-semibold text-foreground first:mt-0">{children}</h4>
  ),
  p: ({ children, style }) => <p style={style} className="mb-4 leading-relaxed last:mb-0">{children}</p>,
  ul: ({ children, style }) => <ul style={style} className="mb-4 list-disc space-y-1.5 pl-6 last:mb-0">{children}</ul>,
  ol: ({ children, style }) => <ol style={style} className="mb-4 list-decimal space-y-1.5 pl-6 last:mb-0">{children}</ol>,
  li: ({ children, style }) => <li style={style} className="leading-relaxed">{children}</li>,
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
  // ```html code blocks — the author pasted HTML for students to SEE, not
  // read: render it live inside the locked HtmlPreview iframe. Any other
  // language (or plain text) still shows as a code block. To display code
  // AS code, use the “Plain text” block instead of “HTML”.
  pre: ({ children }) => {
    const child = Array.isArray(children) ? children.find(React.isValidElement) : children
    if (React.isValidElement(child)) {
      const props = child.props as { className?: string; children?: React.ReactNode }
      const raw = nodeText(props.children)
      if (/language-html/i.test(props.className ?? '') && LOOKS_LIKE_HTML.test(raw)) {
        return <HtmlPreview html={raw} title="Announcement embedded content" />
      }
    }
    return (
      <pre className="my-4 overflow-x-auto rounded-lg bg-muted/70 p-4 font-mono text-sm leading-relaxed last:mb-0">
        {children}
      </pre>
    )
  },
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
  h1: ({ children, style }) => <h1 style={style} className="mb-2 text-lg font-bold text-foreground first:mt-0">{children}</h1>,
  h2: ({ children, style }) => <h2 style={style} className="mb-2 text-base font-semibold text-foreground first:mt-0">{children}</h2>,
  h3: ({ children, style }) => <h3 style={style} className="mb-1.5 text-sm font-semibold text-foreground first:mt-0">{children}</h3>,
  h4: ({ children, style }) => <h4 style={style} className="mb-1.5 text-sm font-semibold text-foreground first:mt-0">{children}</h4>,
  p: ({ children, style }) => <p style={style} className="mb-3 text-sm leading-relaxed last:mb-0">{children}</p>,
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
  // Pasted full HTML documents / styled fragments (stored with editor-escaped
  // tags) render inside the locked HtmlPreview iframe — keeping the author's
  // <style> CSS alive instead of flat stripped text. Regular markdown and
  // prose take the normal pipeline below.
  const embeddedHtml = extractEmbeddedHtmlDocument(content)
  if (embeddedHtml) {
    return (
      <div className={`rich-text-view ${compact ? 'rich-text-view-compact' : ''} ${className}`}>
        <HtmlPreview html={embeddedHtml} title="Announcement embedded content" />
      </div>
    )
  }

  const markdown = prepareRichMarkdown(content)
  if (!markdown) return null

  return (
    <div className={`rich-text-view ${compact ? 'rich-text-view-compact' : ''} ${className}`}>
      <ReactMarkdown
        remarkPlugins={[remarkGfm, remarkDirective, remarkAlignDirectives]}
        rehypePlugins={[rehypeRaw, rehypeSafeHtml]}
        components={compact ? compactComponents : defaultComponents}
        disallowedElements={['script', 'style', 'iframe', 'object', 'embed', 'form', 'input', 'button', 'link', 'meta']}
      >
        {markdown}
      </ReactMarkdown>
    </div>
  )
}
