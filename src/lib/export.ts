/**
 * Client-side export helpers. These produce real files from the data on screen.
 * PDF export opens a print-ready document; the browser's "Save as PDF" creates the file.
 * In Phase 2, large or official exports (report cards, receipts) should be generated server-side.
 */
export interface ExportColumn<T> {
  header: string;
  value: (row: T) => string | number | null | undefined;
}

function escapeCsv(v: unknown) {
  const s = v == null ? "" : String(v);
  return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

function download(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

/** CSV with a UTF-8 BOM so Excel opens ₹ and Indian names correctly. */
export function exportToCsv<T>(filename: string, rows: T[], columns: ExportColumn<T>[]) {
  const lines = [
    columns.map((c) => escapeCsv(c.header)).join(","),
    ...rows.map((r) => columns.map((c) => escapeCsv(c.value(r))).join(",")),
  ];
  download(new Blob(["﻿" + lines.join("\r\n")], { type: "text/csv;charset=utf-8" }), ensureExt(filename, "csv"));
}

/** Excel-compatible spreadsheet (SpreadsheetML 2003 XML) — opens natively in Excel without a library. */
export function exportToExcel<T>(filename: string, rows: T[], columns: ExportColumn<T>[], sheetName = "Sheet1") {
  const esc = (v: unknown) =>
    String(v ?? "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
  const cell = (v: unknown) =>
    typeof v === "number"
      ? `<Cell><Data ss:Type="Number">${v}</Data></Cell>`
      : `<Cell><Data ss:Type="String">${esc(v)}</Data></Cell>`;
  const xml = `<?xml version="1.0"?>
<Workbook xmlns="urn:schemas-microsoft-com:office:spreadsheet" xmlns:ss="urn:schemas-microsoft-com:office:spreadsheet">
<Styles><Style ss:ID="h"><Font ss:Bold="1"/></Style></Styles>
<Worksheet ss:Name="${esc(sheetName).slice(0, 31)}"><Table>
<Row>${columns.map((c) => `<Cell ss:StyleID="h"><Data ss:Type="String">${esc(c.header)}</Data></Cell>`).join("")}</Row>
${rows.map((r) => `<Row>${columns.map((c) => cell(c.value(r))).join("")}</Row>`).join("\n")}
</Table></Worksheet></Workbook>`;
  download(new Blob([xml], { type: "application/vnd.ms-excel" }), ensureExt(filename, "xls"));
}

/** Opens a branded, print-ready HTML document; users choose "Save as PDF" in the print dialog. */
export function exportToPdf<T>(title: string, rows: T[], columns: ExportColumn<T>[], subtitle?: string) {
  const esc = (v: unknown) => String(v ?? "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
  const html = `<!doctype html><html><head><meta charset="utf-8"><title>${esc(title)}</title>
<style>
body{font-family:Inter,system-ui,sans-serif;color:#1e1b4b;margin:32px}
header{display:flex;justify-content:space-between;align-items:flex-end;border-bottom:3px solid #4f46e5;padding-bottom:12px;margin-bottom:20px}
h1{font-size:20px;margin:0}small{color:#64748b}
table{width:100%;border-collapse:collapse;font-size:12px}
th{background:#eef2ff;text-align:left;padding:8px;border-bottom:1px solid #c7d2fe}
td{padding:7px 8px;border-bottom:1px solid #e2e8f0}
tr:nth-child(even) td{background:#fafaff}
footer{margin-top:24px;font-size:10px;color:#94a3b8}
</style></head><body>
<header><div><div style="font-weight:800;color:#4f46e5">SPRINGDALE PUBLIC SCHOOL</div><h1>${esc(title)}</h1>${subtitle ? `<small>${esc(subtitle)}</small>` : ""}</div>
<small>Generated ${new Date().toLocaleString("en-IN")}</small></header>
<table><thead><tr>${columns.map((c) => `<th>${esc(c.header)}</th>`).join("")}</tr></thead>
<tbody>${rows.map((r) => `<tr>${columns.map((c) => `<td>${esc(c.value(r))}</td>`).join("")}</tr>`).join("")}</tbody></table>
<footer>School Management System · Sample data for development use only</footer>
<script>window.onload=()=>setTimeout(()=>window.print(),300)</script></body></html>`;
  const w = window.open("", "_blank", "noopener=no,width=1000,height=800");
  if (!w) return false;
  w.document.open();
  w.document.write(html);
  w.document.close();
  return true;
}

/** Simple text/HTML document download (receipts, certificates, lesson plans). */
export function downloadTextFile(filename: string, content: string, mime = "text/plain") {
  download(new Blob([content], { type: `${mime};charset=utf-8` }), filename);
}

function ensureExt(name: string, ext: string) {
  return name.toLowerCase().endsWith(`.${ext}`) ? name : `${name}.${ext}`;
}
