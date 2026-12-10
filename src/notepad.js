import { editor, Selection } from "monaco-editor/esm/vs/editor/edcore.main.js";
import EditorWorker from "monaco-editor/esm/vs/editor/editor.worker.js?worker";

import { setupFind } from "./find.js";
import { setupMarkdown } from "./markdown.js";
import { getSavedSlot, getStorageKey, slotShortcut } from "./note-storage.js";
import { showSplash } from "./splash.js";

self.MonacoEnvironment = { getWorker: () => new EditorWorker() };

editor.defineTheme("nan", {
  base: "vs-dark",
  inherit: true,
  rules: [{ token: "", foreground: "ffffff", fontStyle: "" }],
  colors: {
    "editor.background": "#000000",
    "editor.foreground": "#ffffff",
    "editor.selectionBackground": "#444444",
    "editor.inactiveSelectionBackground": "#333333",
    "editor.findMatchBackground": "#666666",
    "editor.findMatchHighlightBackground": "#303030",
    "editorWidget.background": "#111111",
    "editorWidget.border": "#444444",
    "input.background": "#000000",
    "input.border": "#555555",
    "inputOption.activeBorder": "#aaaaaa",
    "inputOption.activeBackground": "#444444",
    "focusBorder": "#aaaaaa",
  },
});

const status = document.getElementById("status");
const slots = new Map();

function getSlot(slot) {
  if (!slots.has(slot)) {
    const model = editor.createModel(localStorage.getItem(getStorageKey(slot)) ?? "", "markdown");
    model.updateOptions({ tabSize: 2, insertSpaces: true });
    model.onDidChangeContent(() => {
      localStorage.setItem(getStorageKey(slot), model.getValue());
      showStatus(`Saved (Slot ${slot})`);
    });
    slots.set(slot, { model, viewState: null });
  }
  return slots.get(slot);
}

let statusTimeout;
function showStatus(text) {
  status.textContent = text;
  status.style.opacity = "1";
  clearTimeout(statusTimeout);
  statusTimeout = setTimeout(() => { status.style.opacity = "0"; }, 1000);
}

export function startNotepad(focus, [start, end, direction]) {
  let currentSlot = getSavedSlot();
  const container = document.getElementById("notepad");
  const notepad = editor.create(container, {
    model: getSlot(currentSlot).model,
    theme: "nan",
    ariaLabel: "Markdown notepad",
    placeholder: "Start typing...",
    automaticLayout: true,
    fontFamily: "monospace",
    fontSize: 12,
    padding: { top: 16, bottom: 16 },
    lineNumbers: "off",
    lineDecorationsWidth: 16,
    lineNumbersMinChars: 0,
    glyphMargin: false,
    showFoldingControls: "never",
    minimap: { enabled: false },
    overviewRulerLanes: 0,
    hideCursorInOverviewRuler: true,
    renderLineHighlight: "none",
    renderWhitespace: "none",
    guides: { indentation: false, bracketPairs: false },
    bracketPairColorization: { enabled: false },
    matchBrackets: "never",
    occurrencesHighlight: "off",
    selectionHighlight: false,
    links: false,
    wordWrap: "on",
    scrollBeyondLastLine: false,
    stickyScroll: { enabled: false },
    autoClosingBrackets: "languageDefined",
    autoSurround: "languageDefined",
    find: { addExtraSpaceOnTop: false },
    quickSuggestions: false,
  });

  const find = setupFind(notepad);
  setupMarkdown(notepad);

  const model = notepad.getModel();
  const anchor = model.getPositionAt(direction === "backward" ? end : start);
  const cursor = model.getPositionAt(direction === "backward" ? start : end);
  notepad.setSelection(Selection.fromPositions(anchor, cursor));
  container.style.visibility = "";
  if (focus) notepad.focus();

  function loadSlot(slot) {
    if (slot !== currentSlot) {
      showSplash();
      find.close();
      getSlot(currentSlot).viewState = notepad.saveViewState();
      const next = getSlot(slot);
      notepad.setModel(next.model);
      notepad.restoreViewState(next.viewState);
      currentSlot = slot;
      localStorage.setItem("current-slot", String(slot));
      showStatus(`Loaded Slot ${slot}`);
    }
    notepad.focus();
  }

  window.addEventListener("keydown", (event) => {
    const slot = slotShortcut(event);
    if (slot === undefined) return;
    event.preventDefault();
    event.stopPropagation();
    loadSlot(slot);
  }, true);

  if (import.meta.env.PROD && "serviceWorker" in navigator) {
    navigator.serviceWorker.register("/sw.js").catch(console.error);
  }
}
