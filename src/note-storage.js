export function getSavedSlot() {
  const slot = Number(localStorage.getItem("current-slot"));
  return Number.isInteger(slot) && slot >= 1 && slot <= 10 ? slot : 1;
}

export function getStorageKey(slot) {
  return slot === 1 ? "simple-note-content" : `simple-note-content-${slot}`;
}

export function slotShortcut(event) {
  if (!(event.ctrlKey || event.metaKey) || event.shiftKey || event.altKey || event.isComposing) return;
  const digit = /^[0-9]$/.test(event.key) ? event.key : /^(?:Digit|Numpad)(\d)$/.exec(event.code)?.[1];
  if (digit !== undefined) return Number(digit) || 10;
}
