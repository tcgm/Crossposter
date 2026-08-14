import {
  Box,
  Button,
  HStack,
  IconButton,
  Input,
  Modal,
  ModalBody,
  ModalCloseButton,
  ModalContent,
  ModalFooter,
  ModalHeader,
  ModalOverlay,
  Tooltip
} from '@chakra-ui/react'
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
import { useState } from 'react'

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
}

export function RichTextEditor({
  placeholder,
  richText,
  onChange,
  onDropFiles,
  onLinkModalChange
}: RichTextEditorProps): JSX.Element {
  const [linkModalOpen, setLinkModalOpenState] = useState(false)
  function setLinkModalOpen(open: boolean): void {
    setLinkModalOpenState(open)
    onLinkModalChange?.(open)
  }
  const [linkValue, setLinkValue] = useState('')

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
    <Box borderWidth="1px" borderColor="gray.700" borderRadius="lg" overflow="hidden">
      {richText && <Toolbar editor={editor} onOpenLink={openLinkModal} />}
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

      <Modal isOpen={linkModalOpen} onClose={() => setLinkModalOpen(false)} size="sm">
        <ModalOverlay />
        <ModalContent bg="gray.800">
          <ModalHeader fontSize="md">Link URL</ModalHeader>
          <ModalCloseButton />
          <ModalBody>
            <Input
              value={linkValue}
              onChange={(e) => setLinkValue(e.target.value)}
              placeholder="https://"
              autoFocus
              onKeyDown={(e) => {
                if (e.key === 'Enter') applyLink()
              }}
            />
          </ModalBody>
          <ModalFooter>
            <Button variant="ghost" mr={2} onClick={() => setLinkModalOpen(false)}>
              Cancel
            </Button>
            <Button colorScheme="teal" onClick={applyLink}>
              {linkValue.trim() === '' ? 'Remove link' : 'Apply'}
            </Button>
          </ModalFooter>
        </ModalContent>
      </Modal>
    </Box>
  )
}

function Toolbar({ editor, onOpenLink }: { editor: Editor; onOpenLink: () => void }): JSX.Element {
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
      onClick: onOpenLink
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
