export const QR_PER_PAGE_OPTIONS = [1, 2, 4, 8, 16, 32] as const;
export type QrPerPage = (typeof QR_PER_PAGE_OPTIONS)[number];

export const QR_COUNT_MAX = 10000;

const GRIDS: Record<QrPerPage, { cols: number; rows: number }> = {
  1: { cols: 1, rows: 1 },
  2: { cols: 2, rows: 1 },
  4: { cols: 2, rows: 2 },
  8: { cols: 4, rows: 2 },
  16: { cols: 4, rows: 4 },
  32: { cols: 8, rows: 4 },
};

export function isQrPerPage(value: unknown): value is QrPerPage {
  return typeof value === "number" && (QR_PER_PAGE_OPTIONS as readonly number[]).includes(value);
}

export function qrGrid(perPage: QrPerPage) {
  return GRIDS[perPage];
}
