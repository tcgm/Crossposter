import { Badge, Box, Button, Checkbox, Field, Flex, HStack, IconButton, Input, Text, VStack } from '@chakra-ui/react'
import { useEffect, useMemo, useRef, useState } from 'react'
import { FaInfoCircle, FaList, FaThLarge } from 'react-icons/fa'
import type { Account, DiscordChannel, PlatformDef, PostDraft, PostImage, PostResult, PostStatus } from '@shared/types'
import { SessionPanel } from '../components/SessionPanel'
import { RichTextEditor } from '../components/RichTextEditor'
import { ImageDropzone } from '../components/ImageDropzone'
import { DebugSnapshotModal } from '../components/DebugSnapshotModal'
import { PlatformIcon } from '../components/PlatformIcon'
import { AccountTile } from '../components/AccountTile'
import { Tooltip } from '../components/ui/tooltip'
import { toaster } from '../components/ui/toaster'

const STATUS_DOT_COLOR: Record<PostStatus, string> = {
  idle: 'gray.500',
  loading: 'blue.400',
  filled: 'green.400',
  error: 'red.400'
}

const VIEW_MODE_KEY = 'crossposter:composeViewMode'

/**
 * What one selectable row/tile actually sends to. Almost always one target per
 * account — except Discord, where one account can fan out to several channels,
 * so each channel gets its own target key and can be picked independently.
 */
interface SendTarget {
  key: string
  account: Account
  channel?: DiscordChannel
  label: string
  subtitle: string
}

interface ComposerPageProps {
  accounts: Account[]
  platforms: PlatformDef[]
  /** Bumped by the parent (toolbar button, tray "New Post") to reset the composer. */
  resetSignal?: number
}

export function ComposerPage({ accounts, platforms, resetSignal }: ComposerPageProps): React.JSX.Element {
  const [title, setTitle] = useState('')
  const [bodyHtml, setBodyHtml] = useState('')
  const [bodyText, setBodyText] = useState('')
  const [images, setImages] = useState<PostImage[]>([])
  const [selected, setSelected] = useState<Set<string>>(new Set())
  const [results, setResults] = useState<Record<string, PostResult>>({})
  const [reviewAccountId, setReviewAccountId] = useState<string | null>(null)
  const [composeUrlOverride, setComposeUrlOverride] = useState<string | undefined>(undefined)
  const [pendingDraft, setPendingDraft] = useState<PostDraft | null>(null)
  const [snapshotKey, setSnapshotKey] = useState<string | null>(null)
  const [linkModalOpen, setLinkModalOpen] = useState(false)
  const [viewMode, setViewMode] = useState<'list' | 'grid'>(
    () => (localStorage.getItem(VIEW_MODE_KEY) as 'list' | 'grid') || 'list'
  )
  // Forces RichTextEditor to remount on a new post — it owns its own tiptap
  // editor state internally, so there's no "content" prop we could clear from
  // out here.
  const [editorKey, setEditorKey] = useState(0)

  function resetComposer(): void {
    setTitle('')
    setBodyHtml('')
    setBodyText('')
    setImages([])
    setSelected(new Set())
    setResults({})
    setReviewAccountId(null)
    setComposeUrlOverride(undefined)
    setPendingDraft(null)
    setSnapshotKey(null)
    setSendQueue([])
    setQueueIndex(-1)
    setEditorKey((k) => k + 1)
  }

  // Skip the reset on first mount — resetSignal starts at 0 and a fresh
  // composer is already empty; only react to it actually changing.
  const resetMounted = useRef(false)
  useEffect(() => {
    if (!resetMounted.current) {
      resetMounted.current = true
      return
    }
    resetComposer()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [resetSignal])

  function changeViewMode(mode: 'list' | 'grid'): void {
    setViewMode(mode)
    localStorage.setItem(VIEW_MODE_KEY, mode)
  }

  const platformOf = (id: string): PlatformDef | undefined => platforms.find((p) => p.id === id)
  const reviewAccount = accounts.find((a) => a.id === reviewAccountId) ?? null

  // Discord accounts explode into one target per configured channel — that's
  // what lets a channel be picked (or not) independently of its siblings,
  // instead of an account-level toggle fanning out to all of them at once.
  const sendTargets = useMemo<SendTarget[]>(() => {
    const targets: SendTarget[] = []
    for (const account of accounts) {
      const platform = platformOf(account.platform)
      if (platform?.supportsChannels) {
        const channels = account.channels ?? []
        if (channels.length === 0) {
          targets.push({ key: account.id, account, label: account.label, subtitle: 'No channels configured' })
        } else {
          for (const channel of channels) {
            targets.push({
              key: `${account.id}:${channel.id}`,
              account,
              channel,
              label: channel.label,
              subtitle: `${account.label} · ${platform.name}`
            })
          }
        }
      } else {
        targets.push({ key: account.id, account, label: account.label, subtitle: platform?.name ?? account.platform })
      }
    }
    return targets
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [accounts, platforms])

  const selectedTargets = useMemo(() => sendTargets.filter((t) => selected.has(t.key)), [sendTargets, selected])
  const tightestLimit = useMemo(() => {
    const limits = selectedTargets
      .map((t) => platformOf(t.account.platform)?.maxChars)
      .filter((n): n is number => typeof n === 'number')
    return limits.length ? Math.min(...limits) : undefined
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectedTargets, platforms])

  function toggle(key: string): void {
    setSelected((prev) => {
      const next = new Set(prev)
      if (next.has(key)) next.delete(key)
      else next.add(key)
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
  // SessionPanel's onShown only reports back an accountId, not which target key
  // triggered it — sends are strictly sequential, so tracking "whichever target
  // is in flight right now" here is enough to resolve the right promise.
  const currentTargetKeyRef = useRef<string | null>(null)

  // SessionPanel calls window.api.view.show itself once it mounts for the account
  // we're reviewing; only once that resolves (onShown) is the compose page actually
  // attached and on screen, so that's the signal to run the fill script.
  async function sendToTarget(target: SendTarget): Promise<PostResult> {
    const platform = platformOf(target.account.platform)
    const draft: PostDraft = {
      title: platform?.supportsTitle ? title : undefined,
      // Rich platforms get the formatted HTML (turned into a real paste event on
      // the page); plain-text-only ones get the flattened text instead.
      body: platform?.supportsRichText ? bodyHtml : bodyText,
      plainText: bodyText,
      images: platform?.supportsImages ? images : []
    }
    setPendingDraft(draft)
    setComposeUrlOverride(target.channel?.url)
    currentTargetKeyRef.current = target.key
    setReviewAccountId(target.account.id)

    return new Promise<PostResult>((resolve) => {
      pendingResolvers.current.set(target.key, resolve)
    })
  }

  async function handleShown(accountId: string): Promise<void> {
    if (!pendingDraft) return
    const result = await window.api.post.fillDraft(accountId, pendingDraft)
    setPendingDraft(null)
    const key = currentTargetKeyRef.current
    if (key) {
      pendingResolvers.current.get(key)?.(result)
      pendingResolvers.current.delete(key)
    }
  }

  async function runSend(target: SendTarget): Promise<void> {
    const platform = platformOf(target.account.platform)
    if (platform?.supportsChannels && !target.channel) {
      // Placeholder target for a channel-less Discord account — nothing to send.
      setResults((prev) => ({
        ...prev,
        [target.key]: {
          accountId: target.account.id,
          status: 'error',
          message: 'No channels configured — add one for this account on the Accounts tab first.'
        }
      }))
      return
    }

    setResults((prev) => ({ ...prev, [target.key]: { accountId: target.account.id, status: 'loading' } }))
    const result = await sendToTarget(target)
    setResults((prev) => ({ ...prev, [target.key]: result }))
    if (result.status === 'error') {
      toaster.create({ title: `${target.label} fill failed`, description: result.message, type: 'error' })
    }
  }

  // Multi-posting steps through selected destinations one at a time rather
  // than auto-advancing: only one embedded session panel is visible, and
  // immediately swapping to the next target the moment a fill lands gave the
  // user no chance to actually look at (let alone click Post on) any site but
  // the last one. Instead we fill the first target and then wait for the
  // user to explicitly continue before moving on.
  const [sendQueue, setSendQueue] = useState<SendTarget[]>([])
  const [queueIndex, setQueueIndex] = useState(-1)
  const queueActive = queueIndex >= 0 && queueIndex < sendQueue.length

  async function startSendQueue(): Promise<void> {
    const queue = selectedTargets
    if (!queue.length) return
    setSendQueue(queue)
    setQueueIndex(0)
    await runSend(queue[0])
  }

  async function advanceQueue(): Promise<void> {
    const next = queueIndex + 1
    if (next >= sendQueue.length) {
      setSendQueue([])
      setQueueIndex(-1)
      return
    }
    setQueueIndex(next)
    await runSend(sendQueue[next])
  }

  const hasContent = bodyText.trim().length > 0

  return (
    <Flex gap={6} h="full" minH={0}>
      {/* Sized to the window: the editor and the destination list share the height
          left after the fixed parts, so the column fits without scrolling. Only a
          window too short for their minimums (editor 140px, list 120px; the list never takes more than 40%) makes the column itself scroll. */}
      <Flex direction="column" gap={3} w="clamp(340px, 32vw, 560px)" flexShrink={0} minH={0} overflowY="auto" pr={1}>
        <Field.Root flexShrink={0}>
          <Field.Label fontSize="sm">Title</Field.Label>
          <Input
            size="sm"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="Optional, used only where the platform supports it"
          />
        </Field.Root>
        <Field.Root flex="1 1 0">
          <Field.Label fontSize="sm">
            Post body
            <Tooltip content="Formatting sends as-is to platforms that support it (Patreon); everywhere else it's flattened to plain text automatically.">
              <Box as="span" color="gray.500" display="inline-flex" cursor="help">
                <FaInfoCircle size="0.85em" />
              </Box>
            </Tooltip>
          </Field.Label>
          <Box w="full" flex="1" minH="140px" display="flex" flexDirection="column">
          <RichTextEditor
            fill
            key={editorKey}
            richText
            onChange={(html, text) => {
              setBodyHtml(html)
              setBodyText(text)
            }}
            onDropFiles={addDroppedFiles}
            onLinkModalChange={setLinkModalOpen}
          />
          </Box>
          <HStack justify="space-between" mt={1} w="full" flexShrink={0}>
            <Text fontSize="xs" color="gray.500">
              {tightestLimit ? `Tightest limit among selected: ${tightestLimit} chars` : 'No character limit for current selection'}
            </Text>
            <Text fontSize="xs" color={tightestLimit && bodyText.length > tightestLimit ? 'red.400' : 'gray.500'}>
              {bodyText.length}
              {tightestLimit ? ` / ${tightestLimit}` : ''}
            </Text>
          </HStack>
        </Field.Root>

        <Field.Root flexShrink={0}>
          <Field.Label fontSize="sm">Images</Field.Label>
          <Box w="full">
            <ImageDropzone images={images} onChange={setImages} />
          </Box>
        </Field.Root>

        <Flex direction="column" flex="0 1 auto" minH="120px" maxH="40%">
          <HStack justify="space-between" mb={1} flexShrink={0}>
            <Text fontSize="sm" fontWeight="medium">
              Send to
            </Text>
            <HStack gap={0} bg="gray.800" borderRadius="md" p="2px">
              <Tooltip content="List view">
                <IconButton
                  aria-label="List view"
                  size="xs"
                  variant={viewMode === 'list' ? 'solid' : 'ghost'}
                  colorPalette={viewMode === 'list' ? 'teal' : 'gray'}
                  onClick={() => changeViewMode('list')}
                >
                  <FaList size="0.75em" />
                </IconButton>
              </Tooltip>
              <Tooltip content="Icon tiles">
                <IconButton
                  aria-label="Icon tiles view"
                  size="xs"
                  variant={viewMode === 'grid' ? 'solid' : 'ghost'}
                  colorPalette={viewMode === 'grid' ? 'teal' : 'gray'}
                  onClick={() => changeViewMode('grid')}
                >
                  <FaThLarge size="0.75em" />
                </IconButton>
              </Tooltip>
            </HStack>
          </HStack>

          {sendTargets.length === 0 && (
            <Text fontSize="sm" color="gray.500">
              Add an account on the Accounts tab first.
            </Text>
          )}

          {sendTargets.length > 0 && viewMode === 'list' && (
            <VStack align="stretch" gap={2} overflowY="auto" minH={0} pr={1}>
              {sendTargets.map((target) => {
                const platform = platformOf(target.account.platform)
                const result = results[target.key]
                const isSelected = selected.has(target.key)
                const isDisabled = !target.channel && platform?.supportsChannels && !target.account.channels?.length
                return (
                  <HStack
                    key={target.key}
                    bg="gray.800"
                    px={3}
                    py={1.5}
                    flexShrink={0}
                    borderRadius="lg"
                    justify="space-between"
                    borderWidth="1px"
                    borderColor={isSelected ? 'teal.400' : 'transparent'}
                    opacity={isDisabled ? 0.6 : 1}
                    cursor={isDisabled ? 'not-allowed' : 'pointer'}
                    role="button"
                    tabIndex={isDisabled ? -1 : 0}
                    onClick={() => !isDisabled && toggle(target.key)}
                    onKeyDown={(e) => {
                      if (!isDisabled && (e.key === 'Enter' || e.key === ' ')) {
                        e.preventDefault()
                        toggle(target.key)
                      }
                    }}
                    _hover={isDisabled ? undefined : { bg: 'gray.700' }}
                  >
                    <HStack gap={3} minW={0}>
                      <Checkbox.Root
                        checked={isSelected}
                        disabled={isDisabled}
                        colorPalette="teal"
                        pointerEvents="none"
                      >
                        <Checkbox.HiddenInput tabIndex={-1} />
                        <Checkbox.Control />
                      </Checkbox.Root>
                      <PlatformIcon platform={target.account.platform} color={platform?.color} boxSize="24px" />
                      <Text fontSize="sm" fontWeight="medium" lineClamp={1} minW={0}>
                        {target.label}
                        <Text as="span" fontSize="xs" fontWeight="normal" color="gray.500" ms={2}>
                          {target.subtitle}
                        </Text>
                      </Text>
                    </HStack>
                    <HStack gap={2} onClick={(e) => e.stopPropagation()}>
                      {result && <StatusBadge result={result} />}
                      {result?.debugSnapshot && (
                        <Button size="xs" variant="ghost" onClick={() => setSnapshotKey(target.key)}>
                          View page info
                        </Button>
                      )}
                      <Button
                        size="xs"
                        variant="outline"
                        onClick={() => runSend(target)}
                        disabled={!hasContent || isDisabled}
                      >
                        Fill
                      </Button>
                    </HStack>
                  </HStack>
                )
              })}
            </VStack>
          )}

          {sendTargets.length > 0 && viewMode === 'grid' && (
            <Flex wrap="wrap" gap={3} overflowY="auto" minH={0} alignContent="flex-start">
              {sendTargets.map((target) => {
                const platform = platformOf(target.account.platform)
                const result = results[target.key]
                return (
                  <AccountTile
                    key={target.key}
                    account={target.account}
                    label={target.label}
                    platform={platform}
                    selected={selected.has(target.key)}
                    onToggle={() => toggle(target.key)}
                    corner={
                      result ? (
                        <Tooltip content={result.message}>
                          <Box boxSize="8px" borderRadius="full" bg={STATUS_DOT_COLOR[result.status]} />
                        </Tooltip>
                      ) : undefined
                    }
                  />
                )
              })}
            </Flex>
          )}
        </Flex>

        {queueActive ? (
          <VStack align="stretch" gap={2} flexShrink={0}>
            <Text fontSize="xs" color="gray.400">
              Filled {queueIndex + 1} of {sendQueue.length} — review "{sendQueue[queueIndex].label}" on the right
              and click Post yourself, then continue.
            </Text>
            <HStack>
              <Button colorPalette="teal" flex="1" onClick={advanceQueue}>
                {queueIndex + 1 < sendQueue.length ? `Continue to ${sendQueue[queueIndex + 1].label}` : 'Finish'}
              </Button>
              <Button
                variant="outline"
                onClick={() => {
                  setSendQueue([])
                  setQueueIndex(-1)
                }}
              >
                Stop
              </Button>
            </HStack>
          </VStack>
        ) : (
          <Button
            colorPalette="teal"
            size="lg"
            flexShrink={0}
            disabled={selectedTargets.length === 0 || !hasContent}
            onClick={startSendQueue}
          >
            Send to {selectedTargets.length || ''} selected destination{selectedTargets.length === 1 ? '' : 's'}
          </Button>
        )}
      </Flex>

      <Box flex="1" minW={0}>
        {reviewAccount ? (
          <SessionPanel
            account={reviewAccount}
            mode="compose"
            platformName={platformOf(reviewAccount.platform)?.name ?? reviewAccount.platform}
            onClose={() => setReviewAccountId(null)}
            onShown={handleShown}
            composeUrl={composeUrlOverride}
            suspended={snapshotKey !== null || linkModalOpen}
          />
        ) : (
          <Flex
            h="full"
            align="center"
            justify="center"
            color="gray.500"
            borderWidth="1px"
            borderColor="gray.800"
            borderRadius="lg"
          >
            <Text fontSize="sm" textAlign="center" px={8}>
              After you fill a draft in, its real compose page opens here — review it and click Post yourself,
              on the actual site.
            </Text>
          </Flex>
        )}
      </Box>

      {snapshotKey && results[snapshotKey]?.debugSnapshot && (
        <DebugSnapshotModal
          isOpen
          onClose={() => setSnapshotKey(null)}
          snapshot={results[snapshotKey].debugSnapshot as string}
          platformName={
            platformOf(sendTargets.find((t) => t.key === snapshotKey)?.account.platform ?? '')?.name ??
            'this platform'
          }
        />
      )}
    </Flex>
  )
}

function StatusBadge({ result }: { result: PostResult }): React.JSX.Element {
  const map = {
    idle: { color: 'gray', label: 'Idle' },
    loading: { color: 'blue', label: 'Filling…' },
    filled: { color: 'green', label: 'Filled' },
    error: { color: 'red', label: 'Error' }
  } as const
  const { color, label } = map[result.status]
  return (
    <Badge colorPalette={color} title={result.message}>
      {label}
    </Badge>
  )
}
