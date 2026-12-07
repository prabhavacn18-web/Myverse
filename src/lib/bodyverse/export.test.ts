import { describe, expect, it } from "vitest";

import {
  createSeedState,
  type BaselineProfile,
  type BodyverseState,
  type MeasurementEntry,
} from "./data";
import { REPORT_CATALOG, buildReports } from "./reports";
import { ALL_REPORT_IDS, buildExportFile } from "./export";

function makeState(withBaseline = true): BodyverseState {
  const seed = createSeedState(new Date("2026-12-07T12:00:00Z"));
  if (!withBaseline) return seed;

  const baseline: BaselineProfile = {
    age: 32,
    heightCm: 175,
    weightKg: 72,
    gender: "Female",
    restingHeartRate: 62,
    bloodPressure: "118/76",
    fitnessLevel: "intermediate",
    waistCm: 78,
    chestCm: 95,
    hipsCm: 98,
    bodyFatPct: 22,
    createdAt: "2026-12-01T09:00:00.000Z",
  };

  const measurements: MeasurementEntry[] = [
    {
      date: "2026-12-01",
      weightKg: 72,
      waistCm: 78,
      chestCm: 95,
      hipsCm: 98,
      bodyFatPct: 22,
      restingHeartRate: 62,
    },
    {
      date: "2026-12-06",
      weightKg: 71.2,
      waistCm: 77,
      chestCm: 95,
      hipsCm: 98,
      bodyFatPct: 21.5,
      restingHeartRate: 60,
    },
  ];

  return { ...seed, baseline, measurements };
}

function blobToArrayBuffer(blob: Blob): Promise<ArrayBuffer> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result as ArrayBuffer);
    reader.onerror = () => reject(reader.error);
    reader.readAsArrayBuffer(blob);
  });
}

function blobToText(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(reader.error);
    reader.readAsText(blob);
  });
}

describe("BODYVERSE report building", () => {
  it("builds every catalogued report from real data", () => {
    const docs = buildReports({ state: makeState(), reportIds: ALL_REPORT_IDS });

    expect(docs).toHaveLength(REPORT_CATALOG.length);
    docs.forEach((doc) => {
      expect(doc.title.length).toBeGreaterThan(0);
      expect(doc.sections.length).toBeGreaterThan(0);
    });
  });

  it("never emits placeholder artefacts like undefined or NaN", () => {
    const docs = buildReports({ state: makeState(), reportIds: ALL_REPORT_IDS });
    const serialised = JSON.stringify(docs);
    expect(serialised).not.toContain("undefined");
    expect(serialised).not.toContain("NaN");
  });

  it("tracks the actual logged values in the daily lifestyle table", () => {
    const state = makeState();
    const [doc] = buildReports({ state, reportIds: ["daily-lifestyle"] });
    const table = doc!.sections
      .flatMap((section) => section.blocks)
      .find((block) => block.kind === "table");

    expect(table).toBeDefined();
    if (table!.kind !== "table") throw new Error("expected a table");
    expect(table!.rows).toHaveLength(state.logs.length);
    expect(table!.rows[0]![0]).toBe(state.logs[0]!.date);
  });

  it("honours the date range filter", () => {
    const [doc] = buildReports({
      state: makeState(),
      reportIds: ["daily-lifestyle"],
      dateFrom: "2026-12-06",
      dateTo: "2026-12-07",
    });
    const table = doc!.sections
      .flatMap((section) => section.blocks)
      .find((block) => block.kind === "table");
    if (!table || table.kind !== "table") throw new Error("expected a table");
    expect(table.rows).toHaveLength(2);
  });

  it("handles a missing baseline gracefully", () => {
    const [doc] = buildReports({ state: makeState(false), reportIds: ["baseline"] });
    const text = JSON.stringify(doc);
    expect(text).toContain("No initial body assessment");
  });
});

describe("BODYVERSE export formats", () => {
  it("produces a valid JSON export with the raw data", async () => {
    const state = makeState();
    const file = await buildExportFile({ state, reportIds: ALL_REPORT_IDS, format: "json" });
    const parsed = JSON.parse(await blobToText(file.blob));

    expect(file.filename).toMatch(/^BODYVERSE_Full_Report_\d{4}-\d{2}-\d{2}\.json$/);
    expect(parsed.reports).toHaveLength(REPORT_CATALOG.length);
    expect(parsed.data.lifestyleLogs).toHaveLength(state.logs.length);
    expect(parsed.data.baseline.heightCm).toBe(175);
  });

  it("produces a CSV containing the real lifestyle records", async () => {
    const state = makeState();
    const file = await buildExportFile({ state, reportIds: ["daily-lifestyle"], format: "csv" });
    const csv = await blobToText(file.blob);

    expect(file.filename).toMatch(/\.csv$/);
    expect(csv).toContain("Date,Sleep (h),Steps");
    expect(csv).toContain(state.logs[0]!.date);
    expect(csv).not.toContain("undefined");
    expect(csv).not.toContain("NaN");
  });

  it("produces a valid XLSX workbook", async () => {
    const file = await buildExportFile({
      state: makeState(),
      reportIds: ALL_REPORT_IDS,
      format: "xlsx",
    });
    const bytes = new Uint8Array(await blobToArrayBuffer(file.blob));

    expect(file.filename).toMatch(/\.xlsx$/);
    expect(bytes[0]).toBe(0x50); // "P"
    expect(bytes[1]).toBe(0x4b); // "K" -> zip container
    expect(file.blob.size).toBeGreaterThan(1000);
  });

  it("produces a valid PDF document", async () => {
    const file = await buildExportFile({
      state: makeState(),
      reportIds: ALL_REPORT_IDS,
      format: "pdf",
    });
    const bytes = new Uint8Array(await blobToArrayBuffer(file.blob));
    const header = String.fromCharCode(...bytes.slice(0, 5));

    expect(file.filename).toMatch(/^BODYVERSE_Full_Report_\d{4}-\d{2}-\d{2}\.pdf$/);
    expect(header).toBe("%PDF-");
    expect(file.blob.size).toBeGreaterThan(1000);
  });

  it("names a single-report export after that report", async () => {
    const file = await buildExportFile({ state: makeState(), reportIds: ["sleep"], format: "csv" });
    expect(file.filename).toMatch(/^BODYVERSE_Sleep_Analysis_Report_\d{4}-\d{2}-\d{2}\.csv$/);
  });

  it("rejects an empty report selection", async () => {
    await expect(
      buildExportFile({ state: makeState(), reportIds: [], format: "json" }),
    ).rejects.toThrow(/at least one report/i);
  });
});
