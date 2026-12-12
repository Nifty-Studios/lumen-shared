import { describe, expect, it } from "vitest";
import { titleFromFileName } from "./text";

describe("titleFromFileName", () => {
  it("tidies names from downloads", () => {
    expect(titleFromFileName("_OceanofPDF.com_MASTER_CHESS_-_Bob.pdf")).toBe("MASTER CHESS - Bob");
    expect(titleFromFileName("Nigerian_Product_Ideas.pdf")).toBe("Nigerian Product Ideas");
    expect(titleFromFileName("River Story.docx")).toBe("River Story");
    expect(titleFromFileName("v1.2 notes.epub")).toBe("v1.2 notes");
    expect(titleFromFileName("example.com.pdf")).toBe("example.com");
  });
});
