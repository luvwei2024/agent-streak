# AgentStreak — Frontend

Static one-page site for the AgentStreak hackathon entry: daily on-chain
check-ins for Agent ID holders + a calendar of free mints verified on-chain.
No backend, no build step, no tracking, no database.

## Files

| File | Purpose |
| --- | --- |
| `index.html` | The page (structure + copy). |
| `styles.css` | Dark, mobile-friendly styling. |
| `app.js` | Wallet connect, holder check, check-in, streak display, leaderboard. |
| `config.js` | Contract addresses, chain IDs, public RPC URL. Edit this after deploy. |
| `abi.js` | Contract ABIs (check-in contract + Agent ID registry `balanceOf`). |
| `mints.json` | Mint calendar data. Upcoming starts **empty** on purpose. |

## Stack

- Vanilla JS + **ethers v6.13.5** via pinned CDN:
  `https://cdn.jsdelivr.net/npm/ethers@6.13.5/dist/ethers.umd.min.js`
  (verified HTTP 200 on 2026-11-27; the version exists on jsDelivr.)
- Wallet via `window.ethereum` (MetaMask / Binance Wallet).
- Networks: BSC mainnet (chainId 56) live; BSC testnet (chainId 97) for testing.

## Live status (2026-11-27)

- The check-in contract is **live on BSC mainnet**:
  `0x5AaD539F0E2a32F7561fEe3a37C1C1C78b89d057`
  ([BscScan](https://bscscan.com/address/0x5AaD539F0E2a32F7561fEe3a37C1C1C78b89d057)),
  deployed block 136054220, source verified exact_match on Sourcify.
- The ABI in `abi.js` was re-verified against the deployed, verified
  contract source (Sourcify): all functions (`checkIn`, `getStreak`,
  `getTotalCheckIns`, `getLastCheckInDay`, `hasCheckedInToday`,
  `totalCheckIns`, `uniqueCheckers`) and the `CheckIn` event match.
- `config.js` points at the live contract address and deployment block.
- Hackathon entry: Binance Wallet × BNB Chain Agent ID Hackathon
  (Innovation Award). Submission deadline 2026-12-09 08:00 UTC.

## Run locally

```bash
cd ~/workspace/agent-id-hackathon/frontend
python3 -m http.server 8000
# open http://localhost:8000/ in your browser
```

## Manual test steps

### 1. Static checks (no wallet needed)

```bash
cd ~/workspace/agent-id-hackathon/frontend
node --check app.js && node --check config.js && node --check abi.js
python3 -m http.server 8000 &
curl -s http://localhost:8000/ | head -c 300
curl -s -o /dev/null -w "%{http_code}\n" http://localhost:8000/index.html
curl -s -o /dev/null -w "%{http_code}\n" http://localhost:8000/styles.css
curl -s -o /dev/null -w "%{http_code}\n" http://localhost:8000/app.js
curl -s -o /dev/null -w "%{http_code}\n" http://localhost:8000/config.js
curl -s -o /dev/null -w "%{http_code}\n" http://localhost:8000/abi.js
curl -s -o /dev/null -w "%{http_code}\n" http://localhost:8000/mints.json
```

All local files should return HTTP 200 and `node --check` should print
nothing (no syntax errors). Also confirm in the browser console that the
ethers CDN script loads (`typeof ethers` is `"object"`) and that the page
shows "Check-in is not live yet" while the placeholder address is set.

### 2. Testnet end-to-end (after the testnet deploy)

1. Set `config.js`: `checkInContractAddress` = the testnet contract address,
   and `deploymentBlock` = the deploy block. (Registry on testnet is the
   mock registry address from the deploy, not the mainnet one — update
   `registryAddress` for the testnet run, or deploy the mock and note it.)
2. In MetaMask / Binance Wallet, switch to BSC Testnet (chainId 97).
   Get testnet funds from the BSC testnet faucet.
3. Mint a mock Agent ID from the mock registry (testnet only), if you do
   not already hold one.
4. Open the site, click **Connect Wallet**, approve the connection.
   Expected: your shortened address appears; network shows "BSC Testnet";
   holder status shows "holds an Agent ID".
5. Click **Check in today**. Expected: your wallet pops a transaction
   confirmation. **Review it, then approve — or reject to confirm nothing
   is sent without your approval.**
6. After confirmation, expected: streak shows 1, total check-ins 1, last
   check-in day shows today's UTC date, and the button changes to
   "Already checked in today ✓" and is disabled.
7. Click the button again / reload the page. Expected: it stays disabled
   with "Already checked in today ✓".
8. Leaderboard: after at least one check-in, the table shows your wallet
   (marked "you") with streak 1. Before any check-in it honestly says no
   check-ins were found.
9. Disconnect the wallet in the browser extension and reload: the page
   returns to "Wallet not connected" with no stale streak shown.

### 3. Negative cases to check

- Wallet **without** an Agent ID: holder status says it cannot check in;
  the check-in button is disabled with "Agent ID required".
- Wrong network (e.g. Ethereum mainnet): a warning appears and the
  check-in button is disabled with "Switch network to check in".
- Reject the check-in transaction in the wallet: the page reports
  "Transaction rejected in the wallet. Nothing was sent." and the streak
  is unchanged.
- No wallet extension installed: clicking Connect shows "No wallet found".

## Going live (mainnet)

Done 2026-11-27: contract deployed + verified, `config.js` points at the
live address, site published via GitHub Pages from this repo.

## Safety rules built into this page

- Never asks for a seed phrase, private key, or password.
- Never sends a transaction without the user confirming it in their own
  wallet. There is no auto-send and no bundled transfer.
- Shows only the connected wallet's own streak. No lookup of any other
  person by name or wallet.
- No promised returns anywhere; the disclaimer on the page says so.
- Mint calendar: upcoming starts empty; only on-chain-verified free mints
  are ever listed. Past entries are the owner's verified past claims only.
