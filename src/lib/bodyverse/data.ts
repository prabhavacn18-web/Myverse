export const BODYVERSE_STORAGE_KEY = "bodyverse:demo:v1";

export const BODY_SYSTEMS = [
  { id: "nervous", name: "Nervous", detail: "Brain · focus · rest", model: "brain" },
  {
    id: "cardiovascular",
    name: "Cardiovascular",
    detail: "Heart · circulation · movement",
    model: "heart",
  },
  {
    id: "respiratory",
    name: "Respiratory",
    detail: "Lungs · breathing · activity",
    model: "lungs",
  },
  {
    id: "muscular",
    name: "Muscular",
    detail: "Strength · movement · recovery",
    model: "muscle-figure",
  },
  {
    id: "skeletal",
    name: "Skeletal",
    detail: "Bones · posture · daily movement",
    model: "skeleton",
  },
  {
    id: "digestive",
    name: "Digestive",
    detail: "Meals · water · routine",
    model: "stomach",
  },
] as const;

export type BodySystemId = (typeof BODY_SYSTEMS)[number]["id"];

export type DailyLog = {
  date: string;
  sleepHours: number;
  steps: number;
  waterLiters: number;
  nutritionNotes: string;
  exerciseMinutes: number;
  screenTimeHours: number;
  stressLevel: number;
};

export type PersonalTargets = {
  sleepHours: number;
  steps: number;
  waterLiters: number;
  exerciseMinutes: number;
};

export type FitnessLevel = "sedentary" | "beginner" | "intermediate" | "advanced";

export const FITNESS_LEVELS: FitnessLevel[] = [
  "sedentary",
  "beginner",
  "intermediate",
  "advanced",
];

export const FITNESS_LEVEL_LABELS: Record<FitnessLevel, string> = {
  sedentary: "Sedentary",
  beginner: "Beginner",
  intermediate: "Intermediate",
  advanced: "Advanced",
};

/** One-time baseline assessment captured from the "Current Body Status" form. */
export type BaselineProfile = {
  age: number | null;
  heightCm: number | null;
  weightKg: number | null;
  gender: string;
  restingHeartRate: number | null;
  bloodPressure: string;
  fitnessLevel: FitnessLevel;
  waistCm: number | null;
  chestCm: number | null;
  hipsCm: number | null;
  bodyFatPct: number | null;
  createdAt: string;
};

/** A dated snapshot of body measurements used for progress tracking. */
export type MeasurementEntry = {
  date: string;
  weightKg: number | null;
  waistCm: number | null;
  chestCm: number | null;
  hipsCm: number | null;
  bodyFatPct: number | null;
  restingHeartRate: number | null;
};

export type BodyverseState = {
  logs: DailyLog[];
  targets: PersonalTargets;
  selectedSystem: BodySystemId;
  baseline: BaselineProfile | null;
  measurements: MeasurementEntry[];
};

export const DEFAULT_TARGETS: PersonalTargets = {
  sleepHours: 8,
  steps: 8000,
  waterLiters: 2.4,
  exerciseMinutes: 30,
};

const SAMPLE_VALUES = [
  { sleepHours: 6.8, steps: 6230, waterLiters: 1.6, exerciseMinutes: 22, screenTimeHours: 6.2, stressLevel: 7 },
  { sleepHours: 7.1, steps: 7810, waterLiters: 2, exerciseMinutes: 35, screenTimeHours: 5.1, stressLevel: 5 },
  { sleepHours: 7.8, steps: 8400, waterLiters: 2.2, exerciseMinutes: 42, screenTimeHours: 4.8, stressLevel: 4 },
  { sleepHours: 6.4, steps: 5900, waterLiters: 1.8, exerciseMinutes: 18, screenTimeHours: 7.3, stressLevel: 8 },
  { sleepHours: 7.5, steps: 9210, waterLiters: 2.1, exerciseMinutes: 55, screenTimeHours: 5.6, stressLevel: 4 },
  { sleepHours: 6.9, steps: 7420, waterLiters: 2, exerciseMinutes: 26, screenTimeHours: 6.7, stressLevel: 6 },
  { sleepHours: 7.4, steps: 8140, waterLiters: 1.9, exerciseMinutes: 34, screenTimeHours: 5.4, stressLevel: 5 },
] as const;

const SAMPLE_MEALS = [
  "Oats, berries · lentil bowl",
  "Eggs, greens · rice bowl",
  "Yogurt, fruit · roasted vegetables",
  "Toast, soup · citrus",
  "Oat bowl · salmon and greens",
  "Fruit, beans · roasted vegetables",
  "Oats, berries · lentil bowl",
] as const;

export function createSeedState(today = new Date()): BodyverseState {
  const logs = SAMPLE_VALUES.map((values, index) => {
    const date = new Date(today);
    date.setDate(today.getDate() - (SAMPLE_VALUES.length - index - 1));

    return {
      ...values,
      date: date.toISOString().slice(0, 10),
      nutritionNotes: SAMPLE_MEALS[index] ?? "Meal notes not added",
    };
  });

  return {
    logs,
    targets: DEFAULT_TARGETS,
    selectedSystem: "nervous",
    baseline: null,
    measurements: [],
  };
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null;
}

function isDailyLog(value: unknown): value is DailyLog {
  if (!isRecord(value)) return false;

  return (
    typeof value["date"] === "string" &&
    typeof value["sleepHours"] === "number" &&
    typeof value["steps"] === "number" &&
    typeof value["waterLiters"] === "number" &&
    typeof value["nutritionNotes"] === "string" &&
    typeof value["exerciseMinutes"] === "number" &&
    typeof value["screenTimeHours"] === "number" &&
    typeof value["stressLevel"] === "number"
  );
}

function isTargets(value: unknown): value is PersonalTargets {
  if (!isRecord(value)) return false;

  return (
    typeof value["sleepHours"] === "number" &&
    typeof value["steps"] === "number" &&
    typeof value["waterLiters"] === "number" &&
    typeof value["exerciseMinutes"] === "number"
  );
}

function numOrNull(value: unknown): number | null {
  return typeof value === "number" && Number.isFinite(value) ? value : null;
}

function parseBaseline(value: unknown): BaselineProfile | null {
  if (!isRecord(value)) return null;
  const fitness = value["fitnessLevel"];
  return {
    age: numOrNull(value["age"]),
    heightCm: numOrNull(value["heightCm"]),
    weightKg: numOrNull(value["weightKg"]),
    gender: typeof value["gender"] === "string" ? value["gender"] : "",
    restingHeartRate: numOrNull(value["restingHeartRate"]),
    bloodPressure: typeof value["bloodPressure"] === "string" ? value["bloodPressure"] : "",
    fitnessLevel: FITNESS_LEVELS.includes(fitness as FitnessLevel)
      ? (fitness as FitnessLevel)
      : "beginner",
    waistCm: numOrNull(value["waistCm"]),
    chestCm: numOrNull(value["chestCm"]),
    hipsCm: numOrNull(value["hipsCm"]),
    bodyFatPct: numOrNull(value["bodyFatPct"]),
    createdAt: typeof value["createdAt"] === "string" ? value["createdAt"] : "",
  };
}

function parseMeasurement(value: unknown): MeasurementEntry | null {
  if (!isRecord(value) || typeof value["date"] !== "string") return null;
  return {
    date: value["date"],
    weightKg: numOrNull(value["weightKg"]),
    waistCm: numOrNull(value["waistCm"]),
    chestCm: numOrNull(value["chestCm"]),
    hipsCm: numOrNull(value["hipsCm"]),
    bodyFatPct: numOrNull(value["bodyFatPct"]),
    restingHeartRate: numOrNull(value["restingHeartRate"]),
  };
}

export function parseBodyverseState(raw: string): BodyverseState | undefined {
  try {
    const parsed: unknown = JSON.parse(raw);
    if (!isRecord(parsed)) return undefined;

    const logs = parsed["logs"];
    const targets = parsed["targets"];
    const matchedSystem = BODY_SYSTEMS.find((system) => system.id === parsed["selectedSystem"]);

    if (
      !Array.isArray(logs) ||
      !logs.every(isDailyLog) ||
      !isTargets(targets) ||
      !matchedSystem
    ) {
      return undefined;
    }

    const rawMeasurements = parsed["measurements"];

    return {
      logs,
      targets,
      selectedSystem: matchedSystem.id,
      baseline: parseBaseline(parsed["baseline"]),
      measurements: Array.isArray(rawMeasurements)
        ? rawMeasurements
            .map(parseMeasurement)
            .filter((entry): entry is MeasurementEntry => entry !== null)
        : [],
    };
  } catch {
    return undefined;
  }
}

export function getLatestLog(logs: DailyLog[]): DailyLog | undefined {
  return [...logs].sort((a, b) => b.date.localeCompare(a.date))[0];
}

export function formatLogDate(date: string, options: Intl.DateTimeFormatOptions = {}) {
  return new Intl.DateTimeFormat("en", {
    month: "short",
    day: "numeric",
    ...options,
  }).format(new Date(`${date}T12:00:00`));
}

export function formatHours(value: number) {
  const hours = Math.floor(value);
  const minutes = Math.round((value - hours) * 60);
  return minutes === 0 ? `${hours}h` : `${hours}h ${minutes}m`;
}

/** Body Mass Index from height (cm) and weight (kg). Returns null when either is missing. */
export function computeBmi(heightCm: number | null, weightKg: number | null): number | null {
  if (!heightCm || !weightKg || heightCm <= 0) return null;
  const metres = heightCm / 100;
  return Math.round((weightKg / (metres * metres)) * 10) / 10;
}

/** Neutral wording for BMI — informational only, never a diagnosis. */
export function getBmiBand(bmi: number): { label: string; color: string } {
  if (bmi < 18.5) return { label: "Below common reference range", color: "#38bdf8" };
  if (bmi < 25) return { label: "Within common reference range", color: "#4ade80" };
  if (bmi < 30) return { label: "Above common reference range", color: "#fbbf24" };
  return { label: "Well above common reference range", color: "#f87171" };
}

/** Earliest recorded measurement (the initial baseline snapshot). */
export function getBaselineMeasurement(
  measurements: MeasurementEntry[],
): MeasurementEntry | undefined {
  return [...measurements].sort((a, b) => a.date.localeCompare(b.date))[0];
}

/** Most recent recorded measurement. */
export function getLatestMeasurement(
  measurements: MeasurementEntry[],
): MeasurementEntry | undefined {
  return [...measurements].sort((a, b) => b.date.localeCompare(a.date))[0];
}