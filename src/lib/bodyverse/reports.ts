import {
  BODY_SYSTEMS,
  computeBmi,
  formatHours,
  getBaselineMeasurement,
  getBmiBand,
  getLatestMeasurement,
  type BaselineProfile,
  type BodyverseState,
  type DailyLog,
  type MeasurementEntry,
  type PersonalTargets,
} from "./data";
import {
  getImprovementAreas,
  getNarrativeInsights,
  getOverallScore,
  getSystemAnalysis,
  getTrendSummary,
  type Severity,
} from "./insights";

/* ------------------------------------------------------------------ */
/* Report model                                                        */
/* ------------------------------------------------------------------ */

export type ReportId =
  | "body-status"
  | "baseline"
  | "daily-lifestyle"
  | "sleep"
  | "activity"
  | "nutrition-hydration"
  | "stress"
  | "systems"
  | "ai-insights"
  | "progress";

export type ReportCatalogEntry = {
  id: ReportId;
  title: string;
  description: string;
};

export const REPORT_CATALOG: ReportCatalogEntry[] = [
  {
    id: "body-status",
    title: "Current Body Status Report",
    description: "Baseline measurements combined with recent lifestyle data.",
  },
  {
    id: "baseline",
    title: "Initial Body Assessment Report",
    description: "Your original assessment: age, height, weight and body metrics.",
  },
  {
    id: "daily-lifestyle",
    title: "Daily Lifestyle Report",
    description: "Every logged day: sleep, steps, water, exercise, screen and stress.",
  },
  {
    id: "sleep",
    title: "Sleep Analysis Report",
    description: "Sleep duration against your personal target.",
  },
  {
    id: "activity",
    title: "Physical Activity and Steps Report",
    description: "Steps and exercise minutes with target comparisons.",
  },
  {
    id: "nutrition-hydration",
    title: "Nutrition and Hydration Report",
    description: "Water intake and logged meals.",
  },
  {
    id: "stress",
    title: "Stress Analysis Report",
    description: "Stress readings alongside screen time.",
  },
  {
    id: "systems",
    title: "Six Body Systems Analysis Report",
    description: "Nervous, cardiovascular, respiratory, muscular, skeletal, digestive.",
  },
  {
    id: "ai-insights",
    title: "AI Body Insights Report",
    description: "Pattern-based insights and trend summaries.",
  },
  {
    id: "progress",
    title: "Weekly and Monthly Progress Report",
    description: "Baseline versus latest body measurements.",
  },
];

export type ReportStat = { label: string; value: string };

export type ReportBlock =
  | { kind: "stats"; items: ReportStat[] }
  | { kind: "text"; text: string }
  | { kind: "bullets"; items: string[] }
  | { kind: "table"; columns: string[]; rows: string[][] }
  | { kind: "bars"; title: string; unit: string; bars: { label: string; value: number }[] };

export type ReportSection = { id: string; title: string; blocks: ReportBlock[] };

export type ReportDoc = {
  id: ReportId;
  title: string;
  description: string;
  generatedAt: string;
  dateFrom: string;
  dateTo: string;
  sections: ReportSection[];
};

export const REPORT_DISCLAIMER =
  "BODYVERSE reports summarise your own logged data and measurements to show general wellbeing patterns. They are informational only and are not a medical diagnosis. Missing values are shown as “—” and are never estimated.";

/* ------------------------------------------------------------------ */
/* Small helpers                                                       */
/* ------------------------------------------------------------------ */

const DASH = "—";

function num(value: number | null | undefined, digits = 1, unit = ""): string {
  if (value === null || value === undefined || !Number.isFinite(value)) return DASH;
  return `${value.toFixed(digits)}${unit}`;
}

function text(value: string | null | undefined): string {
  const trimmed = (value ?? "").trim();
  return trimmed.length > 0 ? trimmed : DASH;
}

function average(values: number[]): number | null {
  if (values.length === 0) return null;
  return values.reduce((sum, value) => sum + value, 0) / values.length;
}

function pct(part: number, whole: number): string {
  if (whole <= 0) return DASH;
  return `${Math.round((part / whole) * 100)}%`;
}

function severityLabel(severity: Severity): string {
  if (severity === "attention") return "Needs attention";
  if (severity === "watch") return "Worth watching";
  return "On track";
}

function directionLabel(direction: "up" | "down" | "flat"): string {
  if (direction === "up") return "Trending up";
  if (direction === "down") return "Trending down";
  return "Stable";
}

function todayIso(): string {
  return new Date().toISOString().slice(0, 10);
}

export function filterLogsByRange(logs: DailyLog[], dateFrom: string, dateTo: string): DailyLog[] {
  return logs
    .filter((log) => (dateFrom ? log.date >= dateFrom : true))
    .filter((log) => (dateTo ? log.date <= dateTo : true))
    .sort((a, b) => a.date.localeCompare(b.date));
}

function filterMeasurementsByRange(
  measurements: MeasurementEntry[],
  dateFrom: string,
  dateTo: string,
): MeasurementEntry[] {
  return measurements
    .filter((entry) => (dateFrom ? entry.date >= dateFrom : true))
    .filter((entry) => (dateTo ? entry.date <= dateTo : true))
    .sort((a, b) => a.date.localeCompare(b.date));
}

type BuildContext = {
  logs: DailyLog[];
  targets: PersonalTargets;
  baseline: BaselineProfile | null;
  measurements: MeasurementEntry[];
  dateFrom: string;
  dateTo: string;
  generatedAt: string;
};

const NO_LOGS_SECTION: ReportSection = {
  id: "no-data",
  title: "Data availability",
  blocks: [
    {
      kind: "text",
      text: "No lifestyle records were available for the selected date range. Add entries in the Daily Lifestyle Log to populate this report.",
    },
  ],
};

/* ------------------------------------------------------------------ */
/* Measurements helper (baseline static + latest dynamic)              */
/* ------------------------------------------------------------------ */

function currentMeasurementRows(
  baseline: BaselineProfile | null,
  measurements: MeasurementEntry[],
): string[][] {
  const latest = getLatestMeasurement(measurements);
  const weight = latest?.weightKg ?? baseline?.weightKg ?? null;
  const waist = latest?.waistCm ?? baseline?.waistCm ?? null;
  const chest = latest?.chestCm ?? baseline?.chestCm ?? null;
  const hips = latest?.hipsCm ?? baseline?.hipsCm ?? null;
  const bodyFat = latest?.bodyFatPct ?? baseline?.bodyFatPct ?? null;
  const restingHr = latest?.restingHeartRate ?? baseline?.restingHeartRate ?? null;
  const height = baseline?.heightCm ?? null;
  const bmi = computeBmi(height, weight);

  const rows: string[][] = [];
  const push = (label: string, value: string) => {
    if (value !== DASH) rows.push([label, value]);
  };

  push(
    "Age",
    baseline?.age !== null && baseline?.age !== undefined ? `${baseline.age} years` : DASH,
  );
  push("Gender", text(baseline?.gender));
  push("Height", num(height, 0, " cm"));
  push("Weight", num(weight, 1, " kg"));
  push("BMI", bmi !== null ? `${num(bmi, 1)} (${getBmiBand(bmi).label})` : DASH);
  push("Waist", num(waist, 0, " cm"));
  push("Chest", num(chest, 0, " cm"));
  push("Hips", num(hips, 0, " cm"));
  push("Body fat", num(bodyFat, 1, " %"));
  push("Resting heart rate", num(restingHr, 0, " bpm"));
  push("Blood pressure", text(baseline?.bloodPressure));
  push("Fitness level", baseline ? baseline.fitnessLevel : DASH);

  return rows;
}

/* ------------------------------------------------------------------ */
/* Individual report builders                                          */
/* ------------------------------------------------------------------ */

function buildBodyStatus(ctx: BuildContext): ReportSection[] {
  const latest = ctx.logs[ctx.logs.length - 1];
  const bmi = computeBmi(ctx.baseline?.heightCm ?? null, ctx.baseline?.weightKg ?? null);
  const score = latest ? getOverallScore(latest, ctx.targets) : null;
  const measurementRows = currentMeasurementRows(ctx.baseline, ctx.measurements);

  const sections: ReportSection[] = [];

  sections.push({
    id: "overview",
    title: "Current overview",
    blocks: [
      {
        kind: "stats",
        items: [
          { label: "Body score (latest day)", value: score !== null ? `${score} / 100` : DASH },
          { label: "BMI", value: bmi !== null ? num(bmi, 1) : DASH },
          { label: "BMI range", value: bmi !== null ? getBmiBand(bmi).label : DASH },
          {
            label: "Weight",
            value: num(
              getLatestMeasurement(ctx.measurements)?.weightKg ?? ctx.baseline?.weightKg ?? null,
              1,
              " kg",
            ),
          },
          {
            label: "Resting HR",
            value: num(
              getLatestMeasurement(ctx.measurements)?.restingHeartRate ??
                ctx.baseline?.restingHeartRate ??
                null,
              0,
              " bpm",
            ),
          },
          { label: "Days of data", value: `${ctx.logs.length}` },
        ],
      },
    ],
  });

  if (measurementRows.length > 0) {
    sections.push({
      id: "measurements",
      title: "Current body measurements",
      blocks: [{ kind: "table", columns: ["Metric", "Value"], rows: measurementRows }],
    });
  } else {
    sections.push({
      id: "measurements",
      title: "Current body measurements",
      blocks: [
        {
          kind: "text",
          text: "No baseline assessment or body measurements have been recorded yet. Complete the My Current Body Status assessment to populate this report.",
        },
      ],
    });
  }

  if (latest) {
    sections.push({
      id: "lifestyle",
      title: "Latest lifestyle snapshot",
      blocks: [
        {
          kind: "text",
          text: `Most recent log (${latest.date}): sleep ${formatHours(latest.sleepHours)}, steps ${latest.steps.toLocaleString()}, water ${num(latest.waterLiters, 1, " L")}, exercise ${latest.exerciseMinutes} min, screen ${num(latest.screenTimeHours, 1, " h")}, stress ${latest.stressLevel}/10.`,
        },
      ],
    });

    const areas = getImprovementAreas(latest, ctx.targets);
    sections.push({
      id: "improvements",
      title: "Areas needing improvement",
      blocks:
        areas.length > 0
          ? [{ kind: "bullets", items: areas.map((area) => `${area.label}: ${area.detail}`) }]
          : [
              {
                kind: "text",
                text: "Your logged habits are currently meeting your personal targets.",
              },
            ],
    });
  } else {
    sections.push(NO_LOGS_SECTION);
  }

  return sections;
}

function buildBaseline(ctx: BuildContext): ReportSection[] {
  if (!ctx.baseline) {
    return [
      {
        id: "baseline",
        title: "Initial body assessment",
        blocks: [
          {
            kind: "text",
            text: "No initial body assessment has been recorded yet. Complete the My Current Body Status assessment to create your baseline.",
          },
        ],
      },
    ];
  }

  const b = ctx.baseline;
  const bmi = computeBmi(b.heightCm, b.weightKg);

  const rows: string[][] = [];
  const push = (label: string, value: string) => {
    if (value !== DASH) rows.push([label, value]);
  };
  push("Age", b.age !== null ? `${b.age} years` : DASH);
  push("Gender", text(b.gender));
  push("Height", num(b.heightCm, 0, " cm"));
  push("Weight", num(b.weightKg, 1, " kg"));
  push("BMI", bmi !== null ? num(bmi, 1) : DASH);
  push("Waist", num(b.waistCm, 0, " cm"));
  push("Chest", num(b.chestCm, 0, " cm"));
  push("Hips", num(b.hipsCm, 0, " cm"));
  push("Body fat", num(b.bodyFatPct, 1, " %"));
  push("Resting heart rate", num(b.restingHeartRate, 0, " bpm"));
  push("Blood pressure", text(b.bloodPressure));
  push("Fitness level", b.fitnessLevel);

  return [
    {
      id: "baseline-summary",
      title: "Assessment summary",
      blocks: [
        {
          kind: "stats",
          items: [
            { label: "Assessed on", value: b.createdAt ? b.createdAt.slice(0, 10) : DASH },
            { label: "Age", value: b.age !== null ? `${b.age}` : DASH },
            { label: "Height", value: num(b.heightCm, 0, " cm") },
            { label: "Weight", value: num(b.weightKg, 1, " kg") },
            { label: "BMI", value: bmi !== null ? num(bmi, 1) : DASH },
            { label: "Fitness level", value: b.fitnessLevel },
          ],
        },
      ],
    },
    {
      id: "baseline-details",
      title: "Recorded assessment details",
      blocks: [{ kind: "table", columns: ["Field", "Value"], rows }],
    },
  ];
}

function buildDailyLifestyle(ctx: BuildContext): ReportSection[] {
  if (ctx.logs.length === 0) return [NO_LOGS_SECTION];
  const rows = ctx.logs.map((log) => [
    log.date,
    num(log.sleepHours, 1),
    log.steps.toLocaleString(),
    num(log.waterLiters, 1),
    `${log.exerciseMinutes}`,
    num(log.screenTimeHours, 1),
    `${log.stressLevel}`,
    text(log.nutritionNotes),
  ]);

  return [
    {
      id: "daily-summary",
      title: "Range summary",
      blocks: [
        {
          kind: "stats",
          items: [
            {
              label: "Days logged",
              value: `${ctx.logs.length} (${ctx.logs[0]?.date} → ${ctx.logs[ctx.logs.length - 1]?.date})`,
            },
            {
              label: "Avg sleep",
              value: formatHours(average(ctx.logs.map((l) => l.sleepHours)) ?? 0),
            },
            {
              label: "Avg steps",
              value: Math.round(average(ctx.logs.map((l) => l.steps)) ?? 0).toLocaleString(),
            },
            {
              label: "Avg water",
              value: num(average(ctx.logs.map((l) => l.waterLiters)), 1, " L"),
            },
            {
              label: "Avg exercise",
              value: `${Math.round(average(ctx.logs.map((l) => l.exerciseMinutes)) ?? 0)} min`,
            },
            {
              label: "Avg stress",
              value: `${num(average(ctx.logs.map((l) => l.stressLevel)), 1)} / 10`,
            },
          ],
        },
      ],
    },
    {
      id: "daily-table",
      title: "Daily lifestyle records",
      blocks: [
        {
          kind: "table",
          columns: [
            "Date",
            "Sleep (h)",
            "Steps",
            "Water (L)",
            "Exercise (min)",
            "Screen (h)",
            "Stress",
            "Nutrition",
          ],
          rows,
        },
      ],
    },
  ];
}

function buildSleep(ctx: BuildContext): ReportSection[] {
  if (ctx.logs.length === 0) return [NO_LOGS_SECTION];
  const sleeps = ctx.logs.map((l) => l.sleepHours);
  const belowTarget = ctx.logs.filter((l) => l.sleepHours < ctx.targets.sleepHours).length;

  return [
    {
      id: "sleep-summary",
      title: "Sleep summary",
      blocks: [
        {
          kind: "stats",
          items: [
            { label: "Average sleep", value: formatHours(average(sleeps) ?? 0) },
            { label: "Personal target", value: formatHours(ctx.targets.sleepHours) },
            { label: "Shortest night", value: formatHours(Math.min(...sleeps)) },
            { label: "Longest night", value: formatHours(Math.max(...sleeps)) },
            { label: "Nights below target", value: `${belowTarget} of ${ctx.logs.length}` },
            {
              label: "Nights meeting target",
              value: pct(ctx.logs.length - belowTarget, ctx.logs.length),
            },
          ],
        },
      ],
    },
    {
      id: "sleep-chart",
      title: "Sleep by day",
      blocks: [
        {
          kind: "bars",
          title: "Sleep hours per day",
          unit: "h",
          bars: ctx.logs.map((l) => ({
            label: l.date.slice(5),
            value: Number(l.sleepHours.toFixed(1)),
          })),
        },
        {
          kind: "table",
          columns: ["Date", "Sleep (h)", "Target (h)", "Difference (h)"],
          rows: ctx.logs.map((l) => [
            l.date,
            num(l.sleepHours, 1),
            num(ctx.targets.sleepHours, 1),
            num(Number((l.sleepHours - ctx.targets.sleepHours).toFixed(1)), 1),
          ]),
        },
      ],
    },
  ];
}

function buildActivity(ctx: BuildContext): ReportSection[] {
  if (ctx.logs.length === 0) return [NO_LOGS_SECTION];
  const steps = ctx.logs.map((l) => l.steps);
  const exercise = ctx.logs.map((l) => l.exerciseMinutes);
  const stepGoalDays = ctx.logs.filter((l) => l.steps >= ctx.targets.steps).length;
  const exerciseGoalDays = ctx.logs.filter(
    (l) => l.exerciseMinutes >= ctx.targets.exerciseMinutes,
  ).length;

  return [
    {
      id: "activity-summary",
      title: "Activity summary",
      blocks: [
        {
          kind: "stats",
          items: [
            { label: "Average steps", value: Math.round(average(steps) ?? 0).toLocaleString() },
            { label: "Step target", value: ctx.targets.steps.toLocaleString() },
            {
              label: "Total steps",
              value: steps.reduce((sum, value) => sum + value, 0).toLocaleString(),
            },
            { label: "Average exercise", value: `${Math.round(average(exercise) ?? 0)} min` },
            { label: "Days meeting step target", value: `${stepGoalDays} of ${ctx.logs.length}` },
            {
              label: "Days meeting exercise target",
              value: `${exerciseGoalDays} of ${ctx.logs.length}`,
            },
          ],
        },
      ],
    },
    {
      id: "activity-chart",
      title: "Steps by day",
      blocks: [
        {
          kind: "bars",
          title: "Steps per day",
          unit: "",
          bars: ctx.logs.map((l) => ({ label: l.date.slice(5), value: l.steps })),
        },
        {
          kind: "table",
          columns: ["Date", "Steps", "Exercise (min)", "Met step target"],
          rows: ctx.logs.map((l) => [
            l.date,
            l.steps.toLocaleString(),
            `${l.exerciseMinutes}`,
            l.steps >= ctx.targets.steps ? "Yes" : "No",
          ]),
        },
      ],
    },
  ];
}

function buildNutritionHydration(ctx: BuildContext): ReportSection[] {
  if (ctx.logs.length === 0) return [NO_LOGS_SECTION];
  const water = ctx.logs.map((l) => l.waterLiters);
  const waterGoalDays = ctx.logs.filter((l) => l.waterLiters >= ctx.targets.waterLiters).length;
  const mealDays = ctx.logs.filter((l) => l.nutritionNotes.trim().length > 0).length;

  return [
    {
      id: "hydration-summary",
      title: "Hydration & nutrition summary",
      blocks: [
        {
          kind: "stats",
          items: [
            { label: "Average water", value: num(average(water), 1, " L") },
            { label: "Hydration target", value: num(ctx.targets.waterLiters, 1, " L") },
            {
              label: "Days meeting hydration target",
              value: `${waterGoalDays} of ${ctx.logs.length}`,
            },
            { label: "Days with meals logged", value: `${mealDays} of ${ctx.logs.length}` },
            { label: "Days without meals logged", value: `${ctx.logs.length - mealDays}` },
          ],
        },
      ],
    },
    {
      id: "hydration-chart",
      title: "Water intake by day",
      blocks: [
        {
          kind: "bars",
          title: "Water litres per day",
          unit: "L",
          bars: ctx.logs.map((l) => ({
            label: l.date.slice(5),
            value: Number(l.waterLiters.toFixed(1)),
          })),
        },
        {
          kind: "table",
          columns: ["Date", "Water (L)", "Met target", "Nutrition notes"],
          rows: ctx.logs.map((l) => [
            l.date,
            num(l.waterLiters, 1),
            l.waterLiters >= ctx.targets.waterLiters ? "Yes" : "No",
            text(l.nutritionNotes),
          ]),
        },
      ],
    },
  ];
}

function buildStress(ctx: BuildContext): ReportSection[] {
  if (ctx.logs.length === 0) return [NO_LOGS_SECTION];
  const stress = ctx.logs.map((l) => l.stressLevel);
  const highStressDays = ctx.logs.filter((l) => l.stressLevel >= 7).length;
  const highScreenDays = ctx.logs.filter((l) => l.screenTimeHours >= 6).length;

  return [
    {
      id: "stress-summary",
      title: "Stress summary",
      blocks: [
        {
          kind: "stats",
          items: [
            { label: "Average stress", value: `${num(average(stress), 1)} / 10` },
            { label: "Peak stress", value: `${Math.max(...stress)} / 10` },
            { label: "High-stress days (≥7)", value: `${highStressDays} of ${ctx.logs.length}` },
            {
              label: "Avg screen time",
              value: num(average(ctx.logs.map((l) => l.screenTimeHours)), 1, " h"),
            },
            {
              label: "Days with long screen time (≥6h)",
              value: `${highScreenDays} of ${ctx.logs.length}`,
            },
          ],
        },
      ],
    },
    {
      id: "stress-chart",
      title: "Stress by day",
      blocks: [
        {
          kind: "bars",
          title: "Stress level per day",
          unit: "/10",
          bars: ctx.logs.map((l) => ({ label: l.date.slice(5), value: l.stressLevel })),
        },
        {
          kind: "table",
          columns: ["Date", "Stress", "Screen time (h)"],
          rows: ctx.logs.map((l) => [l.date, `${l.stressLevel}`, num(l.screenTimeHours, 1)]),
        },
      ],
    },
  ];
}

function buildSystems(ctx: BuildContext): ReportSection[] {
  const latest = ctx.logs[ctx.logs.length - 1];
  if (!latest) {
    return [
      {
        id: "systems",
        title: "Six body systems analysis",
        blocks: [
          {
            kind: "text",
            text: "No lifestyle records were available for the selected date range, so the six body systems analysis could not be calculated.",
          },
        ],
      },
    ];
  }

  const analysis = getSystemAnalysis(latest, ctx.targets, ctx.baseline);
  const counts = {
    attention: analysis.filter((a) => a.severity === "attention").length,
    watch: analysis.filter((a) => a.severity === "watch").length,
    good: analysis.filter((a) => a.severity === "good").length,
  };

  return [
    {
      id: "systems-summary",
      title: "System status summary",
      blocks: [
        {
          kind: "stats",
          items: [
            { label: "On track", value: `${counts.good}` },
            { label: "Worth watching", value: `${counts.watch}` },
            { label: "Needs attention", value: `${counts.attention}` },
            { label: "Based on", value: `Log of ${latest.date}` },
          ],
        },
      ],
    },
    {
      id: "systems-table",
      title: "System-by-system detail",
      blocks: [
        {
          kind: "table",
          columns: [
            "System",
            "Status",
            "Related lifestyle factors",
            "Possible influence",
            "Recommendation",
          ],
          rows: analysis.map((a) => [
            a.systemName,
            severityLabel(a.severity),
            a.lifestyleFactors.map((f) => `${f.label}: ${f.value}`).join("; "),
            a.influence,
            a.recommendation,
          ]),
        },
      ],
    },
  ];
}

function buildAiInsights(ctx: BuildContext): ReportSection[] {
  const latest = ctx.logs[ctx.logs.length - 1];
  if (!latest) return [NO_LOGS_SECTION];

  const narrative = getNarrativeInsights(latest, ctx.targets);
  const flagged = narrative.filter((n) => n.severity !== "good");
  const trends = getTrendSummary(ctx.logs, ctx.targets);
  const score = getOverallScore(latest, ctx.targets);

  const sections: ReportSection[] = [
    {
      id: "insights-summary",
      title: "Insight summary",
      blocks: [
        {
          kind: "stats",
          items: [
            { label: "Body score", value: `${score} / 100` },
            { label: "Flagged patterns", value: `${flagged.length}` },
            { label: "Systems reviewed", value: `${BODY_SYSTEMS.length}` },
            { label: "Based on", value: `Log of ${latest.date}` },
          ],
        },
      ],
    },
    {
      id: "insights-list",
      title: "Personalised insights",
      blocks: [
        {
          kind: "bullets",
          items: narrative.map(
            (n) =>
              `[${severityLabel(n.severity)}] ${n.headline} — ${n.explanation} Suggestion: ${n.suggestion}`,
          ),
        },
      ],
    },
  ];

  if (trends.length > 0) {
    sections.push({
      id: "insights-trends",
      title: "Lifestyle trends",
      blocks: [
        {
          kind: "table",
          columns: ["Metric", "Direction", "Change"],
          rows: trends.map((t) => [t.metric, directionLabel(t.direction), `${t.changePct}%`]),
        },
      ],
    });
  } else {
    sections.push({
      id: "insights-trends",
      title: "Lifestyle trends",
      blocks: [
        {
          kind: "text",
          text: "Log at least four days of lifestyle data to unlock trend comparisons.",
        },
      ],
    });
  }

  return sections;
}

function buildProgress(ctx: BuildContext): ReportSection[] {
  const sections: ReportSection[] = [];

  const windowStats = (days: number, label: string) => {
    const slice = ctx.logs.slice(-days);
    if (slice.length === 0) return null;
    return {
      label,
      days: slice.length,
      sleep: average(slice.map((l) => l.sleepHours)) ?? 0,
      steps: Math.round(average(slice.map((l) => l.steps)) ?? 0),
      water: average(slice.map((l) => l.waterLiters)) ?? 0,
      exercise: Math.round(average(slice.map((l) => l.exerciseMinutes)) ?? 0),
    };
  };

  const weekly = windowStats(7, "Last 7 days");
  const monthly = windowStats(30, "Last 30 days");

  const windowRows: string[][] = [];
  if (weekly) {
    windowRows.push([
      weekly.label,
      `${weekly.days}`,
      formatHours(weekly.sleep),
      weekly.steps.toLocaleString(),
      num(weekly.water, 1, " L"),
      `${weekly.exercise} min`,
    ]);
  }
  if (monthly) {
    windowRows.push([
      monthly.label,
      `${monthly.days}`,
      formatHours(monthly.sleep),
      monthly.steps.toLocaleString(),
      num(monthly.water, 1, " L"),
      `${monthly.exercise} min`,
    ]);
  }

  sections.push({
    id: "progress-windows",
    title: "Weekly & monthly averages",
    blocks:
      windowRows.length > 0
        ? [
            {
              kind: "table",
              columns: ["Window", "Days", "Avg sleep", "Avg steps", "Avg water", "Avg exercise"],
              rows: windowRows,
            },
          ]
        : [
            {
              kind: "text",
              text: "No lifestyle records were available for the selected date range.",
            },
          ],
  });

  const measurementRows = ctx.measurements.map((entry) => [
    entry.date,
    num(entry.weightKg, 1),
    num(entry.waistCm, 0),
    num(entry.chestCm, 0),
    num(entry.hipsCm, 0),
    num(entry.bodyFatPct, 1),
    num(entry.restingHeartRate, 0),
  ]);

  const first = getBaselineMeasurement(ctx.measurements);
  const last = getLatestMeasurement(ctx.measurements);

  const deltaItems: string[] = [];
  const deltaText = (
    label: string,
    from: number | null | undefined,
    to: number | null | undefined,
    unit: string,
  ) => {
    if (from === null || from === undefined || to === null || to === undefined) return;
    const change = Math.round((to - from) * 10) / 10;
    deltaItems.push(
      `${label}: ${from}${unit} → ${to}${unit} (${change > 0 ? "+" : ""}${change}${unit})`,
    );
  };

  if (first && last) {
    deltaText("Weight", first.weightKg, last.weightKg, " kg");
    deltaText("Waist", first.waistCm, last.waistCm, " cm");
    deltaText("Body fat", first.bodyFatPct, last.bodyFatPct, " %");
    deltaText("Resting heart rate", first.restingHeartRate, last.restingHeartRate, " bpm");
  }

  sections.push({
    id: "progress-measurements",
    title: "Measurement history (baseline → latest)",
    blocks:
      measurementRows.length > 0
        ? [
            {
              kind: "table",
              columns: [
                "Date",
                "Weight (kg)",
                "Waist (cm)",
                "Chest (cm)",
                "Hips (cm)",
                "Body fat (%)",
                "Resting HR",
              ],
              rows: measurementRows,
            },
            ...(deltaItems.length > 0
              ? ([{ kind: "bullets", items: deltaItems }] as ReportBlock[])
              : []),
          ]
        : [
            {
              kind: "text",
              text: "No body measurements recorded yet. Save measurements in My Current Body Status to track progress.",
            },
          ],
  });

  const weightBars = ctx.measurements
    .filter((entry) => entry.weightKg !== null)
    .map((entry) => ({ label: entry.date.slice(5), value: Number(entry.weightKg) }));

  if (weightBars.length >= 2) {
    sections.push({
      id: "progress-chart",
      title: "Weight over time",
      blocks: [{ kind: "bars", title: "Weight (kg)", unit: "kg", bars: weightBars }],
    });
  }

  return sections;
}

/* ------------------------------------------------------------------ */
/* Public API                                                          */
/* ------------------------------------------------------------------ */

const BUILDERS: Record<ReportId, (ctx: BuildContext) => ReportSection[]> = {
  "body-status": buildBodyStatus,
  baseline: buildBaseline,
  "daily-lifestyle": buildDailyLifestyle,
  sleep: buildSleep,
  activity: buildActivity,
  "nutrition-hydration": buildNutritionHydration,
  stress: buildStress,
  systems: buildSystems,
  "ai-insights": buildAiInsights,
  progress: buildProgress,
};

export type ReportBuildOptions = {
  state: BodyverseState;
  reportIds: ReportId[];
  dateFrom?: string;
  dateTo?: string;
  generatedAt?: string;
};

export function buildReports(options: ReportBuildOptions): ReportDoc[] {
  const { state } = options;
  const dateFrom = options.dateFrom ?? "";
  const dateTo = options.dateTo ?? "";
  const generatedAt = options.generatedAt ?? new Date().toISOString();

  const ctx: BuildContext = {
    logs: filterLogsByRange(state.logs, dateFrom, dateTo),
    targets: state.targets,
    baseline: state.baseline,
    measurements: filterMeasurementsByRange(state.measurements, dateFrom, dateTo),
    dateFrom,
    dateTo,
    generatedAt,
  };

  return options.reportIds.map((id) => {
    const meta = REPORT_CATALOG.find((entry) => entry.id === id) ?? REPORT_CATALOG[0]!;
    return {
      id: meta.id,
      title: meta.title,
      description: meta.description,
      generatedAt,
      dateFrom,
      dateTo,
      sections: BUILDERS[id](ctx),
    };
  });
}

export function reportRangeLabel(doc: ReportDoc): string {
  if (doc.dateFrom && doc.dateTo) return `${doc.dateFrom} to ${doc.dateTo}`;
  if (doc.dateFrom) return `From ${doc.dateFrom}`;
  if (doc.dateTo) return `Until ${doc.dateTo}`;
  return "All available records";
}

export { todayIso };
