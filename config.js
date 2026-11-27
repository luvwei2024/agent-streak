// AgentStreak — configuration
// Edit the contract address below once AgentStreakCheckIn is deployed and
// verified. Until then the placeholder zero address keeps the site in an
// honest "not live yet" state: no fake data, no fake transactions.
const AGENTSTREAK_CONFIG = {
  // AgentStreakCheckIn contract address.
  // Deployed to BSC mainnet 2026-11-27 (M5), verified exact_match on Sourcify.
  checkInContractAddress: "0x5AaD539F0E2a32F7561fEe3a37C1C1C78b89d057",

  // Block the check-in contract was deployed at (set after deploy so the
  // leaderboard can query CheckIn events from the right starting point).
  // Leave null to query only a recent window of blocks instead.
  deploymentBlock: 136054220,

  // Agent ID registry (ERC-721). Mainnet address from the contract spec.
  registryAddress: "0x60b9262456de011f7d15a54cdd8c48baaa8b022f",

  // Networks. Mainnet is the live network; testnet is for testing only.
  mainnetChainId: 56,
  testnetChainId: 97,
  mainnetName: "BSC Mainnet",
  testnetName: "BSC Testnet",

  // Public read-only RPC endpoint used for the leaderboard (eth_getLogs).
  // No API key, no account, no tracking. Verified 2026-11-27: Ankr's public
  // BSC endpoint now requires an API key (401 Unauthorized), so it is NOT
  // used. Primary + fallbacks below all answered eth_blockNumber.
  rpcUrl: "https://bsc-dataseed1.bnbchain.org",
  rpcFallbackUrls: [
    "https://bsc.publicnode.com",
    "https://bsc-dataseed1.ninicoin.io/"
  ],

  // Leaderboard: how far back to scan when deploymentBlock is unknown.
  leaderboardRecentBlocks: 50000,
  leaderboardChunkSize: 5000,
  leaderboardMaxEntries: 20
};
