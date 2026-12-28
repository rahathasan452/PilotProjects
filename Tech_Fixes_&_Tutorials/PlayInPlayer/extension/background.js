const STREAM_REGEX = /\.(m3u8|mpd|mp4|mkv|webm|mov)(\?|#|$)/i;
const SUB_REGEX = /\.(vtt|srt)(\?|#|$)/i;
const SEGMENT_SKIP_REGEX = /(\.(ts|m4s|cmfv|cmfa|aac|mp3|jpg|jpeg|png|webp|gif|svg|css|js|woff2?)(\?|#|$)|googlevideo\.com\/videoplayback|\/seg[-_]?\d+|\/chunk[-_]?\d+)/i;
const AD_SKIP_REGEX = /(doubleclick|googlesyndication|google-analytics|googletagmanager|adservice|pixel|favicon|preview|thumb|sprite|banner|logo)/i;
const VARIANT_REGEX = /(\/(144|240|360|480|720|1080|1440|2160)p?\/|playlist_\d+|chunklist|variant|media-\d+)/i;
const MASTER_REGEX = /(master|index|manifest)[^\/]*\.m3u8/i;
const AUDIO_ONLY_REGEX = /(\/audio[-_]|audio[-_]?(en|eng|track|only|hi|bn|es|fr|ja|ko|ar)|\.m4a(\?|$))/i;
const JUNK_REGEX = /(\/intro|\/trailer|\/teaser|\/promo|\/preroll|\/bumper|[_\/-]ad[_\/-]|[-_](intro|trailer|teaser)\.mp4)/i;

const STREAM_MIME_REGEX = /(application\/vnd\.apple\.mpegurl|application\/x-mpegurl|audio\/mpegurl|application\/dash\+xml|video\/(mp4|webm|x-matroska|quicktime))/i;
const SKIP_MIME_REGEX = /(video\/mp2t|video\/iso\.segment|image\/|text\/html|text\/css|application\/javascript)/i;
const SUB_MIME_REGEX = /(text\/vtt|application\/x-subrip)/i;

const MAX_REQ_META = 500;
const reqMeta = new Map();

function getTabKey(tabId) {
  return `tab_${tabId}`;
}

function getHeader(headers, name) {
  if (!Array.isArray(headers)) return "";
  const lower = name.toLowerCase();
  const found = headers.find((h) => h.name && h.name.toLowerCase() === lower);
  return found && found.value ? found.value : "";
}

function getOrigin(url) {
  try {
    return new URL(url).origin;
  } catch {
    return "";
  }
}

function pruneReqMeta() {
  if (reqMeta.size <= MAX_REQ_META) return;
  const excess = reqMeta.size - MAX_REQ_META;
  let removed = 0;
  for (const key of reqMeta.keys()) {
    reqMeta.delete(key);
    removed++;
    if (removed >= excess) break;
  }
}

function detectKind(url, contentType) {
  const lower = (url || "").toLowerCase();
  const ct = (contentType || "").toLowerCase();

  if (lower.includes(".m3u8") || /mpegurl/.test(ct)) {
    if (MASTER_REGEX.test(url)) return "MASTER";
    if (!VARIANT_REGEX.test(url) && !AUDIO_ONLY_REGEX.test(url)) return "MASTER";
    return "HLS";
  }
  if (lower.includes(".mpd") || /dash\+xml/.test(ct)) return "DASH";
  if (lower.includes(".mkv") || /x-matroska/.test(ct)) return "MKV";
  if (lower.includes(".webm") || /video\/webm/.test(ct)) return "WEBM";
  if (lower.includes(".mp4") || lower.includes(".mov") || /video\/(mp4|quicktime)/.test(ct)) return "MP4";
  return "VIDEO";
}

function extractQuality(url) {
  const m = (url || "").match(/(?:^|[^0-9])(2160|1440|1080|720|480|360|240)p?(?:[^0-9]|$)/i);
  if (!m) return "";
  return `${m[1]}p`;
}

function classifyStream(url, contentType, sizeBytes) {
  const kind = detectKind(url, contentType);
  const quality = extractQuality(url);
  const isAudio = AUDIO_ONLY_REGEX.test(url);
  const isDirectVideo = kind === "MP4" || kind === "WEBM" || kind === "MKV" || kind === "VIDEO";
  const isSmallDirect = isDirectVideo && sizeBytes > 0 && sizeBytes < 2 * 1024 * 1024;
  const isJunk = JUNK_REGEX.test(url) || isSmallDirect;

  let score = 0;
  if (kind === "MASTER") score += 120;
  else if (kind === "HLS") score += 60;
  else if (kind === "DASH") score += 50;
  else if (kind === "MKV") score += 35;
  else if (kind === "MP4" || kind === "WEBM") score += 25;
  else score += 15;

  if (isDirectVideo) {
    if (sizeBytes >= 50 * 1024 * 1024) score += 70;
    else if (sizeBytes >= 10 * 1024 * 1024) score += 35;
  }

  if (quality === "2160p") score += 14;
  else if (quality === "1440p") score += 12;
  else if (quality === "1080p") score += 10;
  else if (quality === "720p") score += 6;

  if (kind === "HLS" && VARIANT_REGEX.test(url)) score -= 25;
  if (isAudio) score -= 100;
  if (isJunk) score -= 100;

  return { kind, quality, isAudio, isJunk, score };
}

async function getTabState(tabId) {
  const key = getTabKey(tabId);
  const data = await chrome.storage.session.get(key);
  return data[key] || { streams: [], subs: [], pageUrl: "" };
}

async function saveTabState(tabId, state) {
  const key = getTabKey(tabId);
  await chrome.storage.session.set({ [key]: state });
  const visibleCount = state.streams.filter((s) => !s.isAudio && !s.isJunk).length;
  const count = visibleCount > 0 ? visibleCount : state.streams.length;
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

function recordStream(tabId, frameId, url, referer, origin, contentType, sizeBytes) {
  enqueueTabUpdate(tabId, (state) => {
    const now = Date.now();
    const existing = state.streams.find((s) => s.url === url);
    if (existing) {
      existing.ts = now;
      if (typeof frameId === "number" && frameId >= 0) existing.frameId = frameId;
      if (!existing.referer && referer) existing.referer = referer;
      if (!existing.origin && origin) existing.origin = origin;
      if (sizeBytes > 0 && (!existing.sizeBytes || sizeBytes > existing.sizeBytes)) {
        existing.sizeBytes = sizeBytes;
      }
      if (contentType && !existing.contentType) {
        existing.contentType = contentType;
      }
      const meta = classifyStream(existing.url, existing.contentType || contentType, existing.sizeBytes || 0);
      existing.kind = meta.kind;
      existing.quality = meta.quality;
      existing.isAudio = meta.isAudio;
      existing.isJunk = meta.isJunk;
      existing.score = meta.score;
      state.streams.sort((a, b) => b.score - a.score || b.ts - a.ts);
      return true;
    }

    const meta = classifyStream(url, contentType, sizeBytes);
    state.streams.push({
      url,
      frameId: typeof frameId === "number" ? frameId : -1,
      referer,
      origin,
      contentType: contentType || "",
      sizeBytes: sizeBytes || 0,
      kind: meta.kind,
      quality: meta.quality,
      isAudio: meta.isAudio,
      isJunk: meta.isJunk,
      score: meta.score,
      ts: now
    });
    state.streams.sort((a, b) => b.score - a.score || b.ts - a.ts);
    if (state.streams.length > 40) state.streams = state.streams.slice(0, 40);
    return true;
  });
}

function recordSub(tabId, frameId, url, referer) {
  enqueueTabUpdate(tabId, (state) => {
    const existing = state.subs.find((s) => s.url === url);
    if (existing) {
      existing.ts = Date.now();
      return false;
    }
    state.subs.unshift({
      url,
      frameId: typeof frameId === "number" ? frameId : -1,
      referer,
      ts: Date.now()
    });
    if (state.subs.length > 12) state.subs = state.subs.slice(0, 12);
    return true;
  });
}

function clearStaleFrameStreams(tabId, frameId, newFrameUrl) {
  if (!frameId || frameId <= 0 || !newFrameUrl) return;
  let newBase = "";
  try {
    const u = new URL(newFrameUrl);
    newBase = `${u.origin}${u.pathname}`;
  } catch {
    return;
  }

  enqueueTabUpdate(tabId, (state) => {
    const beforeStreams = state.streams.length;
    const beforeSubs = state.subs.length;

    const shouldDrop = (item) => {
      if (item.frameId !== frameId) return false;
      if (!item.referer) return true;
      try {
        const ru = new URL(item.referer);
        return `${ru.origin}${ru.pathname}` !== newBase;
      } catch {
        return true;
      }
    };

    state.streams = state.streams.filter((s) => !shouldDrop(s));
    state.subs = state.subs.filter((s) => !shouldDrop(s));
    return state.streams.length !== beforeStreams || state.subs.length !== beforeSubs;
  });
}

chrome.webRequest.onBeforeSendHeaders.addListener(
  (details) => {
    if (details.tabId < 0) return;
    const url = details.url || "";
    if (!url.startsWith("http")) return;

    // Auto-clear stale streams when an embedded player iframe navigates to a different server/episode
    if (details.type === "sub_frame" && details.frameId > 0) {
      clearStaleFrameStreams(details.tabId, details.frameId, url);
      return;
    }

    const referer = getHeader(details.requestHeaders, "referer") || details.initiator || "";
    const origin = getHeader(details.requestHeaders, "origin") || (referer ? getOrigin(referer) : "");

    if (details.requestId) {
      reqMeta.set(details.requestId, { referer, origin, ts: Date.now() });
      pruneReqMeta();
    }

    if (AD_SKIP_REGEX.test(url) || SEGMENT_SKIP_REGEX.test(url)) return;

    const isStream = STREAM_REGEX.test(url);
    const isSub = !isStream && SUB_REGEX.test(url);
    if (!isStream && !isSub) return;

    if (isStream) {
      recordStream(details.tabId, details.frameId, url, referer, origin, "", 0);
    } else if (isSub) {
      recordSub(details.tabId, details.frameId, url, referer);
    }
  },
  { urls: ["<all_urls>"] },
  ["requestHeaders", "extraHeaders"]
);

chrome.webRequest.onHeadersReceived.addListener(
  (details) => {
    if (details.tabId < 0) return;
    const url = details.url || "";
    if (!url.startsWith("http")) return;
    if (AD_SKIP_REGEX.test(url) || SEGMENT_SKIP_REGEX.test(url)) return;

    const contentType = getHeader(details.responseHeaders, "content-type").split(";")[0].trim().toLowerCase();
    if (contentType && SKIP_MIME_REGEX.test(contentType)) return;

    const rawLen = getHeader(details.responseHeaders, "content-length");
    const sizeBytes = rawLen && /^\d+$/.test(rawLen.trim()) ? parseInt(rawLen.trim(), 10) : 0;

    const isStream = STREAM_REGEX.test(url) || (contentType && STREAM_MIME_REGEX.test(contentType));
    const isSub = !isStream && (SUB_REGEX.test(url) || (contentType && SUB_MIME_REGEX.test(contentType)));
    if (!isStream && !isSub) return;

    const meta = (details.requestId && reqMeta.get(details.requestId)) || {};
    const referer = meta.referer || details.initiator || "";
    const origin = meta.origin || (referer ? getOrigin(referer) : "");

    if (isStream) {
      recordStream(details.tabId, details.frameId, url, referer, origin, contentType, sizeBytes);
    } else if (isSub) {
      recordSub(details.tabId, details.frameId, url, referer);
    }
  },
  { urls: ["<all_urls>"] },
  ["responseHeaders", "extraHeaders"]
);

function cleanupReq(details) {
  if (details && details.requestId) {
    reqMeta.delete(details.requestId);
  }
}
chrome.webRequest.onCompleted.addListener(cleanupReq, { urls: ["<all_urls>"] });
chrome.webRequest.onErrorOccurred.addListener(cleanupReq, { urls: ["<all_urls>"] });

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

// --- Global Helpers for Alt+P Hotkey & Right-Click Context Menu ---
function encodeBase64Url(obj) {
  const json = JSON.stringify(obj);
  const bytes = new TextEncoder().encode(json);
  let binary = "";
  for (let i = 0; i < bytes.length; i++) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

async function recordWatchHistory(entry) {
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

function cleanQuickTitle(raw) {
  let t = (raw || "").trim();
  t = t.replace(/^\(\d+\)\s*/, "");
  t = t.replace(/\s+[\|\-\u2013\u2014]\s+[^\|\-\u2013\u2014]{2,40}$/, "");
  t = t.replace(/^\s*watch\s+/i, "");
  t = t.replace(/\s{2,}/g, " ").trim();
  return t;
}

async function triggerLaunchInTab(tabId, payload, autoPause) {
  const b64 = encodeBase64Url(payload);
  const uri = `mpvplay://open?d=${b64}`;
  try {
    await chrome.scripting.executeScript({
      target: { tabId, allFrames: false },
      func: (launchUri, shouldPause) => {
        if (shouldPause) {
          document.querySelectorAll("video, audio").forEach((el) => {
            try { el.pause(); } catch {}
          });
        }
        const a = document.createElement("a");
        a.href = launchUri;
        a.style.display = "none";
        document.documentElement.appendChild(a);
        a.click();
        setTimeout(() => { try { a.remove(); } catch {} }, 500);
      },
      args: [uri, Boolean(autoPause)]
    });
    if (autoPause) {
      await chrome.scripting.executeScript({
        target: { tabId, allFrames: true },
        func: () => {
          document.querySelectorAll("video, audio").forEach((el) => {
            try { el.pause(); } catch {}
          });
        }
      }).catch(() => {});
    }
  } catch {}
}

async function quickLaunchForTab(tab, override) {
  if (!tab || !tab.id) return;
  const prefs = await chrome.storage.local.get({
    player: "mpv",
    subLang: "dual",
    autoSub: true,
    autoPause: true,
    reuseMpv: false,
    ytdlMaxHeight: "1080",
    subdlKey: ""
  });

  const state = await getTabState(tab.id);
  const mainStreams = (state.streams || []).filter((s) => !s.isAudio && !s.isJunk);
  const topStream = mainStreams.length > 0 ? mainStreams[0] : (state.streams && state.streams[0]) || null;

  let targetUrl = "";
  let mode = "stream";
  let referer = "";
  let origin = "";

  if (override && override.url) {
    targetUrl = override.url;
    mode = override.mode || "page";
    referer = override.referer || "";
    origin = override.origin || (referer ? getOrigin(referer) : "");
  } else if (topStream && topStream.url) {
    targetUrl = topStream.url;
    mode = "stream";
    referer = topStream.referer || tab.url || "";
    origin = topStream.origin || (referer ? getOrigin(referer) : "");
  } else if (tab.url && /^https?:\/\//i.test(tab.url)) {
    targetUrl = tab.url;
    mode = "page";
  } else {
    return;
  }

  const title = cleanQuickTitle((override && override.title) || tab.title || "");
  const payload = {
    url: targetUrl,
    mode,
    action: prefs.reuseMpv ? "replace" : "new",
    ytdlMaxHeight: parseInt(prefs.ytdlMaxHeight, 10) || 1080,
    referer,
    origin,
    title,
    season: 0,
    episode: 0,
    subUrl: mode === "stream" && state.subs && state.subs[0] ? state.subs[0].url : "",
    subLang: prefs.subLang,
    autoSub: Boolean(prefs.autoSub),
    player: prefs.player || "mpv"
  };
  if (prefs.subdlKey) payload.subdlKey = prefs.subdlKey;

  await recordWatchHistory({ url: targetUrl, mode, referer, origin, title });
  await triggerLaunchInTab(tab.id, payload, prefs.autoPause);
}

chrome.runtime.onInstalled.addListener(() => {
  chrome.contextMenus.removeAll(() => {
    chrome.contextMenus.create({
      id: "play-link-mpv",
      title: "Play in mpv",
      contexts: ["link", "video", "page"]
    });
  });
});

chrome.contextMenus.onClicked.addListener((info, tab) => {
  if (info.menuItemId !== "play-link-mpv" || !tab) return;
  if (info.linkUrl && /^https?:\/\//i.test(info.linkUrl)) {
    quickLaunchForTab(tab, { url: info.linkUrl, mode: "page", title: info.selectionText || "" });
  } else if (info.srcUrl && /^https?:\/\//i.test(info.srcUrl)) {
    const ref = info.frameUrl || info.pageUrl || tab.url || "";
    quickLaunchForTab(tab, { url: info.srcUrl, mode: "stream", referer: ref, origin: ref ? getOrigin(ref) : "" });
  } else {
    quickLaunchForTab(tab, null);
  }
});

chrome.commands.onCommand.addListener(async (command) => {
  if (command !== "quick-play-mpv") return;
  const tabs = await chrome.tabs.query({ active: true, currentWindow: true });
  if (tabs && tabs[0]) {
    quickLaunchForTab(tabs[0], null);
  }
});
