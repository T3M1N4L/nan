import { getSavedSlot, getStorageKey, slotShortcut } from "./note-storage.js";
import { showSplash } from "./splash.js";

const textarea = document.getElementById("quick-note");
let slot = getSavedSlot();
let composing = false;

function readNote() {
  textarea.value = localStorage.getItem(getStorageKey(slot)) ?? "";
}

function saveNote() {
  localStorage.setItem(getStorageKey(slot), textarea.value);
}

function switchSlot(event) {
  const next = slotShortcut(event);
  if (next === undefined) return;

  event.preventDefault();
  event.stopPropagation();
  if (next !== slot) showSplash();
  slot = next;
  localStorage.setItem("current-slot", String(slot));
  readNote();
  textarea.focus();
}

function setComposing(event) {
  composing = event.type === "compositionstart";
}

readNote();
textarea.addEventListener("input", saveNote);
textarea.addEventListener("compositionstart", setComposing);
textarea.addEventListener("compositionend", setComposing);
window.addEventListener("keydown", switchSlot, true);

async function upgrade() {
  try {
    const { startNotepad } = await import("./notepad.js");
    if (composing) {
      await new Promise((resolve) => textarea.addEventListener("compositionend", resolve, { once: true }));
    }

    const focus = document.activeElement === textarea;
    const selection = [textarea.selectionStart, textarea.selectionEnd, textarea.selectionDirection];
    startNotepad(focus, selection);
    textarea.remove();
    window.removeEventListener("keydown", switchSlot, true);
  } catch (error) {
    console.error("Could not start the Markdown editor", error);
  }
}

requestAnimationFrame(() => setTimeout(upgrade, 0));
