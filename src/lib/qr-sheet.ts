import { create } from "qrcode";
import { PDFDocument, PageSizes, rgb } from "pdf-lib";
import { qrGrid, type QrPerPage } from "@/lib/qr-grid";

const PAGE_HEIGHT = PageSizes.A4[0];
const PAGE_WIDTH = PageSizes.A4[1];
const MARGIN = 28;
const GAP = 12;
const QUIET_MODULES = 4;

function qrPath(url: string) {
  const qr = create(url, { errorCorrectionLevel: "M" });
  const size = qr.modules.size;
  let path = "";
  for (let row = 0; row < size; row++) {
    let col = 0;
    while (col < size) {
      if (!qr.modules.get(row, col)) {
        col += 1;
        continue;
      }
      const start = col;
      col += 1;
      while (col < size && qr.modules.get(row, col)) col += 1;
      path += `M${start} ${row}h${col - start}v1h-${col - start}z`;
    }
  }
  return { path, size };
}

export async function buildQrPdf(urls: string[], perPage: QrPerPage) {
  const { cols, rows } = qrGrid(perPage);
  const pdf = await PDFDocument.create();
  const cellW = (PAGE_WIDTH - MARGIN * 2 - GAP * (cols - 1)) / cols;
  const cellH = (PAGE_HEIGHT - MARGIN * 2 - GAP * (rows - 1)) / rows;
  const ink = rgb(0, 0, 0);

  for (let index = 0; index < urls.length; index += perPage) {
    const page = pdf.addPage([PAGE_WIDTH, PAGE_HEIGHT]);
    const slice = urls.slice(index, index + perPage);
    for (let i = 0; i < slice.length; i++) {
      const { path, size } = qrPath(slice[i]);
      const col = i % cols;
      const row = Math.floor(i / cols);
      const drawSize = Math.min(cellW, cellH);
      const cellX = MARGIN + col * (cellW + GAP);
      const cellTop = PAGE_HEIGHT - MARGIN - row * (cellH + GAP);
      const blockLeft = cellX + (cellW - drawSize) / 2;
      const blockTop = cellTop - (cellH - drawSize) / 2;
      const scale = drawSize / (size + QUIET_MODULES * 2);
      // drawSvgPath flips Y, so this y is the top of the module grid.
      page.drawSvgPath(path, {
        x: blockLeft + QUIET_MODULES * scale,
        y: blockTop - QUIET_MODULES * scale,
        scale,
        color: ink,
      });
    }
  }

  return pdf.save();
}
