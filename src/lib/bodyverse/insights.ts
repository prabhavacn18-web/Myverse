import {
  BODY_SYSTEMS,
  type BaselineProfile,
  type BodySystemId,
  type DailyLog,
  type PersonalTargets,
} from "./data";

export type SystemInsight = {
  systemId: BodySystemId;
  isPattern: boolean;
  connectedInputs: (keyof DailyLog)[];
};

const CONNECTED_INPUTS: Record<BodySystemId, (keyof DailyLog)[]> = {
  nervous: ["sleepHours", "screenTimeHours", "stressLevel"],
  cardiovascular: ["steps", "exerciseMinutes", "waterLiters"],
  respiratory: ["exerciseMinutes", "steps"],
  muscular: ["exerciseMinutes", "sleepHours"],
  skeletal: ["steps", "exerciseMinutes"],
  digestive: ["waterLiters", "nutritionNotes"],
};

export function getSystemInsights(log: DailyLog, targets: PersonalTargets): SystemInsight[] {
  const patterns: Record<BodySystemId, boolean> = {
    nervous:
      log.sleepHours < targets.sleepHours || log.stressLevel >= 7 || log.screenTimeHours >= 6,
    cardiovascular: log.steps < targets.steps || log.exerciseMinutes < targets.exerciseMinutes,
    respiratory: log.exerciseMinutes < targets.exerciseMinutes,
    muscular:
      log.exerciseMinutes < targets.exerciseMinutes || log.sleepHours < targets.sleepHours,
    skeletal: log.steps < targets.steps,
    digestive: log.waterLiters < targets.waterLiters || log.nutritionNotes.trim().length === 0,
  };

  return BODY_SYSTEMS.map((system) => ({
    systemId: system.id,
    isPattern: patterns[system.id],
    connectedInputs: CONNECTED_INPUTS[system.id],
  }));
}

export function getHabitCompletion(log: DailyLog, targets: PersonalTargets) {
  const ratios = [
    log.sleepHours / Math.max(targets.sleepHours, 1),
    log.steps / Math.max(targets.steps, 1),
    log.waterLiters / Math.max(targets.waterLiters, 0.1),
    log.exerciseMinutes / Math.max(targets.exerciseMinutes, 1),
  ];

  return Math.round((ratios.reduce((sum, ratio) => sum + Math.min(ratio, 1), 0) / ratios.length) * 100);
}

/* ------------------------------------------------------------------ */
/* Narrative insight engine                                            */
/* ------------------------------------------------------------------ */

export type Severity = "good" | "watch" | "attention";

export type NarrativeInsight = {
  systemId: BodySystemId;
  systemName: string;
  severity: Severity;
  headline: string;
  explanation: string;
  suggestion: string;
};

type Rule = {
  systemId: BodySystemId;
  test: (log: DailyLog, targets: PersonalTargets) => boolean;
  severity: Severity;
  headline: string;
  explanation: string;
  suggestion: string;
};

const RULES: Rule[] = [
  {
    systemId: "nervous",
    test: (l, t) => l.sleepHours < t.sleepHours - 1,
    severity: "attention",
    headline: "Sleep debt is loading your nervous system",
    explanation:
      "When sleep runs below your target, the brain has less time to consolidate memory and regulate mood, so focus and emotional balance can feel strained the next day.",
    suggestion:
      "Try moving bedtime 30 minutes earlier tonight and keep screens dimmed for the last hour before sleep.",
  },
  {
    systemId: "nervous",
    test: (l) => l.stressLevel >= 7,
    severity: "attention",
    headline: "Elevated stress keeps you in alert mode",
    explanation:
      "A high stress reading means the nervous system is spending more time in a guarded, alert state, which can affect digestion, sleep quality and concentration.",
    suggestion:
      "Add a 5–10 minute breathing or walking reset; even short down-regulation breaks help the nervous system recover.",
  },
  {
    systemId: "nervous",
    test: (l) => l.screenTimeHours >= 6,
    severity: "watch",
    headline: "Long screen time nudges the brain toward fatigue",
    explanation:
      "Extended screen time keeps attention switching rapidly and can delay the wind-down the nervous system needs in the evening.",
    suggestion: "Schedule one screen-free block in the evening to give your attention system a break.",
  },
  {
    systemId: "cardiovascular",
    test: (l, t) => l.exerciseMinutes < t.exerciseMinutes && l.steps < t.steps,
    severity: "attention",
    headline: "Low movement means your heart is working without a challenge",
    explanation:
      "Both step count and exercise are below target, so the cardiovascular system is missing the regular, moderate load that keeps circulation efficient.",
    suggestion: "A brisk 20-minute walk counts — aim to add one movement block today.",
  },
  {
    systemId: "cardiovascular",
    test: (l, t) => l.waterLiters < t.waterLiters * 0.7,
    severity: "watch",
    headline: "Hydration may be limiting circulation",
    explanation:
      "Water supports healthy blood volume, and low intake can make the heart work slightly harder to circulate blood.",
    suggestion: "Keep a water bottle nearby and aim for a glass every couple of hours.",
  },
  {
    systemId: "respiratory",
    test: (l, t) => l.exerciseMinutes < t.exerciseMinutes,
    severity: "watch",
    headline: "Your lungs see less aerobic demand than usual",
    explanation:
      "Aerobic activity trains the respiratory system to move oxygen more efficiently; less activity means fewer of those conditioning moments.",
    suggestion: "Even a short brisk walk or a few flights of stairs adds useful breathing load.",
  },
  {
    systemId: "muscular",
    test: (l, t) => l.sleepHours < t.sleepHours,
    severity: "watch",
    headline: "Muscle recovery is running behind",
    explanation:
      "Much of muscle repair happens during sleep, so short sleep can slow how muscles recover from daily activity.",
    suggestion: "Prioritise sleep and keep protein and hydration steady to support recovery.",
  },
  {
    systemId: "muscular",
    test: (l, t) => l.exerciseMinutes < t.exerciseMinutes,
    severity: "watch",
    headline: "Muscles are getting minimal load today",
    explanation:
      "The muscular system maintains its strength through regular use; low movement gives it fewer signals to stay strong.",
    suggestion: "A short bodyweight set or a longer walk adds useful muscular stimulus.",
  },
  {
    systemId: "skeletal",
    test: (l, t) => l.steps < t.steps,
    severity: "watch",
    headline: "Low daily steps reduce load on bones and joints",
    explanation:
      "Weight-bearing movement signals the skeleton to stay strong and keeps joints mobilised; fewer steps reduce that everyday stimulus.",
    suggestion: "Break up sitting time with short walks to give bones and joints gentle load.",
  },
  {
    systemId: "digestive",
    test: (l, t) => l.waterLiters < t.waterLiters,
    severity: "watch",
    headline: "Water intake is below your digestive target",
    explanation:
      "Water helps the digestive system process food and absorb nutrients, so staying below target can make digestion feel sluggish.",
    suggestion: "Spread water across the day rather than in one go — it is easier on digestion.",
  },
  {
    systemId: "digestive",
    test: (l) => l.nutritionNotes.trim().length === 0,
    severity: "watch",
    headline: "No nutrition logged for today",
    explanation:
      "Tracking meals helps reveal patterns — fibre, timing and balance all influence how the digestive system feels.",
    suggestion: "Add a short note about your main meals to keep the picture complete.",
  },
];

export function getNarrativeInsights(
  log: DailyLog,
  targets: PersonalTargets,
): NarrativeInsight[] {
  const matched = RULES.filter((rule) => rule.test(log, targets));

  const matchedSystems = new Set(matched.map((r) => r.systemId));

  const insights: NarrativeInsight[] = matched.map((rule) => ({
    systemId: rule.systemId,
    systemName: BODY_SYSTEMS.find((s) => s.id === rule.systemId)!.name,
    severity: rule.severity,
    headline: rule.headline,
    explanation: rule.explanation,
    suggestion: rule.suggestion,
  }));

  // Add positive readouts for systems with no flagged pattern.
  for (const system of BODY_SYSTEMS) {
    if (!matchedSystems.has(system.id)) {
      insights.push({
        systemId: system.id,
        systemName: system.name,
        severity: "good",
        headline: `${system.name} system is well supported today`,
        explanation: `Your logged habits are aligned with the inputs that support the ${system.name.toLowerCase()} system.`,
        suggestion: "Keep this rhythm going — consistency is what compounds.",
      });
    }
  }

  const order: Severity[] = ["attention", "watch", "good"];
  return insights.sort((a, b) => order.indexOf(a.severity) - order.indexOf(b.severity));
}

export function getOverallScore(log: DailyLog, targets: PersonalTargets): number {
  const parts = [
    Math.min(log.sleepHours / targets.sleepHours, 1) * 25,
    Math.min(log.steps / targets.steps, 1) * 25,
    Math.min(log.waterLiters / targets.waterLiters, 1) * 25,
    (1 - Math.min(log.stressLevel / 10, 1)) * 15,
    Math.min(log.exerciseMinutes / targets.exerciseMinutes, 1) * 10,
  ];
  return Math.round(parts.reduce((a, b) => a + b, 0));
}

export type TrendSummary = {
  direction: "up" | "down" | "flat";
  changePct: number;
  metric: string;
};

export function getTrendSummary(logs: DailyLog[], targets: PersonalTargets): TrendSummary[] {
  if (logs.length < 4) return [];
  const sorted = [...logs].sort((a, b) => a.date.localeCompare(b.date));
  const recent = sorted.slice(-3);
  const prior = sorted.slice(-6, -3);
  if (prior.length === 0) return [];

  const avg = (arr: DailyLog[], pick: (l: DailyLog) => number) =>
    arr.reduce((sum, l) => sum + pick(l), 0) / arr.length;

  const metrics: { metric: string; pick: (l: DailyLog) => number; invert?: boolean }[] = [
    { metric: "Sleep", pick: (l) => l.sleepHours },
    { metric: "Steps", pick: (l) => l.steps },
    { metric: "Hydration", pick: (l) => l.waterLiters },
    { metric: "Exercise", pick: (l) => l.exerciseMinutes },
    { metric: "Stress", pick: (l) => l.stressLevel, invert: true },
    { metric: "Screen time", pick: (l) => l.screenTimeHours, invert: true },
  ];

  return metrics.map(({ metric, pick, invert }) => {
    const recentAvg = avg(recent, pick);
    const priorAvg = avg(prior, pick);
    const rawChange = priorAvg === 0 ? 0 : ((recentAvg - priorAvg) / priorAvg) * 100;
    const changePct = Math.round(rawChange);
    let direction: TrendSummary["direction"] = "flat";
    if (changePct > 3) direction = "up";
    else if (changePct < -3) direction = "down";
    return {
      metric,
      direction: invert
        ? direction === "up"
          ? "down"
          : direction === "down"
            ? "up"
            : "flat"
        : direction,
      changePct: Math.abs(changePct),
    };
  });
}

/* ------------------------------------------------------------------ */
/* Baseline + lifestyle → six body systems analysis                    */
/* ------------------------------------------------------------------ */

export type SystemFactor = { label: string; value: string };

export type SystemAnalysis = {
  systemId: BodySystemId;
  systemName: string;
  severity: Severity;
  headline: string;
  lifestyleFactors: SystemFactor[];
  measurements: SystemFactor[];
  influence: string;
  recommendation: string;
};

const LIFESTYLE_LABELS: Record<keyof DailyLog, string> = {
  date: "Date",
  sleepHours: "Sleep",
  steps: "Steps",
  waterLiters: "Water",
  nutritionNotes: "Nutrition",
  exerciseMinutes: "Exercise",
  screenTimeHours: "Screen time",
  stressLevel: "Stress",
};

function formatLifestyleFactor(key: keyof DailyLog, log: DailyLog): string {
  switch (key) {
    case "sleepHours":
      return `${log.sleepHours.toFixed(1)} h`;
    case "steps":
      return log.steps.toLocaleString();
    case "waterLiters":
      return `${log.waterLiters.toFixed(1)} L`;
    case "nutritionNotes":
      return log.nutritionNotes.trim() ? log.nutritionNotes : "Not logged";
    case "exerciseMinutes":
      return `${log.exerciseMinutes} min`;
    case "screenTimeHours":
      return `${log.screenTimeHours.toFixed(1)} h`;
    case "stressLevel":
      return `${log.stressLevel} / 10`;
    case "date":
      return log.date;
  }
}

type MeasurementKey =
  | "heightCm"
  | "weightKg"
  | "restingHeartRate"
  | "bloodPressure"
  | "bodyFatPct"
  | "waistCm";

const MEASUREMENT_LABELS: Record<MeasurementKey, string> = {
  heightCm: "Height",
  weightKg: "Weight",
  restingHeartRate: "Resting HR",
  bloodPressure: "Blood pressure",
  bodyFatPct: "Body fat",
  waistCm: "Waist",
};

const SYSTEM_MEASUREMENTS: Record<BodySystemId, MeasurementKey[]> = {
  nervous: ["restingHeartRate"],
  cardiovascular: ["restingHeartRate", "bloodPressure"],
  respiratory: [],
  muscular: ["weightKg", "bodyFatPct"],
  skeletal: ["heightCm", "weightKg"],
  digestive: ["weightKg", "waistCm"],
};

const SYSTEM_INFLUENCE: Record<BodySystemId, string> = {
  nervous:
    "Sleep quality, screen time and stress load all shape how the nervous system regulates focus, mood and recovery.",
  cardiovascular:
    "Steps, exercise and hydration influence how efficiently the cardiovascular system circulates blood.",
  respiratory:
    "Aerobic movement and daily steps influence breathing efficiency and how well oxygen is delivered.",
  muscular: "Exercise and sleep influence muscle maintenance, strength and day-to-day repair.",
  skeletal:
    "Weight-bearing movement and daily steps influence the everyday load carried by bones and joints.",
  digestive:
    "Water intake, meal routine and nutrition influence how comfortably the digestive system processes food.",
};

function formatMeasurementFactor(
  key: MeasurementKey,
  baseline: BaselineProfile,
): SystemFactor | null {
  const value = baseline[key];
  if (value === null || value === "") return null;
  const label = MEASUREMENT_LABELS[key];
  switch (key) {
    case "heightCm":
      return { label, value: `${value} cm` };
    case "weightKg":
      return { label, value: `${value} kg` };
    case "waistCm":
      return { label, value: `${value} cm` };
    case "restingHeartRate":
      return { label, value: `${value} bpm` };
    case "bodyFatPct":
      return { label, value: `${value}%` };
    case "bloodPressure":
      return { label, value: String(value) };
  }
}

export function getSystemAnalysis(
  log: DailyLog,
  targets: PersonalTargets,
  baseline: BaselineProfile | null,
): SystemAnalysis[] {
  const narrative = getNarrativeInsights(log, targets);

  return BODY_SYSTEMS.map((system) => {
    const insight = narrative.find((item) => item.systemId === system.id);

    const lifestyleFactors = CONNECTED_INPUTS[system.id].map((key) => ({
      label: LIFESTYLE_LABELS[key],
      value: formatLifestyleFactor(key, log),
    }));

    const measurements = baseline
      ? SYSTEM_MEASUREMENTS[system.id]
          .map((key) => formatMeasurementFactor(key, baseline))
          .filter((factor): factor is SystemFactor => factor !== null)
      : [];

    return {
      systemId: system.id,
      systemName: system.name,
      severity: insight?.severity ?? "good",
      headline: insight?.headline ?? `${system.name} system is well supported today`,
      lifestyleFactors,
      measurements,
      influence: SYSTEM_INFLUENCE[system.id],
      recommendation: insight?.suggestion ?? "Keep this rhythm going — consistency is what compounds.",
    };
  });
}

/** Lifestyle area that is below target and worth improving, with a short reason. */
export type ImprovementArea = { label: string; detail: string };

export function getImprovementAreas(
  log: DailyLog,
  targets: PersonalTargets,
): ImprovementArea[] {
  const areas: ImprovementArea[] = [];

  if (log.sleepHours < targets.sleepHours) {
    areas.push({
      label: "Sleep duration",
      detail: `${formatShortHours(log.sleepHours)} logged against a ${formatShortHours(targets.sleepHours)} target.`,
    });
  }
  if (log.steps < targets.steps) {
    areas.push({
      label: "Daily steps",
      detail: `${log.steps.toLocaleString()} of ${targets.steps.toLocaleString()} steps.`,
    });
  }
  if (log.waterLiters < targets.waterLiters) {
    areas.push({
      label: "Hydration",
      detail: `${log.waterLiters.toFixed(1)} L of ${targets.waterLiters.toFixed(1)} L.`,
    });
  }
  if (log.exerciseMinutes < targets.exerciseMinutes) {
    areas.push({
      label: "Exercise minutes",
      detail: `${log.exerciseMinutes} of ${targets.exerciseMinutes} minutes.`,
    });
  }
  if (log.stressLevel >= 7) {
    areas.push({
      label: "Stress level",
      detail: `${log.stressLevel} / 10 — elevated stress can affect sleep and recovery.`,
    });
  }
  if (log.screenTimeHours >= 6) {
    areas.push({
      label: "Screen time",
      detail: `${log.screenTimeHours.toFixed(1)} h — long screen time can delay evening wind-down.`,
    });
  }
  if (!log.nutritionNotes.trim()) {
    areas.push({
      label: "Nutrition logging",
      detail: "No meals logged today, so digestive habits are harder to read.",
    });
  }

  return areas;
}

function formatShortHours(value: number): string {
  const hours = Math.floor(value);
  const minutes = Math.round((value - hours) * 60);
  return minutes === 0 ? `${hours}h` : `${hours}h ${minutes}m`;
}
