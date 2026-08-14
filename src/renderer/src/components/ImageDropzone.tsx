import { Box, CloseButton, HStack, Image, Text, VStack } from '@chakra-ui/react'
import { useRef, useState } from 'react'
import type { PostImage } from '@shared/types'

interface ImageDropzoneProps {
  images: PostImage[]
  onChange: (images: PostImage[]) => void
}

/**
 * Drag-and-drop (or click-to-browse) image picker. Dropped/selected files are
 * turned into real filesystem paths via preload's getPathForFile — that's the
 * form main needs to hand them to a page's file input over CDP later.
 */
export function ImageDropzone({ images, onChange }: ImageDropzoneProps): JSX.Element {
  const [dragOver, setDragOver] = useState(false)
  const inputRef = useRef<HTMLInputElement>(null)

  function addFiles(fileList: FileList | File[]): void {
    const files = Array.from(fileList).filter((f) => f.type.startsWith('image/'))
    if (!files.length) return
    const added: PostImage[] = files.map((file) => ({
      path: window.api.files.getPathForFile(file),
      name: file.name
    }))
    onChange([...images, ...added])
  }

  function removeAt(index: number): void {
    onChange(images.filter((_, i) => i !== index))
  }

  return (
    <VStack align="stretch" spacing={3}>
      <Box
        borderWidth="1px"
        borderStyle="dashed"
        borderColor={dragOver ? 'teal.400' : 'gray.700'}
        bg={dragOver ? 'teal.900' : 'gray.800'}
        borderRadius="lg"
        px={4}
        py={6}
        textAlign="center"
        cursor="pointer"
        transition="background 0.1s, border-color 0.1s"
        onClick={() => inputRef.current?.click()}
        onDragOver={(e) => {
          e.preventDefault()
          setDragOver(true)
        }}
        onDragLeave={() => setDragOver(false)}
        onDrop={(e) => {
          e.preventDefault()
          setDragOver(false)
          addFiles(e.dataTransfer.files)
        }}
      >
        <Text fontSize="sm" color="gray.400">
          Drag images here, or click to browse
        </Text>
        <input
          ref={inputRef}
          type="file"
          accept="image/*"
          multiple
          hidden
          onChange={(e) => {
            if (e.target.files) addFiles(e.target.files)
            e.target.value = ''
          }}
        />
      </Box>

      {images.length > 0 && (
        <HStack spacing={2} wrap="wrap">
          {images.map((img, i) => (
            <Box key={img.path + i} position="relative">
              <Image
                src={`file://${img.path.replace(/\\/g, '/')}`}
                alt={img.name}
                boxSize="64px"
                objectFit="cover"
                borderRadius="md"
                borderWidth="1px"
                borderColor="gray.700"
              />
              <CloseButton
                size="sm"
                position="absolute"
                top="-8px"
                right="-8px"
                bg="gray.900"
                borderRadius="full"
                onClick={() => removeAt(i)}
              />
            </Box>
          ))}
        </HStack>
      )}
    </VStack>
  )
}
