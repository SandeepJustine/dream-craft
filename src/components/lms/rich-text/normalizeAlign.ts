// ─── Alignment marker normalizer (shared by editor + viewer) ───────────────────
//
// The RichTextEditor stores paragraph alignment as remark container directives:
//
//     :::align{align="justify"}
//     The paragraph text…
//     :::
//
// Users, however, often prepare course descriptions in Word / Google Docs and
// either (a) hand-type these markers into the text, or (b) paste content that
// was copied from a broken plain-text render — so the markers end up glued
// into the middle of paragraphs as literal characters. Renderers then print
// them verbatim (`:::align{align="justify"} Grounded in…`).
//
// normalizeAlignMarkers() repairs that damage with a small state machine that
// rewrites the text into SEQUENTIAL directive blocks (the only shape
// remark-directive parses reliably — nested same-name fences are ambiguous and
// their closers get lazy-glued into paragraphs, printing raw `:::`):
//
//   • Every `:::align{align=…}` marker closes the block above (if open) and
//     opens a new one — people type markers as "start justified text here", so
//     consecutive markers mean consecutive aligned sections, never nesting.
//   • A bare `:::` line closes the open block; orphan closers (no block open)
//     collapse to whitespace instead of printing three colons.
//   • An open block is closed at the end of the text.
//   • Markers with an unknown alignment value are removed instead of shown.
//   • Fence lines are separated from surrounding text (blank line before an
//     opener, line break before/after closers) so remark can never lazy-glue
//     them into a paragraph.
//
// Guarantees (this function runs on EVERY editor keystroke via the controlled
// `markdown` prop, so it must be a perfect fixpoint):
//
//   • Idempotent — normalize(normalize(x)) === normalize(x).
//   • Non-destructive — content authored by the real editor (sequential
//     `:::align{align="justify"} … :::` blocks) is returned byte-for-byte
//     unchanged, so the editor's markdown prop never flips and never triggers
//     a spurious re-parse / cursor jump.
//   • Conservative — URLs (`file:///a`), Bible references (Mt 5:16) and other
//     directive fences (`:::info`) are left untouched.

const VALID_ALIGNMENTS = ['left', 'center', 'right', 'justify']

/**
 * One scanned fence token. Openers carry the raw attribute text (preserved
 * verbatim so well-formed content round-trips byte-identically).
 */
interface FenceToken {
  kind: 'opener' | 'closer' | 'foreign'
  start: number
  end: number
  align?: string
  raw?: string
  leadingNewline: boolean
}

/**
 * Alternation order matters: align markers are matched first (with their
 * attribute payload), then foreign named fences (`:::info`, `:::typography{…}`…
 * — attributes included so the fence line stays intact), then bare `:::`
 * closers — so a foreign fence is never mistaken for alignment damage and is
 * passed through byte-for-byte. Closers must be followed by end-of-line (own
 * line or trailing a paragraph) or by more text with whitespace on both
 * sides — never by a word character (`:::info` stays intact) or another
 * colon (`::::` stays intact).
 */
const FENCE_TOKEN_RE =
  /:::[ \t]*align[ \t]*\{[ \t]*align[ \t]*=[ \t]*["']?([a-zA-Z]+)["']?[ \t]*\}|:::[ \t]*[a-zA-Z][\w-]*(?:[ \t]*\{[^}]*\})?|(?:^|\n)[ \t]*:::[ \t]*(?=\n|$)|[ \t]:::[ \t]*(?=\n|$)|[ \t]:::[ \t]+(?=\S)/g

export function normalizeAlignMarkers(input: string): string {
  if (!input || !input.includes(':::')) return input
  const text = input.replace(/\r\n?/g, '\n')

  // ── Scan fence tokens ────────────────────────────────────────────────────────
  const tokens: FenceToken[] = []
  FENCE_TOKEN_RE.lastIndex = 0
  for (let m = FENCE_TOKEN_RE.exec(text); m !== null; m = FENCE_TOKEN_RE.exec(text)) {
    if (m[1] !== undefined) {
      tokens.push({ kind: 'opener', start: m.index, end: m.index + m[0].length, align: m[1].toLowerCase(), raw: m[0], leadingNewline: false })
    } else if (m[0].match(/^:::[ \t]*[a-zA-Z]/)) {
      tokens.push({ kind: 'foreign', start: m.index, end: m.index + m[0].length, raw: m[0], leadingNewline: false })
    } else {
      tokens.push({ kind: 'closer', start: m.index, end: m.index + m[0].length, raw: m[0], leadingNewline: m[0].startsWith('\n') })
    }
  }
  if (tokens.length === 0) return text

  // ── Rebuild with sequential blocks ───────────────────────────────────────────
  let out = ''
  let pos = 0
  let open = false
  let foreignDepth = 0
  // After emitting a fence line, the next segment must start on a new line —
  // damaged content glues markers to paragraphs, so add the break ourselves.
  let needsLineBreak = false

  const appendSegment = (segment: string): void => {
    if (segment.length === 0) return
    if (needsLineBreak && !segment.startsWith('\n')) out += '\n'
    needsLineBreak = false
    out += segment
  }

  for (const token of tokens) {
    appendSegment(text.slice(pos, token.start))
    pos = token.end

    if (token.kind === 'foreign') {
      // A non-alignment directive fence (`:::info`, `:::typography{…}`…) —
      // pass the fence line through verbatim, but make sure it starts its
      // own block: a blank line before it when content precedes (glued
      // markers get separated so remark can parse them; well-formed content
      // — which already has the blank line — stays byte-for-byte identical).
      foreignDepth += 1
      if (out.length > 0) {
        if (!out.endsWith('\n')) out += '\n'
        if (!out.endsWith('\n\n')) out += '\n'
      }
      out += token.raw as string
      needsLineBreak = true
      continue
    }

    if (foreignDepth > 0) {
      // Anything inside a foreign fence belongs to it — passthrough verbatim.
      appendSegment(token.raw as string)
      if (token.kind === 'closer') foreignDepth -= 1
      needsLineBreak = false
      continue
    }

    if (token.kind === 'opener') {
      if (!VALID_ALIGNMENTS.includes(token.align as string)) continue // drop junk markers
      if (open) {
        // A new marker means a new section — close the block above first.
        if (!out.endsWith('\n')) out += '\n'
        out += ':::'
        open = false
        needsLineBreak = true
        appendSegment('')
      }
      // Blank line between the previous content and the opener (editor form).
      if (out.length > 0 && !out.endsWith('\n\n')) out += out.endsWith('\n') ? '\n' : '\n\n'
      out += token.raw
      open = true
      needsLineBreak = true
    } else if (open) {
      // Real closer: sits directly after the paragraph line (editor form).
      if (!out.endsWith('\n')) out += '\n'
      out += ':::'
      open = false
      needsLineBreak = true
    } else {
      // Orphan closer with no open block — collapse to plain separation.
      appendSegment(token.leadingNewline ? '\n' : ' ')
    }
  }

  appendSegment(text.slice(pos))
  if (open) {
    if (!out.endsWith('\n')) out += '\n'
    out += ':::'
  }

  return out
}
