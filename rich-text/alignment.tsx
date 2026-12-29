'use client'

// ─── Paragraph alignment plugin (custom MDXEditor plugin) ─────────────────────
//
// MDXEditor (any released version) has no paragraph-alignment support, so this
// module implements it as a first-class custom plugin:
//
//   • Editor  — four toolbar buttons (Left · Center · Right · Justify) that set
//     the Lexical `elementFormat` of the selected top-level paragraph(s). The
//     Lexical reconciler applies `text-align` on the DOM automatically.
//
//   • Storage — aligned paragraphs round-trip through remark container
//     directives (`mdast-util-directive`, already bundled with MDXEditor):
//
//         :::align{align=center}
//         This paragraph is centered.
//         :::
//
//     On import every directive is unwrapped into the normal document flow
//     (nothing ever crashes on unknown directives), and `align` directives set
//     the paragraph format of their children. On export a paragraph whose
//     format is center/right/justify is wrapped back into the directive.
//     Unknown directives degrade gracefully to their inner content.
//
//   • Viewer  — <RichTextView /> renders the directive as a div with a
//     `md-align-*` class (styled in globals.css), so alignment survives to
//     every student-facing page.

import * as React from 'react'
import {
  realmPlugin,
  addImportVisitor$,
  addExportVisitor$,
  addMdastExtension$,
  addSyntaxExtension$,
  addToMarkdownExtension$,
  type MdastImportVisitor,
} from '@mdxeditor/editor'
import { directive } from 'micromark-extension-directive'
import { directiveFromMarkdown, directiveToMarkdown } from 'mdast-util-directive'
import {
  $createParagraphNode,
  $createTextNode,
  $getSelection,
  $isParagraphNode,
  $isRangeSelection,
  $isRootOrShadowRoot,
  type LexicalNode,
  type ParagraphNode,
} from 'lexical'
import { useLexicalComposerContext } from '@lexical/react/LexicalComposerContext'
import { AlignLeft, AlignCenter, AlignRight, AlignJustify } from 'lucide-react'

// ─── Shared helpers ────────────────────────────────────────────────────────────

/** Alignment values that can be stored in the `:::align{align=…}` directive. */
const VALID_ALIGNMENTS = ['left', 'center', 'right', 'justify']

interface MdastDirectiveLike {
  type: string
  name?: string | undefined
  value?: string | undefined
  attributes?: Record<string, string | number | boolean | undefined | null> | undefined
  children?: unknown[] | undefined
}

const DIRECTIVE_TYPES = ['containerDirective', 'leafDirective', 'textDirective']

function isDirectiveNode(node: unknown): node is MdastDirectiveLike {
  const t = (node as { type?: string } | null)?.type
  return typeof t === 'string' && DIRECTIVE_TYPES.includes(t)
}

/**
 * Reads the alignment a `:::align{align=…}` directive carries, or `null`
 * when the parent is not an alignment directive (or the value is unknown).
 */
function directiveAlignment(mdastParent: unknown): 'center' | 'right' | 'justify' | null {
  const parent = mdastParent as MdastDirectiveLike | null | undefined
  if (!parent || parent.type !== 'containerDirective' || parent.name !== 'align') return null
  const align = parent.attributes?.align
  if (align === 'center' || align === 'right' || align === 'justify') return align
  return null
}

/** Collects the top-level paragraphs covered by the current selection. */
function $selectedTopLevelParagraphs(): ParagraphNode[] {
  const selection = $getSelection()
  if (!$isRangeSelection(selection)) return []
  const seen = new Set<string>()
  const paragraphs: ParagraphNode[] = []
  const consider = (node: LexicalNode | null) => {
    if (!node) return
    try {
      const top = $isRootOrShadowRoot(node) ? node : node.getTopLevelElementOrThrow()
      const key = top.getKey()
      if (seen.has(key)) return
      seen.add(key)
      if ($isParagraphNode(top)) paragraphs.push(top)
    } catch {
      // detached / decorator nodes — nothing to align
    }
  }
  selection.getNodes().forEach(consider)
  // Collapsed selections may not report nodes — anchor/focus guarantee coverage.
  consider(selection.anchor.getNode())
  consider(selection.focus.getNode())
  return paragraphs
}

// ─── Markdown ⇄ Lexical visitors ───────────────────────────────────────────────

const mdastDirectiveUnwrapVisitor: MdastImportVisitor<import('mdast').Nodes> = {
  // Runs before every other visitor (priority 1000): claims ALL directive
  // nodes so that unknown directives never crash the import.
  testNode: (mdastNode) => isDirectiveNode(mdastNode),
  priority: 1000,
  visitNode({ mdastNode, lexicalParent, actions }) {
    const node = mdastNode as unknown as MdastDirectiveLike
    // Unwrap into the normal flow — alignment is applied by the paragraph
    // visitor below, keyed on the mdast parent pointer.
    if (node.children && node.children.length > 0) {
      actions.visitChildren(node as unknown as import('mdast').Parent, lexicalParent)
    } else if (typeof node.value === 'string' && node.value.length > 0) {
      // Value-only leaf directives (:name value) degrade to their text.
      if ($isRootOrShadowRoot(lexicalParent)) {
        const paragraph = $createParagraphNode()
        paragraph.append($createTextNode(node.value))
        lexicalParent.append(paragraph)
      } else {
        ;(lexicalParent as ParagraphNode).append($createTextNode(node.value))
      }
    }
    // Empty directives vanish silently.
  },
}

const mdastAlignedParagraphVisitor: MdastImportVisitor<import('mdast').Nodes> = {
  // Paragraph override: when the mdast parent is an `align` directive and the
  // paragraph lands at the root of the document, apply the alignment format.
  testNode: 'paragraph',
  priority: 900,
  visitNode({ mdastNode, lexicalParent, mdastParent, actions }) {
    const align = directiveAlignment(mdastParent)
    if (align && $isRootOrShadowRoot(lexicalParent)) {
      const paragraph = $createParagraphNode()
      paragraph.setFormat(align)
      lexicalParent.append(paragraph)
      actions.visitChildren(mdastNode as unknown as import('mdast').Parent, paragraph)
    } else {
      // Regular paragraph (or alignment inside a quote/list) — defer to the
      // default core paragraph visitor.
      actions.nextVisitor()
    }
  },
}

const lexicalAlignedParagraphVisitor = {
  // Export: a top-level paragraph with a non-default format is wrapped into
  // an `:::align{align=…}` directive containing the exported paragraph.
  testLexicalNode: $isParagraphNode,
  priority: 1000,
  visitLexicalNode({
    lexicalNode,
    mdastParent,
    actions,
  }: {
    lexicalNode: LexicalNode
    mdastParent: unknown
    actions: {
      visitChildren(node: LexicalNode, parent: Record<string, unknown>): void
      appendToParent(parent: Record<string, unknown>, node: Record<string, unknown>): unknown
      nextVisitor(): void
    }
  }) {
    const paragraph = lexicalNode as ParagraphNode
    const format = paragraph.getFormatType()
    // Default / left-aligned paragraphs and anything outside the document
    // root (list items, quotes…) export as regular markdown.
    if (
      format === '' ||
      format === 'left' ||
      format === 'start' ||
      format === 'end' ||
      !paragraph.getParent() ||
      !$isRootOrShadowRoot(paragraph.getParent() as LexicalNode)
    ) {
      actions.nextVisitor()
      return
    }
    const directiveNode = {
      type: 'containerDirective',
      name: 'align',
      attributes: { align: format },
      children: [] as unknown[],
    }
    actions.appendToParent(mdastParent as Record<string, unknown>, directiveNode)
    const paragraphMdast = { type: 'paragraph', children: [] as unknown[] }
    directiveNode.children.push(paragraphMdast)
    actions.visitChildren(paragraph, paragraphMdast)
  },
}

// ─── The plugin ────────────────────────────────────────────────────────────────

/**
 * Registers the alignment machinery with the editor's realm. Include it in the
 * MDXEditor `plugins` array (before `toolbarPlugin`).
 */
export const alignmentPlugin = realmPlugin({
  init: (realm) => {
    realm.pubIn({
      // remark directive extensions — parse & serialize ::: containers
      [addMdastExtension$]: directiveFromMarkdown(),
      [addSyntaxExtension$]: directive(),
      [addToMarkdownExtension$]: directiveToMarkdown(),
      // import: unwrap directives + align their paragraphs
      [addImportVisitor$]: [mdastDirectiveUnwrapVisitor, mdastAlignedParagraphVisitor],
      // export: wrap aligned paragraphs back into :::align directives
      [addExportVisitor$]: lexicalAlignedParagraphVisitor,
    })
  },
})

// ─── Toolbar buttons ───────────────────────────────────────────────────────────

const ALIGN_OPTIONS = [
  { value: 'left', label: 'Align left', Icon: AlignLeft },
  { value: 'center', label: 'Align center', Icon: AlignCenter },
  { value: 'right', label: 'Align right', Icon: AlignRight },
  { value: 'justify', label: 'Justify', Icon: AlignJustify },
] as const

type AlignValue = (typeof ALIGN_OPTIONS)[number]['value']

/** Normalizes a Lexical element format into one of the toolbar values. */
function normalizeFormat(format: string): AlignValue {
  if (format === 'center' || format === 'right' || format === 'justify') return format
  return 'left' // '', 'left', 'start' — all render left-aligned
}

/**
 * Left · Center · Right · Justify toolbar buttons. Rendered by
 * `toolbarPlugin`'s `toolbarContents`; reads and writes the Lexical selection
 * directly through the composer context.
 */
export function AlignmentToolbarButtons() {
  const [editor] = useLexicalComposerContext()
  const [activeAlign, setActiveAlign] = React.useState<AlignValue>('left')

  React.useEffect(() => {
    const readActive = (state: { read: (fn: () => void) => void }) => {
      state.read(() => {
        const paragraphs = $selectedTopLevelParagraphs()
        let next: AlignValue | null = null
        for (const paragraph of paragraphs) {
          const value = normalizeFormat(paragraph.getFormatType())
          if (next === null) next = value
          else if (next !== value) next = 'left' // mixed selection — no active state
        }
        setActiveAlign(next ?? 'left')
      })
    }
    readActive(editor.getEditorState())
    return editor.registerUpdateListener(({ editorState }) => readActive(editorState))
  }, [editor])

  const applyAlignment = React.useCallback(
    (value: AlignValue) => {
      editor.update(() => {
        const paragraphs = $selectedTopLevelParagraphs()
        if (paragraphs.length === 0) return
        // 'left' is the document default — store it as "no format".
        const format = value === 'left' ? '' : value
        paragraphs.forEach((paragraph) => paragraph.setFormat(format))
      })
    },
    [editor]
  )

  return (
    <span className="dce-align-group">
      {ALIGN_OPTIONS.map(({ value, label, Icon }) => (
        <button
          key={value}
          type="button"
          className="dce-align-btn"
          data-state={activeAlign === value ? 'on' : undefined}
          title={label}
          aria-label={label}
          aria-pressed={activeAlign === value}
          onMouseDown={(e) => e.preventDefault()}
          onClick={() => applyAlignment(value)}
        >
          <Icon size={15} />
        </button>
      ))}
    </span>
  )
}
