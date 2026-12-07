import { Link, Outlet, useLocation } from "@tanstack/react-router";
import {
  Activity,
  Bot,
  BotMessageSquare,
  Brain,
  CalendarDays,
  Gauge,
  Goal,
  LayoutDashboard,
  ScanLine,
  Settings as SettingsIcon,
  ShieldAlert,
  User,
} from "lucide-react";
import { useBodyverse } from "@/lib/bodyverse/store";
import { getHabitCompletion } from "@/lib/bodyverse/insights";
import { getLatestLog } from "@/lib/bodyverse/data";
import { cn } from "@/lib/utils";

const NAV_ITEMS = [
  { to: "/", label: "Dashboard", icon: LayoutDashboard },
  { to: "/digital-twin", label: "My Digital Twin", icon: ScanLine },
  { to: "/daily-log", label: "Daily Lifestyle Log", icon: CalendarDays },
  { to: "/body-status", label: "Body Status", icon: Gauge },
  { to: "/ai-insights", label: "AI Body Insights", icon: Brain },
  { to: "/future-health", label: "Future Health", icon: ShieldAlert },
  { to: "/ai-assistant", label: "AI Assistant", icon: Bot },
  { to: "/agent", label: "Agent", icon: BotMessageSquare },
  { to: "/trends", label: "Trends & Reports", icon: Activity },
  { to: "/goals", label: "Goals", icon: Goal },
  { to: "/settings", label: "Settings", icon: SettingsIcon },
] as const;

export function AppLayout() {
  const location = useLocation();
  const { logs, targets } = useBodyverse();
  const latest = getLatestLog(logs);
  const completion = latest ? getHabitCompletion(latest, targets) : 0;

  return (
    <div className="flex min-h-screen bg-[oklch(0.12_0.02_260)] text-slate-100">
      {/* Ambient background */}
      <div className="pointer-events-none fixed inset-0 bv-grid-bg opacity-60" />
      <div className="pointer-events-none fixed -left-40 top-0 h-[500px] w-[500px] rounded-full bg-cyan-500/10 blur-[120px]" />
      <div className="pointer-events-none fixed -right-40 bottom-0 h-[500px] w-[500px] rounded-full bg-blue-600/10 blur-[120px]" />

      {/* Sidebar */}
      <aside className="relative z-10 hidden w-64 shrink-0 flex-col border-r border-white/5 bg-[oklch(0.13_0.025_260)/80] p-5 backdrop-blur-xl md:flex">
        <div className="mb-8 flex items-center gap-3">
          <div className="relative flex h-10 w-10 items-center justify-center rounded-xl bg-gradient-to-br from-cyan-400 to-blue-600 bv-glow-cyan">
            <ScanLine className="h-5 w-5 text-white" />
          </div>
          <div>
            <h1 className="text-base font-bold tracking-tight text-white">BODYVERSE</h1>
            <p className="text-[10px] uppercase tracking-[0.2em] text-cyan-400/70">Digital Twin</p>
          </div>
        </div>

        <nav className="flex-1 space-y-1">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const active =
              item.to === "/" ? location.pathname === "/" : location.pathname.startsWith(item.to);
            return (
              <Link
                key={item.to}
                to={item.to}
                className={cn(
                  "flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium transition-all",
                  active
                    ? "bg-gradient-to-r from-cyan-500/20 to-blue-500/10 text-white bv-glow-cyan"
                    : "text-slate-400 hover:bg-white/5 hover:text-white",
                )}
              >
                <Icon className="h-4 w-4" />
                {item.label}
              </Link>
            );
          })}
        </nav>

        {/* User card */}
        <div className="bv-panel mt-6 p-4">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-full bg-gradient-to-br from-cyan-500/30 to-blue-600/30 ring-1 ring-cyan-400/30">
              <User className="h-5 w-5 text-cyan-300" />
            </div>
            <div className="min-w-0">
              <p className="truncate text-sm font-semibold text-white">Alex Williamson</p>
              <p className="truncate text-xs text-slate-400">{completion}% daily habits</p>
            </div>
          </div>
          <div className="mt-3 h-1.5 w-full overflow-hidden rounded-full bg-white/10">
            <div
              className="h-full rounded-full bg-gradient-to-r from-cyan-400 to-blue-500 transition-all"
              style={{ width: `${completion}%` }}
            />
          </div>
        </div>
      </aside>

      {/* Main */}
      <div className="relative z-10 flex min-w-0 flex-1 flex-col">
        <Header />
        <main className="flex-1 overflow-x-hidden p-4 pb-24 md:p-8 md:pb-8">
          <Outlet />
        </main>
      </div>

      {/* Mobile nav */}
      <nav className="fixed inset-x-0 bottom-0 z-30 flex gap-1 overflow-x-auto border-t border-white/10 bg-[oklch(0.13_0.025_260)/95] px-2 py-2 backdrop-blur-xl md:hidden bv-scrollbar">
        {NAV_ITEMS.map((item) => {
          const Icon = item.icon;
          const active =
            item.to === "/" ? location.pathname === "/" : location.pathname.startsWith(item.to);
          return (
            <Link
              key={item.to}
              to={item.to}
              className={cn(
                "flex min-w-[68px] flex-col items-center gap-1 rounded-xl px-2 py-1.5 text-[9px] font-medium transition-all",
                active
                  ? "bg-gradient-to-b from-cyan-500/25 to-blue-500/10 text-cyan-300"
                  : "text-slate-400",
              )}
            >
              <Icon className="h-4 w-4" />
              <span className="text-center leading-tight">{item.label.split(" ")[0]}</span>
            </Link>
          );
        })}
      </nav>
    </div>
  );
}

function Header() {
  const location = useLocation();
  const current =
    NAV_ITEMS.find((i) =>
      i.to === "/" ? location.pathname === "/" : location.pathname.startsWith(i.to),
    )?.label ?? "BODYVERSE";

  const today = new Intl.DateTimeFormat("en", {
    weekday: "short",
    month: "short",
    day: "numeric",
  }).format(new Date());

  return (
    <header className="flex items-center justify-between gap-4 border-b border-white/5 bg-[oklch(0.13_0.025_260)/50] px-4 py-4 backdrop-blur-xl md:px-8">
      <div className="flex items-center gap-3">
        <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-gradient-to-br from-cyan-400 to-blue-600 md:hidden">
          <ScanLine className="h-4 w-4 text-white" />
        </div>
        <div>
          <p className="text-[11px] uppercase tracking-[0.18em] text-cyan-400/70">{today}</p>
          <h2 className="text-lg font-bold text-white md:text-xl">{current}</h2>
        </div>
      </div>
      <div className="flex items-center gap-2">
        <div className="hidden items-center gap-2 rounded-full border border-white/10 bg-white/5 px-3 py-1.5 text-xs text-slate-300 sm:flex">
          <span className="h-2 w-2 rounded-full bg-emerald-400 shadow-[0_0_8px_oklch(0.7_0.2_150)]" />
          Live sync
        </div>
      </div>
    </header>
  );
}
