import { KeyCode, KeyMod, Range, languages } from "monaco-editor/esm/vs/editor/edcore.main.js";
import { conf, language } from "monaco-editor/esm/vs/basic-languages/markdown/markdown.js";

languages.register({ id: "markdown", extensions: [".md", ".markdown"] });
languages.setMonarchTokensProvider("markdown", language);
languages.setLanguageConfiguration("markdown", {
  ...conf,
  surroundingPairs: [
    ...conf.surroundingPairs,
    ...["_", "*", "{", "'", '"', "<", "~", "$"].map((open) => [open, { "{": "}", "<": ">" }[open] ?? open]),
  ],
});

const selected = "${TM_SELECTED_TEXT}";
const snippets = {
  bold: "**${1:${TM_SELECTED_TEXT}}**$0",
  italic: "*${1:${TM_SELECTED_TEXT}}*$0",
  strikethrough: "~~${1:${TM_SELECTED_TEXT}}~~$0",
  code: "`${1:${TM_SELECTED_TEXT}}`$0",
  "fenced codeblock": ["```${1:language}", selected + "$0", "```"].join("\n"),
  quote: "${1:${TM_SELECTED_TEXT/^/> /gm}}$0",
  "unordered list": "- ${1:${TM_SELECTED_TEXT}}$0",
  "ordered list": "1. ${1:${TM_SELECTED_TEXT}}$0",
  "task list": "- [ ] ${1:${TM_SELECTED_TEXT}}$0",
  "horizontal rule": "---\n$0",
  link: "[${1:${TM_SELECTED_TEXT}}](${2:url})$0",
  image: "![${1:${TM_SELECTED_TEXT}}](${2:url})$0",
  table: "| ${1:Header} | ${2:Header} |\n| --- | --- |\n| ${3:Cell} | ${4:Cell} |$0",
  ...Object.fromEntries(Array.from({ length: 6 }, (_, i) => [
    `heading${i + 1}`, "#".repeat(i + 1) + " ${1:${TM_SELECTED_TEXT}}$0",
  ])),
};

languages.registerCompletionItemProvider("markdown", {
  provideCompletionItems(model, position) {
    const word = model.getWordUntilPosition(position);
    const range = new Range(position.lineNumber, word.startColumn, position.lineNumber, word.endColumn);
    return {
      suggestions: Object.entries(snippets).map(([label, insertText]) => ({
        label,
        range,
        insertText,
        kind: languages.CompletionItemKind.Snippet,
        insertTextRules: languages.CompletionItemInsertTextRule.InsertAsSnippet,
      })),
    };
  },
});

function markdownLines(model) {
  const headings = [];
  const inCode = new Set();
  let fence;
  for (let lineNumber = 1; lineNumber <= model.getLineCount(); lineNumber++) {
    const text = model.getLineContent(lineNumber);
    const marker = /^ {0,3}(`{3,}|~{3,})(.*)$/.exec(text);
    if (fence) {
      inCode.add(lineNumber);
      if (marker?.[1][0] === fence[0] && marker[1].length >= fence.length && !marker[2].trim()) {
        fence = undefined;
      }
      continue;
    }
    if (marker) {
      inCode.add(lineNumber);
      fence = marker[1];
      continue;
    }
    const heading = /^ {0,3}(#{1,6})[\t ]+(.+?)[\t ]*$/.exec(text);
    if (heading) {
      headings.push({ lineNumber, level: heading[1].length, name: heading[2].replace(/[\t ]+#+$/, "") });
    } else if (/^ {0,3}(?:=+|-+)[\t ]*$/.test(text) && lineNumber > 1 &&
        !inCode.has(lineNumber - 1) && headings.at(-1)?.lineNumber !== lineNumber - 1) {
      const previous = model.getLineContent(lineNumber - 1);
      if (/^ {0,3}[^\s#>+-]/.test(previous)) {
        headings.push({ lineNumber: lineNumber - 1, level: text.trim().startsWith("=") ? 1 : 2, name: previous.trim() });
      }
    }
  }
  return { headings, inCode };
}

function headingSections(model) {
  const { headings } = markdownLines(model);
  const stack = [];
  for (const heading of headings) {
    while (stack.length && stack.at(-1).level >= heading.level) {
      stack.pop().end = heading.lineNumber - 1;
    }
    stack.push(heading);
  }
  for (const heading of stack) heading.end = model.getLineCount();
  return headings;
}

languages.registerFoldingRangeProvider("markdown", {
  provideFoldingRanges(model) {
    return headingSections(model).filter(({ lineNumber, end }) => end > lineNumber)
      .map(({ lineNumber, end }) => ({ start: lineNumber, end }));
  },
});

languages.registerDocumentSymbolProvider("markdown", {
  provideDocumentSymbols(model) {
    const roots = [];
    const stack = [];
    for (const { lineNumber, level, name, end } of headingSections(model)) {
      const selectionRange = new Range(lineNumber, 1, lineNumber, model.getLineMaxColumn(lineNumber));
      const symbol = {
        name, detail: "", kind: languages.SymbolKind.String, tags: [], selectionRange,
        range: new Range(lineNumber, 1, end, model.getLineMaxColumn(end)), children: [],
      };
      while (stack.length && stack.at(-1).level >= level) stack.pop();
      (stack.at(-1)?.symbol.children ?? roots).push(symbol);
      stack.push({ level, symbol });
    }
    return roots;
  },
});

export function setupMarkdown(editor) {
  const insertSnippet = (template) => editor.getContribution("snippetController2").insert(template);
  const actions = [
    ["bold", "Insert Bold Markup", KeyMod.CtrlCmd | KeyCode.KeyB],
    ["italic", "Insert Italic Markup", KeyMod.CtrlCmd | KeyCode.KeyI],
    ...["link", "image", "code", "fenced codeblock", "quote", "strikethrough", "table"]
      .map((name) => [name, `Insert ${name}`]),
  ];
  for (const [name, label, keybinding] of actions) {
    editor.addAction({
      id: `nan.markdown.${name.replaceAll(" ", "-")}`,
      label: `Markdown: ${label}`,
      keybindings: keybinding ? [keybinding] : [],
      precondition: "editorTextFocus",
      run: () => insertSnippet(snippets[name]),
    });
  }

  window.addEventListener("paste", (event) => {
    if (!editor.getDomNode().contains(event.target) || !editor.hasTextFocus()) return;
    const selections = editor.getSelections();
    if (selections.some((selection) => selection.isEmpty() || selection.startLineNumber !== selection.endLineNumber)) return;
    const value = event.clipboardData?.getData("text/plain").trim();
    if (!/^https?:\/\/[^\s<>]+$/i.test(value ?? "") || event.clipboardData.files.length) return;

    const model = editor.getModel();
    const { inCode } = markdownLines(model);
    if (selections.some((selection) => inCode.has(selection.startLineNumber))) return;
    const url = value.replaceAll("(", "%28").replaceAll(")", "%29");
    event.preventDefault();
    event.stopPropagation();
    editor.pushUndoStop();
    editor.executeEdits("markdown-link", selections.map((range) => {
      const label = model.getValueInRange(range).replace(/[\\\[\]]/g, "\\$&");
      return { range, text: `[${label}](${url})` };
    }));
    editor.pushUndoStop();
  }, true);

  editor.onKeyDown((event) => {
    if (event.keyCode !== KeyCode.Enter || event.ctrlKey || event.metaKey || event.shiftKey || event.altKey ||
        event.browserEvent.isComposing) return;
    const model = editor.getModel();
    const selections = editor.getSelections();
    const edits = selections.map((selection) => continuation(model, selection));
    if (edits.some((edit) => !edit)) return;
    const { inCode } = markdownLines(model);
    if (selections.some((selection) => inCode.has(selection.startLineNumber))) return;

    event.preventDefault();
    event.stopPropagation();
    editor.pushUndoStop();
    editor.executeEdits("markdown-continuation", edits);
    editor.pushUndoStop();
  });
}

function continuation(model, selection) {
  if (!selection.isEmpty()) return;
  const { lineNumber, column } = selection.getPosition();
  const before = model.getLineContent(lineNumber).slice(0, column - 1);
  const [, indent, quote, list, checkbox, content] =
    /^([\t ]*)((?:>[\t ]*)*)(?:((?:[-+*]|\d{1,9}[.)])[\t ]+)(?:\[([ xX])\](?:[\t ]+|$))?)?(.*)$/.exec(before);
  if (!list && !quote) return;

  if (!content.trim() && column === model.getLineMaxColumn(lineNumber)) {
    const remaining = list ? quote : quote.replace(/>[\t ]*$/, "");
    return { range: new Range(lineNumber, indent.length + remaining.length + 1, lineNumber, column), text: "" };
  }

  const marker = list && /^\d/.test(list) ? list.replace(/^\d+/, (number) => Number(number) + 1) : list;
  const next = indent + quote + (marker ?? "") + (checkbox === undefined ? "" : "[ ] ");
  return { range: selection, text: "\n" + next };
}
