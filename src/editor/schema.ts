// The BlockNote schema every Lumen editor uses (desktop and the mobile webview): only the
// block types Lumen can store, plus a callout block. Keep it in sync with convert.ts.

import {
  BlockNoteSchema,
  createBlockSpec,
  createHeadingBlockSpec,
  createPageBreakBlockSpec,
  createStyleSpec,
  defaultBlockSpecs,
  defaultProps,
  defaultStyleSpecs,
} from "@blocknote/core";
import { iconSvg, type IconName } from "../icons";

/** Icons a callout cycles through when its icon is clicked. */
export const CALLOUT_ICONS: IconName[] = ["lightbulb", "info", "triangle-alert", "circle-check", "star", "flame", "heart", "bookmark", "pin", "sparkles"];

export const createCalloutBlockSpec = createBlockSpec(
  {
    type: "callout" as const,
    propSchema: {
      backgroundColor: defaultProps.backgroundColor,
      textColor: defaultProps.textColor,
      icon: { default: "lightbulb" as string },
    },
    content: "inline" as const,
  },
  {
    render(block, editor) {
      const dom = document.createElement("div");
      dom.className = "lumen-callout";
      const icon = document.createElement("button");
      icon.type = "button";
      icon.contentEditable = "false";
      icon.className = "lumen-callout-icon";
      icon.title = "Change icon";
      let current = String(block.props.icon);
      icon.innerHTML = iconSvg(current as IconName, { size: 18 });
      icon.addEventListener("mousedown", (e) => {
        e.preventDefault();
        if (!editor.isEditable) return;
        const next = CALLOUT_ICONS[(CALLOUT_ICONS.indexOf(current as IconName) + 1) % CALLOUT_ICONS.length]!;
        editor.updateBlock(block.id, { props: { icon: next } });
      });
      const content = document.createElement("div");
      content.className = "lumen-callout-content";
      dom.append(icon, content);
      return {
        dom,
        contentDOM: content,
        update(node) {
          const next = String(node.attrs.icon ?? "lightbulb");
          if (next !== current) {
            current = next;
            icon.innerHTML = iconSvg(next as IconName, { size: 18 });
          }
          return true;
        },
      };
    },
    parse(element) {
      return element.tagName === "ASIDE" ? {} : undefined;
    },
    toExternalHTML() {
      const dom = document.createElement("aside");
      return { dom, contentDOM: dom };
    },
  },
);

// ---- screenplays ------------------------------------------------------------------------

/** Script elements, in the order Tab cycles through them. */
export const SCRIPT_ELEMENTS = ["scene", "action", "character", "parenthetical", "dialogue", "transition"] as const;
export type ScriptElement = (typeof SCRIPT_ELEMENTS)[number];

export const SCRIPT_LABEL: Record<ScriptElement, string> = {
  scene: "Scene heading",
  action: "Action",
  character: "Character",
  parenthetical: "Parenthetical",
  dialogue: "Dialogue",
  transition: "Transition",
};

/** After Enter at the end of an element, the next line is usually this one (as in Final Draft). */
export const SCRIPT_NEXT: Record<ScriptElement, ScriptElement> = {
  scene: "action",
  action: "action",
  character: "dialogue",
  parenthetical: "dialogue",
  dialogue: "action",
  transition: "scene",
};

/** One line of a screenplay. Its element sets the layout (indent, capitals), drawn in CSS. */
export const createScriptBlockSpec = createBlockSpec(
  {
    type: "script" as const,
    propSchema: { element: { default: "action" as string } },
    content: "inline" as const,
  },
  {
    render(block) {
      const dom = document.createElement("div");
      dom.className = "lumen-script";
      dom.dataset.element = String(block.props.element);
      const content = document.createElement("div");
      content.className = "lumen-script-content";
      dom.append(content);
      return {
        dom,
        contentDOM: content,
        update(node) {
          dom.dataset.element = String(node.attrs.element ?? "action");
          return true;
        },
      };
    },
    parse(element) {
      const e = element.getAttribute("data-element");
      return e ? { element: e } : undefined;
    },
    toExternalHTML(block) {
      const dom = document.createElement("p");
      dom.setAttribute("data-element", String(block.props.element));
      return { dom, contentDOM: dom };
    },
  },
);

// ---- notes in the text ----------------------------------------------------------------------

/** A comment on some words: shown highlighted, never compiled. The value is the comment. */
export const commentStyle = createStyleSpec(
  { type: "comment", propSchema: "string" },
  {
    render(value) {
      const dom = document.createElement("span");
      dom.className = "lumen-comment";
      dom.dataset.note = value ?? "";
      dom.title = value ?? "";
      return { dom, contentDOM: dom };
    },
  },
);

/** A footnote attached to the words before it: a small number in the text, the note at the foot of the page when compiled. */
export const footnoteStyle = createStyleSpec(
  { type: "footnote", propSchema: "string" },
  {
    render(value) {
      const dom = document.createElement("span");
      dom.className = "lumen-footnote";
      dom.dataset.note = value ?? "";
      dom.title = value ?? "";
      return { dom, contentDOM: dom };
    },
  },
);

// ---- Word-style documents ------------------------------------------------------------------

/** Fonts offered in the editor (all ship with Windows and have close stand-ins elsewhere). */
export const FONT_CHOICES = ["Default", "Fraunces", "Georgia", "Times New Roman", "Arial", "Calibri", "Cambria", "Garamond", "Courier New", "Verdana"] as const;
/** Text sizes in points, as Word offers them. */
export const SIZE_CHOICES = [8, 9, 10, 11, 12, 14, 16, 18, 20, 24, 28, 36, 48, 72] as const;

/** A font family on some words (the value is the family name). */
export const fontStyle = createStyleSpec(
  { type: "font", propSchema: "string" },
  {
    render(value) {
      const dom = document.createElement("span");
      dom.style.fontFamily = `"${value}"`;
      dom.dataset.font = value ?? "";
      return { dom, contentDOM: dom };
    },
  },
);

/** A text size on some words, in points (12pt reads as 16px). */
export const sizeStyle = createStyleSpec(
  { type: "size", propSchema: "string" },
  {
    render(value) {
      const dom = document.createElement("span");
      dom.style.fontSize = `${(Number(value) || 12) * (4 / 3)}px`;
      dom.dataset.size = value ?? "";
      return { dom, contentDOM: dom };
    },
  },
);

/** Raised small text (footnote markers, x², 1st). */
export const superscriptStyle = createStyleSpec(
  { type: "superscript", propSchema: "boolean" },
  {
    render() {
      const dom = document.createElement("sup");
      return { dom, contentDOM: dom };
    },
  },
);

/** Lowered small text (H₂O). */
export const subscriptStyle = createStyleSpec(
  { type: "subscript", propSchema: "boolean" },
  {
    render() {
      const dom = document.createElement("sub");
      return { dom, contentDOM: dom };
    },
  },
);

/** A citation: the words shown stand for a source (value "key" or "key|page"), formatted at compile. */
export const citeStyle = createStyleSpec(
  { type: "cite", propSchema: "string" },
  {
    render(value) {
      const dom = document.createElement("span");
      dom.className = "lumen-cite";
      dom.dataset.cite = value ?? "";
      dom.title = `Cites ${(value ?? "").replace("|", ", p. ")}`;
      return { dom, contentDOM: dom };
    },
  },
);

/** A table of contents: the document's headings, kept up to date, each a link to its heading. */
export const createTocBlockSpec = createBlockSpec(
  { type: "toc" as const, propSchema: {}, content: "none" as const },
  {
    render(_block, editor) {
      const dom = document.createElement("nav");
      dom.className = "lumen-toc";
      dom.contentEditable = "false";
      const draw = () => {
        const items: { id: string; level: number; text: string }[] = [];
        // Loosely typed: this block's editor type only knows itself.
        const walk = (blocks: { id: string; type: string; props: unknown; content?: unknown; children: unknown[] }[]) => {
          for (const b of blocks) {
            if (b.type === "heading" && Array.isArray(b.content))
              items.push({ id: b.id, level: Number((b.props as { level?: number }).level ?? 1), text: (b.content as { text?: string }[]).map((c) => c.text ?? "").join("") });
            walk(b.children as never);
          }
        };
        walk(editor.document as never);
        dom.replaceChildren();
        const title = document.createElement("div");
        title.className = "lumen-toc-title";
        title.textContent = "Contents";
        dom.append(title);
        if (!items.length) {
          const empty = document.createElement("div");
          empty.className = "lumen-toc-empty";
          empty.textContent = "Headings you add show up here.";
          dom.append(empty);
        }
        for (const it of items) {
          const a = document.createElement("a");
          a.className = `lumen-toc-item level-${it.level}`;
          a.textContent = it.text || "Untitled heading";
          a.href = "#";
          a.addEventListener("mousedown", (e) => {
            e.preventDefault();
            editor.setTextCursorPosition(it.id, "start");
            editor.domElement?.querySelector(`[data-id="${it.id}"]`)?.scrollIntoView({ behavior: "smooth", block: "center" });
          });
          dom.append(a);
        }
      };
      draw();
      const off = editor.onChange(draw);
      return { dom, destroy: () => off?.() };
    },
  },
);

export const lumenSchema = BlockNoteSchema.create({
  blockSpecs: {
    paragraph: defaultBlockSpecs.paragraph,
    // Loosely typed: its optional isToggleable prop trips exactOptionalPropertyTypes.
    heading: createHeadingBlockSpec({ levels: [1, 2, 3], allowToggleHeadings: false }) as any,
    quote: defaultBlockSpecs.quote,
    bulletListItem: defaultBlockSpecs.bulletListItem,
    numberedListItem: defaultBlockSpecs.numberedListItem,
    checkListItem: defaultBlockSpecs.checkListItem,
    toggleListItem: defaultBlockSpecs.toggleListItem,
    codeBlock: defaultBlockSpecs.codeBlock,
    divider: defaultBlockSpecs.divider,
    image: defaultBlockSpecs.image,
    callout: createCalloutBlockSpec(),
    script: createScriptBlockSpec(),
    table: defaultBlockSpecs.table,
    pageBreak: createPageBreakBlockSpec(),
    toc: createTocBlockSpec(),
  },
  styleSpecs: { ...defaultStyleSpecs, comment: commentStyle, footnote: footnoteStyle, font: fontStyle, size: sizeStyle, cite: citeStyle, superscript: superscriptStyle, subscript: subscriptStyle },
});

export type LumenEditorSchema = typeof lumenSchema;
