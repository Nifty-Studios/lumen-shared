// Reading Fountain (fountain.io), the plain-text screenplay format, back into script lines:
// scene headings, action, characters, parentheticals, dialogue and transitions, split into scenes.

import type { ScreenElement } from "./index";

export interface FountainScript {
  title: string;
  author: string;
  /** Lines before the first scene heading (a cold open), then one entry per scene. */
  scenes: { heading: string; lines: { element: ScreenElement; text: string }[] }[];
}

const SCENE = /^(INT|EXT|EST|INT\.?\/EXT|I\/E)[. ]/i;
const TRANSITION = /^[A-Z0-9 .'-]+TO:$/;

export function parseFountain(source: string): FountainScript {
  const text = source.replace(/\r\n?/g, "\n").replace(/\/\*[\s\S]*?\*\//g, "").replace(/\[\[[\s\S]*?\]\]/g, "");
  let lines = text.split("\n");
  const out: FountainScript = { title: "", author: "", scenes: [] };

  // Title page: "Key: value" lines before the first blank line.
  if (/^\s*[A-Za-z ]+:/.test(lines[0] ?? "")) {
    let i = 0;
    let key = "";
    for (; i < lines.length && lines[i]!.trim() !== ""; i++) {
      const m = lines[i]!.match(/^([A-Za-z ]+):\s*(.*)$/);
      if (m) key = m[1]!.toLowerCase();
      const value = (m ? m[2]! : lines[i]!).trim();
      if (!value) continue;
      if (key === "title" && !out.title) out.title = value.replace(/[_*]/g, "");
      if ((key === "author" || key === "authors") && !out.author) out.author = value;
    }
    lines = lines.slice(i);
  }

  let scene: FountainScript["scenes"][number] = { heading: "", lines: [] };
  const push = (element: ScreenElement, t: string) => scene.lines.push({ element, text: t });
  let inDialogue = false;
  for (let i = 0; i < lines.length; i++) {
    const raw = lines[i]!;
    const line = raw.trim();
    const prevBlank = i === 0 || lines[i - 1]!.trim() === "";
    const nextBlank = i === lines.length - 1 || lines[i + 1]!.trim() === "";
    if (!line) {
      inDialogue = false;
      continue;
    }
    if (line.startsWith("#") || line.startsWith("=") || line === "===") continue; // sections, synopses, page breaks
    // Forced elements.
    if (line.startsWith("!")) {
      push("action", line.slice(1));
      continue;
    }
    if (line.startsWith(".") && !line.startsWith("..")) {
      if (scene.heading || scene.lines.length) out.scenes.push(scene);
      scene = { heading: line.slice(1).trim(), lines: [] };
      continue;
    }
    if (line.startsWith(">") && !line.endsWith("<")) {
      push("transition", line.slice(1).trim());
      continue;
    }
    if (prevBlank && nextBlank && SCENE.test(line)) {
      if (scene.heading || scene.lines.length) out.scenes.push(scene);
      scene = { heading: line.replace(/\s*#.*#$/, ""), lines: [] };
      continue;
    }
    if (prevBlank && nextBlank && TRANSITION.test(line)) {
      push("transition", line);
      continue;
    }
    if (inDialogue) {
      if (/^\(.*\)$/.test(line)) push("parenthetical", line.slice(1, -1));
      else push("dialogue", line);
      continue;
    }
    // A character: a line in capitals (or forced with @) after a blank, followed by speech.
    const forcedChar = line.startsWith("@");
    const name = forcedChar ? line.slice(1) : line;
    if (prevBlank && !nextBlank && (forcedChar || (name === name.toUpperCase() && /[A-Z]/.test(name)))) {
      push("character", name.replace(/\s*\^$/, ""));
      inDialogue = true;
      continue;
    }
    // Action (centered text loses its markers).
    push("action", line.replace(/^>\s*|\s*<$/g, ""));
  }
  if (scene.heading || scene.lines.length) out.scenes.push(scene);
  return out;
}
