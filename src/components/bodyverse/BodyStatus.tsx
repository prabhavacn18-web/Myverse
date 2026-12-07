import { useMemo, useState } from "react";
import {
  Activity,
  AlertTriangle,
  ArrowDownRight,
  ArrowUpRight,
  Bone,
  Brain,
  CheckCircle2,
  ClipboardList,
  Droplets,
  Dumbbell,
  Eye,
  Heart,
  Info,
  Lightbulb,
  Minus,
  Moon,
  RefreshCw,
  Save,
  Sparkles,
  Trash2,
  TrendingUp,
  UtensilsCrossed,
  Wind,
} from "lucide-react";
import {
  CartesianGrid,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { useBodyverse } from "@/lib/bodyverse/store";
import {
  BODY_SYSTEMS,
  computeBmi,
  FITNESS_LEVELS,
  FITNESS_LEVEL_LABELS,
  formatHours,
  formatLogDate,
  getBaselineMeasurement,
  getBmiBand,
  getLatestLog,
  getLatestMeasurement,
  type BaselineProfile,
  type BodySystemId,
  type FitnessLevel,
  type MeasurementEntry,
} from "@/lib/bodyverse/data";
import {
  getImprovementAreas,
  getNarrativeInsights,
  getOverallScore,
  getSystemAnalysis,
  getTrendSummary,
  type Severity,
} from "@/lib/bodyverse/insights";
import { SYSTEM_COLORS } from "./AnatomyViewer";
import { cn } from "@/lib/utils";

/* ------------------------------------------------------------------ */
/* Shared helpers                                                     */
/* ------------------------------------------------------------------ */

const SYSTEM_ICONS: Record<BodySystemId, typeof Brain> = {
  nervous: Brain,
  cardiovascular: Heart,
  respiratory: Wind,
  muscular: Dumbbell,
  skeletal: Bone,
  digestive: UtensilsCrossed,
};

const SEVERITY_META: Record<
  Severity,
  { label: string; color: string; bg: string; icon: typeof Brain }
> = {
  attention: { label: "Needs attention", color: "#f87171", bg: "rgba(248,113,113,0.1)", icon: AlertTriangle },
  watch: { label: "Worth watching", color: "#fbbf24", bg: "rgba(251,191,36,0.1)", icon: Eye },
  good: { label: "On track", color: "#4ade80", bg: "rgba(74,222,128,0.1)", icon: CheckCircle2 },
};

function toNum(value: string): number | null {
  const trimmed = value.trim();
  if (trimmed === "") return null;
  const parsed = Number(trimmed);
  return Number.isFinite(parsed) ? parsed : null;
}

function todayIso() {
  return new Date().toISOString().slice(0, 10);
}

function toneFromRatio(ratio: number): { label: string; color: string } {
  if (ratio >= 1) return { label: "On target", color: "#4ade80" };
  if (ratio >= 0.75) return { label: "Close to target", color: "#fbbf24" };
  return { label: "Below target", color: "#f87171" };
}

function InputField({
  label,
  value,
  onChange,
  type = "text",
  placeholder,
}: {
  label: string;
  value: string;
  onChange: (value: string) => void;
  type?: string;
  placeholder?: string;
}) {
  return (
    <div>
      <label className="mb-1 block text-[10px] uppercase tracking-wider text-slate-400">
        {label}
      </label>
      <input
        type={type}
        value={value}
        placeholder={placeholder}
        onChange={(e) => onChange(e.target.value)}
        className="w-full rounded-lg border border-white/10 bg-white/5 px-3 py-2 text-sm text-white placeholder:text-slate-500 focus:border-cyan-400/50 focus:outline-none"
      />
    </div>
  );
}

function SelectField({
  label,
  value,
  onChange,
  options,
}: {
  label: string;
  value: string;
  onChange: (value: string) => void;
  options: { value: string; label: string }[];
}) {
  return (
    <div>
      <label className="mb-1 block text-[10px] uppercase tracking-wider text-slate-400">
        {label}
      </label>
      <select
        value={value}
        onChange={(e) => onChange(e.target.value)}
        className="w-full rounded-lg border border-white/10 bg-white/5 px-3 py-2 text-sm text-white focus:border-cyan-400/50 focus:outline-none"
      >
        {options.map((option) => (
          <option key={option.value} value={option.value} className="bg-slate-900">
            {option.label}
          </option>
        ))}
      </select>
    </div>
  );
}

function Disclaimer() {
  return (
    <div className="flex items-start gap-3 rounded-xl border border-amber-400/20 bg-amber-400/5 p-4">
      <Lightbulb className="mt-0.5 h-4 w-4 shrink-0 text-amber-400" />
      <p className="text-xs leading-relaxed text-amber-200/80">
        This assessment combines your own measurements with your logged lifestyle habits to show
        general wellbeing patterns. It is an estimate, not a medical diagnosis, and it does not
        detect or treat any condition. Consult a professional for medical advice.
      </p>
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* Baseline assessment form                                           */
/* ------------------------------------------------------------------ */

type BaselineDraft = {
  age: string;
  heightCm: string;
  weightKg: string;
  gender: string;
  restingHeartRate: string;
  bloodPressure: string;
  fitnessLevel: FitnessLevel;
  waistCm: string;
  chestCm: string;
  hipsCm: string;
  bodyFatPct: string;
};

function toDraft(baseline: BaselineProfile | null): BaselineDraft {
  return {
    age: baseline?.age?.toString() ?? "",
    heightCm: baseline?.heightCm?.toString() ?? "",
    weightKg: baseline?.weightKg?.toString() ?? "",
    gender: baseline?.gender ?? "",
    restingHeartRate: baseline?.restingHeartRate?.toString() ?? "",
    bloodPressure: baseline?.bloodPressure ?? "",
    fitnessLevel: baseline?.fitnessLevel ?? "beginner",
    waistCm: baseline?.waistCm?.toString() ?? "",
    chestCm: baseline?.chestCm?.toString() ?? "",
    hipsCm: baseline?.hipsCm?.toString() ?? "",
    bodyFatPct: baseline?.bodyFatPct?.toString() ?? "",
  };
}

function BaselineForm({
  initial,
  onSave,
  onCancel,
}: {
  initial: BaselineProfile | null;
  onSave: (profile: BaselineProfile) => void;
  onCancel?: () => void;
}) {
  const [draft, setDraft] = useState<BaselineDraft>(() => toDraft(initial));
  const set = (key: keyof BaselineDraft, value: string) =>
    setDraft((prev) => ({ ...prev, [key]: value }));

  const submit = () => {
    onSave({
      age: toNum(draft.age),
      heightCm: toNum(draft.heightCm),
      weightKg: toNum(draft.weightKg),
      gender: draft.gender,
      restingHeartRate: toNum(draft.restingHeartRate),
      bloodPressure: draft.bloodPressure.trim(),
      fitnessLevel: draft.fitnessLevel,
      waistCm: toNum(draft.waistCm),
      chestCm: toNum(draft.chestCm),
      hipsCm: toNum(draft.hipsCm),
      bodyFatPct: toNum(draft.bodyFatPct),
      createdAt: initial?.createdAt ?? new Date().toISOString(),
    });
  };

  return (
    <div className="bv-panel space-y-6 p-6">
      <div className="flex items-center gap-3">
        <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-gradient-to-br from-cyan-500/30 to-blue-600/30 ring-1 ring-cyan-400/30">
          <ClipboardList className="h-5 w-5 text-cyan-300" />
        </div>
        <div>
          <h3 className="text-base font-bold text-white">
            {initial ? "Update baseline assessment" : "Initial body assessment"}
          </h3>
          <p className="text-xs text-slate-400">
            Enter what you know — optional fields can be left empty.
          </p>
        </div>
      </div>

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        <InputField label="Age (years)" type="number" value={draft.age} onChange={(v) => set("age", v)} placeholder="e.g. 32" />
        <InputField label="Height (cm)" type="number" value={draft.heightCm} onChange={(v) => set("heightCm", v)} placeholder="e.g. 175" />
        <InputField label="Weight (kg)" type="number" value={draft.weightKg} onChange={(v) => set("weightKg", v)} placeholder="e.g. 72" />
        <SelectField
          label="Gender (optional)"
          value={draft.gender}
          onChange={(v) => set("gender", v)}
          options={[
            { value: "", label: "Not specified" },
            { value: "Female", label: "Female" },
            { value: "Male", label: "Male" },
            { value: "Non-binary", label: "Non-binary" },
            { value: "Prefer not to say", label: "Prefer not to say" },
          ]}
        />
        <InputField
          label="Resting heart rate (bpm)"
          type="number"
          value={draft.restingHeartRate}
          onChange={(v) => set("restingHeartRate", v)}
          placeholder="e.g. 62"
        />
        <InputField
          label="Blood pressure (optional)"
          value={draft.bloodPressure}
          onChange={(v) => set("bloodPressure", v)}
          placeholder="e.g. 118/76"
        />
        <SelectField
          label="Fitness level"
          value={draft.fitnessLevel}
          onChange={(v) => set("fitnessLevel", v as FitnessLevel)}
          options={FITNESS_LEVELS.map((level) => ({
            value: level,
            label: FITNESS_LEVEL_LABELS[level],
          }))}
        />
      </div>

      <div>
        <p className="mb-2 text-[10px] uppercase tracking-wider text-slate-500">
          Other body measurements (optional)
        </p>
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-4">
          <InputField label="Waist (cm)" type="number" value={draft.waistCm} onChange={(v) => set("waistCm", v)} placeholder="e.g. 80" />
          <InputField label="Chest (cm)" type="number" value={draft.chestCm} onChange={(v) => set("chestCm", v)} placeholder="e.g. 98" />
          <InputField label="Hips (cm)" type="number" value={draft.hipsCm} onChange={(v) => set("hipsCm", v)} placeholder="e.g. 96" />
          <InputField label="Body fat (%)" type="number" value={draft.bodyFatPct} onChange={(v) => set("bodyFatPct", v)} placeholder="e.g. 18" />
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-3">
        <button
          onClick={submit}
          className="flex items-center gap-2 rounded-xl bg-gradient-to-r from-cyan-500 to-blue-600 px-5 py-2.5 text-sm font-semibold text-white transition-all hover:brightness-110 bv-glow-cyan"
        >
          <Save className="h-4 w-4" />
          {initial ? "Save baseline" : "Generate my body status"}
        </button>
        {onCancel && (
          <button
            onClick={onCancel}
            className="rounded-xl border border-white/10 bg-white/5 px-4 py-2.5 text-sm font-medium text-slate-300 transition-colors hover:bg-white/10"
          >
            Cancel
          </button>
        )}
      </div>
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* Progress: update measurements                                      */
/* ------------------------------------------------------------------ */

function MeasurementForm({
  initial,
  onSave,
}: {
  initial: MeasurementEntry | undefined;
  onSave: (entry: MeasurementEntry) => void;
}) {
  const [draft, setDraft] = useState(() => ({
    weightKg: initial?.weightKg?.toString() ?? "",
    waistCm: initial?.waistCm?.toString() ?? "",
    chestCm: initial?.chestCm?.toString() ?? "",
    hipsCm: initial?.hipsCm?.toString() ?? "",
    bodyFatPct: initial?.bodyFatPct?.toString() ?? "",
    restingHeartRate: initial?.restingHeartRate?.toString() ?? "",
  }));
  const [saved, setSaved] = useState(false);

  const set = (key: keyof typeof draft, value: string) =>
    setDraft((prev) => ({ ...prev, [key]: value }));

  const submit = () => {
    onSave({
      date: todayIso(),
      weightKg: toNum(draft.weightKg),
      waistCm: toNum(draft.waistCm),
      chestCm: toNum(draft.chestCm),
      hipsCm: toNum(draft.hipsCm),
      bodyFatPct: toNum(draft.bodyFatPct),
      restingHeartRate: toNum(draft.restingHeartRate),
    });
    setSaved(true);
    setTimeout(() => setSaved(false), 2500);
  };

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-2 gap-4 sm:grid-cols-3">
        <InputField label="Weight (kg)" type="number" value={draft.weightKg} onChange={(v) => set("weightKg", v)} />
        <InputField label="Waist (cm)" type="number" value={draft.waistCm} onChange={(v) => set("waistCm", v)} />
        <InputField label="Chest (cm)" type="number" value={draft.chestCm} onChange={(v) => set("chestCm", v)} />
        <InputField label="Hips (cm)" type="number" value={draft.hipsCm} onChange={(v) => set("hipsCm", v)} />
        <InputField label="Body fat (%)" type="number" value={draft.bodyFatPct} onChange={(v) => set("bodyFatPct", v)} />
        <InputField label="Resting HR (bpm)" type="number" value={draft.restingHeartRate} onChange={(v) => set("restingHeartRate", v)} />
      </div>
      <div className="flex items-center gap-3">
        <button
          onClick={submit}
          className="flex items-center gap-2 rounded-xl border border-cyan-400/40 bg-cyan-500/10 px-4 py-2 text-sm font-semibold text-cyan-200 transition-colors hover:bg-cyan-500/20"
        >
          <Save className="h-4 w-4" /> Save today's measurements
        </button>
        {saved && (
          <span className="flex items-center gap-1.5 text-sm text-emerald-400">
            <CheckCircle2 className="h-4 w-4" /> Saved
          </span>
        )}
      </div>
    </div>
  );
}

function DeltaRow({
  label,
  from,
  to,
  unit,
}: {
  label: string;
  from: number | null;
  to: number | null;
  unit: string;
}) {
  if (from === null || to === null) return null;
  const delta = Math.round((to - from) * 10) / 10;
  const flat = Math.abs(delta) < 0.05;
  const up = delta > 0;
  const Icon = flat ? Minus : up ? ArrowUpRight : ArrowDownRight;
  const color = flat ? "#94a3b8" : "#22d3ee";
  return (
    <div className="flex items-center justify-between rounded-lg bg-white/5 px-3 py-2.5">
      <span className="text-xs text-slate-300">{label}</span>
      <div className="flex items-center gap-2" style={{ color }}>
        <Icon className="h-3.5 w-3.5" />
        <span className="text-xs font-semibold">
          {from} {unit} → {to} {unit}
          {!flat && <span className="ml-1">({up ? "+" : ""}{delta})</span>}
        </span>
      </div>
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* Main page                                                          */
/* ------------------------------------------------------------------ */

export function BodyStatus() {
  const {
    logs,
    targets,
    baseline,
    measurements,
    setBaseline,
    addMeasurement,
    clearBaseline,
  } = useBodyverse();

  const [editing, setEditing] = useState(false);

  const latest = getLatestLog(logs);

  const bmi = baseline ? computeBmi(baseline.heightCm, baseline.weightKg) : null;
  const bmiBand = bmi !== null ? getBmiBand(bmi) : null;

  const systemAnalysis = useMemo(
    () => (latest ? getSystemAnalysis(latest, targets, baseline) : []),
    [latest, targets, baseline],
  );
  const improvements = useMemo(
    () => (latest ? getImprovementAreas(latest, targets) : []),
    [latest, targets],
  );
  const trends = useMemo(() => getTrendSummary(logs, targets), [logs, targets]);
  const narrative = useMemo(
    () => (latest ? getNarrativeInsights(latest, targets) : []),
    [latest, targets],
  );
  const score = latest ? getOverallScore(latest, targets) : 0;

  const firstMeasurement = getBaselineMeasurement(measurements);
  const latestMeasurement = getLatestMeasurement(measurements);
  const progressData = measurements.map((entry) => ({
    day: formatLogDate(entry.date, { month: "short", day: "numeric" }),
    weight: entry.weightKg,
    waist: entry.waistCm,
    bodyFat: entry.bodyFatPct,
  }));

  const exerciseTrend = trends.find((t) => t.metric === "Exercise");

  /* ---- No baseline yet: show the assessment workflow ---- */
  if (!baseline) {
    return (
      <div className="space-y-6">
        <div className="flex flex-col gap-1">
          <h2 className="text-2xl font-bold text-white">My Current Body Status</h2>
          <p className="text-sm text-slate-400">
            Start with a quick baseline assessment. We combine it with your existing lifestyle
            log to build your body status.
          </p>
        </div>

        <Disclaimer />

        <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
          <div className="lg:col-span-2">
            <BaselineForm initial={null} onSave={setBaseline} />
          </div>

          <div className="space-y-4">
            <div className="bv-panel p-5">
              <h3 className="mb-3 flex items-center gap-2 text-sm font-semibold text-white">
                <Activity className="h-4 w-4 text-cyan-400" /> Lifestyle data ready to use
              </h3>
              {latest ? (
                <div className="space-y-2 text-xs">
                  {[
                    { label: "Sleep", value: formatHours(latest.sleepHours) },
                    { label: "Steps", value: latest.steps.toLocaleString() },
                    { label: "Water", value: `${latest.waterLiters.toFixed(1)} L` },
                    { label: "Exercise", value: `${latest.exerciseMinutes} min` },
                    { label: "Stress", value: `${latest.stressLevel} / 10` },
                    { label: "Screen time", value: `${latest.screenTimeHours.toFixed(1)} h` },
                    { label: "Nutrition", value: latest.nutritionNotes || "Not logged" },
                  ].map((row) => (
                    <div
                      key={row.label}
                      className="flex items-center justify-between rounded-lg bg-white/5 px-3 py-2"
                    >
                      <span className="text-slate-400">{row.label}</span>
                      <span className="max-w-[60%] truncate text-right font-semibold text-white">
                        {row.value}
                      </span>
                    </div>
                  ))}
                </div>
              ) : (
                <p className="text-xs text-slate-400">
                  No lifestyle data yet. Add a Daily Lifestyle Log to enrich your analysis.
                </p>
              )}
            </div>
            <div className="bv-panel flex items-start gap-3 p-5">
              <Info className="mt-0.5 h-4 w-4 shrink-0 text-cyan-400" />
              <p className="text-xs leading-relaxed text-slate-300">
                Your lifestyle habits are pulled from the Daily Lifestyle Log automatically — you
                never re-enter them here.
              </p>
            </div>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
        <div className="flex flex-col gap-1">
          <h2 className="text-2xl font-bold text-white">My Current Body Status</h2>
          <p className="text-sm text-slate-400">
            Baseline assessed {baseline.createdAt ? formatLogDate(baseline.createdAt.slice(0, 10)) : "recently"} · combined with your
            latest lifestyle log.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <button
            onClick={() => setEditing((v) => !v)}
            className="flex items-center gap-2 rounded-xl border border-white/10 bg-white/5 px-4 py-2 text-xs font-medium text-slate-200 transition-colors hover:bg-white/10"
          >
            <RefreshCw className="h-3.5 w-3.5" /> Re-run assessment
          </button>
          <button
            onClick={clearBaseline}
            className="flex items-center gap-2 rounded-xl border border-rose-400/20 bg-rose-500/5 px-4 py-2 text-xs font-medium text-rose-200 transition-colors hover:bg-rose-500/15"
          >
            <Trash2 className="h-3.5 w-3.5" /> Clear
          </button>
        </div>
      </div>

      <Disclaimer />

      {editing && (
        <BaselineForm
          initial={baseline}
          onSave={(profile) => {
            setBaseline(profile);
            setEditing(false);
          }}
          onCancel={() => setEditing(false)}
        />
      )}

      {/* Baseline summary */}
      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        <div className="bv-panel p-4">
          <p className="text-xs text-slate-400">BMI</p>
          <p className="mt-1 text-2xl font-bold bv-glow-text" style={{ color: bmiBand?.color ?? "#94a3b8" }}>
            {bmi ?? "—"}
          </p>
          <p className="mt-1 text-[11px] text-slate-400">
            {bmiBand?.label ?? "Add height & weight"}
          </p>
        </div>
        <div className="bv-panel p-4">
          <p className="text-xs text-slate-400">Weight</p>
          <p className="mt-1 text-2xl font-bold text-white">
            {baseline.weightKg !== null ? `${baseline.weightKg} kg` : "—"}
          </p>
          <p className="mt-1 text-[11px] text-slate-400">
            {baseline.heightCm !== null ? `Height ${baseline.heightCm} cm` : "Height not set"}
          </p>
        </div>
        <div className="bv-panel p-4">
          <p className="text-xs text-slate-400">Resting heart rate</p>
          <p className="mt-1 text-2xl font-bold text-white">
            {baseline.restingHeartRate !== null ? `${baseline.restingHeartRate} bpm` : "—"}
          </p>
          <p className="mt-1 text-[11px] text-slate-400">
            {baseline.bloodPressure ? `BP ${baseline.bloodPressure}` : "BP not set"}
          </p>
        </div>
        <div className="bv-panel p-4">
          <p className="text-xs text-slate-400">Body fat</p>
          <p className="mt-1 text-2xl font-bold text-white">
            {baseline.bodyFatPct !== null ? `${baseline.bodyFatPct}%` : "—"}
          </p>
          <p className="mt-1 text-[11px] text-slate-400">
            {baseline.waistCm !== null ? `Waist ${baseline.waistCm} cm` : `${FITNESS_LEVEL_LABELS[baseline.fitnessLevel]} fitness`}
          </p>
        </div>
      </div>

      {/* Lifestyle integration */}
      <div className="bv-panel p-5">
        <div className="mb-4 flex items-center justify-between">
          <h3 className="flex items-center gap-2 text-sm font-semibold text-white">
            <Activity className="h-4 w-4 text-cyan-400" /> Lifestyle data (auto-synced)
          </h3>
          <span className="rounded-full border border-cyan-400/30 bg-cyan-500/10 px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wider text-cyan-300">
            {latest ? `Latest: ${formatLogDate(latest.date)}` : "No data"}
          </span>
        </div>
        {latest ? (
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
            {[
              { label: "Sleep", value: formatHours(latest.sleepHours), color: "#a78bfa", icon: Moon },
              { label: "Steps", value: latest.steps.toLocaleString(), color: "#fb923c", icon: Activity },
              { label: "Water", value: `${latest.waterLiters.toFixed(1)} L`, color: "#22d3ee", icon: Droplets },
              { label: "Exercise", value: `${latest.exerciseMinutes} min`, color: "#4ade80", icon: Dumbbell },
              { label: "Stress", value: `${latest.stressLevel} / 10`, color: "#fbbf24", icon: Brain },
              { label: "Screen time", value: `${latest.screenTimeHours.toFixed(1)} h`, color: "#f472b6", icon: Eye },
            ].map((item) => {
              const Icon = item.icon;
              return (
                <div key={item.label} className="rounded-xl border border-white/10 bg-white/5 p-3">
                  <div className="flex items-center gap-2">
                    <Icon className="h-3.5 w-3.5" style={{ color: item.color }} />
                    <span className="text-[10px] text-slate-400">{item.label}</span>
                  </div>
                  <p className="mt-1 text-sm font-bold text-white">{item.value}</p>
                </div>
              );
            })}
          </div>
        ) : (
          <p className="text-xs text-slate-400">
            No lifestyle entries yet — add a Daily Lifestyle Log to activate the full analysis.
          </p>
        )}
      </div>

      {/* Current body status analysis */}
      <div>
        <h3 className="mb-3 text-sm font-semibold text-white">Current body status analysis</h3>
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
          {/* Sleep & recovery */}
          <div className="bv-panel p-5">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Moon className="h-4 w-4 text-violet-400" />
                <h4 className="text-sm font-semibold text-white">Sleep &amp; recovery</h4>
              </div>
              {latest && (
                <span className="text-[10px] font-semibold" style={{ color: toneFromRatio(Math.min(latest.sleepHours / targets.sleepHours, 1)).color }}>
                  {toneFromRatio(Math.min(latest.sleepHours / targets.sleepHours, 1)).label}
                </span>
              )}
            </div>
            <p className="mt-2 text-xs leading-relaxed text-slate-300">
              {latest
                ? `You slept ${formatHours(latest.sleepHours)} against a ${targets.sleepHours}h target. Overall body score today is ${score}/100.`
                : "No sleep data logged yet."}
            </p>
          </div>

          {/* Physical activity */}
          <div className="bv-panel p-5">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Activity className="h-4 w-4 text-orange-400" />
                <h4 className="text-sm font-semibold text-white">Physical activity</h4>
              </div>
              {latest && (
                <span className="text-[10px] font-semibold" style={{ color: toneFromRatio(Math.min(latest.steps / targets.steps, 1)).color }}>
                  {toneFromRatio(Math.min(latest.steps / targets.steps, 1)).label}
                </span>
              )}
            </div>
            <p className="mt-2 text-xs leading-relaxed text-slate-300">
              {latest
                ? `${latest.steps.toLocaleString()} steps and ${latest.exerciseMinutes} min of exercise today.`
                : "No activity data logged yet."}
            </p>
          </div>

          {/* Hydration */}
          <div className="bv-panel p-5">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Droplets className="h-4 w-4 text-cyan-400" />
                <h4 className="text-sm font-semibold text-white">Hydration status</h4>
              </div>
              {latest && (
                <span className="text-[10px] font-semibold" style={{ color: toneFromRatio(Math.min(latest.waterLiters / targets.waterLiters, 1)).color }}>
                  {toneFromRatio(Math.min(latest.waterLiters / targets.waterLiters, 1)).label}
                </span>
              )}
            </div>
            <p className="mt-2 text-xs leading-relaxed text-slate-300">
              {latest
                ? `${latest.waterLiters.toFixed(1)} L logged against a ${targets.waterLiters.toFixed(1)} L target.`
                : "No hydration data logged yet."}
            </p>
          </div>

          {/* Exercise trend */}
          <div className="bv-panel p-5">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <TrendingUp className="h-4 w-4 text-emerald-400" />
                <h4 className="text-sm font-semibold text-white">Exercise trend</h4>
              </div>
              {exerciseTrend && (
                <span className="text-[10px] font-semibold text-slate-300">
                  {exerciseTrend.direction === "flat" ? "stable" : `${exerciseTrend.direction} ${exerciseTrend.changePct}%`}
                </span>
              )}
            </div>
            <p className="mt-2 text-xs leading-relaxed text-slate-300">
              {exerciseTrend
                ? `Recent exercise minutes are ${exerciseTrend.direction === "flat" ? "holding steady" : exerciseTrend.direction === "up" ? "trending up" : "trending down"} compared with the previous days.`
                : "Log at least 4 days to see an exercise trend."}
            </p>
          </div>
        </div>
      </div>

      {/* Areas needing improvement */}
      <div className="bv-panel p-5">
        <h3 className="mb-4 flex items-center gap-2 text-sm font-semibold text-white">
          <AlertTriangle className="h-4 w-4 text-amber-400" /> Areas needing improvement
        </h3>
        {improvements.length > 0 ? (
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            {improvements.map((area) => (
              <div key={area.label} className="flex items-start gap-3 rounded-xl border border-amber-400/20 bg-amber-400/5 p-3">
                <span className="mt-1 h-1.5 w-1.5 shrink-0 rounded-full bg-amber-400" />
                <div>
                  <p className="text-xs font-semibold text-white">{area.label}</p>
                  <p className="mt-0.5 text-[11px] leading-relaxed text-slate-300">{area.detail}</p>
                </div>
              </div>
            ))}
          </div>
        ) : (
          <p className="flex items-center gap-2 text-xs text-emerald-400">
            <CheckCircle2 className="h-4 w-4" /> Your logged habits are meeting your current targets.
          </p>
        )}
      </div>

      {/* Six body systems analysis */}
      <div>
        <h3 className="mb-3 text-sm font-semibold text-white">Six body systems analysis</h3>
        {systemAnalysis.length === 0 ? (
          <div className="bv-panel p-6 text-center text-sm text-slate-400">
            Log a day of habits to unlock the system-by-system analysis.
          </div>
        ) : (
          <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
            {systemAnalysis.map((analysis) => {
              const Icon = SYSTEM_ICONS[analysis.systemId];
              const color = SYSTEM_COLORS[analysis.systemId];
              const severity = SEVERITY_META[analysis.severity];
              const SeverityIcon = severity.icon;
              return (
                <div key={analysis.systemId} className="bv-panel bv-panel-hover p-5 transition-all">
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex items-center gap-3">
                      <div
                        className="flex h-10 w-10 items-center justify-center rounded-xl"
                        style={{ backgroundColor: `${color}22`, color }}
                      >
                        <Icon className="h-5 w-5" />
                      </div>
                      <div>
                        <h4 className="text-sm font-bold text-white">{analysis.systemName}</h4>
                        <p className="text-[11px] text-slate-400">{analysis.headline}</p>
                      </div>
                    </div>
                    <span
                      className="flex shrink-0 items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-semibold"
                      style={{ backgroundColor: severity.bg, color: severity.color }}
                    >
                      <SeverityIcon className="h-3 w-3" />
                      {severity.label}
                    </span>
                  </div>

                  <p className="mt-3 text-xs leading-relaxed text-slate-300">{analysis.influence}</p>

                  <div className="mt-3 space-y-1.5">
                    {analysis.lifestyleFactors.map((factor) => (
                      <div key={factor.label} className="flex items-center justify-between text-[11px]">
                        <span className="text-slate-400">{factor.label}</span>
                        <span className="max-w-[60%] truncate text-right font-medium text-slate-200">
                          {factor.value}
                        </span>
                      </div>
                    ))}
                    {analysis.measurements.map((factor) => (
                      <div key={factor.label} className="flex items-center justify-between text-[11px]">
                        <span className="text-slate-500">{factor.label}</span>
                        <span className="font-medium text-slate-300">{factor.value}</span>
                      </div>
                    ))}
                  </div>

                  <div className="mt-3 flex items-start gap-2 rounded-lg bg-cyan-500/5 p-3">
                    <Sparkles className="mt-0.5 h-3.5 w-3.5 shrink-0 text-cyan-400" />
                    <p className="text-[11px] leading-relaxed text-cyan-200/90">{analysis.recommendation}</p>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Personalized recommendations */}
      {narrative.length > 0 && (
        <div className="bv-panel p-5">
          <h3 className="mb-4 flex items-center gap-2 text-sm font-semibold text-white">
            <Sparkles className="h-4 w-4 text-cyan-400" /> Personalized recommendations
          </h3>
          <ul className="space-y-3">
            {narrative
              .filter((insight) => insight.severity !== "good")
              .map((insight, i) => (
                <li key={i} className="flex items-start gap-3">
                  <span
                    className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full"
                    style={{ backgroundColor: SEVERITY_META[insight.severity].color }}
                  />
                  <div>
                    <p className="text-xs font-semibold text-white">{insight.headline}</p>
                    <p className="mt-0.5 text-[11px] leading-relaxed text-slate-300">{insight.suggestion}</p>
                  </div>
                </li>
              ))}
            {narrative.every((insight) => insight.severity === "good") && (
              <li className="flex items-center gap-2 text-xs text-emerald-400">
                <CheckCircle2 className="h-4 w-4" /> No flagged patterns today — keep your rhythm.
              </li>
            )}
          </ul>
        </div>
      )}

      {/* Progress tracking */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
        <div className="bv-panel p-5 lg:col-span-2">
          <h3 className="mb-1 flex items-center gap-2 text-sm font-semibold text-white">
            <TrendingUp className="h-4 w-4 text-cyan-400" /> Progress tracking
          </h3>
          <p className="mb-4 text-xs text-slate-400">
            Baseline vs latest body measurements.
          </p>
          {progressData.length >= 2 ? (
            <div className="h-56">
              <ResponsiveContainer width="100%" height="100%">
                <LineChart data={progressData} margin={{ top: 5, right: 5, bottom: 0, left: -25 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="rgba(255,255,255,0.05)" vertical={false} />
                  <XAxis dataKey="day" tick={{ fontSize: 9, fill: "#94a3b8" }} axisLine={false} tickLine={false} />
                  <YAxis tick={{ fontSize: 9, fill: "#94a3b8" }} axisLine={false} tickLine={false} width={35} />
                  <Tooltip
                    contentStyle={{
                      background: "rgba(15,23,42,0.95)",
                      border: "1px solid rgba(255,255,255,0.1)",
                      borderRadius: 8,
                      fontSize: 11,
                    }}
                  />
                  <Line type="monotone" dataKey="weight" name="Weight (kg)" stroke="#22d3ee" strokeWidth={2} connectNulls />
                  <Line type="monotone" dataKey="waist" name="Waist (cm)" stroke="#fb923c" strokeWidth={2} connectNulls />
                  <Line type="monotone" dataKey="bodyFat" name="Body fat (%)" stroke="#a78bfa" strokeWidth={2} connectNulls />
                </LineChart>
              </ResponsiveContainer>
            </div>
          ) : (
            <div className="rounded-xl border border-white/10 bg-white/5 p-6 text-center text-xs text-slate-400">
              Save an updated measurement below to start comparing your baseline with newer records.
            </div>
          )}

          <div className="mt-4 space-y-2">
            <DeltaRow label="Weight" from={firstMeasurement?.weightKg ?? null} to={latestMeasurement?.weightKg ?? null} unit="kg" />
            <DeltaRow label="Waist" from={firstMeasurement?.waistCm ?? null} to={latestMeasurement?.waistCm ?? null} unit="cm" />
            <DeltaRow label="Body fat" from={firstMeasurement?.bodyFatPct ?? null} to={latestMeasurement?.bodyFatPct ?? null} unit="%" />
            <DeltaRow
              label="Resting HR"
              from={firstMeasurement?.restingHeartRate ?? null}
              to={latestMeasurement?.restingHeartRate ?? null}
              unit="bpm"
            />
          </div>
        </div>

        <div className="bv-panel p-5">
          <h3 className="mb-3 flex items-center gap-2 text-sm font-semibold text-white">
            <ClipboardList className="h-4 w-4 text-cyan-400" /> Update measurements
          </h3>
          <MeasurementForm initial={latestMeasurement} onSave={addMeasurement} />
          <p className="mt-4 flex items-start gap-2 text-[11px] leading-relaxed text-slate-400">
            <Info className="mt-0.5 h-3.5 w-3.5 shrink-0 text-slate-500" />
            Measurements are stored locally and only used to show your own trends.
          </p>
        </div>
      </div>
    </div>
  );
}
