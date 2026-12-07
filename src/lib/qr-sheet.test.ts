import { PDFDocument } from "pdf-lib";
import { describe, expect, it } from "vitest";
import { buildQrPdf } from "./qr-sheet";

function urls(count: number) {
  return Array.from({ length: count }, (_, index) => `https://vote.example/personal?id=ID${index}`);
}

async function pagesOf(count: number, perPage: 1 | 2 | 4 | 8 | 16 | 32) {
  const pdf = await PDFDocument.load(await buildQrPdf(urls(count), perPage));
  const { width, height } = pdf.getPage(0).getSize();
  return { pages: pdf.getPageCount(), width, height };
}

describe("buildQrPdf", () => {
  it("uses one landscape page for each full grid", async () => {
    const sheet = await pagesOf(8, 8);
    expect(sheet.pages).toBe(1);
    expect(sheet.width).toBeGreaterThan(sheet.height);
  });

  it("splits 200 codes at 8 per page into 25 pages", async () => {
    const sheet = await pagesOf(200, 8);
    expect(sheet.pages).toBe(25);
  });

  it("keeps a partial last page", async () => {
    const sheet = await pagesOf(9, 8);
    expect(sheet.pages).toBe(2);
  });
});
