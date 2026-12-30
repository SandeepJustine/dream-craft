'use client'

// ─── Inner MDXEditor (client-only, loaded via next/dynamic with ssr:false) ────
//
// This module owns every direct @mdxeditor/editor import so the heavy editor
// bundle only loads in the browser after the wrapping RichTextEditor mounts.
// The public-facing <RichTextEditor value onChange /> API lives in
// src/components/lms/RichTextEditor.tsx.
//
// Paragraph alignment (left/center/right/justify) comes from the custom
// alignmentPlugin in ./alignment.tsx — see that file for the markdown storage
// format (:::align directives).

import * as React from 'react'
import {
  MDXEditor,
  BlockTypeSelect,
  BoldItalicUnderlineToggles,
  CodeToggle,
  CreateLink,
  InsertCodeBlock,
  InsertImage,
  InsertTable,
  InsertThematicBreak,
  ListsToggle,
  Separator,
  StrikeThroughSupSubToggles,
  UndoRedo,
  headingsPlugin,
  imagePlugin,
  linkDialogPlugin,
  linkPlugin,
  listsPlugin,
  markdownShortcutPlugin,
  quotePlugin,
  tablePlugin,
  thematicBreakPlugin,
  toolbarPlugin,
  codeBlockPlugin,
  type MDXEditorProps,
} from '@mdxeditor/editor'
import '@mdxeditor/editor/style.css'
import { plainTextCodeBlockDescriptor } from './PlainTextCodeBlockEditor'
import { AlignmentToolbarButtons } from './alignment'
import { typographyPlugin, TypographyToolbarButtons } from './typography'

// ─── Image upload (announcement / description inline images) ─────────────────
// Uploads through /api/upload and returns the relative URL the editor embeds
// as markdown: ![name](/uploads/<uuid>-<name>.<ext>). Drag-and-drop and
// clipboard paste of images are handled by imagePlugin automatically.
async function uploadImageFile(file: File): Promise<string> {
  const formData = new FormData()
  formData.append('file', file)
  const res = await fetch('/api/upload', { method: 'POST', body: formData })
  if (!res.ok) {
    const data = await res.json().catch(() => null)
    throw new Error(data?.error || `Upload failed (HTTP ${res.status})`)
  }
  const { url } = await res.json()
  if (!url) throw new Error('Upload returned no URL')
  return url
}

// Plugins: headings, lists, quotes, rules, links, tables, inline/blocked code
// and the markdown shortcuts (**bold**, *italic*, ctrl+B …). The toolbar keeps
// a compact professional set: undo/redo · block type (P/H1–H3/quote) ·
// bold italic underline · strikethrough sup sub · inline code · font size &
// font style · bullet/number lists · paragraph alignment · table · link ·
// code block (HTML snippets) · image upload · divider.
// typographyPlugin owns ALL ::: directive machinery (it is a superset of the
// older alignmentPlugin — the two must never be registered together).
const editorPlugins = [
  typographyPlugin(),
  headingsPlugin(),
  listsPlugin(),
  quotePlugin(),
  thematicBreakPlugin(),
  codeBlockPlugin({
    defaultCodeBlockLanguage: 'plaintext',
    // MDXEditor throws on code blocks with no registered editor — this
    // catch-all plain-text editor (textarea + language dropdown) keeps code
    // / HTML snippets paste-friendly without shipping the CodeMirror bundle.
    codeBlockEditorDescriptors: [plainTextCodeBlockDescriptor],
  }),
  imagePlugin({
    imageUploadHandler: uploadImageFile,
    imageAutocompleteSuggestions: ['/uploads/', 'https://'],
  }),
  linkPlugin(),
  linkDialogPlugin(),
  tablePlugin(),
  markdownShortcutPlugin(),
  toolbarPlugin({
    toolbarContents: () => (
      <>
        <UndoRedo />
        <Separator />
        <BlockTypeSelect />
        <Separator />
        <BoldItalicUnderlineToggles />
        <StrikeThroughSupSubToggles />
        <CodeToggle />
        <Separator />
        <TypographyToolbarButtons />
        <Separator />
        <ListsToggle options={['bullet', 'number']} />
        <InsertCodeBlock />
        <InsertTable />
        <Separator />
        <AlignmentToolbarButtons />
        <Separator />
        <InsertImage />
        <InsertThematicBreak />
        <Separator />
        <CreateLink />
      </>
    ),
  }),
]

export interface MdxEditorInnerProps {
  markdown: string
  onChange: (markdown: string) => void
  placeholder?: string
  /** min-height (px) of the typing area */
  minHeight?: number
}

export default function MdxEditorInner({ markdown, onChange, placeholder, minHeight = 120 }: MdxEditorInnerProps) {
  const editorProps: MDXEditorProps = {
    markdown: markdown || '',
    onChange: (md) => onChange(md ?? ''),
    placeholder: placeholder || 'Write your description… use the toolbar to add bold, italic, headings, lists and more.',
    plugins: editorPlugins,
    className: 'dce-mdx-editor',
    contentEditableClassName: 'dce-mdx-content',
  }

  return (
    <div className="dce-mdx-shell" style={{ '--dce-min-h': `${minHeight}px` } as React.CSSProperties}>
      <MDXEditor {...editorProps} />
    </div>
  )
}
