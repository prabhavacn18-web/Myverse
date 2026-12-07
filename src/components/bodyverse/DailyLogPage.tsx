import { useState } from "react";
import {
  Bed,
  Droplets,
  Footprints,
  MonitorSmartphone,
  UtensilsCrossed,
  Activity,
  Gauge,
  Save,
  CheckCircle2,
} from "lucide-react";
import { useBodyverse } from "@/lib/bodyverse/store";
import { formatLogDate, type DailyLog } from "@/lib/bodyverse/data";
import { cn } from "@/lib/utils";

const todayIso = () => new Date().toISOString().slice(0, 10);

export function DailyLogPage() {
  const { logs, addOrUpdateLog, targets } = useBodyverse();
  const existing = logs.find((l) => l.date === todayIso());

  const [form, setForm] = useState<DailyLog>(
    existing ?? {
      date: todayIso(),
      sleepHours: 7,
      steps: 6000,
      waterLiters: 1.8,
      nutritionNotes: "",
      exerciseMinutes: 25,
      screenTimeHours: 5,
      stressLevel: 5,
    },
  );
  const [saved, setSaved] = useState(false);

  const update = <K extends keyof DailyLog>(key: K, value: DailyLog[K]) => {
    setForm((f) => ({ ...f, [key]: value }));
    setSaved(false);
  };

  const handleSave = () => {
    addOrUpdateLog(form);
    setSaved(true);
    setTimeout(() => setSaved(false), 2500);
  };

  const sliders = [
    {
      key: "sleepHours" as const,
      label: "Sleep duration",
      icon: Bed,
      min: 0,
      max: 12,
      step: 0.1,
      unit: "h",
      target: targets.sleepHours,
      color: "#a78bfa",
    },
    {
      key: "steps" as const,
      label: "Daily steps",
      icon: Footprints,
      min: 0,
      max: 20000,
      step: 100,
      unit: "",
      target: targets.steps,
      color: "#fb923c",
    },
    {
      key: "waterLiters" as const,
      label: "Water intake",
      icon: Droplets,
      min: 0,
      max: 5,
      step: 0.1,
      unit: "L",
      target: targets.waterLiters,
      color: "#22d3ee",
    },
    {
      key: "exerciseMinutes" as const,
      label: "Exercise duration",
      icon: Activity,
      min: 0,
      max: 180,
      step: 5,
      unit: "min",
      target: targets.exerciseMinutes,
      color: "#4ade80",
    },
    {
      key: "screenTimeHours" as const,
      label: "Screen time",
      icon: MonitorSmartphone,
      min: 0,
      max: 16,
      step: 0.5,
      unit: "h",
      target: 4,
      color: "#f472b6",
    },
    {
      key: "stressLevel" as const,
      label: "Stress level",
      icon: Gauge,
      min: 1,
      max: 10,
      step: 1,
      unit: "/ 10",
      target: 4,
      color: "#fbbf24",
    },
  ];

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-1">
        <h2 className="text-2xl font-bold text-white">Daily Lifestyle Log</h2>
        <p className="text-sm text-slate-400">
          Log today's habits. Your digital twin updates instantly.
        </p>
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
        {/* Form */}
        <div className="bv-panel space-y-6 p-6 lg:col-span-2">
          {sliders.map((s) => {
            const Icon = s.icon;
            const value = form[s.key] as number;
            const pct = Math.min((value / s.target) * 100, 100);
            return (
              <div key={s.key}>
                <div className="mb-2 flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <Icon className="h-4 w-4" style={{ color: s.color }} />
                    <span className="text-sm font-medium text-white">{s.label}</span>
                  </div>
                  <span className="text-sm font-bold" style={{ color: s.color }}>
                    {s.key === "steps" ? value.toLocaleString() : value}
                    {s.unit && ` ${s.unit}`}
                  </span>
                </div>
                <input
                  type="range"
                  min={s.min}
                  max={s.max}
                  step={s.step}
                  value={value}
                  onChange={(e) => update(s.key, Number(e.target.value) as never)}
                  className="h-1.5 w-full cursor-pointer appearance-none rounded-full bg-white/10 accent-cyan-400"
                  style={{
                    background: `linear-gradient(to right, ${s.color} ${pct}%, rgba(255,255,255,0.1) ${pct}%)`,
                  }}
                />
                <div className="mt-1 flex justify-between text-[10px] text-slate-500">
                  <span>{s.min}</span>
                  <span>target {s.key === "steps" ? s.target.toLocaleString() : `${s.target}${s.unit}`}</span>
                  <span>{s.max}</span>
                </div>
              </div>
            );
          })}

          {/* Nutrition */}
          <div>
            <div className="mb-2 flex items-center gap-2">
              <UtensilsCrossed className="h-4 w-4 text-orange-400" />
              <span className="text-sm font-medium text-white">Food &amp; nutrition</span>
            </div>
            <textarea
              value={form.nutritionNotes}
              onChange={(e) => update("nutritionNotes", e.target.value)}
              rows={3}
              placeholder="e.g. Oats and berries, lentil bowl, salmon and greens"
              className="w-full resize-none rounded-xl border border-white/10 bg-white/5 px-3 py-2 text-sm text-white placeholder:text-slate-500 focus:border-cyan-400/50 focus:outline-none"
            />
          </div>

          <div className="flex items-center gap-3">
            <button
              onClick={handleSave}
              className="flex items-center gap-2 rounded-xl bg-gradient-to-r from-cyan-500 to-blue-600 px-5 py-2.5 text-sm font-semibold text-white transition-all hover:brightness-110 bv-glow-cyan"
            >
              <Save className="h-4 w-4" />
              {existing ? "Update today's log" : "Save today's log"}
            </button>
            {saved && (
              <span className="flex items-center gap-1.5 text-sm text-emerald-400">
                <CheckCircle2 className="h-4 w-4" /> Saved
              </span>
            )}
          </div>
        </div>

        {/* Recent logs */}
        <div className="bv-panel p-5">
          <h3 className="mb-4 text-sm font-semibold text-white">Recent entries</h3>
          <div className="bv-scrollbar max-h-[520px] space-y-2 overflow-y-auto">
            {[...logs]
              .sort((a, b) => b.date.localeCompare(a.date))
              .map((l) => (
                <button
                  key={l.date}
                  onClick={() => {
                    setForm(l);
                    setSaved(false);
                  }}
                  className={cn(
                    "w-full rounded-xl border p-3 text-left transition-all",
                    l.date === form.date
                      ? "border-cyan-400/40 bg-cyan-500/10"
                      : "border-white/10 bg-white/5 hover:border-cyan-400/30",
                  )}
                >
                  <p className="text-xs font-semibold text-white">
                    {formatLogDate(l.date, { weekday: "long", month: "short", day: "numeric" })}
                  </p>
                  <div className="mt-1 grid grid-cols-2 gap-x-3 gap-y-0.5 text-[10px] text-slate-400">
                    <span>😴 {l.sleepHours}h</span>
                    <span>👟 {l.steps.toLocaleString()}</span>
                    <span>💧 {l.waterLiters}L</span>
                    <span>🏃 {l.exerciseMinutes}min</span>
                  </div>
                </button>
              ))}
          </div>
        </div>
      </div>
    </div>
  );
}
