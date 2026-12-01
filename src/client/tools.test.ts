import { describe, expect, it } from "vitest";
import { createLumen } from "./index";
import { nodeDriver } from "./test-driver";
import { NOTE_TOOLS, runNoteTool } from "./tools";

async function device() {
  const lumen = createLumen(nodeDriver());
  await lumen.start();
  await lumen.continueSignedOut();
  return lumen;
}

describe("assistant tools", () => {
  it("every tool has a unique name and an object schema", () => {
    const names = NOTE_TOOLS.map((t) => t.name);
    expect(new Set(names).size).toBe(names.length);
    for (const t of NOTE_TOOLS) expect(t.inputSchema.type).toBe("object");
  });

  it("adds, lists and ticks tasks", async () => {
    const lumen = await device();
    const added = await runNoteTool(lumen, "add_task", { text: "Call mum tomorrow 5pm #family", notes: "Ask about Sunday" });
    const id = added.match(/id: ([\w-]+)/)![1]!;
    expect(added).toMatch(/Added "Call mum" for \d{4}-\d{2}-\d{2} 17:00/);
    expect(await runNoteTool(lumen, "list_tasks", {})).toMatch(/Tomorrow\n- \[ \] Call mum \(id: .*; Inbox; .* 17:00; #family\)/);
    expect(await runNoteTool(lumen, "complete_task", { task_id: id })).toBe("Done.");
    expect(await runNoteTool(lumen, "list_tasks", {})).toBe("No tasks.");
  });

  it("reads a project's outline and changes a document's details by name", async () => {
    const lumen = await device();
    const space = (await lumen.getSpace())!;
    const pid = await lumen.writing.createProject(space.id, { title: "The Long Night", kind: "novel" });
    expect(await runNoteTool(lumen, "list_projects", {})).toMatch(/The Long Night \(id: .*; novel; \d+ words\)/);
    const outline = await runNoteTool(lumen, "read_outline", { project_id: pid });
    expect(outline).toMatch(/- \[folder\] Chapter 1/);
    const scene = outline.match(/- Opening scene \(id: ([\w-]+)/)![1]!;
    await runNoteTool(lumen, "take_snapshot", { document_id: scene });
    expect(await runNoteTool(lumen, "set_document_details", { document_id: scene, status: "first draft", label: "Main POV", synopsis: "Mara sees the lamps go out." })).toBe("Updated.");
    await expect(runNoteTool(lumen, "set_document_details", { document_id: scene, status: "Polished" })).rejects.toThrow(/No status called "Polished"/);
    const after = await runNoteTool(lumen, "read_outline", { project_id: pid });
    expect(after).toMatch(/Opening scene \(id: [\w-]+; 0 words; label: Main POV; status: First draft\)\n\s+synopsis: Mara sees the lamps go out\./);
    expect((await lumen.writing.snapshots(scene)).length).toBe(1);
  });
});
