import { Box, Button, HStack, IconButton, Input } from '@chakra-ui/react'
import {
  FaBold,
  FaItalic,
  FaLink,
  FaListOl,
  FaListUl,
  FaQuoteLeft,
  FaStrikethrough
} from 'react-icons/fa'
import { EditorContent, useEditor, type Editor } from '@tiptap/react'
import StarterKit from '@tiptap/starter-kit'
import { Placeholder } from '@tiptap/extensions'
import { useRef, useState } from 'react'
import { AppDialog } from './ui/AppDialog'
import { Tooltip } from './ui/tooltip'

interface RichTextEditorProps {
  placeholder?: string
  /** Rich-text (HTML) editing when true; a single-paragraph plain-text box otherwise. */
  richText: boolean
  onChange: (html: string, plainText: string) => void
  onDropFiles?: (files: File[]) => void
  /** Fires when the Link modal opens/closes — a parent showing an embedded
   * BrowserView elsewhere on the page (which always paints above regular web
   * content) can use this to hide it while the modal is up. */
  onLinkModalChange?: (open: boolean) => void
  /** Grow to fill a flex-column parent instead of the default 200-380px height. */
  fill?: boolean
}

export function RichTextEditor({
  placeholder,
  richText,
  onChange,
  onDropFiles,
  onLinkModalChange,
  fill = false
}: RichTextEditorProps): React.JSX.Element {
  const [linkModalOpen, setLinkModalOpenState] = useState(false)
  function setLinkModalOpen(open: boolean): void {
    setLinkModalOpenState(open)
    onLinkModalChange?.(open)
  }
  const [linkValue, setLinkValue] = useState('')
  const linkInputRef = useRef<HTMLInputElement>(null)

  const editor = useEditor({
    extensions: [
      StarterKit.configure({
        // Headings don't make sense for a short social post — keep the toolbar
        // (and the platform's paste handler) focused on inline formatting + lists.
        heading: false,
        // Underline isn't in the toolbar and no target platform's paste keeps it.
        underline: false,
        // StarterKit bundles Link since TipTap 3.
        link: { openOnClick: false, autolink: true }
      }),
      Placeholder.configure({ placeholder: placeholder ?? 'Write once, send everywhere…' })
    ],
    editorProps: {
      attributes: { class: 'cp-editor' },
      handleDOMEvents: {
        drop: (_view, event) => {
          const files = Array.from(event.dataTransfer?.files ?? []).filter((f) => f.type.startsWith('image/'))
          if (files.length && onDropFiles) {
            event.preventDefault()
            onDropFiles(files)
            return true
          }
          return false
        }
      }
    },
    // TipTap 3 no longer re-renders on every transaction by default; the toolbar's
    // active-state highlighting depends on it.
    shouldRerenderOnTransaction: true,
    onUpdate: ({ editor: e }) => onChange(e.getHTML(), e.getText())
  })

  if (!editor) return <Box minH="180px" flex={fill ? '1' : undefined} />
  // TS narrowing from the guard above doesn't flow into nested function
  // declarations below — capture a non-null local instead.
  const activeEditor = editor

  function openLinkModal(): void {
    setLinkValue((activeEditor.getAttributes('link').href as string | undefined) ?? '')
    setLinkModalOpen(true)
  }

  function applyLink(): void {
    const url = linkValue.trim()
    if (url === '') {
      activeEditor.chain().focus().unsetLink().run()
    } else {
      activeEditor.chain().focus().extendMarkRange('link').setLink({ href: url }).run()
    }
    setLinkModalOpen(false)
  }

  return (
    <Box
      borderWidth="1px"
      borderColor="gray.700"
      borderRadius="lg"
      overflow="hidden"
      {...(fill ? { flex: '1', minH: 0, display: 'flex', flexDirection: 'column' } : {})}
    >
      {richText && <Toolbar editor={editor} onOpenLink={openLinkModal} />}
      <Box
        className="cp-editor-wrap"
        px={4}
        py={3}
        {...(fill ? { flex: '1', minH: 0 } : { minH: '200px', maxH: '380px' })}
        overflowY="auto"
        cursor="text"
        onClick={(e) => {
          // Clicking anywhere in the padded box (not just directly on existing
          // text) should focus the editor, same as a native textarea would —
          // ProseMirror only claims clicks that land on its own content.
          if (e.target === e.currentTarget) editor.chain().focus('end').run()
        }}
        css={{
          '.cp-editor': { outline: 'none' },
          '.cp-editor p': { margin: 0, marginBottom: '0.5em' },
          '.cp-editor p:last-child': { marginBottom: 0 },
          '.cp-editor a': { color: 'teal.300', textDecoration: 'underline' },
          '.cp-editor ul, .cp-editor ol': { paddingLeft: '1.4em' },
          '.cp-editor blockquote': {
            borderLeftWidth: '3px',
            borderColor: 'gray.600',
            paddingLeft: '0.75em',
            color: 'gray.400'
          },
          '.tiptap p.is-editor-empty:first-of-type::before': {
            content: 'attr(data-placeholder)',
            color: 'var(--chakra-colors-gray-500)',
            float: 'left',
            height: 0,
            pointerEvents: 'none'
          }
        }}
      >
        <EditorContent editor={editor} />
      </Box>

      <AppDialog
        open={linkModalOpen}
        onClose={() => setLinkModalOpen(false)}
        size="sm"
        title="Link URL"
        initialFocusRef={linkInputRef}
        footer={
          <>
            <Button variant="ghost" onClick={() => setLinkModalOpen(false)}>
              Cancel
            </Button>
            <Button colorPalette="teal" onClick={applyLink}>
              {linkValue.trim() === '' ? 'Remove link' : 'Apply'}
            </Button>
          </>
        }
      >
        <Input
          ref={linkInputRef}
          value={linkValue}
          onChange={(e) => setLinkValue(e.target.value)}
          placeholder="https://"
          onKeyDown={(e) => {
            if (e.key === 'Enter') applyLink()
          }}
        />
      </AppDialog>
    </Box>
  )
}

function Toolbar({ editor, onOpenLink }: { editor: Editor; onOpenLink: () => void }): React.JSX.Element {
  const buttons: Array<{
    label: string
    icon: React.JSX.Element
    isActive: boolean
    onClick: () => void
  }> = [
    {
      label: 'Bold',
      icon: <FaBold />,
      isActive: editor.isActive('bold'),
      onClick: () => editor.chain().focus().toggleBold().run()
    },
    {
      label: 'Italic',
      icon: <FaItalic />,
      isActive: editor.isActive('italic'),
      onClick: () => editor.chain().focus().toggleItalic().run()
    },
    {
      label: 'Strikethrough',
      icon: <FaStrikethrough />,
      isActive: editor.isActive('strike'),
      onClick: () => editor.chain().focus().toggleStrike().run()
    },
    {
      label: 'Bulleted list',
      icon: <FaListUl />,
      isActive: editor.isActive('bulletList'),
      onClick: () => editor.chain().focus().toggleBulletList().run()
    },
    {
      label: 'Numbered list',
      icon: <FaListOl />,
      isActive: editor.isActive('orderedList'),
      onClick: () => editor.chain().focus().toggleOrderedList().run()
    },
    {
      label: 'Quote',
      icon: <FaQuoteLeft />,
      isActive: editor.isActive('blockquote'),
      onClick: () => editor.chain().focus().toggleBlockquote().run()
    },
    {
      label: 'Link',
      icon: <FaLink />,
      isActive: editor.isActive('link'),
      onClick: onOpenLink
    }
  ]

  return (
    <HStack gap={0} px={2} py={1} bg="gray.800" borderBottomWidth="1px" borderColor="gray.700">
      {buttons.map((b) => (
        <Tooltip key={b.label} content={b.label}>
          <IconButton
            aria-label={b.label}
            size="xs"
            variant={b.isActive ? 'subtle' : 'ghost'}
            colorPalette={b.isActive ? 'teal' : 'gray'}
            onClick={b.onClick}
          >
            {b.icon}
          </IconButton>
        </Tooltip>
      ))}
    </HStack>
  )
}
