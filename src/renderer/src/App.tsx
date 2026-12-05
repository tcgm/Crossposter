import { Button, Flex, HStack, Heading, Tabs } from '@chakra-ui/react'
import { FaPlus } from 'react-icons/fa'
import { useCallback, useEffect, useState } from 'react'
import type { Account, PlatformDef } from '@shared/types'
import { ComposerPage } from './pages/ComposerPage'
import { AccountsPage } from './pages/AccountsPage'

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
    <Flex direction="column" h="100%" px={8} py={6} overflow="hidden">
      <HStack mb={6} justify="space-between" flexShrink={0}>
        <Heading size="xl">Crossposter</Heading>
        <Button size="sm" colorPalette="teal" variant="outline" onClick={startNewPost}>
          <FaPlus size="0.7em" />
          New Post
        </Button>
      </HStack>

      <Tabs.Root
        value={tab}
        onValueChange={(e) => setTab(e.value as TabId)}
        flex="1"
        minH={0}
        display="flex"
        flexDirection="column"
        colorPalette="blue"
      >
        <Tabs.List flexShrink={0}>
          <Tabs.Trigger value="compose">Compose</Tabs.Trigger>
          <Tabs.Trigger value="accounts">Accounts</Tabs.Trigger>
        </Tabs.List>
        <Tabs.Content value="compose" flex="1" minH={0} overflow="hidden" p={0} pt={6}>
          <ComposerPage accounts={accounts} platforms={platforms} resetSignal={newPostSignal} />
        </Tabs.Content>
        <Tabs.Content value="accounts" flex="1" minH={0} overflow="hidden" p={0} pt={6}>
          <AccountsPage accounts={accounts} platforms={platforms} onAccountsChanged={refreshAccounts} />
        </Tabs.Content>
      </Tabs.Root>
    </Flex>
  )
}

export default App
