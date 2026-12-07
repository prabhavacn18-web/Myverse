import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Line,
  LineChart,
  PolarAngleAxis,
  PolarGrid,
  Radar,
  RadarChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { TrendingUp } from "lucide-react";
import { useBodyverse } from "@/lib/bodyverse/store";
import { formatHours, formatLogDate, getLatestLog } from "@/lib/bodyverse/data";
import { getSystemInsights } from "@/lib/bodyverse/insights";
import { ExportReportsButton } from "./ExportReports";

export function Trends() {
  const { logs, targets } = useBodyverse();

  const sorted = [...logs].sort((a, b) => a.date.localeCompare(b.date));
  const chartData = sorted.map((l) => ({
    day: formatLogDate(l.date, { month: "short", day: "numeric" }),
    sleep: l.sleepHours,
    steps: l.steps,
    water: l.waterLiters,
    exercise: l.exerciseMinutes,
    screen: l.screenTimeHours,
    stress: l.stressLevel,
  }));

  const latest = getLatestLog(logs);
  const insights = latest ? getSystemInsights(latest, targets) : [];
  const radarData = insights.map((i) => ({
    system: i.systemId.slice(0, 4).toUpperCase(),
    score: i.isPattern ? 52 : 84,
  }));

  const avgSleep = sorted.length ? sorted.reduce((s, l) => s + l.sleepHours, 0) / sorted.length : 0;
  const avgSteps = sorted.length
    ? Math.round(sorted.reduce((s, l) => s + l.steps, 0) / sorted.length)
    : 0;
  const avgWater = sorted.length
    ? sorted.reduce((s, l) => s + l.waterLiters, 0) / sorted.length
    : 0;
  const avgExercise = sorted.length
    ? Math.round(sorted.reduce((s, l) => s + l.exerciseMinutes, 0) / sorted.length)
    : 0;

  const summary = [
    { label: "Avg Sleep", value: formatHours(avgSleep), color: "#a78bfa" },
    { label: "Avg Steps", value: avgSteps.toLocaleString(), color: "#fb923c" },
    { label: "Avg Water", value: `${avgWater.toFixed(1)} L`, color: "#22d3ee" },
    { label: "Avg Exercise", value: `${avgExercise} min`, color: "#4ade80" },
  ];

  const tooltipStyle = {
    background: "rgba(15,23,42,0.95)",
    border: "1px solid rgba(255,255,255,0.1)",
    borderRadius: 8,
    fontSize: 11,
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-1 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h2 className="text-2xl font-bold text-white">Trends &amp; Reports</h2>
          <p className="text-sm text-slate-400">{sorted.length} days of lifestyle data analyzed.</p>
        </div>
        <ExportReportsButton className="mt-2 sm:mt-0" />
      </div>

      {/* Summary cards */}
      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        {summary.map((s) => (
          <div key={s.label} className="bv-panel p-4">
            <p className="text-xs text-slate-400">{s.label}</p>
            <p className="mt-1 text-2xl font-bold bv-glow-text" style={{ color: s.color }}>
              {s.value}
            </p>
          </div>
        ))}
      </div>

      {/* Sleep + Steps */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        <div className="bv-panel p-5">
          <h3 className="mb-4 text-sm font-semibold text-white">Sleep trend</h3>
          <div className="h-56">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={chartData} margin={{ top: 5, right: 5, bottom: 0, left: -25 }}>
                <CartesianGrid
                  strokeDasharray="3 3"
                  stroke="rgba(255,255,255,0.05)"
                  vertical={false}
                />
                <XAxis
                  dataKey="day"
                  tick={{ fontSize: 9, fill: "#94a3b8" }}
                  axisLine={false}
                  tickLine={false}
                />
                <YAxis
                  tick={{ fontSize: 9, fill: "#94a3b8" }}
                  axisLine={false}
                  tickLine={false}
                  width={30}
                />
                <Tooltip contentStyle={tooltipStyle} cursor={{ fill: "rgba(255,255,255,0.05)" }} />
                <Bar dataKey="sleep" fill="#a78bfa" radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="bv-panel p-5">
          <h3 className="mb-4 text-sm font-semibold text-white">Steps trend</h3>
          <div className="h-56">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={chartData} margin={{ top: 5, right: 5, bottom: 0, left: -20 }}>
                <defs>
                  <linearGradient id="stepsGrad" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor="#fb923c" stopOpacity={0.5} />
                    <stop offset="100%" stopColor="#fb923c" stopOpacity={0} />
                  </linearGradient>
                </defs>
                <CartesianGrid
                  strokeDasharray="3 3"
                  stroke="rgba(255,255,255,0.05)"
                  vertical={false}
                />
                <XAxis
                  dataKey="day"
                  tick={{ fontSize: 9, fill: "#94a3b8" }}
                  axisLine={false}
                  tickLine={false}
                />
                <YAxis
                  tick={{ fontSize: 9, fill: "#94a3b8" }}
                  axisLine={false}
                  tickLine={false}
                  width={40}
                />
                <Tooltip contentStyle={tooltipStyle} />
                <Area
                  type="monotone"
                  dataKey="steps"
                  stroke="#fb923c"
                  strokeWidth={2}
                  fill="url(#stepsGrad)"
                />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </div>
      </div>

      {/* Stress + screen + water */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
        <div className="bv-panel p-5 lg:col-span-2">
          <h3 className="mb-4 text-sm font-semibold text-white">
            Stress, screen time &amp; hydration
          </h3>
          <div className="h-56">
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={chartData} margin={{ top: 5, right: 5, bottom: 0, left: -25 }}>
                <CartesianGrid
                  strokeDasharray="3 3"
                  stroke="rgba(255,255,255,0.05)"
                  vertical={false}
                />
                <XAxis
                  dataKey="day"
                  tick={{ fontSize: 9, fill: "#94a3b8" }}
                  axisLine={false}
                  tickLine={false}
                />
                <YAxis
                  tick={{ fontSize: 9, fill: "#94a3b8" }}
                  axisLine={false}
                  tickLine={false}
                  width={30}
                />
                <Tooltip contentStyle={tooltipStyle} />
                <Line
                  type="monotone"
                  dataKey="stress"
                  stroke="#fbbf24"
                  strokeWidth={2}
                  dot={false}
                />
                <Line
                  type="monotone"
                  dataKey="screen"
                  stroke="#f472b6"
                  strokeWidth={2}
                  dot={false}
                />
                <Line
                  type="monotone"
                  dataKey="water"
                  stroke="#22d3ee"
                  strokeWidth={2}
                  dot={false}
                />
              </LineChart>
            </ResponsiveContainer>
          </div>
          <div className="mt-2 flex gap-4 text-[10px] text-slate-400">
            <span className="flex items-center gap-1.5">
              <span className="h-2 w-2 rounded-full bg-amber-400" />
              Stress
            </span>
            <span className="flex items-center gap-1.5">
              <span className="h-2 w-2 rounded-full bg-pink-400" />
              Screen
            </span>
            <span className="flex items-center gap-1.5">
              <span className="h-2 w-2 rounded-full bg-cyan-400" />
              Water
            </span>
          </div>
        </div>

        <div className="bv-panel p-5">
          <h3 className="mb-4 flex items-center gap-2 text-sm font-semibold text-white">
            <TrendingUp className="h-4 w-4 text-cyan-400" />
            System balance
          </h3>
          <div className="h-56">
            <ResponsiveContainer width="100%" height="100%">
              <RadarChart data={radarData}>
                <PolarGrid stroke="rgba(255,255,255,0.1)" />
                <PolarAngleAxis dataKey="system" tick={{ fontSize: 9, fill: "#94a3b8" }} />
                <Radar
                  dataKey="score"
                  stroke="#22d3ee"
                  fill="#22d3ee"
                  fillOpacity={0.35}
                  strokeWidth={2}
                />
              </RadarChart>
            </ResponsiveContainer>
          </div>
        </div>
      </div>
    </div>
  );
}
