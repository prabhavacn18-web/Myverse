import { useState } from "react";
import {
  Bed,
  Footprints,
  Droplets,
  Activity,
  Target,
  CheckCircle2,
  Save,
} from "lucide-react";
import { useBodyverse } from "@/lib/bodyverse/store";
import { formatLogDate, getLatestLog } from "@/lib/bodyverse/data";
import { cn } from "@/lib/utils";

export function Goals() {
  const { logs, targets, setTargets } = useBodyverse();
  const [draft, setDraft] = useState(targets);
  const [saved, setSaved] = useState(false);

  const handleSave = () => {
    setTargets(draft);
    setSaved(true);
    setTimeout(() => setSaved(false), 2500);
  };

  const recent = [...logs].sort((a, b) => a.date.localeCompare(b.date)).slice(-7);
  const latest = getLatestLog(logs);

  const goalFields = [
    {
      key: "sleepHours" as const,
      label: "Sleep",
      icon: Bed,
      min: 5,
      max: 10,
      step: 0.5,
      unit: "h",
      color: "#a78bfa",
      current: latest?.sleepHours ?? 0,
    },
    {
      key: "steps" as const,
      label: "Steps",
      icon: Footprints,
      min: 2000,
      max: 20000,
      step: 500,
      unit: "",
      color: "#fb923c",
      current: latest?.steps ?? 0,
    },
    {
      key: "waterLiters" as const,
      label: "Water",
      icon: Droplets,
      min: 1,
      max: 5,
      step: 0.1,
      unit: "L",
      color: "#22d3ee",
      current: latest?.waterLiters ?? 0,
    },
    {
      key: "exerciseMinutes" as const,
      label: "Exercise",
      icon: Activity,
      min: 10,
      max: 120,
      step: 5,
      unit: "min",
      color: "#4ade80",
      current: latest?.exerciseMinutes ?? 0,
    },
  ];

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-1">
        <h2 className="text-2xl font-bold text-white">Goals</h2>
        <p className="text-sm text-slate-400">
          Set personal targets. Your digital twin measures progress against them.
        </p>
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
        {/* Goal editor */}
        <div className="bv-panel space-y-6 p-6 lg:col-span-2">
          {goalFields.map((g) => {
            const Icon = g.icon;
            const value = draft[g.key];
            const pct = Math.min((value / g.max) * 100, 100);
            return (
              <div key={g.key}>
                <div className="mb-2 flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <Icon className="h-4 w-4" style={{ color: g.color }} />
                    <span className="text-sm font-medium text-white">{g.label}</span>
                  </div>
                  <span className="text-sm font-bold" style={{ color: g.color }}>
                    {g.key === "steps" ? value.toLocaleString() : value}
                    {g.unit && ` ${g.unit}`}
                  </span>
                </div>
                <input
                  type="range"
                  min={g.min}
                  max={g.max}
                  step={g.step}
                  value={value}
                  onChange={(e) =>
                    setDraft((d) => ({ ...d, [g.key]: Number(e.target.value) }))
                  }
                  className="h-1.5 w-full cursor-pointer appearance-none rounded-full"
                  style={{
                    background: `linear-gradient(to right, ${g.color} ${pct}%, rgba(255,255,255,0.1) ${pct}%)`,
                  }}
                />
                <div className="mt-1 flex justify-between text-[10px] text-slate-500">
                  <span>{g.min}{g.unit}</span>
                  <span>{g.max}{g.unit}</span>
                </div>
              </div>
            );
          })}

          <div className="flex items-center gap-3 pt-2">
            <button
              onClick={handleSave}
              className="flex items-center gap-2 rounded-xl bg-gradient-to-r from-cyan-500 to-blue-600 px-5 py-2.5 text-sm font-semibold text-white transition-all hover:brightness-110 bv-glow-cyan"
            >
              <Save className="h-4 w-4" /> Save goals
            </button>
            {saved && (
              <span className="flex items-center gap-1.5 text-sm text-emerald-400">
                <CheckCircle2 className="h-4 w-4" /> Saved
              </span>
            )}
          </div>
        </div>

        {/* Progress */}
        <div className="bv-panel p-5">
          <h3 className="mb-4 flex items-center gap-2 text-sm font-semibold text-white">
            <Target className="h-4 w-4 text-cyan-400" />
            This week's adherence
          </h3>
          <div className="space-y-3">
            {goalFields.map((g) => {
              const hit = recent.filter((l) => {
                const v = l[g.key];
                return v >= targets[g.key];
              }).length;
              const pct = recent.length ? Math.round((hit / recent.length) * 100) : 0;
              return (
                <div key={g.key}>
                  <div className="mb-1 flex items-center justify-between text-xs">
                    <span className="text-slate-300">{g.label}</span>
                    <span className="font-semibold text-white">
                      {hit}/{recent.length} days
                    </span>
                  </div>
                  <div className="h-1.5 w-full overflow-hidden rounded-full bg-white/10">
                    <div
                      className="h-full rounded-full transition-all"
                      style={{ width: `${pct}%`, backgroundColor: g.color }}
                    />
                  </div>
                </div>
              );
            })}
          </div>

          {recent.length > 0 && (
            <div className="mt-5 border-t border-white/10 pt-4">
              <h4 className="mb-3 text-xs font-semibold text-white">Weekly dot tracker</h4>
              <div className="space-y-2">
                {goalFields.map((g) => (
                  <div key={g.key} className="flex items-center gap-2">
                    <span className="w-14 text-[10px] text-slate-400">{g.label}</span>
                    <div className="flex gap-1">
                      {recent.map((l) => (
                        <span
                          key={l.date}
                          title={formatLogDate(l.date)}
                          className={cn(
                            "h-3 w-3 rounded-sm",
                            l[g.key] >= targets[g.key] ? "" : "opacity-25",
                          )}
                          style={{ backgroundColor: g.color }}
                        />
                      ))}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
