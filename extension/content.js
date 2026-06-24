// Markdown Clipper — content worker (runs in the page's isolated world).
//
// Injected on demand by background.js, which first loads Readability + Turndown
// into the same world. This file only DEFINES window.__mdClipperRun(mode); the
// background then calls it with "article" or "selection". Keeping it as a named
// function (rather than auto-running) lets the background pass the chosen mode.

(function () {
  if (window.__mdClipperRun) return; // Already injected into this world; reuse it.

  // --- helpers -------------------------------------------------------------

  function sanitizeFilename(name) {
    return (name || "")
      .replace(/[\x00-\x1f\x7f]/g, "")   // strip control chars
      .replace(/[\/\\?%*:|"<>]/g, "-")   // illegal on macOS / cross-platform
      .replace(/\s+/g, " ")
      .trim()
      .replace(/^[.\s]+|[.\s]+$/g, "")    // no leading/trailing dots or spaces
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
    // GFM tables, strikethrough, and task lists when the plugin loaded.
    if (window.turndownPluginGfm && window.turndownPluginGfm.gfm) {
      td.use(window.turndownPluginGfm.gfm);
    }
    td.remove(["script", "style", "noscript", "iframe"]);
    return td;
  }

  // Lightweight on-page confirmation, since extensions are otherwise silent.
  function toast(message, isError) {
    try {
      const el = document.createElement("div");
      el.textContent = message;
      Object.assign(el.style, {
        position: "fixed",
        left: "50%",
        bottom: "24px",
        transform: "translateX(-50%)",
        zIndex: "2147483647",
        maxWidth: "80vw",
        padding: "10px 16px",
        borderRadius: "10px",
        background: isError ? "#b91c1c" : "#111827",
        color: "#ffffff",
        font: "500 13px/1.3 -apple-system, system-ui, sans-serif",
        boxShadow: "0 6px 24px rgba(0,0,0,.35)",
        whiteSpace: "nowrap",
        overflow: "hidden",
        textOverflow: "ellipsis",
        opacity: "0",
        transition: "opacity .18s ease",
      });
      document.documentElement.appendChild(el);
      requestAnimationFrame(() => { el.style.opacity = "1"; });
      setTimeout(() => {
        el.style.opacity = "0";
        setTimeout(() => el.remove(), 250);
      }, 2200);
    } catch (_) { /* never let UI feedback break the save */ }
  }

  function downloadMarkdown(filename, text) {
    const blob = new Blob([text], { type: "text/markdown;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = filename;
    a.style.display = "none";
    document.documentElement.appendChild(a);
    a.click();
    setTimeout(() => {
      a.remove();
      URL.revokeObjectURL(url);
    }, 1000);
  }

  // --- content extraction --------------------------------------------------

  function toAbsolute(value, base) {
    if (!value) return value;
    try {
      return new URL(value, base).href;
    } catch (_) {
      return value;
    }
  }

  // Rewrite relative links/images to absolute URLs. Parses into an inert
  // document (no network fetches) and resolves against the page's base URL —
  // so this doesn't depend on Readability or on a clone preserving its base.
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
    // Readability mutates the document it parses, so hand it a deep clone.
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
    // Fallback when Readability finds nothing usable.
    const root = document.querySelector("article, main") || document.body;
    return {
      title: document.title,
      html: absolutizeHtml(root ? root.innerHTML : ""),
      byline: null,
    };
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

  // --- entry point ---------------------------------------------------------

  window.__mdClipperRun = function (mode) {
    try {
      let title, html, byline = null;

      if (mode === "selection") {
        html = getSelectionHtml();
        if (!html) { toast("Markdown Clipper: nothing selected", true); return; }
        title = document.title;
      } else {
        const art = extractArticle();
        title = art.title;
        html = art.html;
        byline = art.byline;
      }

      const body = buildConverter().turndown(html || "").trim();
      if (!body) { toast("Markdown Clipper: no content found", true); return; }

      const suffix = mode === "selection" ? " (selection)" : "";
      const markdown = header((title || "Untitled") + suffix, byline) + body + "\n";
      const filename =
        sanitizeFilename(title) + (mode === "selection" ? "-selection" : "") + ".md";

      downloadMarkdown(filename, markdown);
      toast("Saved " + filename);
    } catch (e) {
      console.error("Markdown Clipper:", e);
      toast("Markdown Clipper: failed — " + (e && e.message ? e.message : e), true);
    }
  };
})();
