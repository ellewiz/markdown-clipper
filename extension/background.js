// Markdown Clipper — background service worker.
//
// Owns the two right-click menu items and, when one is clicked, injects the
// vendored libraries plus content.js into the active tab and asks content.js to
// save (window.__mdClipperRun). The toolbar button is handled separately by the
// popup (popup.html / popup.js) and needs nothing here.

const api = globalThis.browser || globalThis.chrome; // Safari exposes both; prefer `browser`.

const MENU = {
  ARTICLE: "md-clip-article",
  SELECTION: "md-clip-selection",
};

const INJECT_FILES = [
  "lib/Readability.js",
  "lib/turndown.js",
  "lib/turndown-plugin-gfm.js",
  "content.js",
];

async function createMenus() {
  try {
    await api.contextMenus.removeAll();
  } catch (_) {
    /* removeAll is callback-style on Chrome; the awaited no-op is harmless. */
  }
  api.contextMenus.create({
    id: MENU.ARTICLE,
    title: "Save page as Markdown",
    contexts: ["page", "frame", "image", "link"],
  });
  api.contextMenus.create({
    id: MENU.SELECTION,
    title: "Save selection as Markdown",
    contexts: ["selection"],
  });
}

api.runtime.onInstalled.addListener(createMenus);
if (api.runtime.onStartup) {
  api.runtime.onStartup.addListener(createMenus);
}

api.contextMenus.onClicked.addListener(async (info, tab) => {
  if (!tab || tab.id == null) return;

  const mode = info.menuItemId === MENU.SELECTION ? "selection" : "article";
  const target = { tabId: tab.id };
  if (typeof info.frameId === "number") target.frameIds = [info.frameId];

  try {
    await api.scripting.executeScript({ target, files: INJECT_FILES });
    await api.scripting.executeScript({
      target,
      func: (m) => window.__mdClipperRun(m),
      args: [mode],
    });
  } catch (e) {
    // Most often: a privileged URL Safari won't let extensions touch.
    console.error("Markdown Clipper: could not run on this page —", e);
  }
});

// Toolbar button. The action popup can't trigger downloads in Safari, so instead
// we extract here (we hold the user gesture + activeTab), stash the result, and
// open a real extension tab (save.html) that does the download on a button click
// — a normal tab context Safari does allow to download.
api.action.onClicked.addListener(async (tab) => {
  if (!tab || tab.id == null) return;

  let payload;
  try {
    await api.scripting.executeScript({ target: { tabId: tab.id }, files: INJECT_FILES });
    const results = await api.scripting.executeScript({
      target: { tabId: tab.id },
      func: () => window.__mdClipperExtract("article"),
    });
    payload = (results && results[0] && results[0].result) || {
      ok: false,
      reason: "could not read this page",
    };
  } catch (e) {
    payload = { ok: false, reason: (e && e.message) || String(e) };
  }

  const id = crypto.randomUUID();
  await api.storage.local.set({ ["clip_" + id]: payload });
  await api.tabs.create({ url: api.runtime.getURL("save.html#" + id), active: true });
});
