// NaN supplies the controls while Monaco's pinned find controller handles matching and edits.
export function setupFind(editor) {
  const panel = document.getElementById("find");
  const query = panel.querySelector("#find-query");
  const replacement = panel.querySelector("#find-replacement");
  const replaceRow = panel.querySelector("#replace-row");
  const count = panel.querySelector("output");
  const replaceToggle = panel.querySelector("[data-action=show-replace]");
  const controller = editor.getContribution("editor.contrib.findController");
  const state = controller.getState();

  const options = { case: "matchCase", word: "wholeWord", regex: "isRegex" };
  const toggles = [...panel.querySelectorAll("[aria-pressed]")];

  function render() {
    count.textContent = !query.value ? "0/0" : state.matchesCount
      ? `${state.matchesPosition || "-"}/${state.matchesCount}`
      : "no matches";
    for (const button of toggles) {
      button.setAttribute("aria-pressed", String(state[options[button.dataset.action]]));
    }
    replaceToggle.setAttribute("aria-expanded", String(!replaceRow.hidden));
  }

  function move(backward) {
    if (backward) controller.moveToPrevMatch();
    else controller.moveToNextMatch();
  }

  function close() {
    if (panel.hidden) return;
    panel.hidden = true;
    replaceRow.hidden = true;
    controller.closeFindWidget();
  }

  function open(replace = false) {
    if (panel.hidden) {
      controller.start({
        seedSearchStringFromSelection: "single",
        seedSearchStringFromNonEmptySelection: true,
        loop: true,
        shouldFocus: 0,
      });
      query.value = state.searchString;
      panel.hidden = false;
    }
    if (replace) replaceRow.hidden = false;
    render();
    const field = replace && query.value ? replacement : query;
    field.focus();
    field.select();
  }

  state.onFindReplaceStateChange(render);
  query.addEventListener("input", () => {
    state.change({ searchString: query.value }, true);
    render();
  });
  replacement.addEventListener("input", () => state.change({ replaceString: replacement.value }, false));

  panel.addEventListener("click", (event) => {
    const action = event.target.closest("button")?.dataset.action;
    if (Object.hasOwn(options, action)) {
      const key = options[action];
      state.change({ [key]: !state[key] }, true);
    } else if (action === "previous" || action === "next") {
      move(action === "previous");
    } else if (action === "close") {
      close();
    } else if (action === "show-replace") {
      replaceRow.hidden = !replaceRow.hidden;
      (replaceRow.hidden ? query : replacement).focus();
    } else if (action === "replace") {
      controller.replace();
    } else if (action === "replace-all") {
      controller.replaceAll();
    }
    render();
  });

  window.addEventListener("keydown", (event) => {
    if (event.isComposing) return;
    const modified = event.ctrlKey || event.metaKey;
    const key = event.key.toLowerCase();
    const find = modified && key === "f" && !event.shiftKey && !event.altKey;
    const replace = modified && !event.altKey && (event.metaKey
      ? event.shiftKey && key === "h"
      : !event.shiftKey && key === "h");
    const insidePanel = panel.contains(event.target);
    const escape = !panel.hidden && key === "escape";
    const navigate = !panel.hidden && (key === "f3" ||
      (insidePanel && key === "enter" && event.target instanceof HTMLInputElement));
    if (!(find || replace || escape || navigate)) return;

    event.preventDefault();
    event.stopPropagation();
    if (find || replace) open(replace);
    if (escape) close();
    if (navigate) {
      if (key === "enter" && event.target === replacement) {
        if (modified) controller.replaceAll();
        else controller.replace();
      } else {
        move(event.shiftKey);
      }
    }
  }, true);
  return { close };
}
