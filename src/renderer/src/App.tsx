import { Flex, HStack, Heading, Tab, TabList, TabPanel, TabPanels, Tabs } from '@chakra-ui/react'
import { useCallback, useEffect, useState } from 'react'
import type { Account, PlatformDef } from '@shared/types'
import { ComposerPage } from './pages/ComposerPage'
import { AccountsPage } from './pages/AccountsPage'

const COMPOSE_TAB = 0

function App(): JSX.Element {
  const [accounts, setAccounts] = useState<Account[]>([])
  const [platforms, setPlatforms] = useState<PlatformDef[]>([])
  const [tabIndex, setTabIndex] = useState(COMPOSE_TAB)

  const refreshAccounts = useCallback(async () => {
    setAccounts(await window.api.accounts.list())
  }, [])

  useEffect(() => {
    window.api.platforms.list().then(setPlatforms)
    refreshAccounts()
  }, [refreshAccounts])

  useEffect(() => window.api.tray.onNewPost(() => setTabIndex(COMPOSE_TAB)), [])

  return (
    <Flex direction="column" h="100%" px={8} py={6} overflow="hidden">
      <HStack mb={6} justify="space-between" flexShrink={0}>
        <Heading size="md">Crossposter</Heading>
      </HStack>

      <Tabs
        index={tabIndex}
        onChange={setTabIndex}
        flex="1"
        minH={0}
        display="flex"
        flexDirection="column"
        colorScheme="blue"
      >
        <TabList flexShrink={0}>
          <Tab>Compose</Tab>
          <Tab>Accounts</Tab>
        </TabList>
        <TabPanels flex="1" minH={0} overflow="hidden">
          <TabPanel h="full" p={0} pt={6}>
            <ComposerPage accounts={accounts} platforms={platforms} />
          </TabPanel>
          <TabPanel h="full" p={0} pt={6}>
            <AccountsPage accounts={accounts} platforms={platforms} onAccountsChanged={refreshAccounts} />
          </TabPanel>
        </TabPanels>
      </Tabs>
    </Flex>
  )
}

export default App
