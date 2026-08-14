import { Flex, HStack, Heading, Tab, TabList, TabPanel, TabPanels, Tabs } from '@chakra-ui/react'
import { useCallback, useEffect, useState } from 'react'
import type { Account, PlatformDef } from '@shared/types'
import { ComposerPage } from './pages/ComposerPage'
import { AccountsPage } from './pages/AccountsPage'

function App(): JSX.Element {
  const [accounts, setAccounts] = useState<Account[]>([])
  const [platforms, setPlatforms] = useState<PlatformDef[]>([])

  const refreshAccounts = useCallback(async () => {
    setAccounts(await window.api.accounts.list())
  }, [])

  useEffect(() => {
    window.api.platforms.list().then(setPlatforms)
    refreshAccounts()
  }, [refreshAccounts])

  return (
    <Flex direction="column" h="100%" p={4} overflow="hidden">
      <HStack mb={4} justify="space-between">
        <Heading size="md">Crossposter</Heading>
       {/*<Text fontSize="xs" color="gray.500">
          No APIs — every post is filled into the real, logged-in site for you to review and send.
        </Text>*/}
      </HStack>

      <Tabs flex="1" minH={0} display="flex" flexDirection="column" colorScheme="blue">
        <TabList flexShrink={0}>
          <Tab>Compose</Tab>
          <Tab>Accounts</Tab>
        </TabList>
        <TabPanels flex="1" minH={0} overflow="hidden">
          <TabPanel h="full" p={0}>
            <ComposerPage accounts={accounts} platforms={platforms} />
          </TabPanel>
          <TabPanel h="full" p={0}>
            <AccountsPage accounts={accounts} platforms={platforms} onAccountsChanged={refreshAccounts} />
          </TabPanel>
        </TabPanels>
      </Tabs>
    </Flex>
  )
}

export default App
