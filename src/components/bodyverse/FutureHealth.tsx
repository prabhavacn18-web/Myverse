import { useEffect, useMemo, useState } from "react";
import {
  AlertTriangle,
  ArrowRight,
  Bone,
  Brain,
  CheckCircle2,
  Compass,
  Droplets,
  Dumbbell,
  Eye,
  Heart,
  Info,
  Lightbulb,
  Moon,
  ShieldAlert,
  ShieldCheck,
  SlidersHorizontal,
  Sparkles,
  TrendingUp,
  UtensilsCrossed,
  Wind,
} from "lucide-react";
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Legend,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { useBodyverse } from "@/lib/bodyverse/store";
import { BODY_SYSTEMS, formatLogDate, type BodySystemId } from "@/lib/bodyverse/data";
import {
  getCurrentProfile,
  getLifestyleRiskFindings,
  getMeasurementRiskFindings,
  getSystemHealth,
  getWellnessFindings,
  SCENARIO_PRESETS,
  simulateScenario,
  toScenario,
  type HealthMetric,
  type RiskFinding,
  type ScenarioInput,
  type SystemHealth,
  type WellnessFinding,
} from "@/lib/bodyverse/future-health";
import type { Severity } from "@/lib/bodyverse/insights";
import { SYSTEM_COLORS } from "./AnatomyViewer";
import { cn } from "@/lib/utils";

/* ------------------------------------------------------------------ */
/* Shared helpers                                                     */
/* ------------------------------------------------------------------ */

const SEVERITY_META: Record<
  Severity,
  { label: string; color: string; bg: string; icon: typeof AlertTriangle }
> = {
  attention: {
    label: "Needs attention",
    color: "#f87171",
    bg: "rgba(248,113,113,0.1)",
    icon: AlertTriangle,
  },
  watch: { label: "Worth watching", color: "#fbbf24", bg: "rgba(251,191,36,0.1)", icon: Eye },
  good: { label: "On track", color: "#4ade80", bg: "rgba(74,222,128,0.1)", icon: CheckCircle2 },
};

const SYSTEM_ICONS: Record<BodySystemId, typeof Brain> = {
  nervous: Brain,
  cardiovascular: Heart,
  respiratory: Wind,
  muscular: Dumbbell,
  skeletal: Bone,
  digestive: UtensilsCrossed,
};

const tooltipStyle = {
  background: "rgba(15,23,42,0.95)",
  border: "1px solid rgba(255,255,255,0.1)",
  borderRadius: 8,
  fontSize: 11,
} as const;

function SourceTag({ source }: { source: HealthMetric["source"] }) {
  const measured = source === "measured";
  return (
    <span
      className={cn(
        "rounded-full border px-1.5 py-0.5 text-[9px] font-medium uppercase tracking-wider",
        measured
          ? "border-cyan-400/30 bg-cyan-500/10 text-cyan-300"
          : "border-violet-400/30 bg-violet-500/10 text-violet-300",
      )}
    >
      {measured ? "Measured" : "Self-reported"}
    </span>
  );
}

function MetricList({ metrics }: { metrics: HealthMetric[] }) {
  if (metrics.length === 0) {
    return (
      <p className="text-[11px] text-slate-500">
        No supporting measurements recorded for this item.
      </p>
    );
  }
  return (
    <div className="flex flex-wrap gap-2">
      {metrics.map((metric) => (
        <span
          key={metric.label}
          className="flex items-center gap-1.5 rounded-lg border border-white/10 bg-white/5 px-2 py-1 text-[11px]"
        >
          <span className="text-slate-400">{metric.label}:</span>
          <span className="font-semibold text-white">{metric.value}</span>
          <SourceTag source={metric.source} />
        </span>
      ))}
    </div>
  );
}

function SectionHeading({
  icon: Icon,
  title,
  subtitle,
  accent,
}: {
  icon: typeof AlertTriangle;
  title: string;
  subtitle: string;
  accent: string;
}) {
  return (
    <div className="flex items-start gap-3">
      <div
        className="mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-xl"
        style={{ background: `${accent}22`, border: `1px solid ${accent}44` }}
      >
        <Icon className="h-4 w-4" style={{ color: accent }} />
      </div>
      <div>
        <h3 className="text-lg font-bold text-white">{title}</h3>
        <p className="text-xs text-slate-400">{subtitle}</p>
      </div>
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* Risk card                                                          */
/* ------------------------------------------------------------------ */

function RiskCard({ risk }: { risk: RiskFinding }) {
  const meta = SEVERITY_META[risk.severity];
  const Icon = meta.icon;
  const durationText =
    risk.basis === "lifestyle"
      ? `${risk.daysFlagged} of ${risk.totalDays} logged days · longest run ${risk.longestStreak} day${
          risk.longestStreak === 1 ? "" : "s"
        }`
      : "Single measured value from your baseline assessment";

  return (
    <div className="bv-panel bv-panel-hover p-5">
      <div className="flex items-start justify-between gap-3">
        <div className="flex items-center gap-2">
          <Icon className="h-4 w-4" style={{ color: meta.color }} />
          <span className="text-[10px] font-semibold uppercase tracking-wider text-slate-400">
            {risk.category}
          </span>
        </div>
        <span
          className="shrink-0 rounded-full px-2.5 py-0.5 text-[10px] font-semibold"
          style={{ color: meta.color, background: meta.bg }}
        >
          {meta.label}
        </span>
      </div>

      <h4 className="mt-3 text-sm font-bold text-white">{risk.title}</h4>

      <div className="mt-2 flex flex-wrap items-center gap-2">
        <span className="rounded-full border border-white/10 bg-white/5 px-2 py-0.5 text-[10px] text-slate-300">
          {durationText}
        </span>
        {risk.basis === "measurement" && (
          <span className="rounded-full border border-cyan-400/30 bg-cyan-500/10 px-2 py-0.5 text-[10px] font-medium text-cyan-300">
            Based on measured data
          </span>
        )}
      </div>

      <dl className="mt-4 space-y-3">
        <div>
          <dt className="text-[10px] uppercase tracking-wider text-slate-500">Related records</dt>
          <dd className="mt-0.5 text-xs leading-relaxed text-slate-300">{risk.relatedRecords}</dd>
        </div>
        <div>
          <dt className="text-[10px] uppercase tracking-wider text-slate-500">Why this matters</dt>
          <dd className="mt-0.5 text-xs leading-relaxed text-slate-300">{risk.evidence}</dd>
        </div>
        <div>
          <dt className="text-[10px] uppercase tracking-wider text-slate-500">
            Possible long-term implications
          </dt>
          <dd className="mt-0.5 text-xs leading-relaxed text-amber-200/80">{risk.longTerm}</dd>
        </div>
        <div>
          <dt className="text-[10px] uppercase tracking-wider text-slate-500">
            Recommended improvement
          </dt>
          <dd className="mt-0.5 flex items-start gap-2 text-xs leading-relaxed text-emerald-200/80">
            <Sparkles className="mt-0.5 h-3.5 w-3.5 shrink-0 text-emerald-400" />
            {risk.recommendation}
          </dd>
        </div>
      </dl>

      <div className="mt-4">
        <MetricList metrics={risk.metrics} />
      </div>
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* Wellness card                                                      */
/* ------------------------------------------------------------------ */

function WellnessCard({ finding }: { finding: WellnessFinding }) {
  return (
    <div className="bv-panel bv-panel-hover p-5">
      <div className="flex items-start justify-between gap-3">
        <div className="flex items-center gap-2">
          <ShieldCheck className="h-4 w-4 text-emerald-400" />
          <span className="text-[10px] font-semibold uppercase tracking-wider text-slate-400">
            {finding.category}
          </span>
        </div>
        <span className="shrink-0 rounded-full bg-emerald-400/10 px-2.5 py-0.5 text-[10px] font-semibold text-emerald-300">
          {Math.round(finding.ratio * 100)}% of days
        </span>
      </div>

      <h4 className="mt-3 text-sm font-bold text-white">{finding.title}</h4>

      <span className="mt-2 inline-block rounded-full border border-white/10 bg-white/5 px-2 py-0.5 text-[10px] text-slate-300">
        {finding.daysMet} of {finding.totalDays} logged days · longest run {finding.longestStreak}{" "}
        day
        {finding.longestStreak === 1 ? "" : "s"}
      </span>

      <dl className="mt-4 space-y-3">
        <div>
          <dt className="text-[10px] uppercase tracking-wider text-slate-500">Health benefit</dt>
          <dd className="mt-0.5 text-xs leading-relaxed text-emerald-200/80">{finding.benefit}</dd>
        </div>
        <div>
          <dt className="text-[10px] uppercase tracking-wider text-slate-500">
            How to maintain it
          </dt>
          <dd className="mt-0.5 flex items-start gap-2 text-xs leading-relaxed text-slate-300">
            <TrendingUp className="mt-0.5 h-3.5 w-3.5 shrink-0 text-cyan-400" />
            {finding.maintain}
          </dd>
        </div>
      </dl>

      <div className="mt-4">
        <MetricList metrics={finding.metrics} />
      </div>
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* Six body systems                                                   */
/* ------------------------------------------------------------------ */

function SystemCard({ system }: { system: SystemHealth }) {
  const Icon = SYSTEM_ICONS[system.systemId];
  const color = SYSTEM_COLORS[system.systemId];

  return (
    <div className="bv-panel p-5">
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-2">
          <div
            className="flex h-8 w-8 items-center justify-center rounded-lg"
            style={{ background: `${color}1f`, border: `1px solid ${color}40` }}
          >
            <Icon className="h-4 w-4" style={{ color }} />
          </div>
          <div>
            <h4 className="text-sm font-semibold text-white">{system.systemName} system</h4>
            <p className="text-[10px] uppercase tracking-wider text-slate-500">
              Lifestyle influence score
            </p>
          </div>
        </div>
        <span className="text-lg font-bold" style={{ color }}>
          {system.score}
          <span className="text-xs text-slate-500">/100</span>
        </span>
      </div>

      <div className="mt-3 h-1.5 w-full overflow-hidden rounded-full bg-white/10">
        <div
          className="h-full rounded-full transition-all"
          style={{ width: `${system.score}%`, background: color }}
        />
      </div>

      <div className="mt-4 space-y-3">
        <div>
          <p className="flex items-center gap-1.5 text-[10px] uppercase tracking-wider text-emerald-400">
            <CheckCircle2 className="h-3 w-3" /> Positive lifestyle influences
          </p>
          <ul className="mt-1 space-y-1">
            {system.positiveInfluences.map((item) => (
              <li key={item} className="text-[11px] leading-relaxed text-slate-300">
                • {item}
              </li>
            ))}
          </ul>
        </div>

        <div>
          <p className="flex items-center gap-1.5 text-[10px] uppercase tracking-wider text-amber-400">
            <ShieldAlert className="h-3 w-3" /> Lifestyle-related risks
          </p>
          <ul className="mt-1 space-y-1">
            {system.potentialRisks.map((item) => (
              <li key={item} className="text-[11px] leading-relaxed text-slate-300">
                • {item}
              </li>
            ))}
          </ul>
        </div>

        <div>
          <p className="text-[10px] uppercase tracking-wider text-slate-500">
            Supporting measurements
          </p>
          <div className="mt-1.5">
            <MetricList metrics={system.measurements} />
          </div>
        </div>

        <div>
          <p className="flex items-center gap-1.5 text-[10px] uppercase tracking-wider text-cyan-400">
            <Sparkles className="h-3 w-3" /> Recommended improvements
          </p>
          <ul className="mt-1 space-y-1">
            {system.recommendations.map((item) => (
              <li key={item} className="text-[11px] leading-relaxed text-slate-300">
                • {item}
              </li>
            ))}
          </ul>
        </div>
      </div>
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* Scenario simulator                                                 */
/* ------------------------------------------------------------------ */

const SCENARIO_SLIDERS: {
  key: keyof ScenarioInput;
  label: string;
  icon: typeof Moon;
  min: number;
  max: number;
  step: number;
  format: (value: number) => string;
}[] = [
  {
    key: "sleepHours",
    label: "Sleep",
    icon: Moon,
    min: 4,
    max: 10,
    step: 0.1,
    format: (v) => `${v.toFixed(1)} h`,
  },
  {
    key: "steps",
    label: "Daily steps",
    icon: TrendingUp,
    min: 0,
    max: 20000,
    step: 250,
    format: (v) => v.toLocaleString(),
  },
  {
    key: "exerciseMinutes",
    label: "Exercise",
    icon: Dumbbell,
    min: 0,
    max: 120,
    step: 5,
    format: (v) => `${Math.round(v)} min`,
  },
  {
    key: "waterLiters",
    label: "Water",
    icon: Droplets,
    min: 0,
    max: 5,
    step: 0.1,
    format: (v) => `${v.toFixed(1)} L`,
  },
  {
    key: "stressLevel",
    label: "Stress",
    icon: Brain,
    min: 0,
    max: 10,
    step: 1,
    format: (v) => `${Math.round(v)} / 10`,
  },
  {
    key: "screenTimeHours",
    label: "Screen time",
    icon: Eye,
    min: 0,
    max: 14,
    step: 0.5,
    format: (v) => `${v.toFixed(1)} h`,
  },
  {
    key: "nutritionConsistency",
    label: "Meals logged",
    icon: UtensilsCrossed,
    min: 0,
    max: 1,
    step: 0.05,
    format: (v) => `${Math.round(v * 100)}%`,
  },
];

function ScenarioSimulator({
  current,
  scenario,
  onScenarioChange,
  onReset,
  onPreset,
}: {
  current: ScenarioInput;
  scenario: ScenarioInput;
  onScenarioChange: (key: keyof ScenarioInput, value: number) => void;
  onReset: () => void;
  onPreset: (presetId: string) => void;
}) {
  const { targets } = useBodyverse();
  const projection = useMemo(
    () => simulateScenario(current, scenario, targets),
    [current, scenario, targets],
  );

  const chartData = projection.perRisk.map((row) => ({
    name: row.category,
    Current: row.current,
    Projected: row.projected,
  }));

  const delta = projection.projectedOutlook - projection.currentOutlook;

  return (
    <div className="grid grid-cols-1 gap-6 lg:grid-cols-5">
      {/* Controls */}
      <div className="bv-panel space-y-5 p-5 lg:col-span-2">
        <div className="flex items-center justify-between">
          <h4 className="flex items-center gap-2 text-sm font-semibold text-white">
            <SlidersHorizontal className="h-4 w-4 text-cyan-400" /> Adjust your hypothetical habits
          </h4>
          <button
            onClick={onReset}
            className="rounded-lg border border-white/10 bg-white/5 px-2.5 py-1 text-[11px] font-medium text-slate-300 transition-colors hover:bg-white/10"
          >
            Reset
          </button>
        </div>

        <div className="flex flex-wrap gap-2">
          {SCENARIO_PRESETS.map((preset) => (
            <button
              key={preset.id}
              onClick={() => onPreset(preset.id)}
              className="rounded-lg border border-cyan-400/30 bg-cyan-500/10 px-3 py-1.5 text-[11px] font-medium text-cyan-200 transition-colors hover:bg-cyan-500/20"
            >
              {preset.label}
            </button>
          ))}
        </div>

        <div className="space-y-4">
          {SCENARIO_SLIDERS.map((slider) => {
            const Icon = slider.icon;
            const value = scenario[slider.key];
            return (
              <div key={slider.key}>
                <div className="flex items-center justify-between">
                  <label className="flex items-center gap-1.5 text-[10px] uppercase tracking-wider text-slate-400">
                    <Icon className="h-3 w-3" /> {slider.label}
                  </label>
                  <span className="text-xs font-semibold text-white">{slider.format(value)}</span>
                </div>
                <input
                  type="range"
                  min={slider.min}
                  max={slider.max}
                  step={slider.step}
                  value={value}
                  onChange={(e) => onScenarioChange(slider.key, Number(e.target.value))}
                  className="mt-1.5 w-full accent-cyan-400"
                />
              </div>
            );
          })}
        </div>
      </div>

      {/* Projection */}
      <div className="space-y-4 lg:col-span-3">
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <div className="bv-panel p-5">
            <p className="text-xs text-slate-400">Current outlook</p>
            <p className="mt-1 text-3xl font-bold bv-glow-text text-cyan-300">
              {projection.currentOutlook}
            </p>
            <p className="mt-1 text-[11px] text-slate-500">Educational index · current habits</p>
          </div>
          <div className="bv-panel p-5">
            <p className="text-xs text-slate-400">Projected outlook</p>
            <p className="mt-1 flex items-baseline gap-2 text-3xl font-bold bv-glow-text text-emerald-300">
              {projection.projectedOutlook}
              <span
                className={cn(
                  "flex items-center gap-0.5 text-xs font-semibold",
                  delta > 0 ? "text-emerald-400" : delta < 0 ? "text-rose-400" : "text-slate-400",
                )}
              >
                {delta > 0 ? "+" : ""}
                {delta}
                <ArrowRight className="h-3 w-3" />
              </span>
            </p>
            <p className="mt-1 text-[11px] text-slate-500">
              Educational index · hypothetical habits
            </p>
          </div>
        </div>

        <div className="bv-panel p-5">
          <h4 className="mb-4 flex items-center gap-2 text-sm font-semibold text-white">
            <Compass className="h-4 w-4 text-cyan-400" /> Current vs. hypothetical lifestyle
            concerns
          </h4>
          <div className="h-72">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart
                data={chartData}
                layout="vertical"
                margin={{ top: 5, right: 12, bottom: 0, left: 12 }}
              >
                <CartesianGrid
                  strokeDasharray="3 3"
                  stroke="rgba(255,255,255,0.05)"
                  horizontal={false}
                />
                <XAxis
                  type="number"
                  domain={[0, 100]}
                  tick={{ fontSize: 9, fill: "#94a3b8" }}
                  axisLine={false}
                  tickLine={false}
                />
                <YAxis
                  type="category"
                  dataKey="name"
                  width={110}
                  tick={{ fontSize: 9, fill: "#94a3b8" }}
                  axisLine={false}
                  tickLine={false}
                />
                <Tooltip contentStyle={tooltipStyle} cursor={{ fill: "rgba(255,255,255,0.05)" }} />
                <Legend wrapperStyle={{ fontSize: 11 }} />
                <Bar dataKey="Current" fill="#f472b6" radius={[0, 4, 4, 0]} />
                <Bar dataKey="Projected" fill="#4ade80" radius={[0, 4, 4, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
          <p className="mt-3 text-[11px] text-slate-500">
            Lower values indicate a lower lifestyle concern for that pattern. This is an educational
            comparison, not a single-item label for that pattern.
          </p>
        </div>

        {projection.benefits.length > 0 ? (
          <div className="bv-panel p-5">
            <h4 className="mb-3 flex items-center gap-2 text-sm font-semibold text-white">
              <Sparkles className="h-4 w-4 text-emerald-400" /> Potential benefits of these changes
            </h4>
            <ul className="space-y-2">
              {projection.benefits.map((benefit) => (
                <li
                  key={benefit}
                  className="flex items-start gap-2 text-xs leading-relaxed text-slate-300"
                >
                  <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0 text-emerald-400" />
                  {benefit}
                </li>
              ))}
            </ul>
          </div>
        ) : (
          <div className="bv-panel flex items-start gap-3 p-5">
            <Info className="mt-0.5 h-4 w-4 shrink-0 text-cyan-400" />
            <p className="text-xs leading-relaxed text-slate-300">
              Move a slider or pick a suggestion above to see the potential benefits of the change.
            </p>
          </div>
        )}
      </div>
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* Main page                                                          */
/* ------------------------------------------------------------------ */

export function FutureHealth() {
  const { logs, targets, baseline } = useBodyverse();

  const profile = useMemo(() => getCurrentProfile(logs), [logs]);
  const lifestyleRisks = useMemo(() => getLifestyleRiskFindings(logs, targets), [logs, targets]);
  const measurementRisks = useMemo(() => getMeasurementRiskFindings(baseline), [baseline]);
  const risks = useMemo(
    () => [...lifestyleRisks, ...measurementRisks],
    [lifestyleRisks, measurementRisks],
  );
  const wellness = useMemo(() => getWellnessFindings(logs, targets), [logs, targets]);
  const systems = useMemo(
    () => getSystemHealth(logs, targets, baseline),
    [logs, targets, baseline],
  );

  const currentOutlook = useMemo(
    () => simulateScenario(profile, toScenario(profile), targets).currentOutlook,
    [profile, targets],
  );

  const [scenario, setScenario] = useState<ScenarioInput>(() => toScenario(profile));
  useEffect(() => {
    setScenario(toScenario(profile));
  }, [profile]);

  const handleScenarioChange = (key: keyof ScenarioInput, value: number) =>
    setScenario((prev) => ({ ...prev, [key]: value }));
  const handleReset = () => setScenario(toScenario(profile));
  const handlePreset = (presetId: string) => {
    const preset = SCENARIO_PRESETS.find((item) => item.id === presetId);
    if (preset) setScenario(preset.apply(profile, targets));
  };

  const sortedLogs = useMemo(() => [...logs].sort((a, b) => a.date.localeCompare(b.date)), [logs]);
  const rangeLabel =
    sortedLogs.length > 0
      ? `${formatLogDate(sortedLogs[0]!.date)} – ${formatLogDate(sortedLogs[sortedLogs.length - 1]!.date)}`
      : "No logged days yet";

  /* ---- Empty state ---- */
  if (logs.length === 0 && !baseline) {
    return (
      <div className="space-y-6">
        <div className="flex flex-col gap-1">
          <h2 className="text-2xl font-bold text-white">Future Health</h2>
          <p className="text-sm text-slate-400">
            Risk &amp; wellness insights drawn from your own BODYVERSE data.
          </p>
        </div>
        <div className="bv-panel flex items-start gap-3 p-6">
          <Info className="mt-0.5 h-5 w-5 shrink-0 text-cyan-400" />
          <div>
            <p className="text-sm font-semibold text-white">Not enough data yet</p>
            <p className="mt-1 text-xs leading-relaxed text-slate-300">
              Add a few entries in the Daily Lifestyle Log and complete your Body Status baseline.
              Future Health analyses your historical records over time — it never invents values
              that are missing.
            </p>
          </div>
        </div>
      </div>
    );
  }

  const attentionCount = risks.filter((risk) => risk.severity === "attention").length;

  return (
    <div className="space-y-8">
      {/* Header */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
        <div className="flex flex-col gap-1">
          <h2 className="text-2xl font-bold text-white">Future Health</h2>
          <p className="text-sm text-slate-400">
            Risk &amp; wellness insights from your historical records · {rangeLabel}
          </p>
        </div>
        <span className="self-start rounded-full border border-cyan-400/30 bg-cyan-500/10 px-3 py-1 text-[11px] font-semibold text-cyan-300">
          {sortedLogs.length} day{sortedLogs.length === 1 ? "" : "s"} analysed
        </span>
      </div>

      {/* Disclaimer */}
      <div className="flex items-start gap-3 rounded-xl border border-amber-400/20 bg-amber-400/5 p-4">
        <Lightbulb className="mt-0.5 h-4 w-4 shrink-0 text-amber-400" />
        <p className="text-xs leading-relaxed text-amber-200/80">
          Future Health uses evidence-based lifestyle associations to show general trends in your
          own data. It is educational only — it does not diagnose disease, does not predict your
          future, and cannot guarantee that any outcome will or will not occur. Consult a
          professional for medical advice.
        </p>
      </div>

      {/* Summary */}
      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        <div className="bv-panel p-4">
          <p className="text-xs text-slate-400">Wellness outlook</p>
          <p className="mt-1 text-2xl font-bold bv-glow-text text-cyan-300">{currentOutlook}</p>
          <p className="mt-1 text-[11px] text-slate-500">Educational index · 0–100</p>
        </div>
        <div className="bv-panel p-4">
          <p className="text-xs text-slate-400">Risk patterns</p>
          <p className="mt-1 text-2xl font-bold text-white">{risks.length}</p>
          <p className="mt-1 text-[11px] text-slate-500">
            {attentionCount > 0 ? `${attentionCount} needing attention` : "None needing attention"}
          </p>
        </div>
        <div className="bv-panel p-4">
          <p className="text-xs text-slate-400">Positive indicators</p>
          <p className="mt-1 text-2xl font-bold text-emerald-300">{wellness.length}</p>
          <p className="mt-1 text-[11px] text-slate-500">Healthy habits sustained</p>
        </div>
        <div className="bv-panel p-4">
          <p className="text-xs text-slate-400">Systems tracked</p>
          <p className="mt-1 text-2xl font-bold text-white">{BODY_SYSTEMS.length}</p>
          <p className="mt-1 text-[11px] text-slate-500">Physiological systems</p>
        </div>
      </div>

      {/* ============================ SECTION A ============================ */}
      <section className="space-y-4">
        <SectionHeading
          icon={ShieldAlert}
          title="A. Potential Health Risks"
          subtitle="Unhealthy patterns detected across your logged history and measurements."
          accent="#f87171"
        />

        {lifestyleRisks.length > 0 && (
          <div className="bv-panel p-5">
            <h4 className="mb-1 flex items-center gap-2 text-sm font-semibold text-white">
              <TrendingUp className="h-4 w-4 text-rose-400" /> How often each pattern appeared
            </h4>
            <p className="mb-4 text-xs text-slate-400">
              Share of logged days flagged for each lifestyle pattern.
            </p>
            <div className="h-64">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart
                  data={lifestyleRisks.map((risk) => ({
                    name: risk.category,
                    days: Math.round(risk.ratio * 100),
                    fill: SEVERITY_META[risk.severity].color,
                  }))}
                  layout="vertical"
                  margin={{ top: 5, right: 16, bottom: 0, left: 12 }}
                >
                  <CartesianGrid
                    strokeDasharray="3 3"
                    stroke="rgba(255,255,255,0.05)"
                    horizontal={false}
                  />
                  <XAxis
                    type="number"
                    domain={[0, 100]}
                    tick={{ fontSize: 9, fill: "#94a3b8" }}
                    axisLine={false}
                    tickLine={false}
                  />
                  <YAxis
                    type="category"
                    dataKey="name"
                    width={120}
                    tick={{ fontSize: 9, fill: "#94a3b8" }}
                    axisLine={false}
                    tickLine={false}
                  />
                  <Tooltip
                    contentStyle={tooltipStyle}
                    cursor={{ fill: "rgba(255,255,255,0.05)" }}
                  />
                  <Bar dataKey="days" name="% of logged days" radius={[0, 4, 4, 0]}>
                    {lifestyleRisks.map((risk) => (
                      <Cell key={risk.id} fill={SEVERITY_META[risk.severity].color} />
                    ))}
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            </div>
          </div>
        )}

        {risks.length > 0 ? (
          <div className="grid grid-cols-1 gap-4 xl:grid-cols-2">
            {risks.map((risk) => (
              <RiskCard key={`${risk.basis}-${risk.id}`} risk={risk} />
            ))}
          </div>
        ) : (
          <div className="bv-panel flex items-start gap-3 p-5">
            <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-400" />
            <p className="text-xs leading-relaxed text-slate-300">
              No unhealthy lifestyle patterns were detected across your logged history. Keep logging
              regularly so this stays up to date.
            </p>
          </div>
        )}
      </section>

      {/* ============================ SECTION B ============================ */}
      <section className="space-y-4">
        <SectionHeading
          icon={ShieldCheck}
          title="B. Positive Health Indicators"
          subtitle="Healthy habits identified in your records and how they support your wellbeing."
          accent="#4ade80"
        />

        {wellness.length > 0 ? (
          <>
            <div className="bv-panel p-5">
              <h4 className="mb-1 flex items-center gap-2 text-sm font-semibold text-white">
                <TrendingUp className="h-4 w-4 text-emerald-400" /> Consistency of healthy habits
              </h4>
              <p className="mb-4 text-xs text-slate-400">
                Share of logged days you met each healthy pattern.
              </p>
              <div className="h-64">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart
                    data={wellness.map((finding) => ({
                      name: finding.category,
                      days: Math.round(finding.ratio * 100),
                    }))}
                    layout="vertical"
                    margin={{ top: 5, right: 16, bottom: 0, left: 12 }}
                  >
                    <CartesianGrid
                      strokeDasharray="3 3"
                      stroke="rgba(255,255,255,0.05)"
                      horizontal={false}
                    />
                    <XAxis
                      type="number"
                      domain={[0, 100]}
                      tick={{ fontSize: 9, fill: "#94a3b8" }}
                      axisLine={false}
                      tickLine={false}
                    />
                    <YAxis
                      type="category"
                      dataKey="name"
                      width={120}
                      tick={{ fontSize: 9, fill: "#94a3b8" }}
                      axisLine={false}
                      tickLine={false}
                    />
                    <Tooltip
                      contentStyle={tooltipStyle}
                      cursor={{ fill: "rgba(255,255,255,0.05)" }}
                    />
                    <Bar
                      dataKey="days"
                      name="% of logged days"
                      fill="#4ade80"
                      radius={[0, 4, 4, 0]}
                    />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </div>

            <div className="grid grid-cols-1 gap-4 xl:grid-cols-2">
              {wellness.map((finding) => (
                <WellnessCard key={finding.id} finding={finding} />
              ))}
            </div>
          </>
        ) : (
          <div className="bv-panel flex items-start gap-3 p-5">
            <Info className="mt-0.5 h-4 w-4 shrink-0 text-cyan-400" />
            <p className="text-xs leading-relaxed text-slate-300">
              No sustained healthy patterns detected yet. Meeting your daily targets at least 30% of
              logged days will surface a positive indicator here.
            </p>
          </div>
        )}
      </section>

      {/* ======================= SIX BODY SYSTEMS ======================= */}
      <section className="space-y-4">
        <SectionHeading
          icon={Sparkles}
          title="Six Body Systems Health Insights"
          subtitle="How your lifestyle habits influence each physiological system."
          accent="#38bdf8"
        />
        <div className="grid grid-cols-1 gap-4 xl:grid-cols-2">
          {systems.map((system) => (
            <SystemCard key={system.systemId} system={system} />
          ))}
        </div>
      </section>

      {/* ==================== SCENARIO SIMULATOR ==================== */}
      <section className="space-y-4">
        <SectionHeading
          icon={Compass}
          title="Future Health Scenario Simulator"
          subtitle="Explore hypothetical lifestyle changes and their educational projections."
          accent="#22d3ee"
        />
        <ScenarioSimulator
          current={toScenario(profile)}
          scenario={scenario}
          onScenarioChange={handleScenarioChange}
          onReset={handleReset}
          onPreset={handlePreset}
        />
        <div className="flex items-start gap-3 rounded-xl border border-amber-400/20 bg-amber-400/5 p-4">
          <Lightbulb className="mt-0.5 h-4 w-4 shrink-0 text-amber-400" />
          <p className="text-xs leading-relaxed text-amber-200/80">
            Scenario projections are illustrative comparisons based on the same educational
            associations used above. They show potential directions, not guaranteed disease
            prevention or medical predictions.
          </p>
        </div>
      </section>
    </div>
  );
}
