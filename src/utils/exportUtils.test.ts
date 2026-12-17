import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { exportToCSV, exportToPDF, parseCSV } from "./exportUtils";

/** Runs exportToCSV and returns the CSV text that was handed to the download Blob. */
async function captureCsv(
  headers: string[],
  rows: (string | number | boolean | null | undefined)[][],
): Promise<{ text: string; filename: string }> {
  let blob: Blob | undefined;
  let filename = "";
  vi.spyOn(URL, "createObjectURL").mockImplementation((b) => {
    blob = b as Blob;
    return "blob:mock";
  });
  vi.spyOn(URL, "revokeObjectURL").mockImplementation(() => undefined);
  vi.spyOn(window.HTMLAnchorElement.prototype, "click").mockImplementation(function (this: window.HTMLAnchorElement) {
    filename = this.getAttribute("download") ?? "";
  });
  exportToCSV("report", headers, rows);
  expect(blob).toBeDefined();
  // jsdom's Blob has no stream()/arrayBuffer(), so read it with FileReader.
  const buffer = await new Promise<ArrayBuffer>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result as ArrayBuffer);
    reader.onerror = () => reject(reader.error);
    reader.readAsArrayBuffer(blob as Blob);
  });
  return { text: new globalThis.TextDecoder("utf-8", { ignoreBOM: true }).decode(buffer), filename };
}

describe("exportToCSV", () => {
  afterEach(() => vi.restoreAllMocks());

  it("adds a .csv extension only when missing", async () => {
    expect((await captureCsv(["a"], [["1"]])).filename).toBe("report.csv");
    const spy = vi.spyOn(URL, "createObjectURL").mockReturnValue("blob:x");
    vi.spyOn(URL, "revokeObjectURL").mockImplementation(() => undefined);
    let name = "";
    vi.spyOn(window.HTMLAnchorElement.prototype, "click").mockImplementation(function (this: window.HTMLAnchorElement) {
      name = this.getAttribute("download") ?? "";
    });
    exportToCSV("already.csv", ["a"], [["1"]]);
    expect(name).toBe("already.csv");
    expect(spy).toHaveBeenCalled();
  });

  it("removes the temporary link from the DOM and revokes the object URL", async () => {
    await captureCsv(["a"], [["1"]]);
    expect(document.querySelector("a[download]")).toBeNull();
    expect(URL.revokeObjectURL).toHaveBeenCalledWith("blob:mock");
  });

  it("keeps Arabic text and a BOM so Excel opens it as UTF-8", async () => {
    const { text } = await captureCsv(["الاسم"], [["حسن محمد"]]);
    expect(text.charCodeAt(0)).toBe(0xfeff);
    expect(text).toContain('"الاسم"');
    expect(text).toContain('"حسن محمد"');
  });

  it("escapes double quotes and keeps commas / newlines inside one cell", async () => {
    const { text } = await captureCsv(["n"], [['He said "hi", ok\nnext']]);
    expect(text).toContain('"He said ""hi"", ok\nnext"');
  });

  it("renders null / undefined as empty and keeps 0 and false", async () => {
    const { text } = await captureCsv(["a", "b", "c", "d"], [[null, undefined, 0, false]]);
    expect(text).toContain('"","","0","false"');
  });

  it("uses CRLF between rows", async () => {
    const { text } = await captureCsv(["a"], [["1"], ["2"]]);
    expect(text.split("\r\n")).toHaveLength(3);
  });

  it.each(["=1+1", "+SUM(A1)", "-2+3", "@SUM(A1)", "\t=1+1", "\r=1+1"])(
    "neutralises spreadsheet formula injection for %j",
    async (payload) => {
      const { text } = await captureCsv(["name"], [[payload]]);
      const dataLine = text.replace(/^\uFEFF/, "").split("\r\n")[1];
      // The first character of the cell content must not be an executable formula trigger.
      const cell = dataLine.replace(/^"/, "");
      expect(cell[0]).not.toMatch(/[=+\-@\t\r]/);
    },
  );

  it("keeps negative numbers readable (data must survive the formula guard)", async () => {
    const { text } = await captureCsv(["n"], [[-5]]);
    expect(text).toMatch(/-5/);
  });
});

describe("parseCSV", () => {
  it("parses simple rows and strips a BOM", () => {
    expect(parseCSV("﻿a,b\n1,2")).toEqual([
      ["a", "b"],
      ["1", "2"],
    ]);
  });

  it("handles CRLF, blank lines and trailing whitespace", () => {
    expect(parseCSV("a,b\r\n\r\n  \r\n1 , 2 \r\n")).toEqual([
      ["a", "b"],
      ["1", "2"],
    ]);
  });

  it("handles quoted commas and escaped quotes", () => {
    expect(parseCSV('"a,b","he said ""x"""')).toEqual([["a,b", 'he said "x"']]);
  });

  it("keeps empty cells", () => {
    expect(parseCSV("a,,c,")).toEqual([["a", "", "c", ""]]);
  });

  it("returns [] for empty input", () => {
    expect(parseCSV("")).toEqual([]);
    expect(parseCSV("\n\n")).toEqual([]);
  });

  it("round-trips what exportToCSV writes", async () => {
    const rows = [
      ['x "y"', "a,b"],
      ["", "0"],
    ];
    const { text } = await captureCsv(["h1", "h2"], rows);
    expect(parseCSV(text)).toEqual([["h1", "h2"], ...rows]);
  });
});

describe("exportToPDF", () => {
  let written = "";
  let printWindow: { document: { open: () => void; write: (s: string) => void; close: () => void } };

  beforeEach(() => {
    written = "";
    printWindow = {
      document: {
        open: vi.fn(),
        write: (s: string) => {
          written += s;
        },
        close: vi.fn(),
      },
    };
    vi.spyOn(window, "open").mockReturnValue(printWindow as unknown as Window);
  });
  afterEach(() => vi.restoreAllMocks());

  it("does nothing when the popup is blocked", () => {
    vi.spyOn(window, "open").mockReturnValue(null);
    expect(() => exportToPDF("t", ["h"], [["c"]])).not.toThrow();
    expect(written).toBe("");
  });

  it("writes headers, rows and the title", () => {
    exportToPDF("Orders report", ["Name", "Total"], [["Sara", 100]]);
    expect(written).toContain("Orders report");
    expect(written).toContain("Sara");
    expect(written).toContain("100");
    expect(printWindow.document.close).toHaveBeenCalled();
  });

  it('renders null and undefined cells as empty, not the word "null"', () => {
    exportToPDF("t", ["a", "b"], [[null, undefined]]);
    expect(written).not.toContain("null");
    expect(written).not.toContain("undefined");
  });

  it("escapes HTML in cell values (stored XSS through customer data)", () => {
    exportToPDF("t", ["Name"], [["<img src=x onerror=alert(1)>"]]);
    expect(written).not.toContain("<img src=x onerror=alert(1)>");
    expect(written).toContain("&lt;img");
  });

  it("escapes HTML in headers", () => {
    exportToPDF("t", ["<script>alert(1)</script>"], [["x"]]);
    expect(written).not.toContain("<script>alert(1)</script>");
  });

  it("escapes HTML in the title", () => {
    exportToPDF("</h1><script>alert(1)</script>", ["h"], [["x"]]);
    expect(written).not.toContain("</h1><script>alert(1)</script>");
  });

  it("no script at all in the report, injected or not (Phase 4D: printing is started by the opener)", () => {
    exportToPDF("t", ["h"], [["</td><script>steal()</script>"]]);
    expect(written).not.toContain("steal()</script>");
    expect(written.match(/<script/g)).toBeNull();
  });

  it("Phase 4D: works under the CSP - styles from /print.css, no inline style", () => {
    exportToPDF("t", ["h"], [["c"]]);
    expect(written).toContain(`<link rel="stylesheet" href="${window.location.origin}/print.css">`);
    expect(written).not.toMatch(/<style|style="/);
  });
});
