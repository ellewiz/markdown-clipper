// Markdown Clipper — background service worker.
//
// Owns the two right-click menu items and, when one is clicked, injects the
// vendored libraries plus content.js into the active tab and asks content.js to
// do the work. We inject on demand (rather than declaring a persistent content
// script) so pages you never clip pay no cost.

const api = globalThis.browser || globalThis.chrome; // Safari exposes both; prefer promise-based `browser`.

const MENU = {
  ARTICLE: "md-clip-article",
  SELECTION: "md-clip-selection",
};

// Files injected into the page, in dependency order:
//   Readability        -> article extraction
//   turndown           -> HTML -> Markdown
//   turndown-plugin-gfm -> tables / strikethrough / task lists (depends on turndown)
//   content.js         -> defines window.__mdClipperRun()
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
  // Clip from the exact frame the user clicked in (e.g. an embedded iframe).
  if (typeof info.frameId === "number") target.frameIds = [info.frameId];

  try {
    await api.scripting.executeScript({ target, files: INJECT_FILES });
    await api.scripting.executeScript({
      target,
      func: (m) => window.__mdClipperRun(m),
      args: [mode],
    });
  } catch (e) {
    // Most often: the page is a privileged URL Safari won't let extensions touch
    // (Start Page, Settings, the Extensions gallery, etc.).
    console.error("Markdown Clipper: could not run on this page —", e);
  }
});
