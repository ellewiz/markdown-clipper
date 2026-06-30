// Markdown Clipper — save page (a full extension tab, opened by the toolbar
// button via background.js). It reads the extracted Markdown from storage and
// saves it on a button click. Unlike the action popup, a normal extension tab
// CAN trigger downloads in Safari — and the click supplies the required gesture.

const api = globalThis.browser || globalThis.chrome;

const fileEl = document.getElementById("file");
const dlBtn = document.getElementById("download");
const copyBtn = document.getElementById("copy");
const statusEl = document.getElementById("status");

let data = null; // { ok, filename, markdown, reason }

function download(filename, markdown) {
  const blob = new Blob([markdown], { type: "text/markdown;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  setTimeout(() => { a.remove(); URL.revokeObjectURL(url); }, 20000);
}

dlBtn.addEventListener("click", () => {
  if (!data) return;
  download(data.filename, data.markdown);
  statusEl.textContent = "Saved to Downloads ✓  — you can close this tab.";
});

copyBtn.addEventListener("click", async () => {
  if (!data) return;
  try {
    await navigator.clipboard.writeText(data.markdown);
    statusEl.textContent = "Copied to clipboard ✓";
  } catch (_) {
    statusEl.textContent = "Couldn't copy";
  }
});

(async () => {
  try {
    const key = "clip_" + location.hash.slice(1);
    const got = await api.storage.local.get(key);
    const d = got[key];
    api.storage.local.remove(key);

    if (!d || !d.ok) {
      fileEl.textContent =
        "Couldn't read that page" + (d && d.reason ? " (" + d.reason + ")" : "");
      return;
    }
    data = d;
    fileEl.textContent = d.filename;
    dlBtn.disabled = false;
    copyBtn.disabled = false;
    dlBtn.focus();
  } catch (e) {
    fileEl.textContent = "Error: " + ((e && e.message) || e);
  }
})();
