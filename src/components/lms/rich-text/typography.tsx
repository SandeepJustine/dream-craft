'use client'

// ─── Font size & font family plugin (custom MDXEditor plugin) ─────────────────
//
// MDXEditor has no font-size / font-family support, so — exactly like the
// paragraph-alignment feature in ./alignment.tsx — this module implements it
// as a first-class custom plugin:
//
//   • Editor — two toolbar dropdowns (Font size · Font style). Every paragraph
//     in the document is a TypographyParagraphNode (a ParagraphNode subclass
//     carrying optional fontSize/fontFamily), so applying typography is a
//     simple in-place property update: no node replacement, no selection loss.
//     The Lexical reconciler paints the DOM with inline styles, so the
//     typography is visible while typing (true WYSIWYG).
//
//   • Storage — typography round-trips through remark container directives
//     (mdast-util-directive, already bundled with MDXEditor):
//
//         :::typography{size="20" family="serif" align="justify"}
//         The paragraph text…
//         :::
//
//     Every attribute is optional and only present when non-default. A single
//     flat directive is used (never nested fences) — nested same-name fences
//     are ambiguous for remark-directive and the normalizeAlign repair pass
//     (see ./normalizeAlign.ts) treats nested closers as damage.
//     Paragraphs with ONLY an alignment keep using the legacy :::align
//     directive (byte-compatible with all existing stored content).
//
//   • Viewer — <RichTextView /> renders the directive as a div with inline
//     font styles (+ the .md-align-* class when an align attribute is set), so
//     typography survives to every student-facing page.
//
//   • Safety — unknown / malformed directives degrade gracefully to their
//     inner content; sizes are clamped to 10–96px and families to the shared
//     preset keys in ./fontFamilies.ts, so hand-typed or pasted markers can
//     never inject arbitrary CSS.

import * as React from 'react'
import {
  realmPlugin,
  addImportVisitor$,
  addExportVisitor$,
  addMdastExtension$,
  addSyntaxExtension$,
  addToMarkdownExtension$,
  addLexicalNode$,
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
  ParagraphNode,
  type EditorConfig,
  type ElementFormatType,
  type LexicalNode,
  type NodeKey,
  type RangeSelection,
  type SerializedParagraphNode,
} from 'lexical'
import { useLexicalComposerContext } from '@lexical/react/LexicalComposerContext'
import { ALargeSmall, LetterText, ChevronDown, Check } from 'lucide-react'
import {
  FONT_FAMILY_OPTIONS,
  FONT_SIZE_OPTIONS,
  fontFamilyLabel,
  fontFamilyStack,
  fontSizeLabel,
  isFontFamilyKey,
  isValidFontSize,
} from './fontFamilies'

// ─── Shared mdast directive helpers ───────────────────────────────────────────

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

/** Alignment stored on a directive, normalized ('' when none/unknown). */
function directiveAlign(mdastParent: unknown): ElementFormatType | '' {
  const parent = mdastParent as MdastDirectiveLike | null | undefined
  if (!parent || parent.type !== 'containerDirective') return ''
  const align = String(parent.attributes?.align ?? '')
  return VALID_ALIGNMENTS.includes(align) ? (align as ElementFormatType) : ''
}

/** Typography (size/family) stored on a :::typography directive, or null. */
interface DirectiveTypography {
  size: string | null
  family: string | null
}
function directiveTypography(mdastParent: unknown): DirectiveTypography | null {
  const parent = mdastParent as MdastDirectiveLike | null | undefined
  if (!parent || parent.type !== 'containerDirective' || parent.name !== 'typography') return null
  const rawSize = parent.attributes?.size
  const rawFamily = parent.attributes?.family
  return {
    size: isValidFontSize(rawSize) ? rawSize : null,
    family: isFontFamilyKey(rawFamily) ? rawFamily : null,
  }
}

// ─── TypographyParagraphNode (custom Lexical node) ────────────────────────────

/** Applies font styles to a paragraph DOM element (merge, never clobber). */
function applyTypographyToDOM(dom: HTMLElement, size: string | null, family: string | null): void {
  dom.style.fontSize = size ? `${size}px` : ''
  dom.style.fontFamily = family ? fontFamilyStack(family) : ''
}

export type SerializedTypographyParagraphNode = SerializedParagraphNode & {
  fontSize: string | null
  fontFamily: string | null
}

export class TypographyParagraphNode extends ParagraphNode {
  __fontSize: string | null
  __fontFamily: string | null

  constructor(fontSize: string | null = null, fontFamily: string | null = null, key?: NodeKey) {
    super(key)
    this.__fontSize = fontSize
    this.__fontFamily = fontFamily
  }

  static getType(): string {
    return 'typography-paragraph'
  }

  static clone(node: TypographyParagraphNode): TypographyParagraphNode {
    return new TypographyParagraphNode(node.__fontSize, node.__fontFamily, node.__key)
  }

  static importJSON(serializedNode: SerializedTypographyParagraphNode): TypographyParagraphNode {
    const node = $createTypographyParagraphNode(
      isValidFontSize(serializedNode.fontSize) ? serializedNode.fontSize : null,
      isFontFamilyKey(serializedNode.fontFamily) ? serializedNode.fontFamily : null
    )
    node.setFormat(serializedNode.format ?? '')
    return node
  }

  exportJSON(): SerializedTypographyParagraphNode {
    return {
      ...super.exportJSON(),
      type: 'typography-paragraph',
      version: 1,
      fontSize: this.__fontSize,
      fontFamily: this.__fontFamily,
    }
  }

  createDOM(config: EditorConfig): HTMLElement {
    const dom = super.createDOM(config)
    applyTypographyToDOM(dom, this.__fontSize, this.__fontFamily)
    return dom
  }

  updateDOM(prevNode: TypographyParagraphNode, dom: HTMLElement, config: EditorConfig): boolean {
    const updated = super.updateDOM(prevNode, dom, config)
    if (prevNode.__fontSize !== this.__fontSize || prevNode.__fontFamily !== this.__fontFamily) {
      applyTypographyToDOM(dom, this.__fontSize, this.__fontFamily)
    }
    return updated
  }

  /** In-place typography update (no node replacement → selection is kept). */
  setTypography(size: string | null, family: string | null): void {
    const writable = this.getWritable()
    writable.__fontSize = size
    writable.__fontFamily = family
  }

  getFontSize(): string | null {
    return this.getLatest().__fontSize
  }

  getFontFamily(): string | null {
    return this.getLatest().__fontFamily
  }
}

export function $createTypographyParagraphNode(
  size: string | null = null,
  family: string | null = null
): TypographyParagraphNode {
  return new TypographyParagraphNode(size, family)
}

export function $isTypographyParagraph(node: LexicalNode | null | undefined): node is TypographyParagraphNode {
  return node instanceof TypographyParagraphNode
}

/**
 * Coerces a paragraph into a TypographyParagraphNode. Plain paragraphs appear
 * after Enter-key splits or BlockTypeSelect round-trips (Lexical core creates
 * standard ParagraphNodes); `ParagraphNode.replace(_, true)` moves the
 * children over and Lexical remaps the selection anchors automatically.
 */
function $ensureTypographyParagraph(node: ParagraphNode): TypographyParagraphNode {
  if ($isTypographyParagraph(node)) return node
  const typed = $createTypographyParagraphNode(null, null)
  typed.setFormat(node.getFormatType())
  node.replace(typed, true)
  return typed
}

// ─── Selection helpers ─────────────────────────────────────────────────────────

/** Collects the top-level paragraphs covered by the current selection. */
function $selectedTopLevelParagraphs(): ParagraphNode[] {
  const selection: RangeSelection | null = $getSelection() as RangeSelection | null
  if (!selection || !$isRangeSelection(selection)) return []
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
      // detached / decorator nodes — nothing to format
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
    // Unwrap into the normal flow — typography/alignment is applied by the
    // paragraph visitor below, keyed on the mdast parent pointer.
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

const mdastTypographyParagraphVisitor: MdastImportVisitor<import('mdast').Nodes> = {
  // Paragraph override: when the mdast parent is an `align` or `typography`
  // directive the directive's attributes become the paragraph's format. All
  // other root paragraphs also become TypographyParagraphNodes (with null
  // typography) so that applying a format later is a pure property update.
  testNode: 'paragraph',
  priority: 900,
  visitNode({ mdastNode, lexicalParent, mdastParent, actions }) {
    if (!$isRootOrShadowRoot(lexicalParent)) {
      // Paragraph inside a list item / quote / table — defer to the core
      // paragraph visitor (typography is a top-level paragraph feature).
      actions.nextVisitor()
      return
    }
    const typo = directiveTypography(mdastParent)
    const align = directiveAlign(mdastParent)
    const paragraph = $createTypographyParagraphNode(typo?.size ?? null, typo?.family ?? null)
    if (align && align !== 'left') paragraph.setFormat(align)
    lexicalParent.append(paragraph)
    actions.visitChildren(mdastNode as unknown as import('mdast').Parent, paragraph)
  },
}

const lexicalTypographyParagraphVisitor = {
  // Export: a root paragraph with typography is wrapped into a flat
  // :::typography directive; a paragraph with only an alignment keeps the
  // legacy :::align shape (byte-compatible with existing stored content).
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
    const parent = paragraph.getParent()
    if (!parent || !$isRootOrShadowRoot(parent)) {
      actions.nextVisitor()
      return
    }
    const format = paragraph.getFormatType()
    const hasAlign =
      format !== '' && format !== 'left' && format !== 'start' && format !== 'end'
    const size = $isTypographyParagraph(paragraph) ? paragraph.getFontSize() : null
    const family = $isTypographyParagraph(paragraph) ? paragraph.getFontFamily() : null

    if (!size && !family) {
      if (!hasAlign) {
        // Plain left-aligned paragraph — export as regular markdown.
        actions.nextVisitor()
        return
      }
      // Legacy shape: :::align{align=…}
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
      return
    }

    // :::typography{size="…" family="…" align="…"} — attributes only when set.
    const attributes: Record<string, string> = {}
    if (size) attributes.size = size
    if (family) attributes.family = family
    if (hasAlign) attributes.align = format
    const directiveNode = {
      type: 'containerDirective',
      name: 'typography',
      attributes,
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
 * Registers the typography machinery with the editor's realm. Include it in
 * the MDXEditor `plugins` array (instead of alignmentPlugin — it registers
 * the same directive syntax extensions plus the typography node and visitors).
 */
export const typographyPlugin = realmPlugin({
  init: (realm) => {
    realm.pubIn({
      // remark directive extensions — parse & serialize ::: containers
      [addMdastExtension$]: directiveFromMarkdown(),
      [addSyntaxExtension$]: directive(),
      [addToMarkdownExtension$]: directiveToMarkdown(),
      // register the custom paragraph node (JSON round-trips)
      [addLexicalNode$]: [TypographyParagraphNode],
      // import: unwrap directives + apply typography/alignment to paragraphs
      [addImportVisitor$]: [mdastDirectiveUnwrapVisitor, mdastTypographyParagraphVisitor],
      // export: wrap formatted paragraphs back into ::: directives
      [addExportVisitor$]: lexicalTypographyParagraphVisitor,
    })
  },
})

// ─── Toolbar dropdowns ─────────────────────────────────────────────────────────

interface DropdownOption {
  value: string // '' = default/reset
  label: string
  preview?: React.CSSProperties
}

/**
 * A single toolbar dropdown (custom popover styled like the official
 * toolbar buttons — no portal/overlay dependency). Keeps the text selection
 * alive via onMouseDown preventDefault, closes on outside click / Escape.
 */
function TypographyDropdown({
  Icon,
  title,
  value,
  valueLabel,
  options,
  onApply,
}: {
  Icon: React.ComponentType<{ size?: number }>
  title: string
  value: string | null // null = mixed selection → nothing highlighted
  valueLabel: string
  options: DropdownOption[]
  onApply: (value: string) => void
}) {
  const [editor] = useLexicalComposerContext()
  const [open, setOpen] = React.useState(false)
  const wrapRef = React.useRef<HTMLSpanElement>(null)

  React.useEffect(() => {
    if (!open) return
    const closeOnOutside = (e: MouseEvent) => {
      if (wrapRef.current && !wrapRef.current.contains(e.target as globalThis.Node)) setOpen(false)
    }
    const closeOnEscape = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false)
    }
    document.addEventListener('mousedown', closeOnOutside)
    document.addEventListener('keydown', closeOnEscape)
    return () => {
      document.removeEventListener('mousedown', closeOnOutside)
      document.removeEventListener('keydown', closeOnEscape)
    }
  }, [open])

  return (
    <span className="dce-typo-wrap" ref={wrapRef}>
      <button
        type="button"
        className="dce-align-btn dce-typo-btn"
        data-state={value !== null && value !== '' ? 'on' : undefined}
        title={title}
        aria-label={title}
        aria-haspopup="listbox"
        aria-expanded={open}
        onMouseDown={(e) => e.preventDefault()}
        onClick={() => setOpen((o) => !o)}
      >
        <Icon size={15} />
        <span className="dce-typo-value">{valueLabel}</span>
        <ChevronDown size={11} className="dce-typo-chevron" />
      </button>
      {open && (
        <span className="dce-typo-menu" role="listbox" aria-label={title}>
          {options.map((option) => {
            const active = value === option.value || (option.value === '' && value === '')
            return (
              <button
                key={option.value || 'default'}
                type="button"
                role="option"
                aria-selected={active}
                className="dce-typo-item"
                data-state={active ? 'on' : undefined}
                onMouseDown={(e) => e.preventDefault()}
                onClick={() => {
                  onApply(option.value)
                  setOpen(false)
                }}
              >
                <span className="dce-typo-preview" style={option.preview}>
                  {option.label}
                </span>
                {active && <Check size={13} className="dce-typo-check" />}
              </button>
            )
          })}
        </span>
      )}
    </span>
  )
}

/** Shared selection reader: uniform typography across the selected paragraphs. */
function useSelectedTypography(): { size: string | null; family: string | null } {
  const [editor] = useLexicalComposerContext()
  const [typo, setTypo] = React.useState<{ size: string | null; family: string | null }>({
    size: null,
    family: null,
  })

  React.useEffect(() => {
    const readActive = (state: { read: (fn: () => void) => void }) => {
      state.read(() => {
        const paragraphs = $selectedTopLevelParagraphs()
        let size: string | null | 'mixed' = null
        let family: string | null | 'mixed' = null
        for (const paragraph of paragraphs) {
          const pSize = $isTypographyParagraph(paragraph) ? paragraph.getFontSize() : null
          const pFamily = $isTypographyParagraph(paragraph) ? paragraph.getFontFamily() : null
          size = size === null ? pSize : size === pSize ? size : 'mixed'
          family = family === null ? pFamily : family === pFamily ? family : 'mixed'
        }
        setTypo({
          size: size === 'mixed' ? null : size,
          family: family === 'mixed' ? null : family,
        })
      })
    }
    readActive(editor.getEditorState())
    return editor.registerUpdateListener(({ editorState }) => readActive(editorState))
  }, [editor])

  return typo
}

/**
 * Font size · Font style dropdowns for the rich-text toolbar. Applied to
 * every top-level paragraph covered by the selection; "Default" clears.
 */
export function TypographyToolbarButtons() {
  const [editor] = useLexicalComposerContext()
  const { size, family } = useSelectedTypography()

  const applySize = React.useCallback(
    (value: string) => {
      editor.update(() => {
        const next = value === '' ? null : value
        for (const paragraph of $selectedTopLevelParagraphs()) {
          const typed = $ensureTypographyParagraph(paragraph)
          typed.setTypography(next, typed.getFontFamily())
        }
      })
    },
    [editor]
  )

  const applyFamily = React.useCallback(
    (value: string) => {
      editor.update(() => {
        const next = value === '' ? null : value
        for (const paragraph of $selectedTopLevelParagraphs()) {
          const typed = $ensureTypographyParagraph(paragraph)
          typed.setTypography(typed.getFontSize(), next)
        }
      })
    },
    [editor]
  )

  const sizeOptions: DropdownOption[] = [
    { value: '', label: 'Default' },
    ...FONT_SIZE_OPTIONS.map((px) => ({
      value: String(px),
      label: `${px}px`,
      preview: { fontSize: `${Math.min(px, 20)}px` } as React.CSSProperties,
    })),
  ]

  const familyOptions: DropdownOption[] = [
    { value: '', label: 'Default' },
    ...FONT_FAMILY_OPTIONS.map((option) => ({
      value: option.value,
      label: option.label,
      preview: { fontFamily: option.stack } as React.CSSProperties,
    })),
  ]

  return (
    <span className="dce-typo-group">
      <TypographyDropdown
        Icon={ALargeSmall}
        title="Font size"
        value={size}
        valueLabel={size === null ? 'Size' : fontSizeLabel(size)}
        options={sizeOptions}
        onApply={applySize}
      />
      <TypographyDropdown
        Icon={LetterText}
        title="Font style"
        value={family}
        valueLabel={family === null ? 'Style' : fontFamilyLabel(family)}
        options={familyOptions}
        onApply={applyFamily}
      />
    </span>
  )
}
