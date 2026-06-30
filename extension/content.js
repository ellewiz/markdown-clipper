// Markdown Clipper — content worker (runs in the page's isolated world).
//
// Defines two globals on injection:
//   window.__mdClipperExtract(mode) -> { ok, filename, markdown, reason }
//        Pure extraction (Readability + Turndown), no saving. Used by the toolbar
//        popup, which downloads the result from the extension's own context — so
//        it works even on pages that forbid downloads (e.g. Yahoo's CSP sandbox).
//   window.__mdClipperRun(mode)
//        Used by the right-click menu. Saves via an in-page download, but if the
//        page's CSP sandbox blocks downloads it falls back to the clipboard.
//        Shows an on-page toast either way.

(function () {
  if (window.__mdClipperExtract) return; // Already injected in this world.

  // --- helpers -------------------------------------------------------------

  function sanitizeFilename(name) {
    return (name || "")
      .replace(/[\x00-\x1f\x7f]/g, "")
      .replace(/[\/\\?%*:|"<>]/g, "-")
      .replace(/\s+/g, " ")
      .trim()
      .replace(/^[.\s]+|[.\s]+$/g, "")
      .slice(0, 120) || "page";
  }

  function buildConverter() {
    const td = new TurndownService({
      headingStyle: "atx",
      hr: "---",
      bulletListMarker: "-",
      codeBlockStyle: "fenced",
      emDelimiter: "*",
      linkStyle: "inlined",
    });
    if (window.turndownPluginGfm && window.turndownPluginGfm.gfm) {
      td.use(window.turndownPluginGfm.gfm);
    }
    td.remove(["script", "style", "noscript", "iframe"]);
    return td;
  }

  function toast(message, isError) {
    try {
      const el = document.createElement("div");
      el.textContent = message;
      Object.assign(el.style, {
        position: "fixed", left: "50%", bottom: "24px",
        transform: "translateX(-50%)", zIndex: "2147483647", maxWidth: "80vw",
        padding: "10px 16px", borderRadius: "10px",
        background: isError ? "#b91c1c" : "#111827", color: "#ffffff",
        font: "500 13px/1.3 -apple-system, system-ui, sans-serif",
        boxShadow: "0 6px 24px rgba(0,0,0,.35)", whiteSpace: "nowrap",
        overflow: "hidden", textOverflow: "ellipsis",
        opacity: "0", transition: "opacity .18s ease",
      });
      document.documentElement.appendChild(el);
      requestAnimationFrame(() => { el.style.opacity = "1"; });
      setTimeout(() => { el.style.opacity = "0"; setTimeout(() => el.remove(), 250); }, 2400);
    } catch (_) { /* never let UI feedback break the save */ }
  }

  function toAbsolute(value, base) {
    if (!value) return value;
    try { return new URL(value, base).href; } catch (_) { return value; }
  }

  function absolutizeHtml(html) {
    if (!html) return "";
    const base = document.baseURI;
    const doc = new DOMParser().parseFromString(html, "text/html");
    doc.querySelectorAll("a[href]").forEach((a) => {
      a.setAttribute("href", toAbsolute(a.getAttribute("href"), base));
    });
    doc.querySelectorAll("img[src]").forEach((img) => {
      img.setAttribute("src", toAbsolute(img.getAttribute("src"), base));
    });
    return doc.body.innerHTML;
  }

  function getSelectionHtml() {
    const sel = window.getSelection();
    if (!sel || sel.rangeCount === 0 || sel.isCollapsed) return null;
    const container = document.createElement("div");
    for (let i = 0; i < sel.rangeCount; i++) {
      container.appendChild(sel.getRangeAt(i).cloneContents());
    }
    const html = absolutizeHtml(container.innerHTML).trim();
    return html || null;
  }

  function extractArticle() {
    try {
      const clone = document.cloneNode(true);
      const article = new Readability(clone).parse();
      if (article && article.content) {
        return {
          title: article.title || document.title,
          html: absolutizeHtml(article.content),
          byline: article.byline || null,
        };
      }
    } catch (e) {
      console.warn("Markdown Clipper: Readability failed, using fallback.", e);
    }
    const root = document.querySelector("article, main") || document.body;
    return { title: document.title, html: absolutizeHtml(root ? root.innerHTML : ""), byline: null };
  }

  function header(title, byline) {
    const lines = [];
    if (title) lines.push("# " + title, "");
    const meta = ["> Source: <" + location.href + ">"];
    if (byline) meta.push("> Author: " + byline);
    meta.push("> Saved: " + new Date().toISOString().slice(0, 10));
    lines.push(meta.join("\n"), "");
    return lines.join("\n");
  }

  function buildMarkdown(mode) {
    let title, html, byline = null;
    if (mode === "selection") {
      html = getSelectionHtml();
      if (!html) return { ok: false, reason: "nothing selected" };
      title = document.title;
    } else {
      const art = extractArticle();
      title = art.title; html = art.html; byline = art.byline;
    }
    const body = buildConverter().turndown(html || "").trim();
    if (!body) return { ok: false, reason: "no content found" };
    const suffix = mode === "selection" ? " (selection)" : "";
    const markdown = header((title || "Untitled") + suffix, byline) + body + "\n";
    const filename = sanitizeFilename(title) + (mode === "selection" ? "-selection" : "") + ".md";
    return { ok: true, filename, markdown };
  }

  // Detect a CSP `sandbox` that omits `allow-downloads` — then no in-page save
  // can work. Checks the meta CSP and, async, the response header CSP.
  async function downloadsBlocked() {
    let csp = "";
    document.querySelectorAll('meta[http-equiv="Content-Security-Policy" i]').forEach((m) => {
      csp += " " + (m.getAttribute("content") || "");
    });
    try {
      const r = await fetch(location.href, { method: "GET", cache: "force-cache" });
      const h = r.headers.get("content-security-policy");
      if (h) csp += " " + h;
    } catch (_) { /* header unreadable — fall through */ }
    const m = /sandbox([^;]*)/i.exec(csp);
    return m ? !/allow-downloads/i.test(m[1]) : false;
  }

  function inPageDownload(filename, markdown) {
    const blob = new Blob([markdown], { type: "text/markdown;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url; a.download = filename; a.style.display = "none";
    document.documentElement.appendChild(a);
    a.click();
    setTimeout(() => { a.remove(); URL.revokeObjectURL(url); }, 1500);
  }

  async function copyToClipboard(text) {
    try { await navigator.clipboard.writeText(text); return true; } catch (_) {}
    try {
      const ta = document.createElement("textarea");
      ta.value = text;
      ta.style.position = "fixed";
      ta.style.opacity = "0";
      document.documentElement.appendChild(ta);
      ta.focus();
      ta.select();
      const ok = document.execCommand("copy");
      ta.remove();
      return ok;
    } catch (_) { return false; }
  }

  // --- entry points --------------------------------------------------------

  // Used by the toolbar popup: extract only, never save here.
  window.__mdClipperExtract = function (mode) {
    try { return buildMarkdown(mode); }
    catch (e) { return { ok: false, reason: (e && e.message) || String(e) }; }
  };

  // Used by the right-click menu: save in-page, or fall back to the clipboard.
  window.__mdClipperRun = async function (mode) {
    try {
      const r = buildMarkdown(mode);
      if (!r.ok) { toast("Markdown Clipper: " + r.reason, true); return; }

      if (await downloadsBlocked()) {
        const copied = await copyToClipboard(r.markdown);
        toast(
          copied
            ? "This site blocks downloads — Markdown copied to clipboard"
            : "This site blocks saving — use the toolbar button instead",
          true
        );
        return;
      }

      inPageDownload(r.filename, r.markdown);
      toast("Saved " + r.filename);
    } catch (e) {
      console.error("Markdown Clipper:", e);
      toast("Markdown Clipper: failed — " + ((e && e.message) || e), true);
    }
  };
})();
