const STREAM_REGEX = /\.(m3u8|mpd|mp4|mkv|webm)(\?|#|$)/i;
const SUB_REGEX = /\.(vtt|srt)(\?|#|$)/i;
const AD_SKIP_REGEX = /(doubleclick|googlesyndication|google-analytics|googletagmanager|adservice|pixel|favicon|preview|thumb|sprite|banner|logo)/i;
const VARIANT_REGEX = /(\/(144|240|360|480|720|1080|1440|2160)p?\/|\/audio[-_]|playlist_\d+|chunklist|variant|media-\d+)/i;
const MASTER_REGEX = /(master|index|manifest)\.m3u8/i;

function getTabKey(tabId) {
  return `tab_${tabId}`;
}

function getHeader(headers, name) {
  if (!Array.isArray(headers)) return "";
  const lower = name.toLowerCase();
  const found = headers.find((h) => h.name && h.name.toLowerCase() === lower);
  return found && found.value ? found.value : "";
}

function scoreStream(url) {
  let score = 0;
  const lower = url.toLowerCase();
  if (lower.includes(".m3u8")) score += 50;
  else if (lower.includes(".mpd")) score += 40;
  else if (lower.includes(".mkv")) score += 30;
  else if (lower.includes(".mp4") || lower.includes(".webm")) score += 20;

  if (MASTER_REGEX.test(url)) score += 100;
  if (lower.includes("1080")) score += 8;
  if (lower.includes("720")) score += 5;
  if (VARIANT_REGEX.test(url)) score -= 30;
  if (lower.includes("/audio-") || lower.includes("audio_")) score -= 60;
  return score;
}

function getOrigin(url) {
  try {
    const u = new URL(url);
    return u.origin;
  } catch {
    return "";
  }
}

async function getTabState(tabId) {
  const key = getTabKey(tabId);
  const data = await chrome.storage.session.get(key);
  return data[key] || { streams: [], subs: [], pageUrl: "" };
}

async function saveTabState(tabId, state) {
  const key = getTabKey(tabId);
  await chrome.storage.session.set({ [key]: state });
  const count = state.streams.length;
  try {
    await chrome.action.setBadgeText({
      tabId,
      text: count > 0 ? String(count) : ""
    });
    if (count > 0) {
      await chrome.action.setBadgeBackgroundColor({
        tabId,
        color: "#16a34a"
      });
    }
  } catch {
    // Tab may have closed
  }
}

// Serialize concurrent writes per tab
const writeQueues = new Map();
function enqueueTabUpdate(tabId, updater) {
  const prev = writeQueues.get(tabId) || Promise.resolve();
  const next = prev
    .then(async () => {
      const state = await getTabState(tabId);
      const changed = updater(state);
      if (changed) {
        await saveTabState(tabId, state);
      }
    })
    .catch(() => {});
  writeQueues.set(tabId, next);
}

chrome.webRequest.onBeforeSendHeaders.addListener(
  (details) => {
    if (details.tabId < 0) return;
    const url = details.url || "";
    if (!url.startsWith("http")) return;
    if (AD_SKIP_REGEX.test(url)) return;

    const isStream = STREAM_REGEX.test(url);
    const isSub = !isStream && SUB_REGEX.test(url);
    if (!isStream && !isSub) return;

    const referer = getHeader(details.requestHeaders, "referer") || details.initiator || "";
    const origin = getHeader(details.requestHeaders, "origin") || (referer ? getOrigin(referer) : "");

    enqueueTabUpdate(details.tabId, (state) => {
      if (isStream) {
        const existing = state.streams.find((s) => s.url === url);
        if (existing) {
          if (!existing.referer && referer) existing.referer = referer;
          if (!existing.origin && origin) existing.origin = origin;
          return false;
        }
        state.streams.push({
          url,
          referer,
          origin,
          score: scoreStream(url),
          ts: Date.now()
        });
        state.streams.sort((a, b) => b.score - a.score || b.ts - a.ts);
        if (state.streams.length > 30) state.streams = state.streams.slice(0, 30);
        return true;
      }

      if (isSub) {
        if (state.subs.some((s) => s.url === url)) return false;
        state.subs.unshift({
          url,
          referer,
          ts: Date.now()
        });
        if (state.subs.length > 10) state.subs = state.subs.slice(0, 10);
        return true;
      }

      return false;
    });
  },
  { urls: ["<all_urls>"] },
  ["requestHeaders", "extraHeaders"]
);

chrome.tabs.onUpdated.addListener((tabId, changeInfo) => {
  if (changeInfo.url) {
    enqueueTabUpdate(tabId, (state) => {
      state.streams = [];
      state.subs = [];
      state.pageUrl = changeInfo.url;
      return true;
    });
  }
});

chrome.tabs.onRemoved.addListener((tabId) => {
  chrome.storage.session.remove(getTabKey(tabId)).catch(() => {});
  writeQueues.delete(tabId);
});

chrome.runtime.onMessage.addListener((msg, _sender, sendResponse) => {
  if (msg && msg.action === "clearTab" && typeof msg.tabId === "number") {
    enqueueTabUpdate(msg.tabId, (state) => {
      state.streams = [];
      state.subs = [];
      return true;
    });
    sendResponse({ ok: true });
    return true;
  }
  return false;
});
