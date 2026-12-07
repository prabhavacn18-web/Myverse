import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import {
  Activity,
  Battery,
  Droplets,
  Heart,
  Moon,
  TrendingUp,
  Zap,
} from "lucide-react";
import { useBodyverse } from "@/lib/bodyverse/store";
import { formatHours, formatLogDate, getLatestLog } from "@/lib/bodyverse/data";
import { getHabitCompletion } from "@/lib/bodyverse/insights";
import { cn } from "@/lib/utils";

const HR_HOURLY = [
  { time: "6AM", bpm: 58 },
  { time: "8AM", bpm: 72 },
  { time: "10AM", bpm: 85 },
  { time: "12PM", bpm: 78 },
  { time: "2PM", bpm: 91 },
  { time: "4PM", bpm: 102 },
  { time: "6PM", bpm: 88 },
  { time: "8PM", bpm: 74 },
  { time: "10PM", bpm: 64 },
];

const STRESS_RECOVERY = [
  { time: "6AM", stress: 30, recovery: 60 },
  { time: "8AM", stress: 55, recovery: 50 },
  { time: "10AM", stress: 72, recovery: 42 },
  { time: "12PM", stress: 65, recovery: 48 },
  { time: "2PM", stress: 78, recovery: 38 },
  { time: "4PM", stress: 70, recovery: 45 },
  { time: "6PM", stress: 58, recovery: 58 },
  { time: "8PM", stress: 42, recovery: 70 },
  { time: "10PM", stress: 28, recovery: 82 },
];

function StatCard({
  icon: Icon,
  label,
  value,
  unit,
  accent,
  progress,
  spark,
}: {
  icon: typeof Heart;
  label: string;
  value: string | number;
  unit?: string;
  accent: string;
  progress?: number;
  spark?: { data: number[]; color: string };
}) {
  return (
    <div className="bv-panel bv-panel-hover relative overflow-hidden p-4 transition-all">
      <div className="flex items-start justify-between">
        <div className="flex items-center gap-2">
          <div
            className="flex h-8 w-8 items-center justify-center rounded-lg"
            style={{ backgroundColor: `${accent}22`, color: accent }}
          >
            <Icon className="h-4 w-4" />
          </div>
          <span className="text-xs font-medium text-slate-400">{label}</span>
        </div>
        {progress !== undefined && (
          <span className="text-[10px] font-semibold text-slate-400">
            {progress}%
          </span>
        )}
      </div>
      <div className="mt-3 flex items-end gap-1">
        <span
          className="text-2xl font-bold bv-glow-text"
          style={{ color: accent }}
        >
          {value}
        </span>
        {unit && <span className="mb-1 text-xs text-slate-400">{unit}</span>}
      </div>
      {spark && (
        <div className="mt-2 h-8 w-full">
          <ResponsiveContainer width="100%" height="100%">
            <AreaChart data={spark.data.map((v, i) => ({ v, i }))}>
              <defs>
                <linearGradient id={`g-${label}`} x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor={spark.color} stopOpacity={0.4} />
                  <stop offset="100%" stopColor={spark.color} stopOpacity={0} />
                </linearGradient>
              </defs>
              <Area
                type="monotone"
                dataKey="v"
                stroke={spark.color}
                strokeWidth={2}
                fill={`url(#g-${label})`}
                isAnimationActive={false}
              />
            </AreaChart>
          </ResponsiveContainer>
        </div>
      )}
      {progress !== undefined && (
        <div className="mt-2 h-1 w-full overflow-hidden rounded-full bg-white/10">
          <div
            className="h-full rounded-full transition-all"
            style={{ width: `${progress}%`, backgroundColor: accent }}
          />
        </div>
      )}
    </div>
  );
}

function Ring({
  value,
  size = 120,
  stroke = 10,
  color = "#22d3ee",
  label,
  sublabel,
}: {
  value: number;
  size?: number;
  stroke?: number;
  color?: string;
  label: string;
  sublabel: string;
}) {
  const radius = (size - stroke) / 2;
  const circ = 2 * Math.PI * radius;
  const offset = circ - (value / 100) * circ;
  return (
    <div className="relative flex items-center justify-center" style={{ width: size, height: size }}>
      <svg width={size} height={size} className="-rotate-90">
        <circle
          cx={size / 2}
          cy={size / 2}
          r={radius}
          fill="none"
          stroke="rgba(255,255,255,0.08)"
          strokeWidth={stroke}
        />
        <circle
          cx={size / 2}
          cy={size / 2}
          r={radius}
          fill="none"
          stroke={color}
          strokeWidth={stroke}
          strokeLinecap="round"
          strokeDasharray={circ}
          strokeDashoffset={offset}
          style={{ filter: `drop-shadow(0 0 6px ${color}80)`, transition: "stroke-dashoffset 0.8s" }}
        />
      </svg>
      <div className="absolute flex flex-col items-center">
        <span className="text-xl font-bold text-white">{label}</span>
        <span className="text-[10px] text-slate-400">{sublabel}</span>
      </div>
    </div>
  );
}

export function Dashboard() {
  const { logs, targets } = useBodyverse();
  const latest = getLatestLog(logs);
  const completion = latest ? getHabitCompletion(latest, targets) : 0;

  const recentLogs = logs.slice(-7);
  const stepData = recentLogs.map((l) => ({
    day: formatLogDate(l.date, { weekday: "short" }),
    steps: l.steps,
    target: targets.steps,
  }));

  const sleepData = recentLogs.map((l) => ({
    day: formatLogDate(l.date, { weekday: "short" }),
    hours: l.sleepHours,
  }));

  const energy = latest
    ? Math.round(
        (latest.sleepHours / 8) * 40 +
          (latest.exerciseMinutes / 45) * 25 +
          (latest.waterLiters / 2.5) * 20 +
          (1 - latest.stressLevel / 10) * 15,
      )
    : 0;

  const recoveryScore = latest
    ? Math.round(
        (1 - latest.stressLevel / 10) * 50 +
          (latest.sleepHours / 8) * 35 +
          (1 - Math.min(latest.screenTimeHours / 8, 1)) * 15,
      )
    : 0;

  const hydrationPct = latest
    ? Math.min(Math.round((latest.waterLiters / targets.waterLiters) * 100), 100)
    : 0;

  return (
    <div className="space-y-6">
      {/* Greeting */}
      <div className="flex flex-col gap-1">
        <h2 className="text-2xl font-bold text-white">Hello, Alex 👋</h2>
        <p className="text-sm text-slate-400">
          Here is your digital twin snapshot for today.
        </p>
      </div>

      {/* Top stat cards */}
      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        <StatCard
          icon={Heart}
          label="Heart Rate"
          value="74"
          unit="BPM"
          accent="#f87171"
          spark={{ data: [62, 70, 78, 72, 85, 74, 68], color: "#f87171" }}
        />
        <StatCard
          icon={Zap}
          label="Stress Level"
          value={latest?.stressLevel ?? 5}
          unit="/ 10"
          accent="#fbbf24"
          progress={latest ? latest.stressLevel * 10 : 50}
        />
        <StatCard
          icon={Battery}
          label="Recovery"
          value={recoveryScore}
          unit="%"
          accent="#4ade80"
          progress={recoveryScore}
        />
        <StatCard
          icon={Activity}
          label="Energy"
          value={energy}
          unit="%"
          accent="#22d3ee"
          progress={energy}
        />
      </div>

      {/* Charts row */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
        {/* Heart rate hourly */}
        <div className="bv-panel p-5 lg:col-span-2">
          <div className="mb-4 flex items-center justify-between">
            <div>
              <h3 className="text-sm font-semibold text-white">Heart Rate</h3>
              <p className="text-xs text-slate-400">3 minutes ago · resting 58</p>
            </div>
            <div className="flex items-center gap-2 text-xs text-slate-400">
              <span className="h-2 w-2 rounded-full bg-rose-400" /> BPM
            </div>
          </div>
          <div className="h-48">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={HR_HOURLY} margin={{ top: 5, right: 5, bottom: 0, left: -25 }}>
                <defs>
                  <linearGradient id="hrGrad" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor="#f87171" stopOpacity={0.5} />
                    <stop offset="100%" stopColor="#f87171" stopOpacity={0} />
                  </linearGradient>
                </defs>
                <CartesianGrid strokeDasharray="3 3" stroke="rgba(255,255,255,0.05)" vertical={false} />
                <XAxis dataKey="time" tick={{ fontSize: 10, fill: "#94a3b8" }} axisLine={false} tickLine={false} />
                <YAxis tick={{ fontSize: 10, fill: "#94a3b8" }} axisLine={false} tickLine={false} width={30} />
                <Tooltip
                  contentStyle={{
                    background: "rgba(15,23,42,0.95)",
                    border: "1px solid rgba(255,255,255,0.1)",
                    borderRadius: 8,
                    fontSize: 12,
                  }}
                />
                <Area type="monotone" dataKey="bpm" stroke="#f87171" strokeWidth={2} fill="url(#hrGrad)" />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </div>

        {/* Stress / Recovery */}
        <div className="bv-panel p-5">
          <div className="mb-4">
            <h3 className="text-sm font-semibold text-white">Stress / Recovery</h3>
            <p className="text-xs text-slate-400">Balance today</p>
          </div>
          <div className="h-48">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={STRESS_RECOVERY} margin={{ top: 5, right: 5, bottom: 0, left: -25 }}>
                <defs>
                  <linearGradient id="stressGrad" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor="#fbbf24" stopOpacity={0.4} />
                    <stop offset="100%" stopColor="#fbbf24" stopOpacity={0} />
                  </linearGradient>
                  <linearGradient id="recGrad" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor="#4ade80" stopOpacity={0.4} />
                    <stop offset="100%" stopColor="#4ade80" stopOpacity={0} />
                  </linearGradient>
                </defs>
                <XAxis dataKey="time" tick={{ fontSize: 9, fill: "#94a3b8" }} axisLine={false} tickLine={false} />
                <YAxis tick={{ fontSize: 9, fill: "#94a3b8" }} axisLine={false} tickLine={false} width={25} />
                <Tooltip
                  contentStyle={{
                    background: "rgba(15,23,42,0.95)",
                    border: "1px solid rgba(255,255,255,0.1)",
                    borderRadius: 8,
                    fontSize: 11,
                  }}
                />
                <Area type="monotone" dataKey="stress" stroke="#fbbf24" strokeWidth={2} fill="url(#stressGrad)" />
                <Area type="monotone" dataKey="recovery" stroke="#4ade80" strokeWidth={2} fill="url(#recGrad)" />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </div>
      </div>

      {/* Hydration / Activity / Sleep */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
        {/* Hydration */}
        <div className="bv-panel p-5">
          <div className="mb-3 flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Droplets className="h-4 w-4 text-cyan-400" />
              <h3 className="text-sm font-semibold text-white">Hydration</h3>
            </div>
            <span className="text-xs text-slate-400">{hydrationPct}% of target</span>
          </div>
          <div className="flex items-center justify-center py-2">
            <Ring
              value={hydrationPct}
              color="#22d3ee"
              label={`${latest?.waterLiters.toFixed(1) ?? "0"}L`}
              sublabel={`of ${targets.waterLiters}L`}
            />
          </div>
          <div className="mt-2 grid grid-cols-8 gap-1">
            {Array.from({ length: 8 }).map((_, i) => (
              <div
                key={i}
                className={cn(
                  "h-6 rounded-sm",
                  i < Math.round((latest?.waterLiters ?? 0) / targets.waterLiters * 8)
                    ? "bg-cyan-400/70"
                    : "bg-white/10",
                )}
              />
            ))}
          </div>
        </div>

        {/* Activity */}
        <div className="bv-panel p-5">
          <div className="mb-3 flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Activity className="h-4 w-4 text-orange-400" />
              <h3 className="text-sm font-semibold text-white">Activity</h3>
            </div>
            <span className="text-xs text-slate-400">
              {Math.round(((latest?.steps ?? 0) / targets.steps) * 100)}%
            </span>
          </div>
          <div className="flex items-center justify-center py-2">
            <Ring
              value={Math.min(Math.round(((latest?.steps ?? 0) / targets.steps) * 100), 100)}
              color="#fb923c"
              label={(latest?.steps ?? 0).toLocaleString()}
              sublabel={`of ${targets.steps.toLocaleString()}`}
            />
          </div>
          <div className="mt-2 grid grid-cols-3 gap-2 text-center">
            <div className="rounded-lg bg-white/5 p-2">
              <p className="text-sm font-bold text-white">{latest?.exerciseMinutes ?? 0}</p>
              <p className="text-[10px] text-slate-400">min exercise</p>
            </div>
            <div className="rounded-lg bg-white/5 p-2">
              <p className="text-sm font-bold text-white">{Math.round((latest?.steps ?? 0) * 0.7)}</p>
              <p className="text-[10px] text-slate-400">kcal</p>
            </div>
            <div className="rounded-lg bg-white/5 p-2">
              <p className="text-sm font-bold text-white">{((latest?.steps ?? 0) / 1312).toFixed(1)}</p>
              <p className="text-[10px] text-slate-400">km</p>
            </div>
          </div>
        </div>

        {/* Sleep */}
        <div className="bv-panel p-5">
          <div className="mb-3 flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Moon className="h-4 w-4 text-violet-400" />
              <h3 className="text-sm font-semibold text-white">Sleep</h3>
            </div>
            <span className="text-xs text-slate-400">
              {formatHours(latest?.sleepHours ?? 0)}
            </span>
          </div>
          <div className="flex items-center justify-center py-2">
            <Ring
              value={Math.min(Math.round(((latest?.sleepHours ?? 0) / targets.sleepHours) * 100), 100)}
              color="#a78bfa"
              label={formatHours(latest?.sleepHours ?? 0)}
              sublabel={`of ${targets.sleepHours}h target`}
            />
          </div>
          <div className="mt-2 flex gap-1 text-center">
            {[
              { label: "Deep", pct: 22, color: "#6366f1" },
              { label: "REM", pct: 25, color: "#a78bfa" },
              { label: "Light", pct: 53, color: "#c4b5fd" },
            ].map((s) => (
              <div key={s.label} className="flex-1 rounded-lg bg-white/5 p-1.5">
                <p className="text-[10px] text-slate-400">{s.label}</p>
                <p className="text-xs font-bold" style={{ color: s.color }}>
                  {s.pct}%
                </p>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* Weekly steps & habit completion */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
        <div className="bv-panel p-5 lg:col-span-2">
          <div className="mb-4 flex items-center justify-between">
            <div>
              <h3 className="text-sm font-semibold text-white">Weekly Steps</h3>
              <p className="text-xs text-slate-400">Daily step count vs target</p>
            </div>
            <TrendingUp className="h-4 w-4 text-emerald-400" />
          </div>
          <div className="h-48">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={stepData} margin={{ top: 5, right: 5, bottom: 0, left: -25 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="rgba(255,255,255,0.05)" vertical={false} />
                <XAxis dataKey="day" tick={{ fontSize: 10, fill: "#94a3b8" }} axisLine={false} tickLine={false} />
                <YAxis tick={{ fontSize: 10, fill: "#94a3b8" }} axisLine={false} tickLine={false} width={40} />
                <Tooltip
                  contentStyle={{
                    background: "rgba(15,23,42,0.95)",
                    border: "1px solid rgba(255,255,255,0.1)",
                    borderRadius: 8,
                    fontSize: 12,
                  }}
                  cursor={{ fill: "rgba(255,255,255,0.05)" }}
                />
                <Bar dataKey="steps" radius={[4, 4, 0, 0]}>
                  {stepData.map((entry, i) => (
                    <Cell key={i} fill={entry.steps >= entry.target ? "#22d3ee" : "#475569"} />
                  ))}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        {/* Habit pie */}
        <div className="bv-panel p-5">
          <div className="mb-4">
            <h3 className="text-sm font-semibold text-white">Daily Habits</h3>
            <p className="text-xs text-slate-400">Completion breakdown</p>
          </div>
          <div className="flex items-center justify-center">
            <PieChart width={180} height={180}>
              <Pie
                data={[
                  { name: "Sleep", value: Math.min((latest?.sleepHours ?? 0) / targets.sleepHours, 1) * 25 },
                  { name: "Steps", value: Math.min((latest?.steps ?? 0) / targets.steps, 1) * 25 },
                  { name: "Water", value: Math.min((latest?.waterLiters ?? 0) / targets.waterLiters, 1) * 25 },
                  { name: "Exercise", value: Math.min((latest?.exerciseMinutes ?? 0) / targets.exerciseMinutes, 1) * 25 },
                ]}
                dataKey="value"
                innerRadius={50}
                outerRadius={75}
                paddingAngle={2}
              >
                <Cell fill="#a78bfa" />
                <Cell fill="#fb923c" />
                <Cell fill="#22d3ee" />
                <Cell fill="#4ade80" />
              </Pie>
              <Tooltip
                contentStyle={{
                  background: "rgba(15,23,42,0.95)",
                  border: "1px solid rgba(255,255,255,0.1)",
                  borderRadius: 8,
                  fontSize: 11,
                }}
              />
            </PieChart>
          </div>
          <div className="mt-3 text-center">
            <span className="text-3xl font-bold text-white bv-glow-text">{completion}%</span>
            <p className="text-xs text-slate-400">overall completion</p>
          </div>
        </div>
      </div>
    </div>
  );
}
