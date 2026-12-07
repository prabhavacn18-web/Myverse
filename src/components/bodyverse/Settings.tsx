import { useState } from "react";
import {
  Bell,
  Database,
  Moon,
  RefreshCw,
  Shield,
  User,
  MonitorSmartphone,
  Trash2,
} from "lucide-react";
import { useBodyverse } from "@/lib/bodyverse/store";
import { cn } from "@/lib/utils";

function Toggle({
  enabled,
  onChange,
}: {
  enabled: boolean;
  onChange: (v: boolean) => void;
}) {
  return (
    <button
      onClick={() => onChange(!enabled)}
      className={cn(
        "relative h-6 w-11 rounded-full transition-colors",
        enabled ? "bg-cyan-500" : "bg-white/15",
      )}
    >
      <span
        className={cn(
          "absolute top-0.5 h-5 w-5 rounded-full bg-white transition-transform",
          enabled ? "translate-x-[22px]" : "translate-x-0.5",
        )}
      />
    </button>
  );
}

export function Settings() {
  const { resetDemo, logs } = useBodyverse();
  const [prefs, setPrefs] = useState({
    notifications: true,
    darkMode: true,
    autoSync: true,
    weeklyReport: false,
    hapticFeedback: true,
  });

  const set = (key: keyof typeof prefs, value: boolean) =>
    setPrefs((p) => ({ ...p, [key]: value }));

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-1">
        <h2 className="text-2xl font-bold text-white">Settings</h2>
        <p className="text-sm text-slate-400">
          Manage your profile, preferences and demo data.
        </p>
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        {/* Profile */}
        <div className="bv-panel p-6">
          <h3 className="mb-4 flex items-center gap-2 text-sm font-semibold text-white">
            <User className="h-4 w-4 text-cyan-400" /> Profile
          </h3>
          <div className="flex items-center gap-4">
            <div className="flex h-16 w-16 items-center justify-center rounded-2xl bg-gradient-to-br from-cyan-500/30 to-blue-600/30 ring-1 ring-cyan-400/30">
              <User className="h-8 w-8 text-cyan-300" />
            </div>
            <div className="flex-1 space-y-2">
              <div>
                <label className="text-[10px] uppercase tracking-wider text-slate-400">Name</label>
                <input
                  defaultValue="Alex Williamson"
                  className="w-full rounded-lg border border-white/10 bg-white/5 px-3 py-1.5 text-sm text-white focus:border-cyan-400/50 focus:outline-none"
                />
              </div>
              <div>
                <label className="text-[10px] uppercase tracking-wider text-slate-400">
                  Goal focus
                </label>
                <input
                  defaultValue="Balanced wellbeing"
                  className="w-full rounded-lg border border-white/10 bg-white/5 px-3 py-1.5 text-sm text-white focus:border-cyan-400/50 focus:outline-none"
                />
              </div>
            </div>
          </div>
        </div>

        {/* Preferences */}
        <div className="bv-panel p-6">
          <h3 className="mb-4 flex items-center gap-2 text-sm font-semibold text-white">
            <Bell className="h-4 w-4 text-cyan-400" /> Preferences
          </h3>
          <div className="space-y-1">
            {[
              { key: "notifications" as const, label: "Push notifications", icon: Bell },
              { key: "darkMode" as const, label: "Dark mode", icon: Moon },
              { key: "autoSync" as const, label: "Auto-sync devices", icon: RefreshCw },
              { key: "weeklyReport" as const, label: "Weekly email report", icon: MonitorSmartphone },
              { key: "hapticFeedback" as const, label: "Haptic feedback", icon: Shield },
            ].map((p) => {
              const Icon = p.icon;
              return (
                <div
                  key={p.key}
                  className="flex items-center justify-between rounded-lg px-2 py-2.5 hover:bg-white/5"
                >
                  <div className="flex items-center gap-3">
                    <Icon className="h-4 w-4 text-slate-400" />
                    <span className="text-sm text-slate-200">{p.label}</span>
                  </div>
                  <Toggle enabled={prefs[p.key]} onChange={(v) => set(p.key, v)} />
                </div>
              );
            })}
          </div>
        </div>

        {/* Data */}
        <div className="bv-panel p-6 lg:col-span-2">
          <h3 className="mb-4 flex items-center gap-2 text-sm font-semibold text-white">
            <Database className="h-4 w-4 text-cyan-400" /> Demo data
          </h3>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div className="rounded-xl border border-white/10 bg-white/5 p-4">
              <p className="text-xs text-slate-400">Stored locally</p>
              <p className="mt-1 text-2xl font-bold text-white">{logs.length} days</p>
              <p className="mt-2 text-[11px] leading-relaxed text-slate-400">
                All data lives in your browser's local storage. No account, no external API,
                no servers.
              </p>
            </div>
            <div className="flex flex-col justify-between rounded-xl border border-rose-400/20 bg-rose-500/5 p-4">
              <div>
                <p className="text-xs text-rose-300">Reset demo</p>
                <p className="mt-2 text-[11px] leading-relaxed text-rose-200/70">
                  Replace all logs and goals with the original sample dataset.
                </p>
              </div>
              <button
                onClick={resetDemo}
                className="mt-3 flex items-center gap-2 rounded-lg bg-rose-500/20 px-3 py-2 text-xs font-semibold text-rose-200 transition-colors hover:bg-rose-500/30"
              >
                <Trash2 className="h-3.5 w-3.5" /> Reset to sample data
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
