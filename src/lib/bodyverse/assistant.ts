import {
  BODY_SYSTEMS,
  computeBmi,
  formatLogDate,
  getBaselineMeasurement,
  getBmiBand,
  getLatestLog,
  getLatestMeasurement,
  type BaselineProfile,
  type BodyverseState,
  type DailyLog,
  type MeasurementEntry,
  type PersonalTargets,
} from "./data";
import { getImprovementAreas, getOverallScore, getTrendSummary, type Severity } from "./insights";
import {
  getCurrentProfile,
  getLifestyleRiskFindings,
  getMeasurementRiskFindings,
  getSystemHealth,
  getWellnessFindings,
  type LifestyleProfile,
  type RiskFinding,
  type SystemHealth,
  type WellnessFinding,
} from "./future-health";
import { REPORT_CATALOG } from "./reports";

/* ------------------------------------------------------------------ */
/* Chat model                                                          */
/* ------------------------------------------------------------------ */

export type AssistantRole = "user" | "assistant";
export type MessageSource = "local" | "ai";

export type ChatMessage = {
  id: string;
  role: AssistantRole;
  content: string;
  createdAt: number;
  source: MessageSource;
};

/**
 * The assistant only ever receives the signed-in user's own local state, so it
 * can never read another user's records. No value is ever invented: metrics that
 * were not recorded are reported as missing, not estimated.
 */
export function buildDataSnapshot(state: BodyverseState) {
  const logs = [...state.logs].sort((a, b) => a.date.localeCompare(b.date));
  const lastLog = getLatestLog(logs) ?? null;
  const baselineMeasurement = getBaselineMeasurement(state.measurements) ?? null;
  const latestMeasurement = getLatestMeasurement(state.measurements) ?? null;
  const bmi = computeBmi(
    state.baseline?.heightCm ?? null,
    latestMeasurement?.weightKg ?? state.baseline?.weightKg ?? null,
  );

  return {
    generatedAt: new Date().toISOString(),
    loggedDays: logs.length,
    dataRange: logs.length > 0 ? { from: logs[0]!.date, to: logs[logs.length - 1]!.date } : null,
    targets: state.targets,
    initialAssessment: state.baseline,
    baselineMeasurement,
    latestMeasurement,
    bmi: bmi !== null ? { value: bmi, band: getBmiBand(bmi).label } : null,
    overallScore: lastLog ? getOverallScore(lastLog, state.targets) : null,
    last7: summarize(logs, 7),
    last30: summarize(logs, 30),
    lifestyleRisks: getLifestyleRiskFindings(logs, state.targets),
    measurementRisks: getMeasurementRiskFindings(state.baseline),
    wellness: getWellnessFindings(logs, state.targets),
    systems: getSystemHealth(logs, state.targets, state.baseline),
    availableReports: REPORT_CATALOG.map((entry) => ({
      title: entry.title,
      description: entry.description,
    })),
  };
}

export type AssistantSnapshot = ReturnType<typeof buildDataSnapshot>;

/* ------------------------------------------------------------------ */
/* Aggregation helpers                                                 */
/* ------------------------------------------------------------------ */

export type DaySummary = {
  days: number;
  from: string | null;
  to: string | null;
  sleepAvg: number | null;
  stepsAvg: number | null;
  stepsTotal: number | null;
  waterAvg: number | null;
  exerciseAvg: number | null;
  stressAvg: number | null;
  screenAvg: number | null;
  nutritionLoggedDays: number;
};

const DAY_MS = 86_400_000;

function dayTime(date: string): number {
  return new Date(`${date}T12:00:00`).getTime();
}

/** The most recent `days`-long calendar window ending at the latest logged day. */
export function recentWindow(logs: DailyLog[], days: number): DailyLog[] {
  if (logs.length === 0) return [];
  const sorted = [...logs].sort((a, b) => a.date.localeCompare(b.date));
  const latest = sorted[sorted.length - 1]!;
  const cutoff = dayTime(latest.date) - (days - 1) * DAY_MS;
  return sorted.filter((log) => dayTime(log.date) >= cutoff);
}

function mean(values: number[]): number | null {
  if (values.length === 0) return null;
  return values.reduce((sum, value) => sum + value, 0) / values.length;
}

export function summarize(logs: DailyLog[], days: number): DaySummary {
  const window = recentWindow(logs, days);
  if (window.length === 0) {
    return {
      days: 0,
      from: null,
      to: null,
      sleepAvg: null,
      stepsAvg: null,
      stepsTotal: null,
      waterAvg: null,
      exerciseAvg: null,
      stressAvg: null,
      screenAvg: null,
      nutritionLoggedDays: 0,
    };
  }
  const steps = window.map((log) => log.steps);
  return {
    days: window.length,
    from: window[0]!.date,
    to: window[window.length - 1]!.date,
    sleepAvg: mean(window.map((log) => log.sleepHours)),
    stepsAvg: mean(steps),
    stepsTotal: steps.reduce((sum, value) => sum + value, 0),
    waterAvg: mean(window.map((log) => log.waterLiters)),
    exerciseAvg: mean(window.map((log) => log.exerciseMinutes)),
    stressAvg: mean(window.map((log) => log.stressLevel)),
    screenAvg: mean(window.map((log) => log.screenTimeHours)),
    nutritionLoggedDays: window.filter((log) => log.nutritionNotes.trim().length > 0).length,
  };
}

/* ------------------------------------------------------------------ */
/* Lightweight markdown (headings, bullets, bold, pipe tables)         */
/* ------------------------------------------------------------------ */

export type MarkdownBlock =
  | { type: "heading"; text: string }
  | { type: "paragraph"; text: string }
  | { type: "list"; items: string[] }
  | { type: "table"; headers: string[]; rows: string[][] };

export function parseMarkdown(text: string): MarkdownBlock[] {
  const lines = text.replace(/\r\n/g, "\n").split("\n");
  const blocks: MarkdownBlock[] = [];
  let paragraph: string[] = [];
  let list: string[] = [];
  let table: string[][] = [];

  const flushParagraph = () => {
    if (paragraph.length > 0) {
      blocks.push({ type: "paragraph", text: paragraph.join(" ").trim() });
      paragraph = [];
    }
  };
  const flushList = () => {
    if (list.length > 0) {
      blocks.push({ type: "list", items: [...list] });
      list = [];
    }
  };
  const flushTable = () => {
    if (table.length > 0) {
      const [headers = [], ...rows] = table;
      blocks.push({ type: "table", headers, rows });
      table = [];
    }
  };
  const flushAll = () => {
    flushParagraph();
    flushList();
    flushTable();
  };

  for (const raw of lines) {
    const line = raw.trim();
    if (line === "") {
      flushAll();
      continue;
    }
    if (line.startsWith("|")) {
      const cells = line
        .replace(/^\|/, "")
        .replace(/\|$/, "")
        .split("|")
        .map((cell) => cell.trim());
      if (cells.every((cell) => /^:?-{2,}:?$/.test(cell))) continue;
      flushParagraph();
      flushList();
      table.push(cells);
      continue;
    }
    if (line.startsWith("- ") || line.startsWith("* ")) {
      flushParagraph();
      flushTable();
      list.push(line.slice(2).trim());
      continue;
    }
    if (line.startsWith("### ")) {
      flushAll();
      blocks.push({ type: "heading", text: line.slice(4).trim() });
      continue;
    }
    if (line.startsWith("## ")) {
      flushAll();
      blocks.push({ type: "heading", text: line.slice(3).trim() });
      continue;
    }
    if (line.startsWith("# ")) {
      flushAll();
      blocks.push({ type: "heading", text: line.slice(2).trim() });
      continue;
    }
    flushList();
    flushTable();
    paragraph.push(line);
  }

  flushAll();
  return blocks;
}

/* ------------------------------------------------------------------ */
/* Suggested questions                                                 */
/* ------------------------------------------------------------------ */

export const SUGGESTED_QUESTIONS: { group: string; questions: string[] }[] = [
  {
    group: "Your body & data",
    questions: [
      "What is my current body status?",
      "How many hours did I sleep yesterday?",
      "How many steps did I walk this week?",
      "Is my sleep improving?",
      "Analyze my last 7 days",
      "Give me a summary of my last 30 days.",
    ],
  },
  {
    group: "Patterns & systems",
    questions: [
      "What are my unhealthy lifestyle patterns?",
      "What are my positive health habits?",
      "Which body systems are related to my current lifestyle patterns?",
      "What health risks are associated with my records?",
      "Compare my current body measurements with my initial assessment.",
      "How can I improve my daily lifestyle?",
    ],
  },
  {
    group: "Using BODYVERSE",
    questions: [
      "How do I update my body measurements?",
      "How does the Digital Twin work?",
      "What is the Nervous System?",
      "How do I export my reports?",
      "Where can I find my weekly progress?",
      "How does Future Health Analysis work?",
    ],
  },
];

/* ------------------------------------------------------------------ */
/* Formatting helpers                                                  */
/* ------------------------------------------------------------------ */

function h(value: number | null): string {
  return value === null ? "not recorded" : `${value.toFixed(1)} h`;
}
function l(value: number | null): string {
  return value === null ? "not recorded" : `${value.toFixed(1)} L`;
}
function min(value: number | null): string {
  return value === null ? "not recorded" : `${Math.round(value)} min`;
}
function steps(value: number | null): string {
  return value === null ? "not recorded" : Math.round(value).toLocaleString();
}
function stress(value: number | null): string {
  return value === null ? "not recorded" : `${value.toFixed(1)} / 10`;
}

const SEVERITY_LABEL: Record<Severity, string> = {
  attention: "Needs attention",
  watch: "Worth watching",
  good: "On track",
};

/* ------------------------------------------------------------------ */
/* Local (offline) answer engine                                       */
/* ------------------------------------------------------------------ */

type LocalContext = {
  state: BodyverseState;
  snapshot: AssistantSnapshot;
  profile: LifestyleProfile;
  lifestyleRisks: RiskFinding[];
  measurementRisks: RiskFinding[];
  wellness: WellnessFinding[];
  systems: SystemHealth[];
};

const NO_DATA =
  "I do not have any logged days or a body assessment to work from yet. Open **Daily Lifestyle Log** to add a day, and **Body Status** to record your baseline assessment, then ask me again.";

function answerBodyStatus(ctx: LocalContext): string {
  const { state, snapshot } = ctx;
  if (state.logs.length === 0 && !state.baseline) return NO_DATA;

  const m = snapshot.latestMeasurement;
  const b = state.baseline;
  const lines: string[] = ["### Current body status"];

  if (snapshot.dataRange) {
    lines.push(
      `Based on your records from ${formatLogDate(snapshot.dataRange.from!)} to ${formatLogDate(snapshot.dataRange.to!)} (${snapshot.loggedDays} logged day${snapshot.loggedDays === 1 ? "" : "s"}).`,
    );
  }

  lines.push("**Measured values (from your Body Status assessment)**");
  if (m) {
    lines.push(`- Weight: ${m.weightKg ?? "not recorded"} kg`);
    if (snapshot.bmi) lines.push(`- BMI: ${snapshot.bmi.value} — ${snapshot.bmi.band}`);
    if (m.bodyFatPct !== null) lines.push(`- Body fat: ${m.bodyFatPct}%`);
    if (m.restingHeartRate !== null) lines.push(`- Resting heart rate: ${m.restingHeartRate} bpm`);
    if (b && b.bloodPressure) lines.push(`- Blood pressure: ${b.bloodPressure}`);
  } else {
    lines.push("- No body measurements recorded yet. Add them in **Body Status**.");
  }

  lines.push("**Self-reported lifestyle (recent daily logs)**");
  const seven = snapshot.last7;
  if (seven.days > 0) {
    lines.push(
      `- Over the last ${seven.days} logged days: sleep ${h(seven.sleepAvg)}, steps ${steps(seven.stepsAvg)}/day, water ${l(seven.waterAvg)}, exercise ${min(seven.exerciseAvg)}, stress ${stress(seven.stressAvg)}.`,
    );
  } else {
    lines.push("- No lifestyle days logged yet.");
  }

  if (snapshot.overallScore !== null) {
    lines.push("", `**Overall lifestyle score:** ${snapshot.overallScore}/100 (most recent day).`);
  }

  const improving = getTrendSummary(state.logs, state.targets).filter(
    (t) => t.direction !== "flat",
  );
  if (improving.length > 0) {
    lines.push(
      "",
      `**Trending:** ${improving
        .slice(0, 4)
        .map((t) => `${t.metric} ${t.direction === "up" ? "up" : "down"} ${t.changePct}%`)
        .join(", ")}.`,
    );
  }

  lines.push(
    "",
    "_Measured values come from your assessment; lifestyle figures are self-reported daily logs. This is educational and is not a diagnosis._",
  );
  return lines.join("\n");
}

function answerSleep(ctx: LocalContext, question: string): string {
  const { state } = ctx;
  if (state.logs.length === 0) return NO_DATA;
  const last = getLatestLog(state.logs)!;
  const wantsYesterday = /yesterday|last night/i.test(question);

  const target = state.targets.sleepHours;
  const lines: string[] = ["### Sleep"];

  if (wantsYesterday) {
    const sorted = [...state.logs].sort((a, b) => a.date.localeCompare(b.date));
    const previous = sorted[sorted.length - 2];
    const lastTime = dayTime(last.date);
    // Look for a log dated exactly one day before the most recent logged day.
    const yesterday = previous && lastTime - dayTime(previous.date) <= DAY_MS ? previous : null;
    const log = yesterday ?? last;
    lines.push(
      `Your log for ${formatLogDate(log.date)} recorded **${h(log.sleepHours)}** of sleep, against a target of ${h(target)}.`,
    );
    if (log.sleepHours < target) {
      lines.push(
        `- That is ${(target - log.sleepHours).toFixed(1)} h below target.`,
        "- Short sleep is associated with lower recovery and daytime focus.",
      );
    } else {
      lines.push("- That meets your sleep target — good for recovery and focus.");
    }
  } else {
    lines.push(
      `Most recent logged day (${formatLogDate(last.date)}): **${h(last.sleepHours)}** (target ${h(target)}).`,
    );
  }

  const seven = ctx.snapshot.last7;
  lines.push(
    "",
    `Over the last ${seven.days || 0} logged day(s): average ${h(seven.sleepAvg)}.`,
    "",
    "_Sleep duration is self-reported. This is educational, not a medical assessment._",
  );
  return lines.join("\n");
}

function answerSteps(ctx: LocalContext): string {
  const { state, snapshot } = ctx;
  if (state.logs.length === 0) return NO_DATA;
  const seven = snapshot.last7;
  const target = state.targets.steps;
  const onTarget = recentWindow(state.logs, 7).filter((log) => log.steps >= target).length;
  return [
    "### Steps this week",
    `Across your last ${seven.days} logged day(s) (${seven.from ? formatLogDate(seven.from) : "—"} to ${seven.to ? formatLogDate(seven.to) : "—"}):`,
    `- Total steps: **${steps(seven.stepsTotal)}**`,
    `- Daily average: **${steps(seven.stepsAvg)}** (target ${target.toLocaleString()}/day)`,
    `- Days at or above target: **${onTarget} of ${seven.days}**`,
    "",
    seven.stepsAvg !== null && seven.stepsAvg < target
      ? "Your weekly average is below target — adding a 15–20 minute walk most days is a practical way to close the gap."
      : "Your weekly average meets your step target — consistent movement supports cardiovascular and skeletal health.",
    "",
    "_Steps are self-reported daily logs._",
  ].join("\n");
}

function answerSleepTrend(ctx: LocalContext): string {
  const trend = getTrendSummary(ctx.state.logs, ctx.state.targets).find(
    (t) => t.metric === "Sleep",
  );
  if (!trend) {
    return "### Sleep trend\nI need at least 4 logged days to compare recent sleep with the days before. Keep logging and ask again.";
  }
  const dir =
    trend.direction === "up"
      ? "improving"
      : trend.direction === "down"
        ? "declining"
        : "holding steady";
  return [
    "### Is my sleep improving?",
    `Comparing your last 3 logged days with the 3 before that, sleep is **${dir}**${trend.direction === "flat" ? "" : ` (${trend.changePct}% change)`}.`,
    `Recent 7-day average: **${h(ctx.snapshot.last7.sleepAvg)}**.`,
    "",
    trend.direction === "down"
      ? "A downward move may reflect shorter sleep opportunities. A consistent bedtime is the most reliable lever."
      : trend.direction === "up"
        ? "That direction supports recovery and cognitive function — consistency is what compounds."
        : "Sleep looks stable. If you want it higher, shifting bedtime 15 minutes earlier is a gentle start.",
    "",
    "_Trends compare self-reported sleep records over time._",
  ].join("\n");
}

function answerCompareMeasurements(ctx: LocalContext): string {
  const { state, snapshot } = ctx;
  const first = snapshot.baselineMeasurement;
  const latest = snapshot.latestMeasurement;
  if (!first || !latest) {
    return [
      "### Baseline vs current measurements",
      "I do not have both an initial and a current measurement to compare.",
      "- An **initial assessment** is saved from the Body Status baseline form.",
      "- A **current measurement** is saved from the progress tracking section on the same page.",
    ].join("\n");
  }
  if (first.date === latest.date) {
    return `### Baseline vs current measurements\nYour only recorded measurement is from ${formatLogDate(latest.date)}; add a newer one to compare progress.`;
  }

  const rows: string[] = ["| Metric | Initial | Current | Change |", "| --- | --- | --- | --- |"];
  const metrics: { label: string; key: Exclude<keyof MeasurementEntry, "date"> }[] = [
    { label: "Weight (kg)", key: "weightKg" },
    { label: "Waist (cm)", key: "waistCm" },
    { label: "Chest (cm)", key: "chestCm" },
    { label: "Hips (cm)", key: "hipsCm" },
    { label: "Body fat (%)", key: "bodyFatPct" },
    { label: "Resting HR (bpm)", key: "restingHeartRate" },
  ];
  for (const metric of metrics) {
    const from = first[metric.key];
    const to = latest[metric.key];
    if (from === null && to === null) continue;
    const change = from !== null && to !== null ? (to - from).toFixed(1) : "—";
    rows.push(`| ${metric.label} | ${from ?? "—"} | ${to ?? "—"} | ${change} |`);
  }

  return [
    "### Baseline vs current measurements",
    `Initial: ${formatLogDate(first.date)} · Current: ${formatLogDate(latest.date)}`,
    ...rows,
    "",
    "_These are measured values you recorded. Changes are informational and not a medical assessment._",
  ].join("\n");
}

function windowTable(ctx: LocalContext, days: number): string {
  const summary = days === 7 ? ctx.snapshot.last7 : ctx.snapshot.last30;
  const targets = ctx.state.targets;
  const window = recentWindow(ctx.state.logs, days);
  const onTarget = (pick: (log: DailyLog) => number, target: number) =>
    window.filter((log) => pick(log) >= target).length;

  if (summary.days === 0) return NO_DATA;

  const rows = [
    "| Metric | Average | Target | Days on target |",
    "| --- | --- | --- | --- |",
    `| Sleep (h) | ${summary.sleepAvg?.toFixed(1) ?? "—"} | ${targets.sleepHours.toFixed(1)} | ${onTarget((log) => log.sleepHours, targets.sleepHours)} / ${summary.days} |`,
    `| Steps | ${steps(summary.stepsAvg)} | ${targets.steps.toLocaleString()} | ${onTarget((log) => log.steps, targets.steps)} / ${summary.days} |`,
    `| Water (L) | ${summary.waterAvg?.toFixed(1) ?? "—"} | ${targets.waterLiters.toFixed(1)} | ${onTarget((log) => log.waterLiters, targets.waterLiters)} / ${summary.days} |`,
    `| Exercise (min) | ${summary.exerciseAvg?.toFixed(0) ?? "—"} | ${targets.exerciseMinutes} | ${onTarget((log) => log.exerciseMinutes, targets.exerciseMinutes)} / ${summary.days} |`,
    `| Stress (/10) | ${summary.stressAvg?.toFixed(1) ?? "—"} | ≤ 5 | ${window.filter((log) => log.stressLevel <= 5).length} / ${summary.days} |`,
    `| Screen time (h) | ${summary.screenAvg?.toFixed(1) ?? "—"} | ≤ 5 | ${window.filter((log) => log.screenTimeHours <= 5).length} / ${summary.days} |`,
  ];

  const trends = getTrendSummary(ctx.state.logs, targets).filter((t) => t.direction !== "flat");
  const trendLine =
    trends.length > 0
      ? `**Trends:** ${trends.map((t) => `${t.metric} ${t.direction === "up" ? "↑" : "↓"}${t.changePct}%`).join(", ")}.`
      : "**Trends:** not enough history to compute movement yet.";

  return [
    `### Summary of your last ${days} days`,
    `${summary.from ? formatLogDate(summary.from) : "—"} to ${summary.to ? formatLogDate(summary.to) : "—"} · ${summary.days} logged day(s).`,
    ...rows,
    "",
    trendLine,
    "",
    `**Positive:** ${ctx.wellness.length} healthy pattern(s) sustained. **Attention:** ${ctx.lifestyleRisks.filter((r) => r.severity === "attention").length} pattern(s) needing attention.`,
    "",
    "_All lifestyle figures are self-reported daily logs; this is educational, not a diagnosis._",
  ].join("\n");
}

function answerRisks(ctx: LocalContext): string {
  const risks = [...ctx.lifestyleRisks, ...ctx.measurementRisks];
  if (risks.length === 0) {
    return "### Health risks\nNo concerning lifestyle patterns were detected across your logged history. Keep logging so this stays accurate.";
  }
  const lines = ["### Health risks associated with your records"];
  for (const risk of risks) {
    const duration =
      risk.basis === "lifestyle"
        ? `${risk.daysFlagged}/${risk.totalDays} logged days`
        : "measured value";
    lines.push(
      "",
      `**${risk.title}** — _${SEVERITY_LABEL[risk.severity]}_ (${risk.category})`,
      `- Pattern: ${duration}`,
      `- Why it matters: ${risk.evidence}`,
      `- Possible long-term link: ${risk.longTerm}`,
      `- Suggested improvement: ${risk.recommendation}`,
    );
  }
  lines.push(
    "",
    "_These are evidence-based lifestyle associations, not a diagnosis. Speak with a professional about your own health._",
  );
  return lines.join("\n");
}

function answerWellness(ctx: LocalContext): string {
  if (ctx.wellness.length === 0) {
    return "### Positive health habits\nI have not detected a sustained healthy pattern yet. Meeting your daily targets on at least 30% of logged days will surface one here.";
  }
  const lines = ["### Positive health habits"];
  for (const finding of ctx.wellness) {
    lines.push(
      "",
      `**${finding.title}** — met on ${Math.round(finding.ratio * 100)}% of logged days (${finding.daysMet}/${finding.totalDays}).`,
      `- Benefit: ${finding.benefit}`,
      `- Keep it up: ${finding.maintain}`,
    );
  }
  return lines.join("\n");
}

function answerSystems(ctx: LocalContext): string {
  const flagged = ctx.systems.filter((system) => system.score < 60);
  const lines = ["### Body systems related to your lifestyle"];
  for (const system of ctx.systems) {
    lines.push(
      "",
      `**${system.systemName} system** — lifestyle influence score ${system.score}/100`,
      `- Positives: ${system.positiveInfluences.slice(0, 2).join(" ") || "None recorded yet."}`,
      `- Watch: ${system.potentialRisks.slice(0, 2).join(" ") || "No lifestyle-related risk detected."}`,
    );
  }
  if (flagged.length > 0) {
    lines.push(
      "",
      `The systems with the lowest influence score are: ${flagged.map((s) => s.systemName).join(", ")}. Improving the connected habits above would lift them first.`,
    );
  }
  return lines.join("\n");
}

function answerImprove(ctx: LocalContext): string {
  const last = getLatestLog(ctx.state.logs);
  const areas = last ? getImprovementAreas(last, ctx.state.targets) : [];
  const recs = [...ctx.lifestyleRisks].sort((a, b) => b.ratio - a.ratio).slice(0, 3);
  const lines = ["### How you can improve"];
  if (areas.length === 0 && recs.length === 0) {
    return "### How you can improve\nYour recent days already meet your targets — keep the routine steady and re-check after a week of new logs.";
  }
  if (areas.length > 0) {
    lines.push("", "**Below target right now**");
    for (const area of areas) lines.push(`- ${area.label}: ${area.detail}`);
  }
  if (recs.length > 0) {
    lines.push("", "**Highest-impact suggestions from your patterns**");
    for (const risk of recs) lines.push(`- ${risk.title}: ${risk.recommendation}`);
  }
  lines.push("", "_Small, consistent changes compound; this guidance is educational only._");
  return lines.join("\n");
}

/* ---- Website / feature help ------------------------------------- */

const HELP_MEASUREMENTS = [
  "### Updating your body measurements",
  "1. Open **Body Status** from the sidebar.",
  "2. If you have not yet, fill the **baseline assessment** (age, height, weight, resting heart rate, blood pressure) and save it.",
  "3. To track change over time, use the **progress tracking** section at the bottom and save today's measurements.",
  "4. BODYVERSE stores a dated snapshot each time, so you can compare your initial assessment with your latest values.",
].join("\n");

const HELP_DIGITAL_TWIN = [
  "### How the Digital Twin works",
  "1. Open **My Digital Twin** from the sidebar.",
  "2. The 3D model shows the six body systems: Nervous, Cardiovascular, Respiratory, Muscular, Skeletal and Digestive.",
  "3. Click a system (or use the system list) to highlight it and read how your recent lifestyle inputs connect to it.",
  "4. System colours match the rest of the app, so the same colour follows that system everywhere.",
].join("\n");

const HELP_SYSTEMS =
  "### The six body systems\nOpening **My Digital Twin** lets you explore each system. For example, the **Nervous system** covers the brain, focus and rest; it is most influenced by sleep, screen time and stress. The others are Cardiovascular (heart, circulation — driven by steps, exercise and water), Respiratory (lungs, breathing — exercise and steps), Muscular (strength and recovery — exercise and sleep), Skeletal (bones and daily movement — steps and exercise) and Digestive (meals, water and routine).";

const HELP_EXPORT = [
  "### Exporting your reports",
  "1. Open **Trends & Reports** from the sidebar.",
  "2. Choose **Export report**.",
  "3. Pick a date range and select the reports you want, then export.",
  "4. Reports download as PDF, CSV, XLSX or JSON and contain your real logged data only.",
].join("\n");

const HELP_PROGRESS = [
  "### Finding your progress",
  "- **Dashboard** shows your latest day, weekly steps and habit completion.",
  "- **Trends & Reports** shows how each metric is moving over time.",
  "- **Body Status → progress tracking** compares your baseline with your latest body measurements.",
  "- **Future Health** shows risk and wellness patterns across your history.",
].join("\n");

const HELP_FUTURE_HEALTH = [
  "### How Future Health works",
  "1. Open **Future Health** from the sidebar.",
  "2. Section **A** lists potential health risks from unhealthy patterns; section **B** lists positive health indicators from healthy habits.",
  "3. **Six Body Systems Insights** show how your habits influence each system.",
  "4. The **Scenario Simulator** lets you explore hypothetical changes and see an educational projection — never a medical prediction.",
].join("\n");

const HELP_DAILY_LOG = [
  "### Logging a day",
  "1. Open **Daily Lifestyle Log** from the sidebar.",
  "2. Enter sleep, steps, water, exercise, screen time, stress and any nutrition notes.",
  "3. Save the entry — it is added to your **Recent entries** and used across every BODYVERSE analysis.",
].join("\n");

/* ---- Intent matching -------------------------------------------- */

type Intent = {
  id: string;
  test: (q: string) => boolean;
  run: (ctx: LocalContext, q: string) => string;
};

const INTENTS: Intent[] = [
  {
    id: "help-measurements",
    test: (q) =>
      /(how|where).*(update|add|change|edit|record).*(measurement|weight|body)/i.test(q) ||
      /measurement.*(update|add|change|edit)/i.test(q),
    run: () => HELP_MEASUREMENTS,
  },
  { id: "help-digital-twin", test: (q) => /digital twin/i.test(q), run: () => HELP_DIGITAL_TWIN },
  {
    id: "help-systems-definition",
    test: (q) =>
      /(what is|explain|tell me about).*(nervous|cardiovascular|respiratory|muscular|skeletal|digestive|body system)/i.test(
        q,
      ),
    run: () => HELP_SYSTEMS,
  },
  {
    id: "help-export",
    test: (q) => /(export|download).*(report|data|pdf|csv)|report.*(export|download)/i.test(q),
    run: () => HELP_EXPORT,
  },
  {
    id: "help-progress",
    test: (q) =>
      /(where|how).*(find|see|view).*(progress|weekly|monthly)/i.test(q) ||
      /weekly progress|monthly progress/i.test(q),
    run: () => HELP_PROGRESS,
  },
  {
    id: "help-future-health",
    test: (q) => /future health/i.test(q),
    run: () => HELP_FUTURE_HEALTH,
  },
  {
    id: "help-daily-log",
    test: (q) => /(how|where).*(log|record|track).*(day|habit|lifestyle)/i.test(q),
    run: () => HELP_DAILY_LOG,
  },
  {
    id: "sleep-trend",
    test: (q) =>
      /sleep.*(improv|better|worse|trend|getting)/i.test(q) || /(improv|trend).*(sleep)/i.test(q),
    run: (ctx) => answerSleepTrend(ctx),
  },
  { id: "sleep", test: (q) => /sleep|slept/i.test(q), run: (ctx, q) => answerSleep(ctx, q) },
  { id: "steps-week", test: (q) => /step/i.test(q), run: (ctx) => answerSteps(ctx) },
  {
    id: "compare-measurements",
    test: (q) => /compare/i.test(q) || /(initial|baseline).*(assessment|measurement)/i.test(q),
    run: (ctx) => answerCompareMeasurements(ctx),
  },
  {
    id: "summary-30",
    test: (q) => /(30|thirty).*(day|month)|last month|monthly summary/i.test(q),
    run: (ctx) => windowTable(ctx, 30),
  },
  {
    id: "summary-7",
    test: (q) => /(7|seven).*(day|week)|this week|last week|analy[sz]e/i.test(q),
    run: (ctx) => windowTable(ctx, 7),
  },
  {
    id: "risks",
    test: (q) => /(unhealthy|risk|bad habit|concerning|problem)/i.test(q),
    run: (ctx) => answerRisks(ctx),
  },
  {
    id: "wellness",
    test: (q) => /(positive|good habit|healthy habit|strength|benefit)/i.test(q),
    run: (ctx) => answerWellness(ctx),
  },
  { id: "systems-related", test: (q) => /system/i.test(q), run: (ctx) => answerSystems(ctx) },
  {
    id: "body-status",
    test: (q) => /(body status|current body|my status|overall|how am i)/i.test(q),
    run: (ctx) => answerBodyStatus(ctx),
  },
  {
    id: "improve",
    test: (q) => /(improv|recommend|suggest|advice|better|tip)/i.test(q),
    run: (ctx) => answerImprove(ctx),
  },
];

const FALLBACK = [
  "I can answer questions about your own BODYVERSE data and the app. For example:",
  "- **Your data:** “What is my current body status?”, “How many hours did I sleep yesterday?”, “Analyze my last 7 days.”",
  "- **Patterns:** “What are my unhealthy lifestyle patterns?”, “What are my positive health habits?”",
  "- **Systems:** “Which body systems are related to my lifestyle patterns?”",
  "- **App help:** “How do I export my reports?”, “How does the Digital Twin work?”",
  "",
  "_I am an educational fitness and lifestyle assistant, not a doctor._",
].join("\n");

export type LocalAnswer = { intent: string; text: string };

/** Deterministically answers from the user's real records — no invented values. */
export function answerLocally(state: BodyverseState, question: string): LocalAnswer {
  const snapshot = buildDataSnapshot(state);
  const ctx: LocalContext = {
    state,
    snapshot,
    profile: getCurrentProfile(state.logs),
    lifestyleRisks: snapshot.lifestyleRisks,
    measurementRisks: snapshot.measurementRisks,
    wellness: snapshot.wellness,
    systems: snapshot.systems,
  };

  const intent = INTENTS.find((candidate) => candidate.test(question));
  if (!intent) return { intent: "fallback", text: FALLBACK };
  return { intent: intent.id, text: intent.run(ctx, question) };
}

/* ------------------------------------------------------------------ */
/* LLM prompt (used only by the secure server function)                */
/* ------------------------------------------------------------------ */

export const ASSISTANT_SYSTEM_PROMPT = [
  "You are the BODYVERSE AI Assistant: an educational health, fitness and lifestyle assistant for one user.",
  "You help the user understand their OWN BODYVERSE records and how to use the BODYVERSE app.",
  "",
  "Hard rules:",
  "- Use ONLY the data provided in the user data snapshot. Never invent measurements or statistics.",
  "- If a value is missing, say it is not recorded. Do not estimate one.",
  "- Distinguish measured values (body assessment) from self-reported values (daily logs).",
  "- Never diagnose a disease and never claim certainty about the future. Say 'associated with' or 'may support', not 'will cause'.",
  "- If the user reports concerning symptoms or alarming measurements, advise them to consult a healthcare professional.",
  "- Keep answers concise and structured: a short heading, bullets, and a table when a comparison helps.",
  "- Always explain the reason behind a risk or benefit.",
  "",
  "You know the BODYVERSE app: Dashboard, My Digital Twin, Daily Lifestyle Log, Body Status (baseline + progress), AI Body Insights, Future Health, Trends & Reports (export), Goals and Settings. Give concrete step-by-step navigation when asked how to use the app.",
].join("\n");

export function buildSnapshotText(snapshot: AssistantSnapshot): string {
  return JSON.stringify(snapshot, null, 0);
}
