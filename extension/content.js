// Optional floating "Save highlight" button.
// Only registered when the user enables it in Muninn extension settings.
(() => {
  if (globalThis.__muninnHighlighterMounted) return;
  globalThis.__muninnHighlighterMounted = true;

  const BUTTON_ID = "muninn-highlighter-save";
  const MAX_SELECTION_LENGTH = 20000;
  const CONTEXT_CHARS = 80;

  let activeSelection = null;
  let hideTimer;
  let enabled = true;

  const loadEnabled = () => {
    chrome.storage.local.get({ highlightsEnabled: true, floatingHighlight: false }, (s) => {
      enabled = s.highlightsEnabled !== false && s.floatingHighlight === true;
      if (!enabled) hideButton();
    });
  };
  loadEnabled();
  chrome.storage.onChanged.addListener((changes, area) => {
    if (area === "local" && ("highlightsEnabled" in changes || "floatingHighlight" in changes)) loadEnabled();
  });

  const button = createButton();
  document.documentElement.append(button);

  document.addEventListener("mouseup", () => {
    window.setTimeout(showButtonForSelection, 0);
  });

  document.addEventListener("keyup", (event) => {
    if (event.key === "Escape") {
      hideButton();
      return;
    }
    showButtonForSelection();
  });

  document.addEventListener("selectionchange", () => {
    if (window.getSelection()?.isCollapsed) scheduleHide();
  });

  button.addEventListener("mousedown", (event) => {
    event.preventDefault();
  });

  button.addEventListener("click", async (event) => {
    event.preventDefault();
    event.stopPropagation();

    const selection = activeSelection;
    const text = selection?.toString().trim();
    if (!selection || !text) {
      hideButton();
      return;
    }

    button.disabled = true;
    button.textContent = "Saving…";

    try {
      const context = getSelectionContext(selection);
      const reply = await chrome.runtime.sendMessage({
        do: "highlight",
        highlight: {
          text: text.slice(0, MAX_SELECTION_LENGTH),
          url: window.location.href,
          title: document.title || window.location.href,
          selectionPrefix: context.prefix,
          selectionSuffix: context.suffix,
        },
      });
      if (reply?.error) throw new Error(reply.error);
      button.textContent = reply?.waiting ? "Queued" : "Saved";
      window.setTimeout(hideButton, 900);
    } catch (error) {
      button.textContent = "Not saved";
      console.error("Muninn: unable to save highlight", error);
    } finally {
      window.setTimeout(() => {
        button.disabled = false;
        button.textContent = "Save highlight";
      }, 1100);
    }
  });

  function showButtonForSelection() {
    if (!enabled) {
      hideButton();
      return;
    }
    const selection = window.getSelection();
    const text = selection?.toString().trim();
    if (!selection || selection.rangeCount === 0 || !text) {
      hideButton();
      return;
    }
    const range = selection.getRangeAt(0);
    const rect = getUsefulRect(range);
    if (!rect) {
      hideButton();
      return;
    }
    activeSelection = selection;
    window.clearTimeout(hideTimer);

    const top = Math.max(8, rect.top + window.scrollY - button.offsetHeight - 10);
    const left = Math.min(
      window.scrollX + document.documentElement.clientWidth - button.offsetWidth - 8,
      Math.max(8, rect.left + window.scrollX),
    );

    button.style.transform = `translate(${Math.round(left)}px, ${Math.round(top)}px)`;
    button.dataset.visible = "true";
  }

  function hideButton() {
    activeSelection = null;
    button.dataset.visible = "false";
  }

  function scheduleHide() {
    window.clearTimeout(hideTimer);
    hideTimer = window.setTimeout(hideButton, 150);
  }

  function createButton() {
    const element = document.createElement("button");
    element.id = BUTTON_ID;
    element.type = "button";
    element.textContent = "Save highlight";
    element.dataset.visible = "false";
    element.setAttribute("aria-label", "Save selected text as a highlight in Muninn");

    const style = document.createElement("style");
    style.textContent = `
      #${BUTTON_ID} {
        all: initial;
        background: #33041b;
        border: 2px solid #ff6f4d;
        border-radius: 99px;
        box-shadow: 0 12px 30px rgba(0, 0, 0, 0.25);
        box-sizing: border-box;
        color: #ff6f4d;
        cursor: pointer;
        display: block;
        font: 700 13px/1.2 -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif;
        left: 0;
        opacity: 0;
        padding: 8px 14px;
        pointer-events: none;
        position: absolute;
        top: 0;
        transition: opacity 120ms ease, transform 120ms ease;
        user-select: none;
        white-space: nowrap;
        z-index: 2147483647;
      }
      #${BUTTON_ID}[data-visible="true"] {
        opacity: 1;
        pointer-events: auto;
      }
      #${BUTTON_ID}:hover {
        background: #ff6f4d;
        color: #33041b;
      }
      #${BUTTON_ID}:disabled {
        cursor: wait;
        opacity: 0.85;
      }
    `;
    document.documentElement.append(style);
    return element;
  }

  function getUsefulRect(range) {
    const rects = Array.from(range.getClientRects()).filter((rect) => rect.width > 0 && rect.height > 0);
    return rects[0] ?? null;
  }

  function getSelectionContext(selection) {
    const range = selection.getRangeAt(0);
    const containerText = range.commonAncestorContainer.textContent ?? "";
    const selectedText = selection.toString();
    const index = containerText.indexOf(selectedText);
    if (index < 0) return { prefix: "", suffix: "" };
    return {
      prefix: containerText.slice(Math.max(0, index - CONTEXT_CHARS), index),
      suffix: containerText.slice(index + selectedText.length, index + selectedText.length + CONTEXT_CHARS),
    };
  }
})();
