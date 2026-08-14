import { Box, HStack, IconButton, Tooltip } from '@chakra-ui/react'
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
import Link from '@tiptap/extension-link'
import Placeholder from '@tiptap/extension-placeholder'
interface RichTextEditorProps {
  placeholder?: string
  /** Rich-text (HTML) editing when true; a single-paragraph plain-text box otherwise. */
  richText: boolean
  onChange: (html: string, plainText: string) => void
  onDropFiles?: (files: File[]) => void
}

export function RichTextEditor({ placeholder, richText, onChange, onDropFiles }: RichTextEditorProps): JSX.Element {
  const editor = useEditor({
    extensions: [
      StarterKit.configure({
        // Headings don't make sense for a short social post — keep the toolbar
        // (and the platform's paste handler) focused on inline formatting + lists.
        heading: false
      }),
      Link.configure({ openOnClick: false, autolink: true }),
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
    onUpdate: ({ editor: e }) => onChange(e.getHTML(), e.getText())
  })

  if (!editor) return <Box minH="180px" />

  return (
    <Box borderWidth="1px" borderColor="gray.700" borderRadius="lg" overflow="hidden">
      {richText && <Toolbar editor={editor} />}
      <Box
        className="cp-editor-wrap"
        px={4}
        py={3}
        minH="200px"
        maxH="380px"
        overflowY="auto"
        cursor="text"
        onClick={(e) => {
          // Clicking anywhere in the padded box (not just directly on existing
          // text) should focus the editor, same as a native textarea would —
          // ProseMirror only claims clicks that land on its own content.
          if (e.target === e.currentTarget) editor.chain().focus('end').run()
        }}
        sx={{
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
    </Box>
  )
}

function Toolbar({ editor }: { editor: Editor }): JSX.Element {
  const buttons: Array<{
    label: string
    icon: JSX.Element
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
      onClick: () => {
        const existing = editor.getAttributes('link').href as string | undefined
        const url = window.prompt('Link URL', existing ?? 'https://')
        if (url === null) return
        if (url === '') {
          editor.chain().focus().unsetLink().run()
        } else {
          editor.chain().focus().extendMarkRange('link').setLink({ href: url }).run()
        }
      }
    }
  ]

  return (
    <HStack spacing={0} px={2} py={1} bg="gray.800" borderBottomWidth="1px" borderColor="gray.700">
      {buttons.map((b) => (
        <Tooltip key={b.label} label={b.label} fontSize="xs">
          <IconButton
            aria-label={b.label}
            icon={b.icon}
            size="xs"
            variant="ghost"
            colorScheme={b.isActive ? 'teal' : 'gray'}
            onClick={b.onClick}
          />
        </Tooltip>
      ))}
    </HStack>
  )
}
