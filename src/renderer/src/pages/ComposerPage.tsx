import {
  Badge,
  Box,
  Button,
  Checkbox,
  Flex,
  FormControl,
  FormLabel,
  HStack,
  Heading,
  Input,
  Text,
  VStack,
  useToast
} from '@chakra-ui/react'
import { useMemo, useRef, useState } from 'react'
import type { Account, PlatformDef, PostDraft, PostImage, PostResult } from '@shared/types'
import { SessionPanel } from '../components/SessionPanel'
import { RichTextEditor } from '../components/RichTextEditor'
import { ImageDropzone } from '../components/ImageDropzone'
import { DebugSnapshotModal } from '../components/DebugSnapshotModal'

interface ComposerPageProps {
  accounts: Account[]
  platforms: PlatformDef[]
}

export function ComposerPage({ accounts, platforms }: ComposerPageProps): JSX.Element {
  const toast = useToast()
  const [title, setTitle] = useState('')
  const [bodyHtml, setBodyHtml] = useState('')
  const [bodyText, setBodyText] = useState('')
  const [images, setImages] = useState<PostImage[]>([])
  const [selected, setSelected] = useState<Set<string>>(new Set())
  const [results, setResults] = useState<Record<string, PostResult>>({})
  const [reviewAccountId, setReviewAccountId] = useState<string | null>(null)
  const [pendingDraft, setPendingDraft] = useState<PostDraft | null>(null)
  const [snapshotAccountId, setSnapshotAccountId] = useState<string | null>(null)

  const platformOf = (id: string): PlatformDef | undefined => platforms.find((p) => p.id === id)
  const reviewAccount = accounts.find((a) => a.id === reviewAccountId) ?? null

  const selectedAccounts = useMemo(() => accounts.filter((a) => selected.has(a.id)), [accounts, selected])
  const tightestLimit = useMemo(() => {
    const limits = selectedAccounts
      .map((a) => platformOf(a.platform)?.maxChars)
      .filter((n): n is number => typeof n === 'number')
    return limits.length ? Math.min(...limits) : undefined
  }, [selectedAccounts, platforms])

  function toggle(id: string): void {
    setSelected((prev) => {
      const next = new Set(prev)
      if (next.has(id)) next.delete(id)
      else next.add(id)
      return next
    })
  }

  function addDroppedFiles(files: File[]): void {
    setImages((prev) => [
      ...prev,
      ...files.map((file) => ({ path: window.api.files.getPathForFile(file), name: file.name }))
    ])
  }

  const pendingResolvers = useRef<Map<string, (result: PostResult) => void>>(new Map())

  // SessionPanel calls window.api.view.show itself once it mounts for the account
  // we're reviewing; only once that resolves (onShown) is the compose page actually
  // attached and on screen, so that's the signal to run the fill script.
  async function sendToAccount(account: Account): Promise<void> {
    const platform = platformOf(account.platform)
    const draft: PostDraft = {
      title: platform?.supportsTitle ? title : undefined,
      // Rich platforms get the formatted HTML (turned into a real paste event on
      // the page); plain-text-only ones get the flattened text instead.
      body: platform?.supportsRichText ? bodyHtml : bodyText,
      plainText: bodyText,
      images: platform?.supportsImages ? images : []
    }
    setResults((prev) => ({ ...prev, [account.id]: { accountId: account.id, status: 'loading' } }))
    setPendingDraft(draft)
    setReviewAccountId(account.id)

    const result = await new Promise<PostResult>((resolve) => {
      pendingResolvers.current.set(account.id, resolve)
    })
    setResults((prev) => ({ ...prev, [account.id]: result }))
    if (result.status === 'error') {
      toast({ title: `${platform?.name ?? account.platform} fill failed`, description: result.message, status: 'error' })
    }
  }

  async function handleShown(accountId: string): Promise<void> {
    if (!pendingDraft) return
    const result = await window.api.post.fillDraft(accountId, pendingDraft)
    setPendingDraft(null)
    pendingResolvers.current.get(accountId)?.(result)
    pendingResolvers.current.delete(accountId)
  }

  async function sendToSelected(): Promise<void> {
    for (const account of selectedAccounts) {
      // Sequential on purpose: only one embedded session panel is visible at a time,
      // and each fill deserves a moment for the user to see it land before the next.
      // eslint-disable-next-line no-await-in-loop
      await sendToAccount(account)
    }
  }

  const hasContent = bodyText.trim().length > 0

  return (
    <Flex gap={6} h="full">
      <VStack align="stretch" spacing={4} w="420px" flexShrink={0} overflowY="auto">
        <Heading size="sm">Compose</Heading>
        <FormControl>
          <FormLabel fontSize="sm">Title (used only where the platform supports it)</FormLabel>
          <Input value={title} onChange={(e) => setTitle(e.target.value)} placeholder="Optional title" />
        </FormControl>
        <FormControl>
          <FormLabel fontSize="sm">Post body</FormLabel>
          <RichTextEditor
            richText
            onChange={(html, text) => {
              setBodyHtml(html)
              setBodyText(text)
            }}
            onDropFiles={addDroppedFiles}
          />
          <Text fontSize="xs" color="gray.500" mt={1}>
            Formatting sends as-is to platforms that support it (Patreon); everywhere else it's flattened to plain
            text automatically.
          </Text>
          <HStack justify="space-between" mt={1}>
            <Text fontSize="xs" color="gray.500">
              {tightestLimit ? `Tightest limit among selected: ${tightestLimit} chars` : 'No character limit for current selection'}
            </Text>
            <Text fontSize="xs" color={tightestLimit && bodyText.length > tightestLimit ? 'red.400' : 'gray.500'}>
              {bodyText.length}
              {tightestLimit ? ` / ${tightestLimit}` : ''}
            </Text>
          </HStack>
        </FormControl>

        <FormControl>
          <FormLabel fontSize="sm">Images</FormLabel>
          <ImageDropzone images={images} onChange={setImages} />
        </FormControl>

        <Box>
          <FormLabel fontSize="sm">Send to</FormLabel>
          <VStack align="stretch" spacing={2}>
            {accounts.length === 0 && (
              <Text fontSize="sm" color="gray.500">
                Add an account on the Accounts tab first.
              </Text>
            )}
            {accounts.map((account) => {
              const platform = platformOf(account.platform)
              const result = results[account.id]
              return (
                <HStack key={account.id} bg="gray.800" p={3} borderRadius="md" justify="space-between">
                  <Checkbox isChecked={selected.has(account.id)} onChange={() => toggle(account.id)}>
                    <HStack>
                      <Badge bg={platform?.color} color="white">
                        {platform?.name ?? account.platform}
                      </Badge>
                      <Text fontSize="sm">{account.label}</Text>
                    </HStack>
                  </Checkbox>
                  <HStack>
                    {result && <StatusBadge result={result} />}
                    {result?.debugSnapshot && (
                      <Button size="xs" variant="ghost" onClick={() => setSnapshotAccountId(account.id)}>
                        View page info
                      </Button>
                    )}
                    <Button size="xs" variant="outline" onClick={() => sendToAccount(account)} isDisabled={!hasContent}>
                      Fill
                    </Button>
                  </HStack>
                </HStack>
              )
            })}
          </VStack>
        </Box>

        <Button colorScheme="teal" isDisabled={selectedAccounts.length === 0 || !hasContent} onClick={sendToSelected}>
          Send to {selectedAccounts.length || ''} selected account{selectedAccounts.length === 1 ? '' : 's'}
        </Button>
      </VStack>

      <Box flex="1" minW={0}>
        {reviewAccount ? (
          <SessionPanel
            account={reviewAccount}
            mode="compose"
            platformName={platformOf(reviewAccount.platform)?.name ?? reviewAccount.platform}
            onClose={() => setReviewAccountId(null)}
            onShown={handleShown}
          />
        ) : (
          <Flex h="full" align="center" justify="center" color="gray.500" borderWidth="1px" borderColor="gray.800" borderRadius="md">
            <Text fontSize="sm" textAlign="center" px={8}>
              After you fill a draft in, its real compose page opens here — review it and click Post yourself,
              on the actual site.
            </Text>
          </Flex>
        )}
      </Box>

      {snapshotAccountId && results[snapshotAccountId]?.debugSnapshot && (
        <DebugSnapshotModal
          isOpen
          onClose={() => setSnapshotAccountId(null)}
          snapshot={results[snapshotAccountId].debugSnapshot as string}
          platformName={
            platformOf(accounts.find((a) => a.id === snapshotAccountId)?.platform ?? '')?.name ?? 'this platform'
          }
        />
      )}
    </Flex>
  )
}

function StatusBadge({ result }: { result: PostResult }): JSX.Element {
  const map = {
    idle: { color: 'gray', label: 'Idle' },
    loading: { color: 'blue', label: 'Filling…' },
    filled: { color: 'green', label: 'Filled' },
    error: { color: 'red', label: 'Error' }
  } as const
  const { color, label } = map[result.status]
  return (
    <Badge colorScheme={color} title={result.message}>
      {label}
    </Badge>
  )
}
