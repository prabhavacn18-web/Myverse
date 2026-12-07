import {
  REPORT_CATALOG,
  REPORT_DISCLAIMER,
  buildReports,
  reportRangeLabel,
  todayIso,
  type ReportBlock,
  type ReportDoc,
  type ReportId,
} from "./reports";
import type { BodyverseState } from "./data";

export type ExportFormat = "pdf" | "csv" | "xlsx" | "json";

export const EXPORT_FORMATS: { id: ExportFormat; label: string; hint: string }[] = [
  { id: "pdf", label: "PDF", hint: "Formatted report" },
  { id: "csv", label: "CSV", hint: "Records & measurements" },
  { id: "xlsx", label: "Excel", hint: "Organised worksheets" },
  { id: "json", label: "JSON", hint: "Complete structured data" },
];

export const ALL_REPORT_IDS: ReportId[] = REPORT_CATALOG.map((entry) => entry.id);

export type ExportRequest = {
  state: BodyverseState;
  reportIds: ReportId[];
  format: ExportFormat;
  dateFrom?: string;
  dateTo?: string;
  /** Force the "Full Report" filename / cover page even for a single report. */
  fullReport?: boolean;
};

export type ExportResult = {
  filename: string;
  size: number;
  reportCount: number;
};

export type ExportFile = {
  filename: string;
  blob: Blob;
  reportCount: number;
};

/* ------------------------------------------------------------------ */
/* Filename + download helpers                                         */
/* ------------------------------------------------------------------ */

function slug(value: string): string {
  return value
    .replace(/[^a-zA-Z0-9]+/g, "_")
    .replace(/^_+|_+$/g, "")
    .slice(0, 60);
}

function buildFilename(request: ExportRequest, docs: ReportDoc[]): string {
  const extension = request.format === "xlsx" ? "xlsx" : request.format;
  const date = todayIso();
  if (request.fullReport || docs.length > 1) {
    return `BODYVERSE_Full_Report_${date}.${extension}`;
  }
  return `BODYVERSE_${slug(docs[0]?.title ?? "Report")}_${date}.${extension}`;
}

function triggerBlobDownload(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = filename;
  anchor.rel = "noopener";
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 2000);
}

/* ------------------------------------------------------------------ */
/* JSON                                                               */
/* ------------------------------------------------------------------ */

function writeJson(request: ExportRequest, docs: ReportDoc[], generatedAt: string): Blob {
  const { state } = request;
  const payload = {
    app: "BODYVERSE",
    generatedAt,
    dateRange: { from: request.dateFrom ?? "", to: request.dateTo ?? "" },
    reportCount: docs.length,
    reports: docs,
    data: {
      baseline: state.baseline,
      targets: state.targets,
      measurements: state.measurements,
      lifestyleLogs: state.logs,
    },
    disclaimer: REPORT_DISCLAIMER,
  };
  return new Blob([JSON.stringify(payload, null, 2)], { type: "application/json" });
}

/* ------------------------------------------------------------------ */
/* CSV                                                                */
/* ------------------------------------------------------------------ */

function escapeCsvCell(value: string): string {
  let cell = value;
  // Basic spreadsheet formula-injection guard.
  if (/^[=+@]/.test(cell)) cell = `'${cell}`;
  if (/[",\r\n]/.test(cell)) {
    return `"${cell.replace(/"/g, '""')}"`;
  }
  return cell;
}

function csvRow(cells: string[]): string {
  return cells.map(escapeCsvCell).join(",");
}

function blockToCsvRows(block: ReportBlock): string[][] {
  switch (block.kind) {
    case "text":
      return [[block.text]];
    case "bullets":
      return block.items.map((item) => [item]);
    case "stats":
      return [["Metric", "Value"], ...block.items.map((item) => [item.label, item.value])];
    case "table":
      return [block.columns, ...block.rows];
    case "bars":
      return [["Label", block.title], ...block.bars.map((bar) => [bar.label, `${bar.value}`])];
  }
}

function writeCsv(docs: ReportDoc[], generatedAt: string): Blob {
  const lines: string[] = [];
  docs.forEach((doc, index) => {
    if (index > 0) lines.push("");
    lines.push(`# ${doc.title}`);
    lines.push(`# Range: ${reportRangeLabel(doc)}`);
    lines.push(`# Generated: ${generatedAt}`);
    lines.push("");
    doc.sections.forEach((section) => {
      lines.push(`# ${section.title}`);
      section.blocks.forEach((block) => {
        blockToCsvRows(block).forEach((row) => lines.push(csvRow(row)));
      });
      lines.push("");
    });
  });
  lines.push(`# ${REPORT_DISCLAIMER}`);
  const csv = lines.join("\r\n");
  return new Blob([`\uFEFF${csv}`], { type: "text/csv;charset=utf-8" });
}

/* ------------------------------------------------------------------ */
/* XLSX                                                               */
/* ------------------------------------------------------------------ */

type XlsxModule = typeof import("xlsx");

function sheetName(title: string, used: Set<string>): string {
  const base = title.replace(/[\\/?*[\]:]/g, " ").slice(0, 31) || "Report";
  let name = base;
  let counter = 2;
  while (used.has(name)) {
    const suffix = ` (${counter})`;
    name = `${base.slice(0, 31 - suffix.length)}${suffix}`;
    counter += 1;
  }
  used.add(name);
  return name;
}

function blockToAoa(block: ReportBlock): (string | number)[][] {
  switch (block.kind) {
    case "text":
      return [[block.text]];
    case "bullets":
      return block.items.map((item) => [item]);
    case "stats":
      return [["Metric", "Value"], ...block.items.map((item) => [item.label, item.value])];
    case "table":
      return [block.columns, ...block.rows];
    case "bars":
      return [["Label", block.title], ...block.bars.map((bar) => [bar.label, bar.value])];
  }
}

async function writeXlsx(docs: ReportDoc[], generatedAt: string): Promise<Blob> {
  const loaded: unknown = await import("xlsx");
  const XLSX: XlsxModule = (loaded as { default?: XlsxModule }).default ?? (loaded as XlsxModule);

  const workbook = XLSX.utils.book_new();
  const usedNames = new Set<string>();

  docs.forEach((doc) => {
    const aoa: (string | number)[][] = [
      [doc.title],
      [`Range: ${reportRangeLabel(doc)}`, `Generated: ${generatedAt}`],
      [],
    ];
    doc.sections.forEach((section) => {
      aoa.push([section.title]);
      section.blocks.forEach((block) => {
        blockToAoa(block).forEach((row) => aoa.push(row));
      });
      aoa.push([]);
    });
    aoa.push([REPORT_DISCLAIMER]);

    const worksheet = XLSX.utils.aoa_to_sheet(aoa);
    worksheet["!cols"] = [{ wch: 34 }, { wch: 26 }, { wch: 22 }, { wch: 22 }, { wch: 30 }];
    XLSX.utils.book_append_sheet(workbook, worksheet, sheetName(doc.title, usedNames));
  });

  const output = XLSX.write(workbook, { bookType: "xlsx", type: "array" }) as ArrayBuffer;
  return new Blob([output], {
    type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  });
}

/* ------------------------------------------------------------------ */
/* PDF                                                                */
/* ------------------------------------------------------------------ */

const PDF_COLORS = {
  ink: [226, 232, 240] as [number, number, number],
  muted: [148, 163, 184] as [number, number, number],
  accent: [34, 211, 238] as [number, number, number],
  heading: [255, 255, 255] as [number, number, number],
  line: [40, 52, 74] as [number, number, number],
  rowAlt: [244, 247, 252] as [number, number, number],
  bar: [34, 211, 238] as [number, number, number],
  white: [255, 255, 255] as [number, number, number],
};

async function writePdf(
  docs: ReportDoc[],
  generatedAt: string,
  fullReport: boolean,
): Promise<Blob> {
  const { jsPDF } = await import("jspdf");
  const doc = new jsPDF({ unit: "mm", format: "a4" });
  const pageWidth = doc.internal.pageSize.getWidth();
  const pageHeight = doc.internal.pageSize.getHeight();
  const margin = 14;
  const contentWidth = pageWidth - margin * 2;
  const bottomLimit = pageHeight - 16;

  let y = margin;

  const setColor = (color: [number, number, number]) =>
    doc.setTextColor(color[0], color[1], color[2]);
  const fill = (color: [number, number, number]) => doc.setFillColor(color[0], color[1], color[2]);
  const stroke = (color: [number, number, number]) =>
    doc.setDrawColor(color[0], color[1], color[2]);

  const pageHeader = (subtitle: string) => {
    fill([10, 16, 32]);
    doc.rect(0, 0, pageWidth, 20, "F");
    doc.setFont("helvetica", "bold");
    doc.setFontSize(13);
    setColor(PDF_COLORS.white);
    doc.text("BODYVERSE", margin, 13);
    doc.setFont("helvetica", "normal");
    doc.setFontSize(9);
    setColor(PDF_COLORS.accent);
    doc.text(subtitle, pageWidth - margin, 13, { align: "right" });
    y = 28;
  };

  const pageFooter = () => {
    const pageNumber = doc.getNumberOfPages();
    doc.setFont("helvetica", "normal");
    doc.setFontSize(7);
    setColor(PDF_COLORS.muted);
    doc.text(
      `Generated ${generatedAt.slice(0, 10)} · BODYVERSE digital twin`,
      margin,
      pageHeight - 8,
    );
    doc.text(`Page ${pageNumber}`, pageWidth - margin, pageHeight - 8, { align: "right" });
  };

  const ensureSpace = (needed: number, subtitle: string) => {
    if (y + needed > bottomLimit) {
      pageFooter();
      doc.addPage();
      pageHeader(subtitle);
    }
  };

  const drawText = (value: string, size: number, color: [number, number, number], bold = false) => {
    doc.setFont("helvetica", bold ? "bold" : "normal");
    doc.setFontSize(size);
    setColor(color);
    const wrapped = doc.splitTextToSize(value, contentWidth) as string[];
    const lineHeight = size * 0.42 + 1.1;
    wrapped.forEach((line) => {
      ensureSpace(lineHeight, subtitle);
      doc.text(line, margin, y);
      y += lineHeight;
    });
  };

  const drawSectionHeading = (value: string) => {
    ensureSpace(12, subtitle);
    fill(PDF_COLORS.accent);
    doc.rect(margin, y - 3.4, 2, 5, "F");
    doc.setFont("helvetica", "bold");
    doc.setFontSize(11);
    setColor(PDF_COLORS.heading);
    doc.text(value, margin + 5, y);
    y += 6;
  };

  const drawStats = (items: { label: string; value: string }[]) => {
    const columns = 2;
    const gap = 4;
    const cellWidth = (contentWidth - gap) / columns;
    const rowHeight = 11;
    for (let i = 0; i < items.length; i += columns) {
      ensureSpace(rowHeight, subtitle);
      for (let c = 0; c < columns; c += 1) {
        const item = items[i + c];
        if (!item) continue;
        const x = margin + c * (cellWidth + gap);
        fill([247, 250, 253]);
        doc.rect(x, y - 0.5, cellWidth, rowHeight - 1, "F");
        stroke(PDF_COLORS.line);
        doc.rect(x, y - 0.5, cellWidth, rowHeight - 1, "S");
        doc.setFont("helvetica", "normal");
        doc.setFontSize(7);
        setColor(PDF_COLORS.muted);
        doc.text(item.label, x + 2, y + 3);
        doc.setFont("helvetica", "bold");
        doc.setFontSize(10);
        setColor([15, 23, 42]);
        const value = doc.splitTextToSize(item.value, cellWidth - 4)[0] ?? item.value;
        doc.text(value, x + 2, y + 7.6);
      }
      y += rowHeight + gap;
    }
    y += 1;
  };

  const drawBullets = (items: string[]) => {
    items.forEach((item) => {
      doc.setFont("helvetica", "normal");
      doc.setFontSize(9);
      const wrapped = doc.splitTextToSize(item, contentWidth - 5) as string[];
      const lineHeight = 4;
      ensureSpace(wrapped.length * lineHeight + 2, subtitle);
      fill(PDF_COLORS.accent);
      doc.circle(margin + 1.2, y - 1, 0.8, "F");
      setColor([30, 41, 59]);
      wrapped.forEach((line) => {
        doc.text(line, margin + 4, y);
        y += lineHeight;
      });
      y += 1;
    });
    y += 1;
  };

  const drawTable = (columns: string[], rows: string[][]) => {
    const columnCount = Math.max(columns.length, 1);
    const colWidth = contentWidth / columnCount;
    const cellPadding = 1.4;

    const drawHeaderRow = () => {
      fill([12, 20, 38]);
      doc.rect(margin, y, contentWidth, 6.5, "F");
      doc.setFont("helvetica", "bold");
      doc.setFontSize(7.2);
      setColor(PDF_COLORS.white);
      columns.forEach((column, index) => {
        const text = doc.splitTextToSize(column, colWidth - cellPadding * 2)[0] ?? column;
        doc.text(text, margin + index * colWidth + cellPadding, y + 4.3);
      });
      y += 6.5;
    };

    ensureSpace(14, subtitle);
    drawHeaderRow();

    rows.forEach((row, rowIndex) => {
      doc.setFont("helvetica", "normal");
      doc.setFontSize(7.2);
      const wrappedCells = row.map(
        (cell, index) => doc.splitTextToSize(cell || "—", colWidth - cellPadding * 2) as string[],
      );
      const lineHeight = 3.4;
      const rowHeight =
        Math.max(...wrappedCells.map((cell) => cell.length * lineHeight), lineHeight) + 2;

      if (y + rowHeight > bottomLimit) {
        pageFooter();
        doc.addPage();
        pageHeader(subtitle);
        drawHeaderRow();
      }

      if (rowIndex % 2 === 1) {
        fill(PDF_COLORS.rowAlt);
        doc.rect(margin, y, contentWidth, rowHeight, "F");
      }
      stroke(PDF_COLORS.line);
      doc.setDrawColor(226, 232, 240);
      doc.rect(margin, y, contentWidth, rowHeight, "S");
      setColor([30, 41, 59]);
      wrappedCells.forEach((cell, index) => {
        cell.forEach((line, lineIndex) => {
          doc.text(line, margin + index * colWidth + cellPadding, y + 3 + lineIndex * lineHeight);
        });
      });
      // Vertical separators.
      stroke([226, 232, 240]);
      for (let c = 1; c < columnCount; c += 1) {
        doc.line(margin + c * colWidth, y, margin + c * colWidth, y + rowHeight);
      }
      y += rowHeight;
    });
    y += 3;
  };

  const drawBarChart = (title: string, unit: string, bars: { label: string; value: number }[]) => {
    if (bars.length === 0) return;
    const chartHeight = 42;
    const axisHeight = 8;
    ensureSpace(chartHeight + axisHeight + 8, subtitle);

    doc.setFont("helvetica", "bold");
    doc.setFontSize(9);
    setColor([30, 41, 59]);
    doc.text(title, margin, y);
    y += 4;

    const maxValue = Math.max(...bars.map((bar) => bar.value), 1);
    const baseY = y + chartHeight;
    const barSlot = contentWidth / bars.length;
    const barWidth = Math.min(barSlot * 0.6, 12);

    doc.setFont("helvetica", "normal");
    doc.setFontSize(6);
    setColor(PDF_COLORS.muted);
    doc.text(`${maxValue}${unit ? ` ${unit}` : ""}`, margin, y + 2);
    doc.text("0", margin, baseY + 5.5);

    fill([241, 245, 249]);
    doc.rect(margin, baseY, contentWidth, 0.3, "F");

    bars.forEach((bar, index) => {
      const height = Math.max((bar.value / maxValue) * chartHeight, 0.5);
      const x = margin + index * barSlot + (barSlot - barWidth) / 2;
      fill(PDF_COLORS.bar);
      doc.rect(x, baseY - height, barWidth, height, "F");
      doc.setFont("helvetica", "normal");
      doc.setFontSize(5.4);
      setColor(PDF_COLORS.muted);
      const label = bar.label.length > 6 ? bar.label.slice(-5) : bar.label;
      doc.text(label, x + barWidth / 2, baseY + 4.2, { align: "center", angle: 0 });
    });

    y = baseY + axisHeight + 2;
  };

  let subtitle = docs.length > 1 || fullReport ? "Full report" : (docs[0]?.title ?? "Report");

  if (docs.length > 1 || fullReport) {
    // Cover page
    fill([10, 16, 32]);
    doc.rect(0, 0, pageWidth, pageHeight, "F");
    doc.setFont("helvetica", "bold");
    doc.setFontSize(30);
    setColor(PDF_COLORS.white);
    doc.text("BODYVERSE", margin, 70);
    doc.setFontSize(15);
    setColor(PDF_COLORS.accent);
    doc.text("Full Health Report", margin, 82);
    doc.setFont("helvetica", "normal");
    doc.setFontSize(10);
    setColor([203, 213, 225]);
    doc.text(`Generated ${generatedAt.slice(0, 10)}`, margin, 94);
    doc.text(`Reports included: ${docs.length}`, margin, 100);

    doc.setFontSize(10);
    setColor(PDF_COLORS.white);
    doc.text("Contents", margin, 118);
    doc.setFont("helvetica", "normal");
    doc.setFontSize(9);
    setColor([203, 213, 225]);
    let listY = 126;
    docs.forEach((report, index) => {
      doc.text(`${index + 1}. ${report.title}`, margin, listY);
      listY += 6;
    });

    doc.setFontSize(7.5);
    setColor(PDF_COLORS.muted);
    const disclaimer = doc.splitTextToSize(REPORT_DISCLAIMER, contentWidth) as string[];
    disclaimer.forEach((line, index) => doc.text(line, margin, pageHeight - 24 + index * 3.6));

    doc.addPage();
    pageHeader(subtitle);
  } else {
    pageHeader(subtitle);
  }

  docs.forEach((report, reportIndex) => {
    if (reportIndex > 0 || docs.length > 1 || fullReport) {
      ensureSpace(20, subtitle);
    }
    subtitle = `Full report · ${reportIndex + 1}/${docs.length}`;

    doc.setFont("helvetica", "bold");
    doc.setFontSize(15);
    setColor([15, 23, 42]);
    ensureSpace(10, subtitle);
    doc.text(report.title, margin, y);
    y += 6;
    drawText(`${report.description}  ·  Range: ${reportRangeLabel(report)}`, 8, PDF_COLORS.muted);
    y += 2;

    report.sections.forEach((section) => {
      drawSectionHeading(section.title);
      section.blocks.forEach((block) => {
        if (block.kind === "stats") drawStats(block.items);
        else if (block.kind === "text") {
          drawText(block.text, 9, [51, 65, 85]);
          y += 1;
        } else if (block.kind === "bullets") drawBullets(block.items);
        else if (block.kind === "table") drawTable(block.columns, block.rows);
        else if (block.kind === "bars") drawBarChart(block.title, block.unit, block.bars);
      });
    });

    if (reportIndex < docs.length - 1) {
      pageFooter();
      doc.addPage();
      pageHeader(`Full report · ${reportIndex + 2}/${docs.length}`);
    }
  });

  drawText(REPORT_DISCLAIMER, 7.5, PDF_COLORS.muted);
  pageFooter();

  return doc.output("blob");
}

/* ------------------------------------------------------------------ */
/* Public entry point                                                 */
/* ------------------------------------------------------------------ */

export async function buildExportFile(request: ExportRequest): Promise<ExportFile> {
  if (request.reportIds.length === 0) {
    throw new Error("Select at least one report to export.");
  }

  const generatedAt = new Date().toISOString();
  const docs = buildReports({
    state: request.state,
    reportIds: request.reportIds,
    dateFrom: request.dateFrom ?? "",
    dateTo: request.dateTo ?? "",
    generatedAt,
  });

  if (docs.length === 0) {
    throw new Error("No report data was available to export.");
  }

  let blob: Blob;
  switch (request.format) {
    case "json":
      blob = writeJson(request, docs, generatedAt);
      break;
    case "csv":
      blob = writeCsv(docs, generatedAt);
      break;
    case "xlsx":
      blob = await writeXlsx(docs, generatedAt);
      break;
    case "pdf":
      blob = await writePdf(docs, generatedAt, Boolean(request.fullReport) || docs.length > 1);
      break;
  }

  if (!blob || blob.size === 0) {
    throw new Error("The generated file was empty. Please try again.");
  }

  return { filename: buildFilename(request, docs), blob, reportCount: docs.length };
}

export async function exportReports(request: ExportRequest): Promise<ExportResult> {
  if (typeof document === "undefined") {
    throw new Error("Exports can only be generated in the browser.");
  }
  const file = await buildExportFile(request);
  triggerBlobDownload(file.blob, file.filename);
  return { filename: file.filename, size: file.blob.size, reportCount: file.reportCount };
}
