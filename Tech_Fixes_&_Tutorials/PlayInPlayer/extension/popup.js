const titleInput = document.getElementById("titleInput");
const seasonInput = document.getElementById("seasonInput");
const episodeInput = document.getElementById("episodeInput");
const autoSubChk = document.getElementById("autoSubChk");
const subLangSel = document.getElementById("subLangSel");
const btnMpv = document.getElementById("btnMpv");
const btnPot = document.getElementById("btnPot");
const playTopBtn = document.getElementById("playTopBtn");
const queueTopBtn = document.getElementById("queueTopBtn");
const playPageBtn = document.getElementById("playPageBtn");
const streamList = document.getElementById("streamList");
const streamCountLbl = document.getElementById("streamCountLbl");
const sortBestBtn = document.getElementById("sortBestBtn");
const sortNewBtn = document.getElementById("sortNewBtn");
const clearStreamsBtn = document.getElementById("clearStreamsBtn");
const statusDot = document.getElementById("statusDot");
const siteSubBadge = document.getElementById("siteSubBadge");
const siteSubRow = document.getElementById("siteSubRow");
const siteSubSel = document.getElementById("siteSubSel");
const statusLbl = document.getElementById("statusLbl");
const protocolLink = document.getElementById("protocolLink");

const settingsBtn = document.getElementById("settingsBtn");
const settingsPanel = document.getElementById("settingsPanel");
const historyBtn = document.getElementById("historyBtn");
const historyPanel = document.getElementById("historyPanel");
const historyList = document.getElementById("historyList");
const clearHistoryBtn = document.getElementById("clearHistoryBtn");
const ytdlMaxSel = document.getElementById("ytdlMaxSel");
const subdlKeyInput = document.getElementById("subdlKeyInput");
const autoPauseChk = document.getElementById("autoPauseChk");
const reuseMpvChk = document.getElementById("reuseMpvChk");

const pickBtn = document.getElementById("pickBtn");
const pickerPanel = document.getElementById("pickerPanel");
const pickerStatus = document.getElementById("pickerStatus");
const matchList = document.getElementById("matchList");
const subSection = document.getElementById("subSection");
const subSectionLabel = document.getElementById("subSectionLabel");
const subFilterInput = document.getElementById("subFilterInput");
const subPickList = document.getElementById("subPickList");
const keywordSubBtn = document.getElementById("keywordSubBtn");
const allLangChk = document.getElementById("allLangChk");
const lockedPill = document.getElementById("lockedPill");
const lockedText = document.getElementById("lockedText");
const lockedClear = document.getElementById("lockedClear");

let selectedPlayer = "mpv";
let sortMode = "best"; // "best" | "newest"
let showHiddenClips = false;
let activeTab = null;
let tabState = { streams: [], subs: [] };
let domStreams = [];
let locked = null; // { imdbId, imdbType, chosenSubUrl, label }
let activeMatch = null; // { id, type, name, year }
let isKeywordMode = false;
let cachedMatchSubs = [];
let siteSubUserChosen = false;
let searchSeq = 0;
let subSeq = 0;
const probedCache = new Map(); // url -> { state: "pending"|"done"|"fail", heights: [], hasSubs: false }

const YTDLP_HOST_REGEX = /(?:^|\.)(youtube\.com|youtu\.be|twitch\.tv|vimeo\.com|reddit\.com|facebook\.com|fb\.watch|x\.com|twitter\.com|tiktok\.com|dailymotion\.com|instagram\.com|bilibili\.com|kick\.com|rumble\.com|soundcloud\.com)$/i;

function isYtdlpPlatformUrl(url) {
  try {
    const u = new URL(url);
    return YTDLP_HOST_REGEX.test(u.hostname);
  } catch {
    return false;
  }
}

const LANG2_MAP = {
  eng: "en",
  ben: "bn",
  hin: "hi",
  spa: "es",
  ara: "ar",
  jpn: "ja",
  kor: "ko",
  fre: "fr"
};

function getWantedLangs() {
  const val = subLangSel.value;
  if (val === "dual") return ["ben", "eng"];
  return [val];
}

function parseTabTitle(raw) {
  let t = (raw || "").trim();
  let season = "";
  let episode = "";

  // Strip leading notification count e.g. "(3) Video Title - YouTube"
  t = t.replace(/^\(\d+\)\s*/, "");

  // Strip trailing " - SiteName" / " | SiteName"
  t = t.replace(/\s+[\|\-\u2013\u2014]\s+[^\|\-\u2013\u2014]{2,40}$/, "");

  const seMatch = t.match(/\bS(\d{1,2})\s*E(\d{1,3})\b/i);
  const fullSeMatch = t.match(/\bSeason\s+(\d{1,2})\s*(?:Episode|Ep\.?)\s*(\d{1,3})\b/i);
  const epOnlyMatch = t.match(/\b(?:Episode|Ep\.?)\s*(\d{1,3})\b/i);
  if (seMatch) {
    season = String(parseInt(seMatch[1], 10));
    episode = String(parseInt(seMatch[2], 10));
    t = t.replace(/\bS\d{1,2}\s*E\d{1,3}\b.*$/i, "");
  } else if (fullSeMatch) {
    season = String(parseInt(fullSeMatch[1], 10));
    episode = String(parseInt(fullSeMatch[2], 10));
    t = t.replace(/\bSeason\s+\d{1,2}\s*(?:Episode|Ep\.?)\s*\d{1,3}\b.*$/i, "");
  } else if (epOnlyMatch) {
    episode = String(parseInt(epOnlyMatch[1], 10));
    t = t.replace(/\b(?:Episode|Ep\.?)\s*\d{1,3}\b.*$/i, "");
  }

  t = t.replace(/^\s*watch\s+/i, "");
  t = t.replace(/\b(full\s+movie|online\s+free|watch\s+online|free\s+streaming|subtitles?|eng\s+sub|english|indonesian|multi\s*sub|subbed|dubbed|online|free|hd|fhd|uhd|4k|1080p|720p|480p)\b/gi, "");
  t = t.replace(/\s{2,}/g, " ").replace(/[\|\-\u2013\u2014:]+$/, "").trim();

  return { title: t, season, episode };
}

function encodePayload(obj) {
  const json = JSON.stringify(obj);
  const bytes = new TextEncoder().encode(json);
  let binary = "";
  for (let i = 0; i < bytes.length; i++) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

function setPlayerUI(player) {
  selectedPlayer = player === "potplayer" ? "potplayer" : "mpv";
  btnMpv.classList.toggle("active", selectedPlayer === "mpv");
  btnPot.classList.toggle("active", selectedPlayer === "potplayer");
  if (tabState.streams.length > 0) {
    const label = selectedPlayer === "potplayer" ? "PotPlayer" : "mpv";
    playTopBtn.textContent = `\u25B6 Play in ${label}`;
  }
}

function scoreSiteSubUrl(url) {
  const lower = (url || "").toLowerCase();
  const want = subLangSel.value;
  if ((want === "ben" || want === "dual") && /(bangla|bengali|[._\/-]bn[._\/-]|[._\/-]ben[._\/-])/.test(lower)) return 30;
  if ((want === "eng" || want === "dual") && /(english|[._\/-]en[._\/-]|[._\/-]eng[._\/-])/.test(lower)) return 20;
  if (lower.endsWith(".srt")) return 5;
  return 1;
}

function shortSubLabel(url) {
  try {
    const u = new URL(url);
    const parts = u.pathname.split("/").filter(Boolean);
    const last = parts[parts.length - 1] || u.hostname;
    const prev = parts.length > 1 ? parts[parts.length - 2] + "/" : "";
    const label = prev + decodeURIComponent(last);
    return label.length > 52 ? "..." + label.slice(-49) : label;
  } catch {
    return url.slice(0, 52);
  }
}

function renderSiteSubs() {
  const subs = tabState.subs || [];
  siteSubBadge.style.display = subs.length > 0 ? "inline-block" : "none";
  if (subs.length === 0) {
    siteSubRow.style.display = "none";
    siteSubSel.innerHTML = "";
    siteSubUserChosen = false;
    return;
  }

  const prevVal = siteSubUserChosen ? siteSubSel.value : null;
  const ranked = [...subs].sort((a, b) => scoreSiteSubUrl(b.url) - scoreSiteSubUrl(a.url));
  siteSubSel.innerHTML = "";

  ranked.forEach((s) => {
    const opt = document.createElement("option");
    opt.value = s.url;
    opt.textContent = shortSubLabel(s.url);
    opt.title = s.url;
    siteSubSel.appendChild(opt);
  });

  const noneOpt = document.createElement("option");
  noneOpt.value = "";
  noneOpt.textContent = "None (ignore site subtitle)";
  siteSubSel.appendChild(noneOpt);

  if (prevVal !== null) {
    const stillExists = Array.from(siteSubSel.options).some((o) => o.value === prevVal);
    if (stillExists) siteSubSel.value = prevVal;
  }

  siteSubRow.style.display = "block";
}

async function pauseBrowserTabMedia() {
  if (!autoPauseChk.checked || !activeTab || !chrome.scripting) return;
  try {
    await chrome.scripting.executeScript({
      target: { tabId: activeTab.id, allFrames: true },
      func: () => {
        document.querySelectorAll("video, audio").forEach((el) => {
          try { el.pause(); } catch {}
        });
      }
    });
  } catch {
    // Restricted page (chrome:// etc.) — ignore safely
  }
}

async function launchStream(stream, opts = {}) {
  await pauseBrowserTabMedia();

  const isPageMode = opts.mode === "page";
  const action = opts.action || (reuseMpvChk.checked ? "replace" : "new");
  const siteSub = !isPageMode && siteSubRow.style.display !== "none" ? (siteSubSel.value || "") : "";
  const referer = isPageMode ? "" : (stream.referer || (activeTab && activeTab.url ? activeTab.url : ""));
  let origin = isPageMode ? "" : (stream.origin || "");
  if (!isPageMode && !origin && referer) {
    try { origin = new URL(referer).origin; } catch {}
  }

  const sVal = parseInt(seasonInput.value, 10);
  const eVal = parseInt(episodeInput.value, 10);
  const subdlKey = subdlKeyInput.value.trim();
  const ytdlMaxHeight = parseInt(ytdlMaxSel.value, 10) || 1080;
  const titleVal = (opts.title !== undefined ? opts.title : titleInput.value).trim();

  const payload = {
    url: stream.url,
    mode: isPageMode ? "page" : "stream",
    action,
    ytdlMaxHeight,
    referer,
    origin,
    title: titleVal,
    season: Number.isFinite(sVal) && sVal > 0 ? sVal : 0,
    episode: Number.isFinite(eVal) && eVal > 0 ? eVal : 0,
    subUrl: siteSub,
    subLang: subLangSel.value,
    autoSub: locked && locked.chosenSubUrl ? false : autoSubChk.checked,
    player: selectedPlayer
  };

  if (subdlKey && !(locked && locked.chosenSubUrl)) {
    payload.subdlKey = subdlKey;
  }

  if (locked) {
    if (locked.imdbId) {
      payload.imdbId = locked.imdbId;
      payload.imdbType = locked.imdbType || "movie";
    }
    if (locked.chosenSubUrl) {
      payload.chosenSubUrl = locked.chosenSubUrl;
    }
  }

  // Save to watch history (last 10)
  saveHistoryEntry({ url: stream.url, mode: payload.mode, referer, origin, title: titleVal || stream.url });

  const b64 = encodePayload(payload);
  const uri = `mpvplay://open?d=${b64}`;

  protocolLink.href = uri;
  protocolLink.click();

  const label = selectedPlayer === "potplayer" ? "PotPlayer" : "mpv";
  if (action === "queue") {
    statusLbl.textContent = `Queued in ${label}!`;
  } else {
    statusLbl.textContent = isPageMode
      ? `Launching ${label} via yt-dlp (max ${ytdlMaxHeight}p)...`
      : `Launching ${label}${payload.autoSub || payload.chosenSubUrl ? " + subtitles" : ""}...`;
  }
}

async function saveHistoryEntry(entry) {
  if (!entry || !entry.url) return;
  try {
    const data = await chrome.storage.local.get({ watchHistory: [] });
    const list = Array.isArray(data.watchHistory) ? data.watchHistory : [];
    const filtered = list.filter((item) => item && item.url !== entry.url);
    filtered.unshift({
      url: entry.url,
      mode: entry.mode || "stream",
      referer: entry.referer || "",
      origin: entry.origin || "",
      title: entry.title || entry.url,
      ts: Date.now()
    });
    await chrome.storage.local.set({ watchHistory: filtered.slice(0, 10) });
  } catch {}
}

async function renderHistory() {
  const data = await chrome.storage.local.get({ watchHistory: [] });
  const list = Array.isArray(data.watchHistory) ? data.watchHistory : [];
  historyList.innerHTML = "";
  if (list.length === 0) {
    historyList.innerHTML = `<div class="picker-msg">No recent videos yet.</div>`;
    return;
  }
  list.forEach((h) => {
    const row = document.createElement("div");
    row.className = "history-item";

    const info = document.createElement("div");
    info.className = "history-info";

    const t = document.createElement("div");
    t.className = "history-title";
    t.textContent = h.title || shortHost(h.url);
    t.title = h.url;

    const m = document.createElement("div");
    m.className = "history-meta";
    const modeTag = h.mode === "page" ? "yt-dlp" : "stream";
    m.textContent = `${modeTag} \u00B7 ${formatAge(h.ts)}`;

    info.appendChild(t);
    info.appendChild(m);

    const pBtn = document.createElement("button");
    pBtn.type = "button";
    pBtn.className = "mini-btn play";
    pBtn.textContent = "\u25B6";
    pBtn.title = "Play again (resumes where you left off)";
    pBtn.addEventListener("click", () => {
      launchStream(
        { url: h.url, referer: h.referer || "", origin: h.origin || "" },
        { mode: h.mode || "stream", title: h.title || "" }
      );
    });

    row.appendChild(info);
    row.appendChild(pBtn);
    historyList.appendChild(row);
  });
}

function launchCurrentPage() {
  if (!activeTab || !activeTab.url || !/^https?:\/\//i.test(activeTab.url)) {
    statusLbl.textContent = "No http(s) page URL to launch.";
    return;
  }
  launchStream({ url: activeTab.url, referer: "", origin: "" }, { mode: "page" });
}

function shortHost(url) {
  try {
    const u = new URL(url);
    return u.hostname + (u.pathname.length > 28 ? u.pathname.slice(0, 28) + "..." : u.pathname);
  } catch {
    return url.slice(0, 42);
  }
}

function formatSize(bytes) {
  if (!bytes || bytes <= 0) return "";
  if (bytes >= 1024 * 1024 * 1024) return `${(bytes / (1024 * 1024 * 1024)).toFixed(1)} GB`;
  if (bytes >= 1024 * 1024) return `${Math.round(bytes / (1024 * 1024))} MB`;
  if (bytes >= 1024) return `${Math.round(bytes / 1024)} KB`;
  return `${bytes} B`;
}

function formatAge(ts) {
  if (!ts) return "";
  const sec = Math.max(0, Math.floor((Date.now() - ts) / 1000));
  if (sec < 5) return "just now";
  if (sec < 60) return `${sec}s ago`;
  const min = Math.floor(sec / 60);
  if (min < 60) return `${min}m ago`;
  return `${Math.floor(min / 60)}h ago`;
}

function getAllStreamsMerged() {
  const map = new Map();
  for (const s of (tabState.streams || [])) {
    if (s && s.url) map.set(s.url, s);
  }
  for (const ds of domStreams) {
    if (ds && ds.url && !map.has(ds.url)) {
      map.set(ds.url, ds);
    }
  }
  const list = Array.from(map.values());
  if (sortMode === "newest") {
    list.sort((a, b) => (b.ts || 0) - (a.ts || 0) || (b.score || 0) - (a.score || 0));
  } else {
    list.sort((a, b) => (b.score || 0) - (a.score || 0) || (b.ts || 0) - (a.ts || 0));
  }
  return list;
}

function setSortUI(mode) {
  sortMode = mode === "newest" ? "newest" : "best";
  sortBestBtn.classList.toggle("active", sortMode === "best");
  sortNewBtn.classList.toggle("active", sortMode === "newest");
}

function getTopStream() {
  const all = getAllStreamsMerged();
  const main = all.filter((s) => !s.isAudio && !s.isJunk);
  return main.length > 0 ? main[0] : (all[0] || null);
}

function renderStreams() {
  const all = getAllStreamsMerged();
  const mainStreams = all.filter((s) => !s.isAudio && !s.isJunk);
  const hiddenStreams = all.filter((s) => s.isAudio || s.isJunk);
  const visible = mainStreams.length > 0
    ? (showHiddenClips ? mainStreams.concat(hiddenStreams) : mainStreams)
    : all;

  streamCountLbl.textContent = mainStreams.length > 0
    ? `Detected streams (${mainStreams.length}${hiddenStreams.length > 0 ? ` +${hiddenStreams.length}` : ""})`
    : `Detected streams (${all.length})`;
  statusDot.classList.toggle("active", all.length > 0);
  renderSiteSubs();

  const label = selectedPlayer === "potplayer" ? "PotPlayer" : "mpv";
  const onYtdlpSite = Boolean(activeTab && activeTab.url && isYtdlpPlatformUrl(activeTab.url));
  const hasHttpTab = Boolean(activeTab && activeTab.url && /^https?:\/\//i.test(activeTab.url));
  playPageBtn.disabled = !hasHttpTab;

  if (all.length === 0) {
    if (onYtdlpSite) {
      playTopBtn.disabled = false;
      queueTopBtn.disabled = selectedPlayer !== "mpv";
      playTopBtn.textContent = `\u25B6 Play Page in ${label} (yt-dlp)`;
      playPageBtn.style.display = "none";
      streamList.innerHTML = `<div class="empty">Detected supported platform.<br>Click <b>Play Page in ${label}</b> above (powered by <code>yt-dlp</code>).</div>`;
    } else {
      playTopBtn.disabled = true;
      queueTopBtn.disabled = true;
      playTopBtn.textContent = "Waiting for video stream...";
      playPageBtn.style.display = "block";
      streamList.innerHTML = `<div class="empty">Hit <b>Play</b> on the video page to capture<br>the <code>.m3u8</code> / video URL automatically, or use <b>Play Page URL</b>.</div>`;
    }
    return;
  }

  playTopBtn.disabled = false;
  queueTopBtn.disabled = selectedPlayer !== "mpv";
  playTopBtn.textContent = `\u25B6 Play in ${label}`;
  playPageBtn.style.display = "block";

  streamList.innerHTML = "";
  visible.forEach((s, idx) => {
    const item = document.createElement("div");
    item.className = "stream-item" + (idx === 0 && !s.isAudio && !s.isJunk ? " top" : "");

    // Badges row
    const badgesRow = document.createElement("div");
    badgesRow.className = "badges";

    const kind = s.kind || (/master\.m3u8/i.test(s.url) ? "MASTER" : (/\.m3u8/i.test(s.url) ? "HLS" : "VIDEO"));
    const probed = probedCache.get(s.url);
    const kindBadge = document.createElement("span");
    const kindClass = kind === "MASTER" ? "badge-master" : (kind === "HLS" || kind === "DASH" ? "badge-hls" : "badge-size");
    kindBadge.className = `badge ${kindClass}`;
    if (probed && probed.state === "done" && probed.heights.length > 0) {
      kindBadge.textContent = `${kind} \u00B7 ${probed.heights.slice(0, 4).map((h) => `${h}p`).join("/")}`;
    } else {
      kindBadge.textContent = s.quality && !kind.includes(s.quality) ? `${kind} ${s.quality}` : kind;
    }
    badgesRow.appendChild(kindBadge);

    if (probed && probed.state === "done" && probed.hasSubs) {
      const subBadge = document.createElement("span");
      subBadge.className = "badge badge-subs";
      subBadge.textContent = "+HLS Subs";
      badgesRow.appendChild(subBadge);
    }

    if (probed && probed.state === "encrypted") {
      const encBadge = document.createElement("span");
      encBadge.className = "badge badge-warn";
      encBadge.textContent = "ENCRYPTED";
      encBadge.title = "Playlist is encrypted/obfuscated by the host — try another server or watch in browser";
      badgesRow.appendChild(encBadge);
    }

    if (s.sizeBytes > 0) {
      const szBadge = document.createElement("span");
      szBadge.className = "badge badge-size";
      szBadge.textContent = formatSize(s.sizeBytes);
      badgesRow.appendChild(szBadge);
    }

    if (s.ts && (Date.now() - s.ts) < 45000) {
      const newBadge = document.createElement("span");
      newBadge.className = "badge badge-new";
      newBadge.textContent = "NEW";
      badgesRow.appendChild(newBadge);
    }

    if (s.isAudio) {
      const w = document.createElement("span");
      w.className = "badge badge-warn";
      w.textContent = "AUDIO";
      badgesRow.appendChild(w);
    } else if (s.isJunk) {
      const w = document.createElement("span");
      w.className = "badge badge-warn";
      w.textContent = "SMALL/CLIP";
      badgesRow.appendChild(w);
    }

    if (s.ts) {
      const age = document.createElement("span");
      age.className = "stream-age";
      age.textContent = formatAge(s.ts);
      badgesRow.appendChild(age);
    }

    const urlDiv = document.createElement("div");
    urlDiv.className = "stream-url";
    urlDiv.title = s.url;
    urlDiv.textContent = shortHost(s.url);

    const meta = document.createElement("div");
    meta.className = "stream-meta";

    const refSpan = document.createElement("span");
    refSpan.className = "stream-ref";
    let refHost = "no referer";
    if (s.referer) {
      try { refHost = "ref: " + new URL(s.referer).hostname; } catch { refHost = s.referer; }
    }
    refSpan.textContent = refHost;
    refSpan.title = s.referer || "";

    const btns = document.createElement("div");
    btns.className = "mini-btns";

    const copyBtn = document.createElement("button");
    copyBtn.className = "mini-btn";
    copyBtn.type = "button";
    copyBtn.textContent = "Copy";
    copyBtn.addEventListener("click", async () => {
      try {
        await navigator.clipboard.writeText(s.url);
        copyBtn.textContent = "Copied!";
        statusLbl.textContent = "Copied stream URL!";
        setTimeout(() => {
          copyBtn.textContent = "Copy";
        }, 1200);
      } catch {
        statusLbl.textContent = "Copy failed.";
      }
    });

    const qBtn = document.createElement("button");
    qBtn.className = "mini-btn";
    qBtn.type = "button";
    qBtn.textContent = "+Q";
    qBtn.title = "Queue in open mpv window";
    qBtn.disabled = selectedPlayer !== "mpv";
    qBtn.addEventListener("click", () => launchStream(s, { action: "queue" }));

    const playBtn = document.createElement("button");
    playBtn.className = "mini-btn play";
    playBtn.type = "button";
    playBtn.textContent = "\u25B6";
    playBtn.title = `Play in ${label}`;
    playBtn.addEventListener("click", () => launchStream(s));

    btns.appendChild(copyBtn);
    btns.appendChild(qBtn);
    btns.appendChild(playBtn);
    meta.appendChild(refSpan);
    meta.appendChild(btns);

    item.appendChild(badgesRow);
    item.appendChild(urlDiv);
    item.appendChild(meta);
    streamList.appendChild(item);
  });

  if (mainStreams.length > 0 && hiddenStreams.length > 0) {
    const toggleBtn = document.createElement("button");
    toggleBtn.type = "button";
    toggleBtn.className = "hidden-toggle";
    toggleBtn.textContent = showHiddenClips
      ? `Hide audio / small clips (${hiddenStreams.length})`
      : `Show hidden audio / small clips (${hiddenStreams.length})`;
    toggleBtn.addEventListener("click", () => {
      showHiddenClips = !showHiddenClips;
      renderStreams();
    });
    streamList.appendChild(toggleBtn);
  }

  // Kick off lightweight .m3u8 probe for top 3 HLS/MASTER streams (silently skips CORS/403)
  visible
    .filter((s) => !s.isAudio && !s.isJunk && /\.m3u8/i.test(s.url))
    .slice(0, 3)
    .forEach((s) => probeMasterPlaylist(s));
}

async function probeMasterPlaylist(stream) {
  if (!stream || !stream.url || probedCache.has(stream.url)) return;
  probedCache.set(stream.url, { state: "pending", heights: [], hasSubs: false });

  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), 3000);
  try {
    const resp = await fetch(stream.url, { signal: ctrl.signal });
    if (!resp.ok) {
      probedCache.set(stream.url, { state: "fail", heights: [], hasSubs: false });
      return;
    }
    const text = await resp.text();
    if (!text.trimStart().startsWith("#EXTM3U")) {
      probedCache.set(stream.url, { state: "encrypted", heights: [], hasSubs: false });
      renderStreams();
      return;
    }
    const heightsSet = new Set();
    const resMatches = text.matchAll(/RESOLUTION=\d+x(\d+)/gi);
    for (const m of resMatches) {
      const h = parseInt(m[1], 10);
      if (Number.isFinite(h) && h > 0) heightsSet.add(h);
    }
    const heights = Array.from(heightsSet).sort((a, b) => b - a);
    const hasSubs = /#EXT-X-MEDIA:[^\r\n]*TYPE=SUBTITLES/i.test(text);
    probedCache.set(stream.url, { state: "done", heights, hasSubs });
    if (heights.length > 0 || hasSubs) {
      renderStreams();
    }
  } catch {
    probedCache.set(stream.url, { state: "fail", heights: [], hasSubs: false });
  } finally {
    clearTimeout(timer);
  }
}

async function scanDomVideos() {
  if (!activeTab || !chrome.scripting) return;
  try {
    const results = await chrome.scripting.executeScript({
      target: { tabId: activeTab.id, allFrames: true },
      func: () => {
        const found = [];
        const add = (src) => {
          if (!src || !/^https?:\/\//i.test(src)) return;
          found.push({ url: src, referer: location.href, origin: location.origin });
        };
        document.querySelectorAll("video").forEach((v) => {
          add(v.currentSrc || v.src);
          v.querySelectorAll("source").forEach((s) => add(s.src));
        });
        return found;
      }
    });
    const collected = [];
    const seen = new Set();
    for (const r of (results || [])) {
      for (const item of (r && Array.isArray(r.result) ? r.result : [])) {
        if (!item.url || seen.has(item.url)) continue;
        if (/googlevideo\.com\/videoplayback/i.test(item.url)) continue;
        seen.add(item.url);
        const isJunk = /(\/intro|\/trailer|\/teaser|\/promo)/i.test(item.url);
        collected.push({
          url: item.url,
          referer: item.referer || "",
          origin: item.origin || "",
          kind: /\.m3u8/i.test(item.url) ? "HLS" : (/\.mpd/i.test(item.url) ? "DASH" : "MP4"),
          quality: "",
          sizeBytes: 0,
          isAudio: false,
          isJunk,
          score: isJunk ? -80 : (/\.m3u8/i.test(item.url) ? 70 : 25),
          ts: Date.now()
        });
      }
    }
    domStreams = collected;
    if (collected.length > 0) renderStreams();
  } catch {
    // Restricted page — ignore
  }
}

function setLocked(info) {
  locked = info;
  if (locked && locked.label) {
    lockedText.textContent = `Locked: ${locked.label}`;
    lockedPill.classList.add("show");
  } else {
    lockedText.textContent = "";
    lockedPill.classList.remove("show");
  }
}

function clearLocked() {
  setLocked(null);
}

function renderSubPickList() {
  subPickList.innerHTML = "";
  if (!activeMatch && !isKeywordMode) return;

  if (activeMatch && !isKeywordMode) {
    const autoBtn = document.createElement("button");
    autoBtn.type = "button";
    autoBtn.className = "picker-item auto-top";
    const modeNote = subLangSel.value === "dual" ? "BN + EN" : subLangSel.value.toUpperCase();
    autoBtn.textContent = `\u2605 Auto best (${modeNote}) for this match (switch with J)`;
    autoBtn.addEventListener("click", () => {
      const yr = activeMatch.year ? ` (${activeMatch.year})` : "";
      setLocked({
        imdbId: activeMatch.id,
        imdbType: activeMatch.type,
        chosenSubUrl: "",
        label: `${activeMatch.name}${yr} \u00B7 Auto ${modeNote}`
      });
      pickerPanel.classList.remove("open");
      pickBtn.classList.remove("active");
      statusLbl.textContent = `Locked match: ${activeMatch.name}${yr} (${modeNote}).`;
    });
    subPickList.appendChild(autoBtn);
  }

  const wanted = getWantedLangs();
  const wanted2 = wanted.map((l) => LANG2_MAP[l] || l);
  let filtered = allLangChk.checked
    ? cachedMatchSubs
    : cachedMatchSubs.filter((s) => wanted.includes(s.lang) || wanted2.includes(s.lang2));

  subFilterInput.style.display = filtered.length > 5 || subFilterInput.value.trim() ? "block" : "none";
  const qFilter = subFilterInput.value.trim().toLowerCase();
  if (qFilter) {
    filtered = filtered.filter((s) => {
      const hay = `${s.source} ${s.lang} ${s.name}`.toLowerCase();
      return hay.includes(qFilter);
    });
  }

  const shown = filtered.slice(0, 50);
  if (shown.length === 0) {
    const msg = document.createElement("div");
    msg.className = "picker-msg";
    msg.textContent = qFilter
      ? `No subtitles match filter "${subFilterInput.value.trim()}".`
      : (cachedMatchSubs.length > 0
        ? `No ${wanted.join("/")} subs (${cachedMatchSubs.length} in other langs). Check "All langs".`
        : "No subtitles found across providers.");
    subPickList.appendChild(msg);
    if (subSectionLabel) subSectionLabel.textContent = "2. Choose subtitle (0)";
    return;
  }

  if (subSectionLabel) {
    subSectionLabel.textContent = `2. Choose subtitle (${shown.length})`;
  }

  shown.forEach((sub, idx) => {
    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = "picker-item";
    const num = idx + 1;
    const scoreTag = sub.downloads > 0 ? ` (${sub.downloads.toLocaleString()})` : "";
    const text = `[${sub.source}] [${sub.lang}] ${sub.name}${scoreTag}`;
    btn.textContent = text;
    btn.title = text;
    btn.addEventListener("click", () => {
      const baseName = activeMatch
        ? `${activeMatch.name}${activeMatch.year ? ` (${activeMatch.year})` : ""}`
        : (titleInput.value.trim() || "Keyword");
      setLocked({
        imdbId: activeMatch ? activeMatch.id : "",
        imdbType: activeMatch ? activeMatch.type : "movie",
        chosenSubUrl: sub.url,
        label: `${baseName} \u00B7 [${sub.source}] #${num} [${sub.lang}]`
      });
      pickerPanel.classList.remove("open");
      pickBtn.classList.remove("active");
      statusLbl.textContent = `Locked [${sub.source}] sub #${num} [${sub.lang}].`;
    });
    subPickList.appendChild(btn);
  });
}

async function fetchOsRest(url) {
  try {
    const resp = await fetch(url, { headers: { "X-User-Agent": "TemporaryUserAgent" } });
    if (!resp.ok) return [];
    const arr = await resp.json();
    if (!Array.isArray(arr)) return [];
    return arr
      .filter((s) => s && s.SubDownloadLink)
      .sort((a, b) => (parseInt(b.SubDownloadsCnt, 10) || 0) - (parseInt(a.SubDownloadsCnt, 10) || 0))
      .map((s) => ({
        source: "OS",
        lang: (s.SubLanguageID || "und").toLowerCase(),
        lang2: (s.ISO639 || "").toLowerCase(),
        name: s.SubFileName || s.MovieReleaseName || `ID ${s.IDSubtitleFile}`,
        downloads: parseInt(s.SubDownloadsCnt, 10) || 0,
        url: s.SubDownloadLink,
        priority: 2
      }));
  } catch {
    return [];
  }
}

async function fetchYifyYtsPage(sourceName, pageUrl, zipPrefix, wantLangs, includeAll) {
  try {
    const resp = await fetch(pageUrl);
    if (!resp.ok) return [];
    const html = await resp.text();
    const rowMatches = html.match(/<tr[^>]*data-id="\d+"[^>]*>[\s\S]*?<\/tr>/g) || [];
    const results = [];

    for (const row of rowMatches) {
      const langMatch = row.match(/sub-lang">\s*([^<]+?)\s*</i);
      const hrefMatch = row.match(/href="\/subtitles\/([^"]+)"/i);
      if (!langMatch || !hrefMatch) continue;

      const rawLang = langMatch[1].trim().toLowerCase();
      let lang3 = "";
      if (rawLang === "bengali" || rawLang === "bangla") lang3 = "ben";
      else if (rawLang === "english") lang3 = "eng";
      else if (rawLang === "hindi") lang3 = "hin";
      else if (rawLang === "spanish") lang3 = "spa";
      else if (rawLang === "arabic") lang3 = "ara";
      else if (rawLang === "japanese") lang3 = "jpn";
      else if (rawLang === "korean") lang3 = "kor";
      else if (rawLang === "french") lang3 = "fre";
      else if (!includeAll) continue;
      else lang3 = rawLang.slice(0, 3);

      if (!includeAll && !wantLangs.includes(lang3)) continue;

      const slug = hrefMatch[1];
      const ratingMatch = row.match(/rating-cell[^>]*>\s*<span[^>]*>\s*(-?\d+)\s*</i);
      const rating = ratingMatch ? parseInt(ratingMatch[1], 10) : 0;
      const relMatch = row.match(/<a[^>]*href="\/subtitles\/[^"]+"[^>]*>([\s\S]*?)<\/a>/i);
      const rawName = relMatch ? relMatch[1].replace(/<[^>]+>/g, " ").replace(/^\s*subtitle\s*/i, "").replace(/\s+/g, " ").trim() : slug;

      results.push({
        source: sourceName,
        lang: lang3,
        lang2: LANG2_MAP[lang3] || "",
        name: rawName || slug,
        downloads: rating,
        url: `${zipPrefix}${slug}.zip`,
        priority: 1
      });
    }

    results.sort((a, b) => b.downloads - a.downloads);
    return results.slice(0, 25);
  } catch {
    return [];
  }
}

async function fetchYifyAndYts(imdbId, wantLangs, includeAll) {
  const yify = await fetchYifyYtsPage(
    "YIFY",
    `https://yifysubtitles.ch/movie-imdb/${imdbId}`,
    "https://yifysubtitles.ch/subtitle/",
    wantLangs,
    includeAll
  );
  if (yify.length > 0) return yify;
  return await fetchYifyYtsPage(
    "YTS",
    `https://yts-subs.com/movie-imdb/${imdbId}`,
    "https://subtitles.yts-subs.com/subtitles/",
    wantLangs,
    includeAll
  );
}

async function fetchSubdl(apiKey, match, sNum, eNum, wantLangs, includeAll) {
  if (!apiKey) return [];
  try {
    const subdlType = match.type === "series" ? "tv" : "movie";
    let qs = `api_key=${encodeURIComponent(apiKey)}&imdb_id=${encodeURIComponent(match.id)}&type=${subdlType}`;
    if (!includeAll && wantLangs.length > 0) {
      const langs2 = wantLangs.map((l) => (LANG2_MAP[l] || "en").toUpper()).join(",");
      qs += `&languages=${encodeURIComponent(langs2)}`;
    }
    if (subdlType === "tv") {
      qs += `&season_number=${sNum}&episode_number=${eNum}`;
    }
    const resp = await fetch(`https://api.subdl.com/api/v1/subtitles?${qs}`);
    if (!resp.ok) return [];
    const data = await resp.json();
    const list = data && Array.isArray(data.subtitles) ? data.subtitles : [];
    const reverse2 = { en: "eng", bn: "ben", hi: "hin", es: "spa", ar: "ara", ja: "jpn", ko: "kor", fr: "fre" };
    return list
      .filter((s) => s && s.url)
      .slice(0, 25)
      .map((s) => {
        const l2 = (s.language || "en").toLowerCase().slice(0, 2);
        const dlUrl = /^https?:\/\//i.test(s.url) ? s.url : `https://dl.subdl.com${s.url}`;
        return {
          source: "SubDL",
          lang: reverse2[l2] || l2,
          lang2: l2,
          name: s.release_name || s.name || "SubDL subtitle",
          downloads: 0,
          url: dlUrl,
          priority: 0
        };
      });
  } catch {
    return [];
  }
}

async function fetchGestdown(showName, sNum, eNum, lang3) {
  try {
    const lang2 = LANG2_MAP[lang3] || "en";
    const sResp = await fetch(`https://api.gestdown.info/shows/search/${encodeURIComponent(showName)}`);
    if (!sResp.ok) return [];
    const sData = await sResp.json();
    const show = sData && Array.isArray(sData.shows) && sData.shows.length > 0 ? sData.shows[0] : null;
    if (!show || !show.id) return [];

    const gResp = await fetch(`https://api.gestdown.info/subtitles/get/${show.id}/${sNum}/${eNum}/${lang2}`);
    if (!gResp.ok) return [];
    const gData = await gResp.json();
    const list = gData && Array.isArray(gData.matchingSubtitles) ? gData.matchingSubtitles : [];
    return list
      .filter((s) => s && s.subtitleId)
      .map((s) => ({
        source: "Addic7ed",
        lang: lang3,
        lang2,
        name: s.version || s.release || show.name,
        downloads: parseInt(s.downloadCount, 10) || 0,
        url: `https://api.gestdown.info/subtitles/download/${s.subtitleId}`,
        priority: 1
      }));
  } catch {
    return [];
  }
}

async function fetchOsV3(match, sNum, eNum) {
  try {
    const url = match.type === "series"
      ? `https://opensubtitles-v3.strem.io/subtitles/series/${match.id}:${sNum}:${eNum}.json`
      : `https://opensubtitles-v3.strem.io/subtitles/movie/${match.id}.json`;
    const resp = await fetch(url);
    if (!resp.ok) return [];
    const data = await resp.json();
    const list = Array.isArray(data.subtitles) ? data.subtitles : [];
    return list
      .filter((s) => s && s.url)
      .map((s) => ({
        source: "OS-v3",
        lang: (s.lang || "und").toLowerCase(),
        lang2: "",
        name: `ID ${s.id}`,
        downloads: 0,
        url: s.url,
        priority: 3
      }));
  } catch {
    return [];
  }
}

async function fetchSubsForMatch(match) {
  const mySeq = ++subSeq;
  activeMatch = match;
  isKeywordMode = false;
  subFilterInput.value = "";
  subFilterInput.style.display = "none";
  subSection.style.display = "block";
  if (subSectionLabel) subSectionLabel.textContent = "2. Choose subtitle";
  subPickList.innerHTML = `<div class="picker-msg">Searching YIFY + OS + Addic7ed + OS-v3${subdlKeyInput.value.trim() ? " + SubDL" : ""}...</div>`;
  cachedMatchSubs = [];

  const s = parseInt(seasonInput.value, 10);
  const e = parseInt(episodeInput.value, 10);
  const sNum = Number.isFinite(s) && s > 0 ? s : 1;
  const eNum = Number.isFinite(e) && e > 0 ? e : 1;
  const numId = String(match.id || "").replace(/^tt/i, "");
  const wantLangs = getWantedLangs();
  const includeAll = allLangChk.checked;
  const subdlKey = subdlKeyInput.value.trim();

  const tasks = [fetchOsV3(match, sNum, eNum)];

  if (subdlKey) {
    tasks.push(fetchSubdl(subdlKey, match, sNum, eNum, wantLangs, includeAll));
  }

  if (match.type === "movie") {
    tasks.push(fetchYifyAndYts(match.id, wantLangs, includeAll));
  }

  if (includeAll) {
    const osRestUrl = match.type === "series"
      ? `https://rest.opensubtitles.org/search/episode-${eNum}/imdbid-${numId}/season-${sNum}`
      : `https://rest.opensubtitles.org/search/imdbid-${numId}`;
    tasks.push(fetchOsRest(osRestUrl));
  } else {
    wantLangs.forEach((l) => {
      const osRestUrl = match.type === "series"
        ? `https://rest.opensubtitles.org/search/episode-${eNum}/imdbid-${numId}/season-${sNum}/sublanguageid-${l}`
        : `https://rest.opensubtitles.org/search/imdbid-${numId}/sublanguageid-${l}`;
      tasks.push(fetchOsRest(osRestUrl));
      if (match.type === "series") {
        tasks.push(fetchGestdown(match.name, sNum, eNum, l));
      }
    });
  }

  const parts = await Promise.all(tasks);
  if (mySeq !== subSeq) return; // Ignore stale response

  const merged = [].concat(...parts);
  merged.sort((a, b) => {
    // In dual mode, float Bangla slightly ahead within same priority so user sees both immediately
    if (subLangSel.value === "dual") {
      const aIsBn = a.lang === "ben" ? 0 : 1;
      const bIsBn = b.lang === "ben" ? 0 : 1;
      if (aIsBn !== bIsBn && a.priority === b.priority) return aIsBn - bIsBn;
    }
    return a.priority - b.priority || b.downloads - a.downloads;
  });

  const seenUrls = new Set();
  cachedMatchSubs = merged.filter((item) => {
    if (seenUrls.has(item.url)) return false;
    seenUrls.add(item.url);
    return true;
  });

  renderSubPickList();
}

async function searchKeywordSubtitles() {
  const mySeq = ++subSeq;
  const q = titleInput.value.trim();
  if (!q) {
    subSection.style.display = "block";
    subPickList.innerHTML = `<div class="picker-msg">Enter a title above first.</div>`;
    return;
  }

  activeMatch = null;
  isKeywordMode = true;
  subFilterInput.value = "";
  subFilterInput.style.display = "none";
  matchList.querySelectorAll(".picker-item").forEach((el) => el.classList.remove("selected"));
  subSection.style.display = "block";
  if (subSectionLabel) subSectionLabel.textContent = "2. Choose subtitle (keyword)";
  subPickList.innerHTML = `<div class="picker-msg">Searching OpenSubtitles by keyword...</div>`;
  cachedMatchSubs = [];

  const wantLangs = getWantedLangs();
  const includeAll = allLangChk.checked;
  const tasks = includeAll
    ? [fetchOsRest(`https://rest.opensubtitles.org/search/query-${encodeURIComponent(q)}`)]
    : wantLangs.map((l) => fetchOsRest(`https://rest.opensubtitles.org/search/query-${encodeURIComponent(q)}/sublanguageid-${l}`));

  const parts = await Promise.all(tasks);
  if (mySeq !== subSeq) return; // Ignore stale response

  cachedMatchSubs = [].concat(...parts);
  renderSubPickList();
}

async function searchMatches() {
  const mySeq = ++searchSeq;
  const q = titleInput.value.trim();
  if (!q) {
    matchList.innerHTML = `<div class="picker-msg">Enter a title above first.</div>`;
    subSection.style.display = "none";
    return;
  }

  const enc = encodeURIComponent(q);
  matchList.innerHTML = `<div class="picker-msg">Searching IMDb + Cinemeta + TVMaze...</div>`;
  subSection.style.display = "none";
  pickerStatus.textContent = "";
  activeMatch = null;
  isKeywordMode = false;

  const sVal = parseInt(seasonInput.value, 10);
  const eVal = parseInt(episodeInput.value, 10);
  const looksSeries = (Number.isFinite(sVal) && sVal > 0) || (Number.isFinite(eVal) && eVal > 0);

  const imdbPromise = fetch(`https://v3.sg.media-imdb.com/suggestion/x/${enc}.json`)
    .then((r) => (r.ok ? r.json() : null))
    .then((data) => {
      const items = data && Array.isArray(data.d) ? data.d : [];
      return items
        .filter((x) => x && x.id && /^tt\d+$/i.test(x.id))
        .slice(0, 8)
        .map((x) => {
          const qid = (x.qid || "").toLowerCase();
          const type = qid === "tvseries" || qid === "tvminiseries" || qid === "tvepisode" ? "series" : "movie";
          return { id: x.id, type, name: x.l || "", year: x.y ? String(x.y) : "", srcRank: 0 };
        });
    })
    .catch(() => []);

  const cinemetaPromise = Promise.all(
    ["movie", "series"].map((type) =>
      fetch(`https://v3-cinemeta.strem.io/catalog/${type}/top/search=${enc}.json`)
        .then((r) => (r.ok ? r.json() : null))
        .then((data) => {
          const metas = data && Array.isArray(data.metas) ? data.metas.slice(0, 6) : [];
          return metas
            .filter((m) => m && m.id)
            .map((m) => ({ id: m.id, type, name: m.name || "", year: m.releaseInfo || "", srcRank: 1 }));
        })
        .catch(() => [])
    )
  ).then((arrs) => [].concat(...arrs));

  const tvmazePromise = fetch(`https://api.tvmaze.com/search/shows?q=${enc}`)
    .then((r) => (r.ok ? r.json() : []))
    .then((arr) => {
      if (!Array.isArray(arr)) return [];
      return arr
        .map((entry) => entry && entry.show)
        .filter((sh) => sh && sh.externals && sh.externals.imdb && /^tt\d+$/i.test(sh.externals.imdb))
        .slice(0, 6)
        .map((sh) => ({
          id: sh.externals.imdb,
          type: "series",
          name: sh.name || "",
          year: sh.premiered ? String(sh.premiered).slice(0, 4) : "",
          srcRank: 2
        }));
    })
    .catch(() => []);

  const [imdbList, cinList, tvList] = await Promise.all([imdbPromise, cinemetaPromise, tvmazePromise]);
  if (mySeq !== searchSeq) return; // Ignore stale response
  const combined = [].concat(imdbList, cinList, tvList);

  const seen = new Set();
  const deduped = [];
  for (const item of combined) {
    const key = item.id.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    deduped.push(item);
  }

  if (looksSeries) {
    deduped.sort((a, b) => (a.type === "series" ? 0 : 1) - (b.type === "series" ? 0 : 1) || a.srcRank - b.srcRank);
  }

  if (deduped.length === 0) {
    matchList.innerHTML = `<div class="picker-msg">No matches for "${q}". Try "Search by name (rare)" below.</div>`;
    return;
  }

  pickerStatus.textContent = `${deduped.length} found`;
  matchList.innerHTML = "";
  deduped.slice(0, 16).forEach((m) => {
    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = "picker-item";
    const tag = m.type === "series" ? "Series" : "Movie";
    const yr = m.year ? ` (${m.year})` : "";
    btn.textContent = `[${tag}] ${m.name}${yr}`;
    btn.title = `${m.name}${yr} (${m.id})`;
    btn.addEventListener("click", () => {
      matchList.querySelectorAll(".picker-item").forEach((el) => el.classList.remove("selected"));
      btn.classList.add("selected");
      fetchSubsForMatch(m);
    });
    matchList.appendChild(btn);
  });
}

async function init() {
  const prefs = await chrome.storage.local.get({
    player: "mpv",
    sortMode: "best",
    ytdlMaxHeight: "1080",
    subLang: "dual",
    autoSub: true,
    autoPause: true,
    reuseMpv: false,
    subdlKey: ""
  });
  subLangSel.value = prefs.subLang;
  ytdlMaxSel.value = String(prefs.ytdlMaxHeight || "1080");
  autoSubChk.checked = prefs.autoSub;
  autoPauseChk.checked = prefs.autoPause;
  reuseMpvChk.checked = Boolean(prefs.reuseMpv);
  subdlKeyInput.value = prefs.subdlKey || "";
  setSortUI(prefs.sortMode);
  setPlayerUI(prefs.player);

  const tabs = await chrome.tabs.query({ active: true, currentWindow: true });
  activeTab = tabs && tabs[0] ? tabs[0] : null;
  if (!activeTab) return;

  const parsed = parseTabTitle(activeTab.title || "");
  titleInput.value = parsed.title;
  if (parsed.season) seasonInput.value = parsed.season;
  if (parsed.episode) episodeInput.value = parsed.episode;

  const key = `tab_${activeTab.id}`;
  const data = await chrome.storage.session.get(key);
  tabState = data[key] || { streams: [], subs: [] };
  renderStreams();

  // Live-update popup if video source/quality changes while popup is open
  chrome.storage.onChanged.addListener((changes, areaName) => {
    if (areaName === "session" && changes[key]) {
      tabState = changes[key].newValue || { streams: [], subs: [] };
      renderStreams();
    }
  });

  // Fallback scan for cached direct <video> URLs already in the page DOM
  scanDomVideos();
}

settingsBtn.addEventListener("click", () => {
  const open = !settingsPanel.classList.contains("open");
  settingsPanel.classList.toggle("open", open);
  settingsBtn.classList.toggle("active", open);
  if (open) {
    pickerPanel.classList.remove("open");
    pickBtn.classList.remove("active");
    historyPanel.classList.remove("open");
    historyBtn.classList.remove("active");
  }
});

historyBtn.addEventListener("click", () => {
  const open = !historyPanel.classList.contains("open");
  historyPanel.classList.toggle("open", open);
  historyBtn.classList.toggle("active", open);
  if (open) {
    settingsPanel.classList.remove("open");
    settingsBtn.classList.remove("active");
    pickerPanel.classList.remove("open");
    pickBtn.classList.remove("active");
    renderHistory();
  }
});

clearHistoryBtn.addEventListener("click", async () => {
  await chrome.storage.local.set({ watchHistory: [] });
  renderHistory();
  statusLbl.textContent = "Cleared watch history.";
});

reuseMpvChk.addEventListener("change", () => {
  chrome.storage.local.set({ reuseMpv: reuseMpvChk.checked });
});

queueTopBtn.addEventListener("click", () => {
  const top = getTopStream();
  if (top) {
    launchStream(top, { action: "queue" });
  } else if (activeTab && activeTab.url && isYtdlpPlatformUrl(activeTab.url)) {
    launchStream({ url: activeTab.url, referer: "", origin: "" }, { mode: "page", action: "queue" });
  }
});

siteSubSel.addEventListener("change", () => {
  siteSubUserChosen = true;
});

subFilterInput.addEventListener("input", () => {
  renderSubPickList();
});

document.addEventListener("keydown", (e) => {
  if (e.key === "Escape") {
    if (pickerPanel.classList.contains("open")) {
      e.preventDefault();
      pickerPanel.classList.remove("open");
      pickBtn.classList.remove("active");
    } else if (settingsPanel.classList.contains("open")) {
      e.preventDefault();
      settingsPanel.classList.remove("open");
      settingsBtn.classList.remove("active");
    } else if (historyPanel.classList.contains("open")) {
      e.preventDefault();
      historyPanel.classList.remove("open");
      historyBtn.classList.remove("active");
    }
  }
});

ytdlMaxSel.addEventListener("change", () => {
  chrome.storage.local.set({ ytdlMaxHeight: ytdlMaxSel.value });
});

subdlKeyInput.addEventListener("input", () => {
  chrome.storage.local.set({ subdlKey: subdlKeyInput.value.trim() });
});

autoPauseChk.addEventListener("change", () => {
  chrome.storage.local.set({ autoPause: autoPauseChk.checked });
});

clearStreamsBtn.addEventListener("click", () => {
  if (!activeTab) return;
  chrome.runtime.sendMessage({ action: "clearTab", tabId: activeTab.id }, () => {
    tabState = { streams: [], subs: [] };
    domStreams = [];
    renderStreams();
    statusLbl.textContent = "Cleared captured streams for this tab.";
  });
});

sortBestBtn.addEventListener("click", () => {
  setSortUI("best");
  chrome.storage.local.set({ sortMode: "best" });
  renderStreams();
});

sortNewBtn.addEventListener("click", () => {
  setSortUI("newest");
  chrome.storage.local.set({ sortMode: "newest" });
  renderStreams();
});

pickBtn.addEventListener("click", () => {
  const willOpen = !pickerPanel.classList.contains("open");
  pickerPanel.classList.toggle("open", willOpen);
  pickBtn.classList.toggle("active", willOpen);
  if (willOpen) {
    settingsPanel.classList.remove("open");
    settingsBtn.classList.remove("active");
    historyPanel.classList.remove("open");
    historyBtn.classList.remove("active");
    searchMatches();
  }
});

titleInput.addEventListener("keydown", (e) => {
  if (e.key === "Enter") {
    e.preventDefault();
    settingsPanel.classList.remove("open");
    settingsBtn.classList.remove("active");
    historyPanel.classList.remove("open");
    historyBtn.classList.remove("active");
    pickerPanel.classList.add("open");
    pickBtn.classList.add("active");
    searchMatches();
  }
});

keywordSubBtn.addEventListener("click", () => {
  searchKeywordSubtitles();
});

allLangChk.addEventListener("change", () => {
  if (isKeywordMode) {
    searchKeywordSubtitles();
  } else if (activeMatch) {
    fetchSubsForMatch(activeMatch);
  } else {
    renderSubPickList();
  }
});

lockedClear.addEventListener("click", () => {
  clearLocked();
  statusLbl.textContent = "Cleared lock \u2014 back to automatic subtitle matching.";
});

titleInput.addEventListener("input", () => {
  if (locked) clearLocked();
});

seasonInput.addEventListener("change", () => {
  if (activeMatch && activeMatch.type === "series" && pickerPanel.classList.contains("open")) {
    fetchSubsForMatch(activeMatch);
  }
});

episodeInput.addEventListener("change", () => {
  if (activeMatch && activeMatch.type === "series" && pickerPanel.classList.contains("open")) {
    fetchSubsForMatch(activeMatch);
  }
});

playTopBtn.addEventListener("click", () => {
  const top = getTopStream();
  if (top) {
    launchStream(top);
  } else if (activeTab && activeTab.url && isYtdlpPlatformUrl(activeTab.url)) {
    launchCurrentPage();
  }
});

playPageBtn.addEventListener("click", () => {
  launchCurrentPage();
});

btnMpv.addEventListener("click", () => {
  setPlayerUI("mpv");
  chrome.storage.local.set({ player: "mpv" });
  renderStreams();
});

btnPot.addEventListener("click", () => {
  setPlayerUI("potplayer");
  chrome.storage.local.set({ player: "potplayer" });
  renderStreams();
});

subLangSel.addEventListener("change", () => {
  chrome.storage.local.set({ subLang: subLangSel.value });
  renderSiteSubs();
  if (pickerPanel.classList.contains("open")) {
    if (isKeywordMode) {
      searchKeywordSubtitles();
    } else if (activeMatch) {
      fetchSubsForMatch(activeMatch);
    }
  }
});

autoSubChk.addEventListener("change", () => {
  chrome.storage.local.set({ autoSub: autoSubChk.checked });
});

init();
