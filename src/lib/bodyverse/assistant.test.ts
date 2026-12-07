import { describe, expect, it } from "vitest";

import {
  createSeedState,
  DEFAULT_TARGETS,
  type BaselineProfile,
  type BodyverseState,
  type DailyLog,
  type MeasurementEntry,
} from "./data";
import {
  answerLocally,
  buildDataSnapshot,
  buildSnapshotText,
  parseMarkdown,
  recentWindow,
  summarize,
  SUGGESTED_QUESTIONS,
} from "./assistant";

function makeState(overrides: Partial<BodyverseState> = {}): BodyverseState {
  const seed = createSeedState(new Date("2026-12-07T12:00:00Z"));
  return { ...seed, ...overrides };
}

function withBaselineAndMeasurements(): BodyverseState {
  const baseline: BaselineProfile = {
    age: 32,
    heightCm: 175,
    weightKg: 74,
    gender: "Female",
    restingHeartRate: 62,
    bloodPressure: "118/76",
    fitnessLevel: "intermediate",
    waistCm: 80,
    chestCm: 95,
    hipsCm: 98,
    bodyFatPct: 24,
    createdAt: "2026-12-01T09:00:00.000Z",
  };
  const measurements: MeasurementEntry[] = [
    {
      date: "2026-12-01",
      weightKg: 74,
      waistCm: 80,
      chestCm: 95,
      hipsCm: 98,
      bodyFatPct: 24,
      restingHeartRate: 62,
    },
    {
      date: "2026-12-06",
      weightKg: 73,
      waistCm: 79,
      chestCm: 95,
      hipsCm: 97,
      bodyFatPct: 23,
      restingHeartRate: 60,
    },
  ];
  return makeState({ baseline, measurements });
}

describe("assistant markdown parser", () => {
  it("parses headings, bullet lists, paragraphs and pipe tables", () => {
    const text = [
      "# Title",
      "A short paragraph.",
      "- first",
      "- second",
      "| Metric | Value |",
      "| --- | --- |",
      "| Sleep | 7.2 |",
    ].join("\n");

    const blocks = parseMarkdown(text);
    expect(blocks[0]).toEqual({ type: "heading", text: "Title" });
    expect(blocks[1]).toEqual({ type: "paragraph", text: "A short paragraph." });
    expect(blocks[2]).toEqual({ type: "list", items: ["first", "second"] });
    expect(blocks[3]).toEqual({
      type: "table",
      headers: ["Metric", "Value"],
      rows: [["Sleep", "7.2"]],
    });
  });

  it("drops table separator rows", () => {
    const blocks = parseMarkdown("| A | B |\n| :--- | ---: |\n| 1 | 2 |");
    expect(blocks).toEqual([{ type: "table", headers: ["A", "B"], rows: [["1", "2"]] }]);
  });
});

describe("assistant aggregation", () => {
  it("windows the most recent days ending at the latest log", () => {
    const logs: DailyLog[] = [
      {
        date: "2026-12-01",
        sleepHours: 6,
        steps: 1000,
        waterLiters: 1,
        nutritionNotes: "",
        exerciseMinutes: 10,
        screenTimeHours: 8,
        stressLevel: 8,
      },
      {
        date: "2026-12-05",
        sleepHours: 8,
        steps: 9000,
        waterLiters: 2.5,
        nutritionNotes: "oats",
        exerciseMinutes: 40,
        screenTimeHours: 4,
        stressLevel: 3,
      },
      {
        date: "2026-12-06",
        sleepHours: 7,
        steps: 8000,
        waterLiters: 2,
        nutritionNotes: "rice",
        exerciseMinutes: 30,
        screenTimeHours: 5,
        stressLevel: 4,
      },
    ];
    const window = recentWindow(logs, 3);
    expect(window.map((log) => log.date)).toEqual(["2026-12-05", "2026-12-06"]);

    const summary = summarize(logs, 30);
    expect(summary.days).toBe(3);
    expect(summary.stepsTotal).toBe(18000);
    expect(summary.nutritionLoggedDays).toBe(2);
  });

  it("returns empty summaries when there are no logs", () => {
    const summary = summarize([], 7);
    expect(summary.days).toBe(0);
    expect(summary.sleepAvg).toBeNull();
    expect(summary.stepsAvg).toBeNull();
  });
});

describe("assistant data snapshot", () => {
  it("reflects only the signed-in user's own state", () => {
    const snapshot = buildDataSnapshot(withBaselineAndMeasurements());
    expect(snapshot.loggedDays).toBe(7);
    expect(snapshot.dataRange).not.toBeNull();
    expect(snapshot.bmi?.value).toBeGreaterThan(0);
    expect(snapshot.systems).toHaveLength(6);
    expect(snapshot.availableReports.length).toBeGreaterThan(0);
  });

  it("reports missing data instead of inventing it", () => {
    const snapshot = buildDataSnapshot(makeState({ logs: [], baseline: null, measurements: [] }));
    expect(snapshot.loggedDays).toBe(0);
    expect(snapshot.dataRange).toBeNull();
    expect(snapshot.last7.days).toBe(0);
    expect(snapshot.last7.sleepAvg).toBeNull();
    expect(snapshot.bmi).toBeNull();
  });

  it("serializes to JSON for the server function", () => {
    const snapshot = buildDataSnapshot(makeState());
    const text = buildSnapshotText(snapshot);
    const parsed = JSON.parse(text) as { loggedDays: number };
    expect(parsed.loggedDays).toBe(snapshot.loggedDays);
  });
});

describe("assistant local answer engine", () => {
  const state = withBaselineAndMeasurements();

  const cases: { question: string; intent: string }[] = [
    { question: "What is my current body status?", intent: "body-status" },
    { question: "How many hours did I sleep yesterday?", intent: "sleep" },
    { question: "How many steps did I walk this week?", intent: "steps-week" },
    { question: "Is my sleep improving?", intent: "sleep-trend" },
    { question: "What are my unhealthy lifestyle patterns?", intent: "risks" },
    { question: "What are my positive health habits?", intent: "wellness" },
    {
      question: "Which body systems are related to my current lifestyle patterns?",
      intent: "systems-related",
    },
    {
      question: "Compare my current body measurements with my initial assessment.",
      intent: "compare-measurements",
    },
    { question: "Give me a summary of my last 30 days.", intent: "summary-30" },
    { question: "How can I improve my daily lifestyle?", intent: "improve" },
    { question: "How do I update my body measurements?", intent: "help-measurements" },
    { question: "How does the Digital Twin work?", intent: "help-digital-twin" },
    { question: "What is the Nervous System?", intent: "help-systems-definition" },
    { question: "How do I export my reports?", intent: "help-export" },
    { question: "Where can I find my weekly progress?", intent: "help-progress" },
    { question: "How does Future Health Analysis work?", intent: "help-future-health" },
  ];

  it.each(cases)("routes '$question' to the $intent intent", ({ question, intent }) => {
    const answer = answerLocally(state, question);
    expect(answer.intent).toBe(intent);
    expect(answer.text.length).toBeGreaterThan(0);
  });

  it("answers from real records and never invents values", () => {
    const answer = answerLocally(state, "How many steps did I walk this week?");
    expect(answer.text).toContain("Total steps");
    // Steps are self-reported; the answer must say so.
    expect(answer.text).toContain("self-reported");
  });

  it("tells the user when there is nothing recorded yet", () => {
    const empty = makeState({ logs: [], baseline: null, measurements: [] });
    const answer = answerLocally(empty, "What is my current body status?");
    expect(answer.text).toContain("do not have any logged days");
  });

  it("falls back for unrelated questions", () => {
    const answer = answerLocally(state, "what is the capital of France");
    expect(answer.intent).toBe("fallback");
  });

  it("exposes suggested questions grouped for the UI", () => {
    expect(SUGGESTED_QUESTIONS.length).toBeGreaterThanOrEqual(3);
    expect(SUGGESTED_QUESTIONS[0]!.questions.length).toBeGreaterThan(0);
  });
});
