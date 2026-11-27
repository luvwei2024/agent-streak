// AgentStreak — contract ABIs
// These match docs/DESIGN.md and contracts/AgentStreakCheckIn.sol
// (contract file was not present when the frontend was built; the ABI below
// follows the design spec exactly — checkIn, getStreak, getTotalCheckIns,
// getLastCheckInDay, hasCheckedInToday, totalCheckIns, uniqueCheckers,
// and the CheckIn event. Re-verify against the deployed source once it
// is verified on-chain.)

const AGENTSTREAK_CHECKIN_ABI = [
  "function checkIn()",
  "function getStreak(address user) view returns (uint256)",
  "function getTotalCheckIns(address user) view returns (uint256)",
  "function getLastCheckInDay(address user) view returns (uint256)",
  "function hasCheckedInToday(address user) view returns (bool)",
  "function totalCheckIns() view returns (uint256)",
  "function uniqueCheckers() view returns (uint256)",
  "event CheckIn(address indexed user, uint256 indexed day, uint256 streak, uint256 totalCheckIns)"
];

// Minimal ERC-721 read used for the Agent ID holder check.
const AGENT_ID_REGISTRY_ABI = [
  "function balanceOf(address owner) view returns (uint256)"
];
