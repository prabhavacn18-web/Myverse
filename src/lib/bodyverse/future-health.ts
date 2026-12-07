import {
  BODY_SYSTEMS,
  computeBmi,
  getBmiBand,
  type BaselineProfile,
  type BodySystemId,
  type DailyLog,
  type PersonalTargets,
} from "./data";
import type { Severity } from "./insights";

/* ------------------------------------------------------------------ */
/* Shared helpers                                                     */
/* ------------------------------------------------------------------ */

export type MetricSource = "measured" | "self-reported";

export type HealthMetric = {
  label: string;
  value: string;
  source: MetricSource;
};

function clamp01(value: number): number {
  if (value < 0) return 0;
  if (value > 1) return 1;
  return value;
}

function pct(ratio: number): number {
  return Math.round(clamp01(ratio) * 100);
}

function average(logs: DailyLog[], pick: (log: DailyLog) => number): number {
  if (logs.length === 0) return 0;
  return logs.reduce((sum, log) => sum + pick(log), 0) / logs.length;
}

function nutritionLogged(log: DailyLog): boolean {
  return log.nutritionNotes.trim().length > 0;
}

function countStreaks(
  logs: DailyLog[],
  test: (log: DailyLog) => boolean,
): { flagged: number; longest: number } {
  const sorted = [...logs].sort((a, b) => a.date.localeCompare(b.date));
  let flagged = 0;
  let current = 0;
  let longest = 0;
  for (const log of sorted) {
    if (test(log)) {
      flagged += 1;
      current += 1;
      longest = Math.max(longest, current);
    } else {
      current = 0;
    }
  }
  return { flagged, longest };
}

function severityFromRatio(ratio: number): Severity | null {
  if (ratio >= 0.6) return "attention";
  if (ratio >= 0.3) return "watch";
  return null;
}

/* ------------------------------------------------------------------ */
/* Lifestyle profile (used by both analysis and the simulator)        */
/* ------------------------------------------------------------------ */

/**
 * Aggregate lifestyle values. All fields here are self-reported by the user in
 * the Daily Lifestyle Log — none of them are invented or estimated.
 */
export type LifestyleProfile = {
  sleepHours: number;
  steps: number;
  exerciseMinutes: number;
  waterLiters: number;
  stressLevel: number;
  screenTimeHours: number;
  /** Share of logged days that include meal notes (0–1). */
  nutritionConsistency: number;
};

export function getCurrentProfile(logs: DailyLog[]): LifestyleProfile {
  return {
    sleepHours: Math.round(average(logs, (l) => l.sleepHours) * 10) / 10,
    steps: Math.round(average(logs, (l) => l.steps)),
    exerciseMinutes: Math.round(average(logs, (l) => l.exerciseMinutes)),
    waterLiters: Math.round(average(logs, (l) => l.waterLiters) * 10) / 10,
    stressLevel: Math.round(average(logs, (l) => l.stressLevel) * 10) / 10,
    screenTimeHours: Math.round(average(logs, (l) => l.screenTimeHours) * 10) / 10,
    nutritionConsistency: logs.length === 0 ? 0 : logs.filter(nutritionLogged).length / logs.length,
  };
}

/* ------------------------------------------------------------------ */
/* Risk findings (unhealthy patterns over time)                       */
/* ------------------------------------------------------------------ */

export type RiskFinding = {
  id: string;
  basis: "lifestyle" | "measurement";
  category: string;
  severity: Severity;
  title: string;
  relatedRecords: string;
  evidence: string;
  longTerm: string;
  recommendation: string;
  systems: BodySystemId[];
  metrics: HealthMetric[];
  daysFlagged: number;
  totalDays: number;
  ratio: number;
  longestStreak: number;
};

type RiskRule = {
  id: string;
  category: string;
  title: string;
  systems: BodySystemId[];
  relatedRecords: string;
  evidence: string;
  longTerm: string;
  recommendation: string;
  test: (log: DailyLog, targets: PersonalTargets) => boolean;
  metrics: (logs: DailyLog[], targets: PersonalTargets) => HealthMetric[];
  concern: (profile: LifestyleProfile, targets: PersonalTargets) => number;
};

const LIFESTYLE_RISK_RULES: RiskRule[] = [
  {
    id: "physical-inactivity",
    category: "Physical activity",
    title: "Persistent physical inactivity",
    systems: ["cardiovascular", "muscular", "respiratory"],
    relatedRecords: "Daily steps and exercise minutes across the logged period.",
    evidence:
      "When daily steps and exercise sit well below your targets for most days, the heart and muscles receive far fewer moderate-intensity stimuli. Regular movement is what helps keep circulation efficient and blood sugar well regulated.",
    longTerm:
      "Sustained physical inactivity is associated with an increased risk of cardiovascular disease and type 2 diabetes.",
    recommendation:
      "Add short, frequent movement blocks. A brisk 15–20 minute walk on most days is a realistic starting point.",
    test: (log, targets) =>
      log.steps < targets.steps * 0.7 && log.exerciseMinutes < targets.exerciseMinutes * 0.7,
    metrics: (logs) => [
      {
        label: "Average steps",
        value: Math.round(average(logs, (l) => l.steps)).toLocaleString(),
        source: "self-reported",
      },
      {
        label: "Average exercise",
        value: `${Math.round(average(logs, (l) => l.exerciseMinutes))} min`,
        source: "self-reported",
      },
    ],
    concern: (profile, targets) => {
      const stepRatio = clamp01(profile.steps / Math.max(targets.steps, 1));
      const exerciseRatio = clamp01(profile.exerciseMinutes / Math.max(targets.exerciseMinutes, 1));
      return pct(1 - (0.6 * stepRatio + 0.4 * exerciseRatio));
    },
  },
  {
    id: "insufficient-sleep",
    category: "Sleep",
    title: "Persistent insufficient sleep",
    systems: ["nervous", "cardiovascular", "muscular"],
    relatedRecords: "Nightly sleep hours compared with your personal sleep target.",
    evidence:
      "Sleep is when the body regulates blood sugar, blood pressure and stress hormones. Repeatedly short nights reduce that recovery window and keep the nervous system on edge.",
    longTerm:
      "Persistent insufficient sleep is associated with metabolic and cardiovascular problems.",
    recommendation:
      "Protect a consistent bedtime and aim to move your average sleep closer to target in 30-minute steps.",
    test: (log, targets) => log.sleepHours < targets.sleepHours - 0.5,
    metrics: (logs, targets) => [
      {
        label: "Average sleep",
        value: `${average(logs, (l) => l.sleepHours).toFixed(1)} h`,
        source: "self-reported",
      },
      { label: "Sleep target", value: `${targets.sleepHours} h`, source: "self-reported" },
    ],
    concern: (profile, targets) => pct((targets.sleepHours - profile.sleepHours) / 2),
  },
  {
    id: "nutrition-consistency",
    category: "Nutrition",
    title: "Limited nutrition data / inconsistent eating routine",
    systems: ["digestive", "muscular", "skeletal"],
    relatedRecords: "Days with meal notes logged in your Daily Lifestyle Log.",
    evidence:
      "Meal notes are self-reported, so they only give a rough picture. When meals are rarely logged it is hard to see whether fibre, protein, and meal timing are balanced — and unbalanced intake patterns are what tend to matter over time.",
    longTerm:
      "Poor dietary patterns are associated with an increased risk of obesity, type 2 diabetes and cardiovascular disease.",
    recommendation:
      "Log your main meals for a week and aim for a balance of vegetables, whole grains and protein.",
    test: (log) => !nutritionLogged(log),
    metrics: (logs) => [
      {
        label: "Days with meals logged",
        value: `${logs.filter(nutritionLogged).length} of ${logs.length}`,
        source: "self-reported",
      },
    ],
    concern: (profile) => pct(1 - clamp01(profile.nutritionConsistency)),
  },
  {
    id: "high-stress",
    category: "Stress",
    title: "Persistently high stress",
    systems: ["nervous", "cardiovascular"],
    relatedRecords: "Self-reported daily stress scores.",
    evidence:
      "Frequent high stress readings keep the body in a sustained alert state, which can keep heart rate and blood pressure elevated and interfere with sleep and digestion.",
    longTerm:
      "Persistent high stress may have negative effects on cardiovascular and mental well-being.",
    recommendation:
      "Build in daily down-regulation — breathing exercises, walks or dedicated unplugged time.",
    test: (log) => log.stressLevel >= 7,
    metrics: (logs) => [
      {
        label: "Average stress",
        value: `${average(logs, (l) => l.stressLevel).toFixed(1)} / 10`,
        source: "self-reported",
      },
    ],
    concern: (profile) => pct((profile.stressLevel - 4) / 5),
  },
  {
    id: "sedentary",
    category: "Sedentary behaviour",
    title: "Excessive sedentary behaviour",
    systems: ["cardiovascular", "skeletal", "muscular"],
    relatedRecords: "Long screen time combined with low daily step counts.",
    evidence:
      "Extended, uninterrupted sitting with low step counts reduces the muscle activity that helps regulate blood sugar, and keeps bones and joints unloaded for long stretches.",
    longTerm:
      "Excessive sedentary behaviour is associated with metabolic and cardiovascular problems.",
    recommendation: "Break up sitting every hour with 2–3 minutes of standing or walking.",
    test: (log, targets) => log.screenTimeHours >= 6 && log.steps < targets.steps,
    metrics: (logs) => [
      {
        label: "Average screen time",
        value: `${average(logs, (l) => l.screenTimeHours).toFixed(1)} h`,
        source: "self-reported",
      },
    ],
    concern: (profile, targets) =>
      pct(
        0.5 * clamp01((profile.screenTimeHours - 4) / 6) +
          0.5 * clamp01(1 - profile.steps / Math.max(targets.steps, 1)),
      ),
  },
  {
    id: "low-hydration",
    category: "Hydration",
    title: "Consistently low hydration",
    systems: ["digestive", "cardiovascular"],
    relatedRecords: "Daily water intake compared with your hydration target.",
    evidence:
      "Water supports healthy blood volume, digestion and temperature regulation. Consistently falling short can make normal body functions work harder.",
    longTerm:
      "Chronic under-hydration can place strain on normal body functions such as circulation and digestion.",
    recommendation: "Spread water across the day and keep a bottle within reach.",
    test: (log, targets) => log.waterLiters < targets.waterLiters * 0.7,
    metrics: (logs, targets) => [
      {
        label: "Average water",
        value: `${average(logs, (l) => l.waterLiters).toFixed(1)} L`,
        source: "self-reported",
      },
      {
        label: "Hydration target",
        value: `${targets.waterLiters.toFixed(1)} L`,
        source: "self-reported",
      },
    ],
    concern: (profile, targets) =>
      pct(1 - profile.waterLiters / Math.max(targets.waterLiters, 0.1)),
  },
];

export function getLifestyleRiskFindings(
  logs: DailyLog[],
  targets: PersonalTargets,
): RiskFinding[] {
  if (logs.length === 0) return [];

  const findings: RiskFinding[] = [];
  for (const rule of LIFESTYLE_RISK_RULES) {
    const { flagged, longest } = countStreaks(logs, (log) => rule.test(log, targets));
    const ratio = flagged / logs.length;
    const severity = severityFromRatio(ratio);
    if (!severity) continue;
    findings.push({
      id: rule.id,
      basis: "lifestyle",
      category: rule.category,
      severity,
      title: rule.title,
      relatedRecords: rule.relatedRecords,
      evidence: rule.evidence,
      longTerm: rule.longTerm,
      recommendation: rule.recommendation,
      systems: rule.systems,
      metrics: rule.metrics(logs, targets),
      daysFlagged: flagged,
      totalDays: logs.length,
      ratio: Math.round(ratio * 100) / 100,
      longestStreak: longest,
    });
  }

  return findings.sort((a, b) => b.ratio - a.ratio);
}

function parseBloodPressure(value: string): { systolic: number; diastolic: number } | null {
  const match = value.match(/(\d{2,3})\s*\/\s*(\d{2,3})/);
  if (!match || match[1] === undefined || match[2] === undefined) return null;
  const systolic = Number(match[1]);
  const diastolic = Number(match[2]);
  if (!Number.isFinite(systolic) || !Number.isFinite(diastolic)) return null;
  return { systolic, diastolic };
}

/** Risks derived only from values the user actually measured — never invented. */
export function getMeasurementRiskFindings(baseline: BaselineProfile | null): RiskFinding[] {
  if (!baseline) return [];

  const findings: RiskFinding[] = [];

  const bmi = computeBmi(baseline.heightCm, baseline.weightKg);
  if (bmi !== null && (bmi >= 25 || bmi < 18.5)) {
    const band = getBmiBand(bmi);
    findings.push({
      id: "bmi-range",
      basis: "measurement",
      category: "Body composition",
      severity: bmi >= 30 || bmi < 18.5 ? "attention" : "watch",
      title: `Body Mass Index outside the common reference range`,
      relatedRecords: "Height and weight measured in your baseline assessment.",
      evidence:
        "BMI is a simple screening indicator that compares your weight with your height. It is a rough guide only and does not measure body composition directly.",
      longTerm:
        "A BMI consistently outside the common reference range is associated with metabolic and cardiovascular considerations.",
      recommendation:
        "Focus on consistent movement and balanced meals, and review your measurements over time rather than a single reading.",
      systems: ["cardiovascular", "digestive", "muscular", "skeletal"],
      metrics: [
        { label: "BMI", value: `${bmi} (${band.label})`, source: "measured" },
        { label: "Weight", value: `${baseline.weightKg} kg`, source: "measured" },
        { label: "Height", value: `${baseline.heightCm} cm`, source: "measured" },
      ],
      daysFlagged: 0,
      totalDays: 0,
      ratio: 0,
      longestStreak: 0,
    });
  }

  if (baseline.restingHeartRate !== null && baseline.restingHeartRate > 80) {
    findings.push({
      id: "resting-heart-rate",
      basis: "measurement",
      category: "Cardiovascular",
      severity: "watch",
      title: "Resting heart rate above the common reference range",
      relatedRecords: "Resting heart rate you entered in your baseline assessment.",
      evidence:
        "Resting heart rate varies with fitness, stress and recent activity. A single higher reading can be normal, but tracking the trend is more informative than one value.",
      longTerm:
        "A persistently higher resting heart rate is one of several factors associated with cardiovascular load.",
      recommendation:
        "Re-measure at a calm moment and track the trend; improving aerobic activity often supports a lower resting rate.",
      systems: ["cardiovascular", "nervous"],
      metrics: [
        { label: "Resting HR", value: `${baseline.restingHeartRate} bpm`, source: "measured" },
      ],
      daysFlagged: 0,
      totalDays: 0,
      ratio: 0,
      longestStreak: 0,
    });
  }

  const bp = baseline.bloodPressure ? parseBloodPressure(baseline.bloodPressure) : null;
  if (bp && (bp.systolic >= 130 || bp.diastolic >= 80)) {
    findings.push({
      id: "blood-pressure",
      basis: "measurement",
      category: "Cardiovascular",
      severity: bp.systolic >= 140 || bp.diastolic >= 90 ? "attention" : "watch",
      title: "Blood pressure above the common reference range",
      relatedRecords: "Blood pressure reading you entered in your baseline assessment.",
      evidence:
        "Blood pressure naturally fluctuates through the day. A single reading above common ranges is a prompt to keep monitoring, not a conclusion.",
      longTerm:
        "Blood pressure that stays elevated over time is associated with cardiovascular considerations.",
      recommendation:
        "Recheck over several days at rest and discuss the trend with a healthcare professional.",
      systems: ["cardiovascular"],
      metrics: [{ label: "Blood pressure", value: baseline.bloodPressure, source: "measured" }],
      daysFlagged: 0,
      totalDays: 0,
      ratio: 0,
      longestStreak: 0,
    });
  }

  return findings;
}

/* ------------------------------------------------------------------ */
/* Wellness findings (healthy patterns over time)                     */
/* ------------------------------------------------------------------ */

export type WellnessFinding = {
  id: string;
  category: string;
  title: string;
  benefit: string;
  maintain: string;
  systems: BodySystemId[];
  metrics: HealthMetric[];
  daysMet: number;
  totalDays: number;
  ratio: number;
  longestStreak: number;
};

type WellnessRule = {
  id: string;
  category: string;
  title: string;
  benefit: string;
  maintain: string;
  systems: BodySystemId[];
  test: (log: DailyLog, targets: PersonalTargets) => boolean;
  metrics: (logs: DailyLog[], targets: PersonalTargets) => HealthMetric[];
};

const WELLNESS_RULES: WellnessRule[] = [
  {
    id: "regular-activity",
    category: "Physical activity",
    title: "Regular physical activity",
    benefit:
      "Regular movement supports cardiovascular fitness and muscle strength, and helps the body manage blood sugar.",
    maintain: "Keep your activity spread across the week rather than in one session.",
    systems: ["cardiovascular", "muscular", "respiratory"],
    test: (log, targets) =>
      log.steps >= targets.steps || log.exerciseMinutes >= targets.exerciseMinutes,
    metrics: (logs, targets) => [
      {
        label: "Days meeting step or exercise target",
        value: `${logs.filter((l) => l.steps >= targets.steps || l.exerciseMinutes >= targets.exerciseMinutes).length} of ${logs.length}`,
        source: "self-reported",
      },
    ],
  },
  {
    id: "quality-sleep",
    category: "Sleep",
    title: "Consistent quality sleep",
    benefit:
      "Meeting your sleep target supports cognitive function, mood regulation and physical recovery.",
    maintain: "Keep a steady bedtime and wake time, including at weekends.",
    systems: ["nervous", "muscular", "cardiovascular"],
    test: (log, targets) => log.sleepHours >= targets.sleepHours,
    metrics: (logs, targets) => [
      {
        label: "Nights meeting sleep target",
        value: `${logs.filter((l) => l.sleepHours >= targets.sleepHours).length} of ${logs.length}`,
        source: "self-reported",
      },
    ],
  },
  {
    id: "balanced-nutrition",
    category: "Nutrition",
    title: "Balanced nutrition routine",
    benefit:
      "A balanced, logged eating routine supports digestive, muscular and skeletal health by keeping fibre, protein and micronutrients consistent.",
    maintain: "Keep logging meals so you can see the balance over the week.",
    systems: ["digestive", "muscular", "skeletal"],
    test: (log) => nutritionLogged(log),
    metrics: (logs) => [
      {
        label: "Days with meals logged",
        value: `${logs.filter(nutritionLogged).length} of ${logs.length}`,
        source: "self-reported",
      },
    ],
  },
  {
    id: "adequate-hydration",
    category: "Hydration",
    title: "Adequate hydration",
    benefit:
      "Meeting your water target supports normal body functions such as circulation, digestion and temperature regulation.",
    maintain: "Keep water visible and sip steadily through the day.",
    systems: ["digestive", "cardiovascular"],
    test: (log, targets) => log.waterLiters >= targets.waterLiters,
    metrics: (logs, targets) => [
      {
        label: "Days meeting hydration target",
        value: `${logs.filter((l) => l.waterLiters >= targets.waterLiters).length} of ${logs.length}`,
        source: "self-reported",
      },
    ],
  },
  {
    id: "strength-training",
    category: "Strength",
    title: "Regular strength / conditioning training",
    benefit:
      "Reaching your exercise target supports muscle mass and bone density, which matter more with age.",
    maintain: "Include a couple of resistance or conditioning sessions each week.",
    systems: ["muscular", "skeletal"],
    test: (log, targets) => log.exerciseMinutes >= targets.exerciseMinutes,
    metrics: (logs, targets) => [
      {
        label: "Days meeting exercise target",
        value: `${logs.filter((l) => l.exerciseMinutes >= targets.exerciseMinutes).length} of ${logs.length}`,
        source: "self-reported",
      },
    ],
  },
  {
    id: "stress-management",
    category: "Stress",
    title: "Effective stress management",
    benefit:
      "Keeping stress low supports mental well-being and helps the cardiovascular and nervous systems stay balanced.",
    maintain: "Keep your down-regulation routines going even on busy days.",
    systems: ["nervous", "cardiovascular"],
    test: (log) => log.stressLevel <= 4,
    metrics: (logs) => [
      {
        label: "Days with low stress (≤4)",
        value: `${logs.filter((l) => l.stressLevel <= 4).length} of ${logs.length}`,
        source: "self-reported",
      },
    ],
  },
];

export function getWellnessFindings(logs: DailyLog[], targets: PersonalTargets): WellnessFinding[] {
  if (logs.length === 0) return [];

  const findings: WellnessFinding[] = [];
  for (const rule of WELLNESS_RULES) {
    const { flagged, longest } = countStreaks(logs, (log) => rule.test(log, targets));
    const ratio = flagged / logs.length;
    if (ratio < 0.3) continue;
    findings.push({
      id: rule.id,
      category: rule.category,
      title: rule.title,
      benefit: rule.benefit,
      maintain: rule.maintain,
      systems: rule.systems,
      metrics: rule.metrics(logs, targets),
      daysMet: flagged,
      totalDays: logs.length,
      ratio: Math.round(ratio * 100) / 100,
      longestStreak: longest,
    });
  }

  return findings.sort((a, b) => b.ratio - a.ratio);
}

/* ------------------------------------------------------------------ */
/* Six body systems health insights                                   */
/* ------------------------------------------------------------------ */

export type SystemHealth = {
  systemId: BodySystemId;
  systemName: string;
  score: number;
  positiveInfluences: string[];
  potentialRisks: string[];
  measurements: HealthMetric[];
  recommendations: string[];
};

type SystemMeasurementKey =
  "heightCm" | "weightKg" | "restingHeartRate" | "bloodPressure" | "bodyFatPct" | "waistCm";

const SYSTEM_MEASUREMENT_MAP: Record<BodySystemId, SystemMeasurementKey[]> = {
  nervous: ["restingHeartRate"],
  cardiovascular: ["restingHeartRate", "bloodPressure"],
  respiratory: [],
  muscular: ["weightKg", "bodyFatPct"],
  skeletal: ["heightCm", "weightKg"],
  digestive: ["weightKg", "waistCm"],
};

const MEASUREMENT_LABEL: Record<SystemMeasurementKey, string> = {
  heightCm: "Height",
  weightKg: "Weight",
  restingHeartRate: "Resting HR",
  bloodPressure: "Blood pressure",
  bodyFatPct: "Body fat",
  waistCm: "Waist",
};

function baselineMetricsForSystem(
  systemId: BodySystemId,
  baseline: BaselineProfile | null,
): HealthMetric[] {
  if (!baseline) return [];
  const metrics: HealthMetric[] = [];
  for (const key of SYSTEM_MEASUREMENT_MAP[systemId]) {
    const value = baseline[key];
    if (value === null || value === "") continue;
    const unit =
      key === "heightCm" || key === "waistCm"
        ? " cm"
        : key === "weightKg"
          ? " kg"
          : key === "restingHeartRate"
            ? " bpm"
            : key === "bodyFatPct"
              ? "%"
              : "";
    metrics.push({
      label: MEASUREMENT_LABEL[key],
      value: `${value}${unit}`,
      source: "measured",
    });
  }
  return metrics;
}

type SystemInput = {
  label: string;
  ratio: (profile: LifestyleProfile, targets: PersonalTargets) => number;
};

const SYSTEM_INPUTS: Record<BodySystemId, SystemInput[]> = {
  nervous: [
    { label: "Sleep", ratio: (p, t) => clamp01(p.sleepHours / Math.max(t.sleepHours, 1)) },
    { label: "Stress", ratio: (p) => clamp01((10 - p.stressLevel) / 6) },
    { label: "Screen time", ratio: (p) => clamp01((10 - p.screenTimeHours) / 6) },
  ],
  cardiovascular: [
    { label: "Steps", ratio: (p, t) => clamp01(p.steps / Math.max(t.steps, 1)) },
    {
      label: "Exercise",
      ratio: (p, t) => clamp01(p.exerciseMinutes / Math.max(t.exerciseMinutes, 1)),
    },
    { label: "Hydration", ratio: (p, t) => clamp01(p.waterLiters / Math.max(t.waterLiters, 0.1)) },
  ],
  respiratory: [
    {
      label: "Exercise",
      ratio: (p, t) => clamp01(p.exerciseMinutes / Math.max(t.exerciseMinutes, 1)),
    },
    { label: "Steps", ratio: (p, t) => clamp01(p.steps / Math.max(t.steps, 1)) },
  ],
  muscular: [
    {
      label: "Exercise",
      ratio: (p, t) => clamp01(p.exerciseMinutes / Math.max(t.exerciseMinutes, 1)),
    },
    { label: "Sleep", ratio: (p, t) => clamp01(p.sleepHours / Math.max(t.sleepHours, 1)) },
  ],
  skeletal: [
    { label: "Steps", ratio: (p, t) => clamp01(p.steps / Math.max(t.steps, 1)) },
    {
      label: "Exercise",
      ratio: (p, t) => clamp01(p.exerciseMinutes / Math.max(t.exerciseMinutes, 1)),
    },
  ],
  digestive: [
    { label: "Hydration", ratio: (p, t) => clamp01(p.waterLiters / Math.max(t.waterLiters, 0.1)) },
    { label: "Nutrition", ratio: (p) => clamp01(p.nutritionConsistency) },
  ],
};

export function getSystemHealth(
  logs: DailyLog[],
  targets: PersonalTargets,
  baseline: BaselineProfile | null,
): SystemHealth[] {
  const profile = getCurrentProfile(logs);
  const lifestyleRisks = getLifestyleRiskFindings(logs, targets);
  const wellness = getWellnessFindings(logs, targets);

  return BODY_SYSTEMS.map((system) => {
    const inputs = SYSTEM_INPUTS[system.id];
    const score =
      inputs.length === 0
        ? 0
        : Math.round(
            (inputs.reduce((sum, input) => sum + input.ratio(profile, targets), 0) /
              inputs.length) *
              100,
          );

    const positiveInfluences = wellness
      .filter((finding) => finding.systems.includes(system.id))
      .map((finding) => finding.title);

    const potentialRisks = lifestyleRisks
      .filter((risk) => risk.systems.includes(system.id))
      .map((risk) => risk.title);

    const recommendations = Array.from(
      new Set(
        lifestyleRisks
          .filter((risk) => risk.systems.includes(system.id))
          .map((risk) => risk.recommendation),
      ),
    );

    return {
      systemId: system.id,
      systemName: system.name,
      score,
      positiveInfluences:
        positiveInfluences.length > 0
          ? positiveInfluences
          : ["No strong supporting habit detected yet for this system."],
      potentialRisks:
        potentialRisks.length > 0
          ? potentialRisks
          : ["No lifestyle-related concern detected for this system."],
      measurements: baselineMetricsForSystem(system.id, baseline),
      recommendations:
        recommendations.length > 0
          ? recommendations
          : ["Keep your current habits consistent to maintain this system."],
    };
  });
}

/* ------------------------------------------------------------------ */
/* Future health scenario simulator                                   */
/* ------------------------------------------------------------------ */

export type ScenarioInput = {
  sleepHours: number;
  steps: number;
  exerciseMinutes: number;
  waterLiters: number;
  stressLevel: number;
  screenTimeHours: number;
  nutritionConsistency: number;
};

export type ScenarioRiskRow = {
  id: string;
  title: string;
  category: string;
  current: number;
  projected: number;
};

export type ScenarioProjection = {
  currentOutlook: number;
  projectedOutlook: number;
  perRisk: ScenarioRiskRow[];
  benefits: string[];
};

export function getRiskConcerns(
  profile: LifestyleProfile,
  targets: PersonalTargets,
): { id: string; title: string; category: string; concern: number }[] {
  return LIFESTYLE_RISK_RULES.map((rule) => ({
    id: rule.id,
    title: rule.title,
    category: rule.category,
    concern: Math.round(clamp01(rule.concern(profile, targets) / 100) * 100),
  }));
}

function outlookFromConcerns(concerns: number[]): number {
  if (concerns.length === 0) return 100;
  const mean = concerns.reduce((sum, value) => sum + value, 0) / concerns.length;
  return Math.round(100 - mean);
}

export function simulateScenario(
  current: LifestyleProfile,
  scenario: ScenarioInput,
  targets: PersonalTargets,
): ScenarioProjection {
  const currentConcerns = getRiskConcerns(current, targets);
  const projectedConcerns = getRiskConcerns(
    {
      sleepHours: scenario.sleepHours,
      steps: scenario.steps,
      exerciseMinutes: scenario.exerciseMinutes,
      waterLiters: scenario.waterLiters,
      stressLevel: scenario.stressLevel,
      screenTimeHours: scenario.screenTimeHours,
      nutritionConsistency: scenario.nutritionConsistency,
    },
    targets,
  );

  const perRisk: ScenarioRiskRow[] = currentConcerns.map((row, index) => {
    const projected = projectedConcerns[index]?.concern ?? row.concern;
    return {
      id: row.id,
      title: row.title,
      category: row.category,
      current: row.concern,
      projected,
    };
  });

  const benefits: string[] = [];
  const improved = (key: keyof ScenarioInput, threshold: number, higherIsBetter: boolean) => {
    const delta = scenario[key] - current[key];
    return higherIsBetter ? delta >= threshold : -delta >= threshold;
  };

  if (improved("sleepHours", 0.5, true)) {
    benefits.push(
      "More consistent sleep supports metabolic regulation, recovery and cognitive function.",
    );
  }
  if (improved("steps", 1000, true)) {
    benefits.push(
      "Increasing daily movement supports cardiovascular fitness and helps the body manage blood sugar.",
    );
  }
  if (improved("exerciseMinutes", 10, true)) {
    benefits.push(
      "More regular exercise supports muscle strength, bone density and aerobic capacity.",
    );
  }
  if (improved("waterLiters", 0.4, true)) {
    benefits.push("Better hydration supports circulation, digestion and normal body functions.");
  }
  if (improved("stressLevel", 2, false)) {
    benefits.push("Lower stress supports cardiovascular balance and mental well-being.");
  }
  if (improved("screenTimeHours", 1.5, false)) {
    benefits.push(
      "Less sedentary screen time reduces metabolic strain and supports better evening wind-down.",
    );
  }
  if (improved("nutritionConsistency", 20, true)) {
    benefits.push(
      "A more consistent eating routine supports digestive, muscular and skeletal health.",
    );
  }

  return {
    currentOutlook: outlookFromConcerns(currentConcerns.map((row) => row.concern)),
    projectedOutlook: outlookFromConcerns(projectedConcerns.map((row) => row.concern)),
    perRisk,
    benefits,
  };
}

/* ------------------------------------------------------------------ */
/* Suggestion presets for the simulator                               */
/* ------------------------------------------------------------------ */

export type ScenarioPreset = {
  id: string;
  label: string;
  question: string;
  apply: (profile: LifestyleProfile, targets: PersonalTargets) => ScenarioInput;
};

export const SCENARIO_PRESETS: ScenarioPreset[] = [
  {
    id: "walk",
    label: "Increase daily walking",
    question: "What if I increase my daily walking?",
    apply: (profile, targets) => ({
      ...toScenario(profile),
      steps: Math.min(targets.steps + 2000, Math.max(profile.steps + 2500, targets.steps)),
    }),
  },
  {
    id: "sleep",
    label: "Improve sleep duration",
    question: "What if I improve my sleep duration?",
    apply: (profile, targets) => ({
      ...toScenario(profile),
      sleepHours: Math.min(9, Math.max(profile.sleepHours + 1, targets.sleepHours)),
    }),
  },
  {
    id: "exercise",
    label: "Exercise regularly",
    question: "What if I exercise regularly?",
    apply: (profile, targets) => ({
      ...toScenario(profile),
      exerciseMinutes: Math.max(profile.exerciseMinutes + 20, targets.exerciseMinutes),
    }),
  },
  {
    id: "nutrition",
    label: "Improve my nutrition",
    question: "What if I improve my nutrition?",
    apply: (profile) => ({
      ...toScenario(profile),
      nutritionConsistency: Math.min(1, Math.max(profile.nutritionConsistency + 0.4, 0.8)),
      waterLiters: Math.max(profile.waterLiters + 0.4, profile.waterLiters),
    }),
  },
];

export function toScenario(profile: LifestyleProfile): ScenarioInput {
  return {
    sleepHours: profile.sleepHours,
    steps: profile.steps,
    exerciseMinutes: profile.exerciseMinutes,
    waterLiters: profile.waterLiters,
    stressLevel: profile.stressLevel,
    screenTimeHours: profile.screenTimeHours,
    nutritionConsistency: profile.nutritionConsistency,
  };
}
