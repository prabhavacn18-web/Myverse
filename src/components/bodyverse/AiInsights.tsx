import {
  AlertTriangle,
  Brain,
  CheckCircle2,
  Eye,
  Lightbulb,
  Sparkles,
  TrendingDown,
  TrendingUp,
  Minus,
} from "lucide-react";
import { useBodyverse } from "@/lib/bodyverse/store";
import { getLatestLog } from "@/lib/bodyverse/data";
import {
  getNarrativeInsights,
  getOverallScore,
  getTrendSummary,
  type Severity,
} from "@/lib/bodyverse/insights";
import { cn } from "@/lib/utils";

const SEVERITY_META: Record<
  Severity,
  { icon: typeof Brain; color: string; bg: string; label: string }
> = {
  attention: {
    icon: AlertTriangle,
    color: "#f87171",
    bg: "rgba(248,113,113,0.1)",
    label: "Needs attention",
  },
  watch: {
    icon: Eye,
    color: "#fbbf24",
    bg: "rgba(251,191,36,0.1)",
    label: "Worth watching",
  },
  good: {
    icon: CheckCircle2,
    color: "#4ade80",
    bg: "rgba(74,222,128,0.1)",
    label: "On track",
  },
};

export function AiInsights() {
  const { logs, targets } = useBodyverse();
  const latest = getLatestLog(logs);

  if (!latest) {
    return (
      <div className="bv-panel p-8 text-center text-slate-400">
        Log a day of habits to generate insights.
      </div>
    );
  }

  const insights = getNarrativeInsights(latest, targets);
  const score = getOverallScore(latest, targets);
  const trends = getTrendSummary(logs, targets);

  const counts = insights.reduce(
    (acc, i) => {
      acc[i.severity] += 1;
      return acc;
    },
    { attention: 0, watch: 0, good: 0 } as Record<Severity, number>,
  );

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-1">
        <h2 className="text-2xl font-bold text-white">AI Body Insights</h2>
        <p className="text-sm text-slate-400">
          Rule-based analysis connecting your lifestyle to the six body systems.
        </p>
      </div>

      {/* Disclaimer */}
      <div className="flex items-start gap-3 rounded-xl border border-amber-400/20 bg-amber-400/5 p-4">
        <Lightbulb className="mt-0.5 h-4 w-4 shrink-0 text-amber-400" />
        <p className="text-xs leading-relaxed text-amber-200/80">
          These insights are lifestyle estimates, not medical diagnoses. They describe general
          relationships between daily habits and body systems. Consult a professional for medical advice.
        </p>
      </div>

      {/* Summary row */}
      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        <div className="bv-panel flex items-center gap-4 p-5">
          <div className="relative flex h-16 w-16 items-center justify-center">
            <svg width={64} height={64} className="-rotate-90">
              <circle cx={32} cy={32} r={27} fill="none" stroke="rgba(255,255,255,0.1)" strokeWidth={6} />
              <circle
                cx={32}
                cy={32}
                r={27}
                fill="none"
                stroke="#22d3ee"
                strokeWidth={6}
                strokeLinecap="round"
                strokeDasharray={2 * Math.PI * 27}
                strokeDashoffset={2 * Math.PI * 27 * (1 - score / 100)}
                style={{ filter: "drop-shadow(0 0 5px #22d3ee80)" }}
              />
            </svg>
            <span className="absolute text-sm font-bold text-white">{score}</span>
          </div>
          <div>
            <p className="text-xs text-slate-400">Body score</p>
            <p className="text-lg font-bold text-white">Today</p>
          </div>
        </div>
        {(["attention", "watch", "good"] as Severity[]).map((sev) => {
          const meta = SEVERITY_META[sev];
          const Icon = meta.icon;
          return (
            <div key={sev} className="bv-panel flex items-center gap-3 p-5">
              <div
                className="flex h-11 w-11 items-center justify-center rounded-xl"
                style={{ backgroundColor: meta.bg, color: meta.color }}
              >
                <Icon className="h-5 w-5" />
              </div>
              <div>
                <p className="text-2xl font-bold text-white">{counts[sev]}</p>
                <p className="text-[11px] text-slate-400">{meta.label}</p>
              </div>
            </div>
          );
        })}
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
        {/* Insight cards */}
        <div className="space-y-4 lg:col-span-2">
          {insights.map((insight, i) => {
            const meta = SEVERITY_META[insight.severity];
            const Icon = meta.icon;
            return (
              <div key={i} className="bv-panel bv-panel-hover p-5 transition-all">
                <div className="flex items-start gap-4">
                  <div
                    className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl"
                    style={{ backgroundColor: meta.bg, color: meta.color }}
                  >
                    <Icon className="h-5 w-5" />
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span
                        className="rounded-full px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wider"
                        style={{ backgroundColor: meta.bg, color: meta.color }}
                      >
                        {insight.systemName}
                      </span>
                    </div>
                    <h3 className="mt-2 text-sm font-semibold text-white">
                      {insight.headline}
                    </h3>
                    <p className="mt-1.5 text-xs leading-relaxed text-slate-300">
                      {insight.explanation}
                    </p>
                    <div className="mt-3 flex items-start gap-2 rounded-lg bg-cyan-500/5 p-3">
                      <Sparkles className="mt-0.5 h-3.5 w-3.5 shrink-0 text-cyan-400" />
                      <p className="text-xs leading-relaxed text-cyan-200/90">
                        {insight.suggestion}
                      </p>
                    </div>
                  </div>
                </div>
              </div>
            );
          })}
        </div>

        {/* Trend panel */}
        <div className="space-y-4">
          <div className="bv-panel p-5">
            <h3 className="mb-4 text-sm font-semibold text-white">
              How your patterns are changing
            </h3>
            <div className="space-y-3">
              {trends.map((t) => {
                const isGood =
                  (t.direction === "up" && !["Screen time", "Stress"].includes(t.metric)) ||
                  (t.direction === "down" && ["Screen time", "Stress"].includes(t.metric));
                const Icon =
                  t.direction === "up" ? TrendingUp : t.direction === "down" ? TrendingDown : Minus;
                const color =
                  t.direction === "flat" ? "#94a3b8" : isGood ? "#4ade80" : "#f87171";
                return (
                  <div
                    key={t.metric}
                    className="flex items-center justify-between rounded-lg bg-white/5 px-3 py-2.5"
                  >
                    <span className="text-xs text-slate-300">{t.metric}</span>
                    <div className="flex items-center gap-1.5" style={{ color }}>
                      <Icon className="h-3.5 w-3.5" />
                      <span className="text-xs font-semibold">
                        {t.direction === "flat" ? "stable" : `${t.changePct}%`}
                      </span>
                    </div>
                  </div>
                );
              })}
              {trends.length === 0 && (
                <p className="text-xs text-slate-400">
                  Log at least 4 days to see trend movement.
                </p>
              )}
            </div>
          </div>

          <div className="bv-panel p-5">
            <h3 className="mb-3 flex items-center gap-2 text-sm font-semibold text-white">
              <Brain className="h-4 w-4 text-cyan-400" />
              Interconnected systems
            </h3>
            <p className="text-xs leading-relaxed text-slate-300">
              Body systems do not work in isolation. Poor sleep can raise stress, which affects
              digestion; low movement weakens the cardiovascular and muscular systems together.
              Improving one habit often lifts several systems at once.
            </p>
            <div className="mt-4 space-y-2">
              {[
                { from: "Sleep", to: "Nervous + Muscular", ok: latest.sleepHours >= targets.sleepHours },
                { from: "Movement", to: "Cardio + Respiratory", ok: latest.steps >= targets.steps },
                { from: "Water", to: "Digestive + Cardio", ok: latest.waterLiters >= targets.waterLiters },
              ].map((link) => (
                <div key={link.from} className="flex items-center gap-2 text-xs">
                  <span
                    className={cn(
                      "h-2 w-2 rounded-full",
                      link.ok ? "bg-emerald-400" : "bg-amber-400",
                    )}
                  />
                  <span className="text-slate-300">
                    <span className="font-semibold text-white">{link.from}</span> → {link.to}
                  </span>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
