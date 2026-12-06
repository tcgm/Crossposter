import { Button, HStack, Heading, Tabs } from '@chakra-ui/react'
import { FaPlus } from 'react-icons/fa'
import { useCallback, useEffect, useState } from 'react'
import type { Account, PlatformDef } from '@shared/types'
import { ComposerPage } from './pages/ComposerPage'
import { AccountsPage } from './pages/AccountsPage'
import { UpdateControl } from './components/UpdateControl'

type TabId = 'compose' | 'accounts'
const COMPOSE_TAB: TabId = 'compose'

function App(): React.JSX.Element {
  const [accounts, setAccounts] = useState<Account[]>([])
  const [platforms, setPlatforms] = useState<PlatformDef[]>([])
  const [tab, setTab] = useState<TabId>(COMPOSE_TAB)
  // Bumped any time a fresh compose is requested (toolbar button or tray "New
  // Post") — ComposerPage watches this to clear out whatever draft it has.
  const [newPostSignal, setNewPostSignal] = useState(0)

  const refreshAccounts = useCallback(async () => {
    setAccounts(await window.api.accounts.list())
  }, [])

  useEffect(() => {
    window.api.platforms.list().then(setPlatforms)
    refreshAccounts()
  }, [refreshAccounts])

  function startNewPost(): void {
    setTab(COMPOSE_TAB)
    setNewPostSignal((n) => n + 1)
  }

  useEffect(() => window.api.tray.onNewPost(startNewPost), [])

  return (
    // Exactly the window, 100vw x 100vh, never more: a fixed header row, and the
    // active tab gets everything below it. Each page divides that space itself;
    // panels scroll internally, the window never does.
    <Tabs.Root
      value={tab}
      onValueChange={(e) => setTab(e.value as TabId)}
      w="100vw"
      h="100vh"
      px={6}
      pb={5}
      display="flex"
      flexDirection="column"
      overflow="hidden"
      colorPalette="blue"
    >
      <HStack gap={8} flexShrink={0} borderBottomWidth="1px" borderColor="border">
        <Heading size="lg" whiteSpace="nowrap">
          Crossposter
        </Heading>
        <Tabs.List flex="1" borderBottomWidth={0} alignSelf="stretch">
          <Tabs.Trigger value="compose">Compose</Tabs.Trigger>
          <Tabs.Trigger value="accounts">Accounts</Tabs.Trigger>
        </Tabs.List>
        <UpdateControl />
        <Button size="sm" colorPalette="teal" variant="outline" onClick={startNewPost}>
          <FaPlus size="0.7em" />
          New Post
        </Button>
      </HStack>
      <Tabs.Content value="compose" flex="1" minH={0} overflow="hidden" p={0} pt={4}>
        <ComposerPage accounts={accounts} platforms={platforms} resetSignal={newPostSignal} />
      </Tabs.Content>
      <Tabs.Content value="accounts" flex="1" minH={0} overflow="hidden" p={0} pt={4}>
        <AccountsPage accounts={accounts} platforms={platforms} onAccountsChanged={refreshAccounts} />
      </Tabs.Content>
    </Tabs.Root>
  )
}

export default App
