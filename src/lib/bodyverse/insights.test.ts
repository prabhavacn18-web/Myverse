import { describe, expect, it } from "vitest";

import { BODY_SYSTEMS, DEFAULT_TARGETS, type DailyLog } from "./data";
import { getSystemInsights } from "./insights";

const testLog: DailyLog = {
  date: "2026-12-07",
  sleepHours: 5,
  steps: 4100,
  waterLiters: 1.2,
  nutritionNotes: "",
  exerciseMinutes: 12,
  screenTimeHours: 8,
  stressLevel: 8,
};

describe("BODYVERSE lifestyle connections", () => {
  it("includes the six requested body systems", () => {
    expect(BODY_SYSTEMS.map((system) => system.name)).toEqual([
      "Nervous",
      "Cardiovascular",
      "Respiratory",
      "Muscular",
      "Skeletal",
      "Digestive",
    ]);
  });

  it("connects lifestyle fields to the systems they can inform", () => {
    const insights = getSystemInsights(testLog, DEFAULT_TARGETS);
    const byId = new Map(insights.map((insight) => [insight.systemId, insight]));

    expect(byId.get("nervous")?.connectedInputs).toContain("sleepHours");
    expect(byId.get("cardiovascular")?.connectedInputs).toContain("steps");
    expect(byId.get("respiratory")?.connectedInputs).toContain("exerciseMinutes");
    expect(byId.get("muscular")?.connectedInputs).toContain("exerciseMinutes");
    expect(byId.get("skeletal")?.connectedInputs).toContain("steps");
    expect(byId.get("digestive")?.connectedInputs).toContain("nutritionNotes");
  });

  it("flags patterns from the submitted sleep, stress, movement, and hydration values", () => {
    const insights = getSystemInsights(testLog, DEFAULT_TARGETS);

    expect(insights.filter((insight) => insight.isPattern).map((insight) => insight.systemId)).toEqual([
      "nervous",
      "cardiovascular",
      "respiratory",
      "muscular",
      "skeletal",
      "digestive",
    ]);
  });
});