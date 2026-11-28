import { editor, KeyCode, Range } from "monaco-editor/esm/vs/editor/edcore.main.js";
import "monaco-editor/esm/vs/basic-languages/markdown/markdown.contribution.js";
import EditorWorker from "monaco-editor/esm/vs/editor/editor.worker.js?worker";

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

const loader = document.getElementById("loading");
const loaderText = document.getElementById("loading-text");
const status = document.getElementById("status");
const slots = new Map();
const getStorageKey = (slot) => slot === 1 ? "simple-note-content" : `simple-note-content-${slot}`;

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

const savedSlot = Number(localStorage.getItem("current-slot"));
let currentSlot = Number.isInteger(savedSlot) && savedSlot >= 1 && savedSlot <= 10 ? savedSlot : 1;
loaderText.textContent = `Loading Slot ${currentSlot}...`;

const notepad = editor.create(document.getElementById("notepad"), {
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
});

setTimeout(() => loader.classList.add("hidden"), 800);

function loadSlot(slot) {
  if (slot !== currentSlot) {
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

// Monaco handles normal Enter, indentation, and multi-cursor editing.
notepad.onKeyDown((event) => {
  if (event.keyCode !== KeyCode.Enter || event.ctrlKey || event.metaKey || event.shiftKey || event.altKey ||
      event.browserEvent.isComposing || notepad.getSelections().length !== 1) return;

  const selection = notepad.getSelection();
  if (!selection.isEmpty()) return;

  const { lineNumber, column } = selection.getPosition();
  const line = notepad.getModel().getLineContent(lineNumber);
  if (column !== line.length + 1) return;

  const item = /^([\t ]*)([-+*]|\d+[.)])[\t ]+(?:\[([ xX])\](?:[\t ]+|$))?(.*)$/.exec(line);
  if (!item) return;

  event.preventDefault();
  event.stopPropagation();
  const [, indent, marker, checkbox, content] = item;
  const nextMarker = /^\d/.test(marker)
    ? `${Number.parseInt(marker, 10) + 1}${marker.at(-1)}`
    : marker;
  const text = content.trim() ? `\n${indent}${nextMarker} ${checkbox === undefined ? "" : "[ ] "}` : "";
  const range = new Range(lineNumber, text ? column : indent.length + 1, lineNumber, column);
  notepad.pushUndoStop();
  notepad.executeEdits("markdown-list", [{ range, text }]);
  notepad.pushUndoStop();
});

window.addEventListener("keydown", (event) => {
  if (!(event.ctrlKey || event.metaKey) || event.shiftKey || event.altKey || event.isComposing) return;

  if (event.key.toLowerCase() === "f") {
    event.preventDefault();
    event.stopPropagation();
    notepad.getAction("actions.find").run();
    return;
  }

  const digit = /^[0-9]$/.test(event.key) ? event.key : /^(?:Digit|Numpad)(\d)$/.exec(event.code)?.[1];
  if (digit === undefined) return;
  event.preventDefault();
  event.stopPropagation();
  loadSlot(Number(digit) || 10);
}, true);

if (import.meta.env.PROD && "serviceWorker" in navigator) {
  navigator.serviceWorker.register("/sw.js").catch(console.error);
}
