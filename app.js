// AgentStreak — frontend logic (vanilla JS + ethers v6, no backend, no tracking)
//
// What this page does:
//  - Connects the user's OWN wallet via window.ethereum (MetaMask / Binance Wallet).
//  - Checks whether that wallet holds an Agent ID (balanceOf on the registry).
//  - Lets the holder check in once per UTC day. The user confirms the
//    transaction in their own wallet; this page never sends a transaction
//    without that confirmation and never auto-sends anything.
//  - Shows ONLY the connected wallet's own streak. There is no lookup of
//    any other person or any name.
//  - Renders the mint calendar from mints.json (upcoming starts empty).
//  - Builds the leaderboard client-side from on-chain CheckIn events.
//    If the contract is not deployed yet, it honestly says "not live yet".
//
// The check-in contract address lives in config.js. Until it is deployed,
// the placeholder zero address keeps every contract feature in its
// not-live state instead of showing fake data.

(function () {
  "use strict";

  var ZERO_ADDRESS = "0x0000000000000000000000000000000000000000";

  // ---- DOM ----
  function $(id) { return document.getElementById(id); }
  var connectBtn = $("connectBtn");
  var walletStatus = $("walletStatus");
  var networkStatus = $("networkStatus");
  var checkInBtn = $("checkInBtn");
  var checkInStatus = $("checkInStatus");
  var holderStatus = $("holderStatus");
  var streakValue = $("streakValue");
  var totalValue = $("totalValue");
  var lastDayValue = $("lastDayValue");
  var globalTotal = $("globalTotal");
  var globalUnique = $("globalUnique");
  var upcomingList = $("upcomingList");
  var pastList = $("pastList");
  var leaderboardBody = $("leaderboardBody");
  var leaderboardMeta = $("leaderboardMeta");

  // ---- State ----
  var provider = null;      // ethers BrowserProvider (user wallet)
  var signer = null;
  var userAddress = null;
  var isHolder = false;
  var isCorrectNetwork = false;

  function isLive() {
    return AGENTSTREAK_CONFIG.checkInContractAddress &&
      AGENTSTREAK_CONFIG.checkInContractAddress.toLowerCase() !== ZERO_ADDRESS;
  }

  function shorten(addr) {
    return addr.slice(0, 6) + "..." + addr.slice(-4);
  }

  function dayToDate(day) {
    // day = UTC day number (block.timestamp / 86400)
    if (!day || day === 0n || day === 0) return "—";
    var d = new Date(Number(day) * 86400000);
    if (isNaN(d.getTime())) return "—";
    return d.toISOString().slice(0, 10);
  }

  function setStatus(el, text, kind) {
    el.textContent = text;
    el.classList.remove("ok", "bad");
    if (kind) el.classList.add(kind);
  }

  function checkInContract(readOnlyProvider) {
    return new ethers.Contract(
      AGENTSTREAK_CONFIG.checkInContractAddress,
      AGENTSTREAK_CHECKIN_ABI,
      readOnlyProvider
    );
  }

  function registryContract(readOnlyProvider) {
    return new ethers.Contract(
      AGENTSTREAK_CONFIG.registryAddress,
      AGENT_ID_REGISTRY_ABI,
      readOnlyProvider
    );
  }

  // ---- Mint calendar (from mints.json) ----
  function mintItem(mint, badgeText, badgeClass) {
    var item = document.createElement("div");
    item.className = "mint-item";
    var left = document.createElement("div");
    var name = document.createElement("div");
    name.className = "mint-name";
    name.textContent = mint.name;
    left.appendChild(name);
    if (mint.note) {
      var note = document.createElement("div");
      note.className = "mint-note";
      note.textContent = mint.note;
      left.appendChild(note);
    }
    var badge = document.createElement("span");
    badge.className = "mint-badge" + (badgeClass ? " " + badgeClass : "");
    badge.textContent = badgeText;
    item.appendChild(left);
    item.appendChild(badge);
    return item;
  }

  function renderMints(data) {
    var upcoming = Array.isArray(data.upcoming) ? data.upcoming : [];
    var past = Array.isArray(data.past) ? data.past : [];

    upcomingList.innerHTML = "";
    if (upcoming.length === 0) {
      var empty = document.createElement("p");
      empty.className = "empty-note";
      empty.textContent = "No upcoming mints yet. Only free mints verified on-chain are listed here — this section stays empty until one is verified.";
      upcomingList.appendChild(empty);
    } else {
      upcoming.forEach(function (m) {
        upcomingList.appendChild(mintItem(m, "UPCOMING", "upcoming"));
      });
    }

    pastList.innerHTML = "";
    if (past.length === 0) {
      var none = document.createElement("p");
      none.className = "empty-note";
      none.textContent = "No past mints recorded.";
      pastList.appendChild(none);
    } else {
      past.forEach(function (m) {
        pastList.appendChild(mintItem(m, "PAST", ""));
      });
    }
  }

  function loadMints() {
    fetch("mints.json")
      .then(function (res) {
        if (!res.ok) throw new Error("mints.json returned HTTP " + res.status);
        return res.json();
      })
      .then(renderMints)
      .catch(function (err) {
        pastList.innerHTML = "";
        var p = document.createElement("p");
        p.className = "empty-note";
        p.textContent = "Could not load the mint calendar (" + err.message + ").";
        pastList.appendChild(p);
      });
  }

  // ---- Wallet / network ----
  function updateNetworkUI(chainId) {
    var cfg = AGENTSTREAK_CONFIG;
    if (chainId === BigInt(cfg.mainnetChainId)) {
      isCorrectNetwork = true;
      setStatus(networkStatus, "Network: " + cfg.mainnetName + " (chain " + cfg.mainnetChainId + ").", "");
    } else if (chainId === BigInt(cfg.testnetChainId)) {
      isCorrectNetwork = true;
      setStatus(networkStatus, "Network: " + cfg.testnetName + " (chain " + cfg.testnetChainId + ") — testing mode.", "");
    } else {
      isCorrectNetwork = false;
      networkStatus.classList.add("bad");
      setStatus(networkStatus, "Wrong network (chain " + chainId.toString() + "). Please switch to " + cfg.mainnetName + " (chain " + cfg.mainnetChainId + ") or " + cfg.testnetName + " (chain " + cfg.testnetChainId + ").", "bad");
    }
  }

  function refreshCheckInButton(alreadyCheckedIn) {
    if (!userAddress) {
      checkInBtn.disabled = true;
      checkInBtn.textContent = "Check in today";
      return;
    }
    if (!isLive()) {
      checkInBtn.disabled = true;
      checkInBtn.textContent = "Check-in not live yet";
      return;
    }
    if (!isCorrectNetwork) {
      checkInBtn.disabled = true;
      checkInBtn.textContent = "Switch network to check in";
      return;
    }
    if (!isHolder) {
      checkInBtn.disabled = true;
      checkInBtn.textContent = "Agent ID required";
      return;
    }
    if (alreadyCheckedIn) {
      checkInBtn.disabled = true;
      checkInBtn.textContent = "Already checked in today ✓";
      return;
    }
    checkInBtn.disabled = false;
    checkInBtn.textContent = "Check in today";
  }

  function readStreak() {
    if (!isLive() || !userAddress) {
      streakValue.textContent = "—";
      totalValue.textContent = "—";
      lastDayValue.textContent = "—";
      globalTotal.textContent = "—";
      globalUnique.textContent = "—";
      refreshCheckInButton(false);
      return Promise.resolve();
    }
    var contract = checkInContract(provider);
    return Promise.all([
      contract.getStreak(userAddress),
      contract.getTotalCheckIns(userAddress),
      contract.getLastCheckInDay(userAddress),
      contract.hasCheckedInToday(userAddress),
      contract.totalCheckIns(),
      contract.uniqueCheckers()
    ]).then(function (results) {
      streakValue.textContent = results[0].toString();
      totalValue.textContent = results[1].toString();
      lastDayValue.textContent = dayToDate(results[2]);
      globalTotal.textContent = results[4].toString();
      globalUnique.textContent = results[5].toString();
      if (results[3]) {
        setStatus(checkInStatus, "You have already checked in today. Come back tomorrow to keep the streak going.", "ok");
      } else {
        setStatus(checkInStatus, "", "");
      }
      refreshCheckInButton(results[3]);
    }).catch(function (err) {
      setStatus(checkInStatus, "Could not read your streak: " + (err && err.message ? err.message : err), "bad");
      refreshCheckInButton(false);
    });
  }

  function readHolderStatus() {
    if (!userAddress) return Promise.resolve();
    var contract = registryContract(provider);
    return contract.balanceOf(userAddress).then(function (balance) {
      isHolder = balance > 0n;
      if (isHolder) {
        setStatus(holderStatus, "✓ This wallet holds an Agent ID — you can check in.", "ok");
      } else {
        setStatus(holderStatus, "This wallet does not hold an Agent ID, so it cannot check in. Check-ins are for Agent ID holders only.", "bad");
      }
    }).catch(function (err) {
      isHolder = false;
      setStatus(holderStatus, "Could not check Agent ID ownership: " + (err && err.message ? err.message : err), "bad");
    });
  }

  function connectWallet() {
    if (!window.ethereum) {
      setStatus(walletStatus, "No wallet found. Install MetaMask or Binance Wallet, then try again.", "bad");
      return;
    }
    if (typeof ethers === "undefined") {
      setStatus(walletStatus, "Could not load the ethers library (CDN). Check your connection and reload the page.", "bad");
      return;
    }
    setStatus(walletStatus, "Connecting…", "");
    provider = new ethers.BrowserProvider(window.ethereum);
    provider.send("eth_requestAccounts", []).then(function (accounts) {
      if (!accounts || accounts.length === 0) throw new Error("No account returned by the wallet.");
      return provider.getSigner().then(function (s) {
        signer = s;
        return s.getAddress();
      });
    }).then(function (address) {
      userAddress = address;
      setStatus(walletStatus, "Connected: " + shorten(address), "ok");
      connectBtn.textContent = shorten(address);
      return provider.getNetwork();
    }).then(function (network) {
      updateNetworkUI(network.chainId);
      return readHolderStatus();
    }).then(function () {
      return readStreak();
    }).then(function () {
      loadLeaderboard();
    }).catch(function (err) {
      var msg = err && err.message ? err.message : String(err);
      if (err && err.code === 4001) msg = "Connection rejected in the wallet. Nothing was sent.";
      setStatus(walletStatus, "Connection failed: " + msg, "bad");
    });
  }

  // ---- Check-in ----
  // The user confirms this transaction in their OWN wallet. This page never
  // sends a transaction without that confirmation.
  function doCheckIn() {
    if (!signer || !userAddress || !isLive()) return;
    checkInBtn.disabled = true;
    checkInBtn.textContent = "Waiting for wallet confirmation…";
    setStatus(checkInStatus, "Please confirm the transaction in your wallet. You can reject it — nothing is sent until you approve.", "");
    var contract = checkInContract(signer);
    contract.checkIn().then(function (tx) {
      setStatus(checkInStatus, "Transaction sent (" + tx.hash + "). Waiting for confirmation…", "");
      return tx.wait();
    }).then(function (receipt) {
      if (receipt.status === 0) throw new Error("Transaction failed on-chain (status 0).");
      setStatus(checkInStatus, "Checked in! Your streak has been updated below.", "ok");
      return readStreak().then(loadLeaderboard);
    }).catch(function (err) {
      var msg = err && err.message ? err.message : String(err);
      if (err && err.code === 4001) msg = "Transaction rejected in the wallet. Nothing was sent.";
      setStatus(checkInStatus, "Check-in did not go through: " + msg, "bad");
      return readStreak();
    });
  }

  // ---- Leaderboard (client-side eth_getLogs, no backend) ----
  // Public BSC RPCs reject batched eth_getLogs (-32005 "limit exceeded"),
  // so the leaderboard queries chunks SEQUENTIALLY — never in parallel —
  // walks a fallback RPC list (publicnode first: it is the one verified
  // 2026-11-27 to answer eth_getLogs while the dataseed endpoints return
  // -32005), and retries rate-limit errors with backoff. If every RPC
  // fails, the honest error text is shown; no data is ever guessed.
  function leaderboardRpcUrls() {
    var cfg = AGENTSTREAK_CONFIG;
    var fallbacks = cfg.rpcFallbackUrls || [];
    var urls = [];
    // publicnode first: verified to answer eth_getLogs.
    fallbacks.forEach(function (u) {
      if (u.indexOf("publicnode") !== -1) urls.push(u);
    });
    urls.push(cfg.rpcUrl);
    fallbacks.forEach(function (u) {
      if (u.indexOf("publicnode") === -1) urls.push(u);
    });
    return urls;
  }

  function isRateLimitError(err) {
    if (!err) return false;
    if (err.code === -32005) return true;
    var msg = String((err && err.message) || err || "").toLowerCase();
    return msg.indexOf("limit exceeded") !== -1 ||
      msg.indexOf("rate limit") !== -1 ||
      msg.indexOf("too many requests") !== -1;
  }

  function sleep(ms) {
    return new Promise(function (resolve) { setTimeout(resolve, ms); });
  }

  // Latest block number, trying each RPC URL in order.
  function getLatestBlockWithFallback() {
    var urls = leaderboardRpcUrls();
    var lastError = null;
    function tryUrl(i) {
      if (i >= urls.length) return Promise.reject(lastError || new Error("all RPC endpoints failed for eth_blockNumber"));
      return new ethers.JsonRpcProvider(urls[i]).getBlockNumber().catch(function (err) {
        lastError = err;
        return tryUrl(i + 1);
      });
    }
    return tryUrl(0);
  }

  // One eth_getLogs call with fallback + backoff. Tries each RPC URL in
  // order; per URL up to 3 attempts (delays 0s, 1s, 3s) on rate-limit or
  // network errors before moving to the next URL.
  function queryLogsWithFallback(filter, fromBlock, toBlock) {
    var urls = leaderboardRpcUrls();
    var delays = [0, 1000, 3000];
    var lastError = null;
    function tryUrl(i) {
      if (i >= urls.length) return Promise.reject(lastError || new Error("all RPC endpoints failed for eth_getLogs"));
      var contract = checkInContract(new ethers.JsonRpcProvider(urls[i]));
      function attempt(j) {
        return contract.queryFilter(filter, fromBlock, toBlock).catch(function (err) {
          lastError = err;
          if (j < delays.length - 1 && isRateLimitError(err)) {
            return sleep(delays[j + 1]).then(function () { return attempt(j + 1); });
          }
          throw err;
        });
      }
      return attempt(0).catch(function () { return tryUrl(i + 1); });
    }
    return tryUrl(0);
  }

  function leaderboardNotLive(reason) {
    leaderboardBody.innerHTML = "";
    var p = document.createElement("p");
    p.className = "empty-note";
    p.textContent = reason;
    leaderboardBody.appendChild(p);
    leaderboardMeta.textContent = "";
  }

  function loadLeaderboard() {
    if (!isLive()) {
      leaderboardNotLive("Leaderboard not live yet — the check-in contract has not been deployed. It will appear here once the contract is live and check-ins exist.");
      return;
    }
    var cfg = AGENTSTREAK_CONFIG;
    var fromBlock;
    var toBlock;

    getLatestBlockWithFallback().then(function (latest) {
      toBlock = latest;
      fromBlock = cfg.deploymentBlock != null
        ? cfg.deploymentBlock
        : Math.max(0, latest - cfg.leaderboardRecentBlocks);
      var filter = checkInContract(new ethers.JsonRpcProvider(leaderboardRpcUrls()[0])).filters.CheckIn();
      var ranges = [];
      for (var start = fromBlock; start <= toBlock; start += cfg.leaderboardChunkSize) {
        ranges.push({ from: start, to: Math.min(start + cfg.leaderboardChunkSize - 1, toBlock) });
      }
      // Sequential on purpose: parallel chunks get batched by ethers and
      // the public RPCs reject batched eth_getLogs with -32005.
      var events = [];
      function next(index) {
        if (index >= ranges.length) return Promise.resolve(events);
        return queryLogsWithFallback(filter, ranges[index].from, ranges[index].to)
          .then(function (list) {
            events = events.concat(list);
            return next(index + 1);
          });
      }
      return next(0);
    }).then(function (events) {
      if (events.length === 0) {
        leaderboardNotLive("No check-ins found yet in the scanned block range. The leaderboard will fill in as Agent ID holders check in.");
        return;
      }
      // Aggregate per wallet: best streak, total check-ins, last day.
      var byUser = {};
      events.forEach(function (ev) {
        var addr = ev.args.user;
        var entry = byUser[addr] || { user: addr, bestStreak: 0n, total: 0n, lastDay: 0n };
        if (ev.args.streak > entry.bestStreak) entry.bestStreak = ev.args.streak;
        if (ev.args.totalCheckIns > entry.total) entry.total = ev.args.totalCheckIns;
        if (ev.args.day > entry.lastDay) entry.lastDay = ev.args.day;
        byUser[addr] = entry;
      });
      var rows = Object.keys(byUser).map(function (k) { return byUser[k]; });
      rows.sort(function (a, b) {
        if (b.bestStreak !== a.bestStreak) return b.bestStreak > a.bestStreak ? 1 : -1;
        if (b.total !== a.total) return b.total > a.total ? 1 : -1;
        return 0;
      });
      rows = rows.slice(0, cfg.leaderboardMaxEntries);

      leaderboardBody.innerHTML = "";
      var table = document.createElement("table");
      table.className = "leaderboard-table";
      table.innerHTML = "<thead><tr><th>#</th><th>Wallet</th><th>Best streak</th><th>Total check-ins</th><th>Last check-in</th></tr></thead>";
      var tbody = document.createElement("tbody");
      rows.forEach(function (row, i) {
        var tr = document.createElement("tr");
        if (userAddress && row.user.toLowerCase() === userAddress.toLowerCase()) tr.className = "you";
        var rank = document.createElement("td"); rank.textContent = String(i + 1);
        var addr = document.createElement("td"); addr.className = "addr";
        addr.textContent = (userAddress && row.user.toLowerCase() === userAddress.toLowerCase())
          ? shorten(row.user) + " (you)" : shorten(row.user);
        var streak = document.createElement("td"); streak.textContent = row.bestStreak.toString();
        var total = document.createElement("td"); total.textContent = row.total.toString();
        var last = document.createElement("td"); last.textContent = dayToDate(row.lastDay);
        tr.appendChild(rank); tr.appendChild(addr); tr.appendChild(streak);
        tr.appendChild(total); tr.appendChild(last);
        tbody.appendChild(tr);
      });
      table.appendChild(tbody);
      leaderboardBody.appendChild(table);
      leaderboardMeta.textContent = events.length + " check-in event(s) read from the chain (blocks " + fromBlock + "–" + toBlock + ").";
    }).catch(function (err) {
      leaderboardNotLive("Leaderboard could not be loaded from the public RPC right now (" + (err && err.message ? err.message : err) + "). No data is shown rather than guessed data. Try reloading the page.");
    });
  }

  // ---- Wire up ----
  connectBtn.addEventListener("click", connectWallet);
  checkInBtn.addEventListener("click", doCheckIn);

  if (window.ethereum) {
    window.ethereum.on("accountsChanged", function (accounts) {
      if (!accounts || accounts.length === 0) {
        userAddress = null; signer = null; isHolder = false;
        setStatus(walletStatus, "Wallet disconnected.", "");
        connectBtn.textContent = "Connect Wallet";
        readStreak();
      } else {
        connectWallet();
      }
    });
    window.ethereum.on("chainChanged", function () {
      window.location.reload();
    });
  }

  if (!isLive()) {
    setStatus(checkInStatus, "Check-in is not live yet — the contract has not been deployed. This page will activate automatically once the contract address is set in config.js.", "");
    globalTotal.textContent = "—";
    globalUnique.textContent = "—";
    refreshCheckInButton(false);
  }

  loadMints();
  loadLeaderboard();
})();
