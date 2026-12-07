import { useMemo } from "react";
import {
  Bone,
  Brain,
  Dumbbell,
  Heart,
  UtensilsCrossed,
  Wind,
  ChevronRight,
  Info,
  TrendingDown,
  TrendingUp,
  Minus,
} from "lucide-react";
import { useBodyverse } from "@/lib/bodyverse/store";
import { BODY_SYSTEMS, getLatestLog, type BodySystemId, type DailyLog, type PersonalTargets } from "@/lib/bodyverse/data";
import { AnatomyViewer } from "./AnatomyViewer";
import { cn } from "@/lib/utils";

const SYSTEM_META: Record<
  BodySystemId,
  {
    icon: typeof Brain;
    color: string;
    role: string;
    insights: string[];
    lifestyle: { label: string; key: string }[];
  }
> = {
  nervous: {
    icon: Brain,
    color: "#38bdf8",
    role: "Coordinates thought, focus, mood and the body's stress response.",
    insights: [
      "Consistent sleep supports memory consolidation and emotional balance.",
      "Extended screen time keeps the nervous system in a low-level alert state.",
      "Lower stress levels generally improve focus and sleep quality.",
    ],
    lifestyle: [
      { label: "Sleep", key: "sleepHours" },
      { label: "Screen time", key: "screenTimeHours" },
      { label: "Stress", key: "stressLevel" },
    ],
  },
  cardiovascular: {
    icon: Heart,
    color: "#f87171",
    role: "Pumps blood, delivering oxygen and nutrients through the body.",
    insights: [
      "Regular movement helps maintain efficient circulation and resting heart rate.",
      "Hydration supports healthy blood volume and pressure regulation.",
      "Daily activity contributes to long-term heart efficiency.",
    ],
    lifestyle: [
      { label: "Steps", key: "steps" },
      { label: "Exercise", key: "exerciseMinutes" },
      { label: "Water", key: "waterLiters" },
    ],
  },
  respiratory: {
    icon: Wind,
    color: "#4ade80",
    role: "Brings oxygen in and removes carbon dioxide from the body.",
    insights: [
      "Aerobic activity increases lung capacity and breathing efficiency.",
      "Steady movement improves oxygen delivery to working muscles.",
      "Breathing quality often reflects overall fitness and stress levels.",
    ],
    lifestyle: [
      { label: "Exercise", key: "exerciseMinutes" },
      { label: "Steps", key: "steps" },
    ],
  },
  muscular: {
    icon: Dumbbell,
    color: "#fbbf24",
    role: "Enables movement, posture and the body's energy metabolism.",
    insights: [
      "Movement and resistance activity help maintain muscle mass.",
      "Sleep is when muscle tissue repairs and rebuilds.",
      "Adequate hydration supports muscle function and recovery.",
    ],
    lifestyle: [
      { label: "Exercise", key: "exerciseMinutes" },
      { label: "Sleep", key: "sleepHours" },
    ],
  },
  skeletal: {
    icon: Bone,
    color: "#e2e8f0",
    role: "Provides structure, protects organs and stores minerals.",
    insights: [
      "Weight-bearing movement supports bone density over time.",
      "Regular daily steps encourage joint mobility and posture.",
      "Consistent activity helps maintain joint health.",
    ],
    lifestyle: [
      { label: "Steps", key: "steps" },
      { label: "Exercise", key: "exerciseMinutes" },
    ],
  },
  digestive: {
    icon: UtensilsCrossed,
    color: "#fb923c",
    role: "Breaks down food, absorbs nutrients and manages hydration.",
    insights: [
      "Consistent meals and hydration support comfortable digestion.",
      "Fiber-rich nutrition feeds a healthy gut environment.",
      "Water intake helps the body process nutrients effectively.",
    ],
    lifestyle: [
      { label: "Water", key: "waterLiters" },
      { label: "Nutrition", key: "nutritionNotes" },
    ],
  },
};

/* ------------------------------------------------------------------ */
/* Metric scoring — how each lifestyle value maps to a 0–100 health   */
/* score. Higher-is-better metrics use targets; lower-is-better        */
/* metrics use a threshold.                                           */
/* ------------------------------------------------------------------ */

type MetricKey =
  | "sleepHours"
  | "steps"
  | "waterLiters"
  | "exerciseMinutes"
  | "screenTimeHours"
  | "stressLevel"
  | "nutritionNotes";

function scoreMetric(key: MetricKey, log: DailyLog, targets: PersonalTargets): number {
  switch (key) {
    case "sleepHours":
      return Math.min(log.sleepHours / targets.sleepHours, 1) * 100;
    case "steps":
      return Math.min(log.steps / targets.steps, 1) * 100;
    case "waterLiters":
      return Math.min(log.waterLiters / targets.waterLiters, 1) * 100;
    case "exerciseMinutes":
      return Math.min(log.exerciseMinutes / targets.exerciseMinutes, 1) * 100;
    case "screenTimeHours": {
      const target = 4; // soft target: at or below 4h is ideal
      if (log.screenTimeHours <= target) return 100;
      // Drops to 0 at 8h (4h above target)
      return Math.max(0, 100 - ((log.screenTimeHours - target) / 4) * 100);
    }
    case "stressLevel": {
      const target = 4; // soft target: 4/10 or below is low stress
      if (log.stressLevel <= target) return 100;
      // Drops to 0 at 8 (4 above target)
      return Math.max(0, 100 - ((log.stressLevel - target) / 4) * 100);
    }
    case "nutritionNotes":
      return log.nutritionNotes && log.nutritionNotes.trim().length > 0 ? 100 : 40;
    default:
      return 0;
  }
}

/** Whether a metric is meeting or exceeding its target (for positive messaging). */
function isMetricOnTarget(key: MetricKey, log: DailyLog, targets: PersonalTargets): boolean {
  switch (key) {
    case "sleepHours":
      return log.sleepHours >= targets.sleepHours;
    case "steps":
      return log.steps >= targets.steps;
    case "waterLiters":
      return log.waterLiters >= targets.waterLiters;
    case "exerciseMinutes":
      return log.exerciseMinutes >= targets.exerciseMinutes;
    case "screenTimeHours":
      return log.screenTimeHours <= 4;
    case "stressLevel":
      return log.stressLevel <= 4;
    case "nutritionNotes":
      return !!log.nutritionNotes && log.nutritionNotes.trim().length > 0;
    default:
      return false;
  }
}

/** Target (or threshold) text for a given metric, used in the UI. */
function targetText(key: MetricKey, targets: PersonalTargets): string {
  switch (key) {
    case "sleepHours":
      return `${targets.sleepHours} h`;
    case "steps":
      return targets.steps.toLocaleString();
    case "waterLiters":
      return `${targets.waterLiters} L`;
    case "exerciseMinutes":
      return `${targets.exerciseMinutes} min`;
    case "screenTimeHours":
      return "≤ 4 h";
    case "stressLevel":
      return "≤ 4 / 10";
    case "nutritionNotes":
      return "Logged";
    default:
      return "—";
  }
}

function formatLifestyle(key: MetricKey, log: DailyLog | undefined): string {
  if (!log) return "—";
  switch (key) {
    case "sleepHours":
      return `${log.sleepHours.toFixed(1)} h`;
    case "screenTimeHours":
      return `${log.screenTimeHours.toFixed(1)} h`;
    case "stressLevel":
      return `${log.stressLevel} / 10`;
    case "steps":
      return log.steps.toLocaleString();
    case "exerciseMinutes":
      return `${log.exerciseMinutes} min`;
    case "waterLiters":
      return `${log.waterLiters.toFixed(1)} L`;
    case "nutritionNotes":
      return log.nutritionNotes || "Not logged";
    default:
      return "—";
  }
}

/** Overall body readiness score (kept for the top-level ring). */
function computeOverallScore(log: DailyLog, targets: PersonalTargets): number {
  const metrics: MetricKey[] = ["sleepHours", "steps", "waterLiters", "exerciseMinutes", "screenTimeHours", "stressLevel"];
  const avg = metrics.reduce((sum, key) => sum + scoreMetric(key, log, targets), 0) / metrics.length;
  return Math.round(avg);
}

/** Per-system health score = average of its lifestyle-connection scores. */
function computeSystemScore(
  systemId: BodySystemId,
  log: DailyLog | undefined,
  targets: PersonalTargets,
): number {
  if (!log) return 0;
  const keys = SYSTEM_META[systemId].lifestyle.map((l) => l.key as MetricKey);
  const avg = keys.reduce((sum, key) => sum + scoreMetric(key, log, targets), 0) / keys.length;
  return Math.round(avg);
}

function scoreColor(score: number): string {
  if (score >= 75) return "#4ade80";
  if (score >= 50) return "#fbbf24";
  return "#f87171";
}

function scoreLabel(score: number): string {
  if (score >= 75) return "Thriving";
  if (score >= 50) return "Moderate";
  return "Needs attention";
}

/* ------------------------------------------------------------------ */
/* Dynamic insight — picks the most relevant insight based on data    */
/* ------------------------------------------------------------------ */

function getDynamicInsight(
  systemId: BodySystemId,
  log: DailyLog | undefined,
  targets: PersonalTargets,
): { text: string; trend: "up" | "down" | "neutral" } {
  if (!log) {
    return { text: SYSTEM_META[systemId].insights[0] ?? "Explore your lifestyle to support this system.", trend: "neutral" };
  }
  // Find the weakest lifestyle connection for this system.
  const connections = SYSTEM_META[systemId].lifestyle.map((l) => ({
    key: l.key as MetricKey,
    score: scoreMetric(l.key as MetricKey, log, targets),
  }));
  connections.sort((a, b) => a.score - b.score);
  const weakest = connections[0];
  if (!weakest) {
    return { text: SYSTEM_META[systemId].insights[0] ?? "Explore your lifestyle to support this system.", trend: "neutral" };
  }

  // Map weak metric → a targeted, non-diagnostic tip.
  const tips: Record<MetricKey, { up: string; down: string }> = {
    sleepHours: {
      up: "Your sleep is on track — keep the consistent routine going.",
      down: "Sleep is below your target. Even 30 extra minutes can help recovery and focus.",
    },
    steps: {
      up: "Your step count is meeting your target — great for circulation and mobility.",
      down: "Steps are below target. A short walk after meals can add up quickly.",
    },
    waterLiters: {
      up: "Hydration is on target — your body is processing nutrients well.",
      down: "Water intake is low today. Try keeping a bottle nearby to sip throughout the day.",
    },
    exerciseMinutes: {
      up: "You're hitting your movement target — excellent for strength and endurance.",
      down: "Movement is below target. Even 10 minutes of activity counts toward recovery.",
    },
    screenTimeHours: {
      up: "Screen time is in a healthy range — your eyes and nervous system get a break.",
      down: "Screen time is above the healthy range. A short break every hour helps reduce eye strain.",
    },
    stressLevel: {
      up: "Stress is low today — that's great for sleep, focus and recovery.",
      down: "Stress is elevated. Deep breathing or a brief walk can help lower it.",
    },
    nutritionNotes: {
      up: "Meals are logged — tracking helps you spot patterns that support digestion.",
      down: "Meals aren't logged yet. Note what you eat to see how it affects energy and digestion.",
    },
  };

  const tip = tips[weakest.key];
  const onTarget = isMetricOnTarget(weakest.key, log, targets);
  const trend: "up" | "down" | "neutral" = onTarget
    ? "up"
    : weakest.score >= 55
      ? "neutral"
      : "down";
  return { text: onTarget ? tip.up : tip.down, trend };
}

/* ------------------------------------------------------------------ */
/* Component                                                          */
/* ------------------------------------------------------------------ */

export function DigitalTwin() {
  const { logs, selectedSystem, setSelectedSystem, targets } = useBodyverse();
  const latest = getLatestLog(logs);
  const meta = SYSTEM_META[selectedSystem];
  const Icon = meta.icon;

  const systemScores = useMemo(
    () =>
      BODY_SYSTEMS.reduce(
        (acc, s) => {
          acc[s.id] = computeSystemScore(s.id, latest, targets);
          return acc;
        },
        {} as Record<BodySystemId, number>,
      ),
    [latest, targets],
  );

  const overallScore = useMemo(
    () => (latest ? computeOverallScore(latest, targets) : 0),
    [latest, targets],
  );

  const selectedScore = systemScores[selectedSystem];
  const dynamicInsight = getDynamicInsight(selectedSystem, latest, targets);

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-1">
        <h2 className="text-2xl font-bold text-white">My Digital Twin</h2>
        <p className="text-sm text-slate-400">
          Explore the six body systems and how your lifestyle connects to each one.
        </p>
      </div>

      {/* System health overview bar */}
      <div className="bv-panel p-4">
        <div className="mb-3 flex items-center justify-between">
          <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-400">
            System health overview
          </h3>
          <span className="text-[11px] text-slate-500">Based on today's records</span>
        </div>
        <div className="grid grid-cols-3 gap-2 sm:grid-cols-6">
          {BODY_SYSTEMS.map((s) => {
            const score = systemScores[s.id];
            const color = scoreColor(score);
            return (
              <button
                key={s.id}
                onClick={() => setSelectedSystem(s.id)}
                className={cn(
                  "group flex flex-col items-center gap-1.5 rounded-xl border p-2.5 text-center transition-all",
                  s.id === selectedSystem
                    ? "border-cyan-400/50 bg-cyan-500/10"
                    : "border-white/10 bg-white/5 hover:border-white/20 hover:bg-white/10",
                )}
              >
                <div className="relative flex h-9 w-9 items-center justify-center">
                  <svg width={36} height={36} className="-rotate-90">
                    <circle cx={18} cy={18} r={15} fill="none" stroke="rgba(255,255,255,0.08)" strokeWidth={3} />
                    <circle
                      cx={18}
                      cy={18}
                      r={15}
                      fill="none"
                      stroke={color}
                      strokeWidth={3}
                      strokeLinecap="round"
                      strokeDasharray={2 * Math.PI * 15}
                      strokeDashoffset={2 * Math.PI * 15 * (1 - score / 100)}
                      style={{ filter: `drop-shadow(0 0 3px ${color}80)` }}
                    />
                  </svg>
                  <span className="absolute text-[10px] font-bold text-white">{score}</span>
                </div>
                <span
                  className={cn(
                    "text-[10px] font-medium leading-tight",
                    s.id === selectedSystem ? "text-white" : "text-slate-400",
                  )}
                >
                  {s.name}
                </span>
              </button>
            );
          })}
        </div>
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
        {/* Viewer */}
        <div className="lg:col-span-2">
          <div className="bv-panel p-3">
            <AnatomyViewer systemId={selectedSystem} className="h-[420px] md:h-[520px]" />
            {/* System selector */}
            <div className="mt-3 grid grid-cols-3 gap-2 sm:grid-cols-6">
              {BODY_SYSTEMS.map((s) => {
                const SIcon = SYSTEM_META[s.id].icon;
                const active = s.id === selectedSystem;
                const score = systemScores[s.id];
                const color = scoreColor(score);
                return (
                  <button
                    key={s.id}
                    onClick={() => setSelectedSystem(s.id)}
                    className={cn(
                      "relative flex flex-col items-center gap-1 rounded-xl border p-2.5 text-center transition-all",
                      active
                        ? "border-cyan-400/50 bg-cyan-500/10 bv-glow-cyan"
                        : "border-white/10 bg-white/5 hover:border-cyan-400/30 hover:bg-white/10",
                    )}
                  >
                    <SIcon
                      className="h-5 w-5"
                      style={{ color: active ? SYSTEM_META[s.id].color : "#94a3b8" }}
                    />
                    <span
                      className={cn(
                        "text-[10px] font-medium leading-tight",
                        active ? "text-white" : "text-slate-400",
                      )}
                    >
                      {s.name}
                    </span>
                    <span
                      className="absolute right-1 top-1 h-1.5 w-1.5 rounded-full"
                      style={{ backgroundColor: color, boxShadow: `0 0 4px ${color}` }}
                    />
                  </button>
                );
              })}
            </div>
          </div>
        </div>

        {/* Info panel */}
        <div className="space-y-4">
          {/* System header with score */}
          <div className="bv-panel p-5">
            <div className="flex items-center gap-3">
              <div
                className="flex h-11 w-11 items-center justify-center rounded-xl"
                style={{ backgroundColor: `${meta.color}22`, color: meta.color }}
              >
                <Icon className="h-6 w-6" />
              </div>
              <div className="flex-1">
                <h3 className="text-lg font-bold text-white">
                  {BODY_SYSTEMS.find((s) => s.id === selectedSystem)?.name}
                </h3>
                <p className="text-xs text-slate-400">
                  {BODY_SYSTEMS.find((s) => s.id === selectedSystem)?.detail}
                </p>
              </div>
              <div className="flex flex-col items-end">
                <span className="text-xl font-bold" style={{ color: scoreColor(selectedScore) }}>
                  {selectedScore}%
                </span>
                <span className="text-[10px] text-slate-400">{scoreLabel(selectedScore)}</span>
              </div>
            </div>
            <p className="mt-4 text-sm leading-relaxed text-slate-300">{meta.role}</p>
          </div>

          {/* Lifestyle connections with target comparison */}
          <div className="bv-panel p-5">
            <h4 className="mb-3 flex items-center gap-2 text-sm font-semibold text-white">
              <Info className="h-4 w-4 text-cyan-400" />
              Lifestyle Connections
            </h4>
            <div className="space-y-3">
              {meta.lifestyle.map((item) => {
                const key = item.key as MetricKey;
                const score = latest ? scoreMetric(key, latest, targets) : 0;
                const color = scoreColor(score);
                return (
                  <div key={item.key} className="space-y-1">
                    <div className="flex items-center justify-between">
                      <span className="text-xs text-slate-400">{item.label}</span>
                      <div className="flex items-center gap-2">
                        <span className="text-sm font-semibold text-white">
                          {formatLifestyle(key, latest)}
                        </span>
                        <span className="text-[10px] text-slate-500">
                          / {targetText(key, targets)}
                        </span>
                      </div>
                    </div>
                    <div className="h-1.5 w-full overflow-hidden rounded-full bg-white/10">
                      <div
                        className="h-full rounded-full transition-all duration-500"
                        style={{
                          width: `${score}%`,
                          backgroundColor: color,
                          boxShadow: `0 0 6px ${color}80`,
                        }}
                      />
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Dynamic insight */}
          <div className="bv-panel p-5">
            <h4 className="mb-3 flex items-center gap-2 text-sm font-semibold text-white">
              {dynamicInsight.trend === "up" && (
                <TrendingUp className="h-4 w-4 text-green-400" />
              )}
              {dynamicInsight.trend === "down" && (
                <TrendingDown className="h-4 w-4 text-amber-400" />
              )}
              {dynamicInsight.trend === "neutral" && (
                <Minus className="h-4 w-4 text-slate-400" />
              )}
              Today's focus
            </h4>
            <p className="text-xs leading-relaxed text-slate-300">{dynamicInsight.text}</p>
          </div>

          {/* Static insights */}
          <div className="bv-panel p-5">
            <h4 className="mb-3 text-sm font-semibold text-white">Insights</h4>
            <ul className="space-y-2.5">
              {meta.insights.map((insight, i) => (
                <li key={i} className="flex gap-2 text-xs leading-relaxed text-slate-300">
                  <ChevronRight
                    className="mt-0.5 h-3.5 w-3.5 shrink-0"
                    style={{ color: meta.color }}
                  />
                  {insight}
                </li>
              ))}
            </ul>
          </div>

          {/* Overall body readiness score */}
          <div className="bv-panel flex items-center justify-between p-5">
            <div>
              <p className="text-xs text-slate-400">Body readiness score</p>
              <p className="text-2xl font-bold text-white bv-glow-text">{overallScore}%</p>
              <p className="mt-0.5 text-[10px] text-slate-500">{scoreLabel(overallScore)} overall</p>
            </div>
            <div className="relative flex h-14 w-14 items-center justify-center">
              <svg width={56} height={56} className="-rotate-90">
                <circle cx={28} cy={28} r={24} fill="none" stroke="rgba(255,255,255,0.1)" strokeWidth={5} />
                <circle
                  cx={28}
                  cy={28}
                  r={24}
                  fill="none"
                  stroke={scoreColor(overallScore)}
                  strokeWidth={5}
                  strokeLinecap="round"
                  strokeDasharray={2 * Math.PI * 24}
                  strokeDashoffset={2 * Math.PI * 24 * (1 - overallScore / 100)}
                  style={{ filter: `drop-shadow(0 0 4px ${scoreColor(overallScore)}80)` }}
                />
              </svg>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
