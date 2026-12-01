// The BlockNote schema every Lumen editor uses (desktop and the mobile webview): only the
// block types Lumen can store, plus a callout block. Keep it in sync with convert.ts.

import {
  BlockNoteSchema,
  createBlockSpec,
  createHeadingBlockSpec,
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
  },
  styleSpecs: { ...defaultStyleSpecs, comment: commentStyle, footnote: footnoteStyle },
});

export type LumenEditorSchema = typeof lumenSchema;
