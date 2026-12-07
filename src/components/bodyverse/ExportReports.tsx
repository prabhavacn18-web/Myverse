import { useMemo, useState } from "react";
import {
  AlertTriangle,
  CalendarDays,
  CheckCircle2,
  Download,
  FileJson,
  FileSpreadsheet,
  FileText,
  Loader2,
  Sparkles,
} from "lucide-react";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { useBodyverse } from "@/lib/bodyverse/store";
import { REPORT_CATALOG, type ReportId } from "@/lib/bodyverse/reports";
import {
  ALL_REPORT_IDS,
  EXPORT_FORMATS,
  exportReports,
  type ExportFormat,
} from "@/lib/bodyverse/export";
import { cn } from "@/lib/utils";

const FORMAT_ICONS: Record<ExportFormat, typeof FileText> = {
  pdf: FileText,
  csv: FileSpreadsheet,
  xlsx: FileSpreadsheet,
  json: FileJson,
};

type Status =
  | { kind: "idle" }
  | { kind: "loading" }
  | { kind: "success"; message: string }
  | { kind: "error"; message: string };

function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

export function ExportReportsButton({ className }: { className?: string }) {
  const { logs, targets, baseline, measurements, selectedSystem } = useBodyverse();
  const state = useMemo(
    () => ({ logs, targets, baseline, measurements, selectedSystem }),
    [logs, targets, baseline, measurements, selectedSystem],
  );

  const [open, setOpen] = useState(false);
  const [format, setFormat] = useState<ExportFormat>("pdf");
  const [selected, setSelected] = useState<Set<ReportId>>(() => new Set(ALL_REPORT_IDS));
  const [dateFrom, setDateFrom] = useState("");
  const [dateTo, setDateTo] = useState("");
  const [status, setStatus] = useState<Status>({ kind: "idle" });

  const dataBounds = useMemo(() => {
    if (logs.length === 0) return null;
    const dates = logs.map((log) => log.date).sort();
    return { min: dates[0]!, max: dates[dates.length - 1]! };
  }, [logs]);

  const filteredLogDays = useMemo(
    () =>
      logs
        .filter((log) => (dateFrom ? log.date >= dateFrom : true))
        .filter((log) => (dateTo ? log.date <= dateTo : true)).length,
    [logs, dateFrom, dateTo],
  );

  const toggleReport = (id: ReportId) => {
    setSelected((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
    setStatus({ kind: "idle" });
  };

  const runExport = async (reportIds: ReportId[], fullReport: boolean) => {
    if (reportIds.length === 0) {
      setStatus({ kind: "error", message: "Select at least one report to export." });
      return;
    }
    setStatus({ kind: "loading" });
    try {
      const result = await exportReports({
        state,
        reportIds,
        format,
        dateFrom,
        dateTo,
        fullReport,
      });
      setStatus({
        kind: "success",
        message: `Downloaded ${result.filename} (${formatBytes(result.size)}, ${result.reportCount} report${
          result.reportCount === 1 ? "" : "s"
        }).`,
      });
    } catch (error) {
      const message = error instanceof Error ? error.message : "Export failed. Please try again.";
      setStatus({ kind: "error", message });
    }
  };

  const isLoading = status.kind === "loading";

  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        setOpen(next);
        if (!next) setStatus({ kind: "idle" });
      }}
    >
      <DialogTrigger asChild>
        <button
          className={cn(
            "flex w-fit items-center gap-2 rounded-xl border border-white/10 bg-white/5 px-4 py-2 text-xs font-medium text-slate-200 transition-colors hover:bg-white/10",
            className,
          )}
        >
          <Download className="h-4 w-4" /> Export report
        </button>
      </DialogTrigger>

      <DialogContent className="max-h-[90vh] overflow-y-auto border-white/10 bg-[oklch(0.16_0.03_260)] text-slate-100 bv-scrollbar sm:max-w-2xl">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2 text-lg font-bold text-white">
            <Download className="h-5 w-5 text-cyan-400" /> Export Reports
          </DialogTitle>
          <DialogDescription className="text-xs text-slate-400">
            Generate real reports from your saved BODYVERSE data. Choose a format, a date range and
            the reports to include.
          </DialogDescription>
        </DialogHeader>

        {/* Format */}
        <div>
          <p className="mb-2 text-[10px] uppercase tracking-wider text-slate-400">Format</p>
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
            {EXPORT_FORMATS.map((option) => {
              const Icon = FORMAT_ICONS[option.id];
              const active = format === option.id;
              return (
                <button
                  key={option.id}
                  onClick={() => {
                    setFormat(option.id);
                    setStatus({ kind: "idle" });
                  }}
                  className={cn(
                    "flex flex-col items-start gap-1 rounded-xl border px-3 py-2 text-left transition-colors",
                    active
                      ? "border-cyan-400/50 bg-cyan-500/10"
                      : "border-white/10 bg-white/5 hover:bg-white/10",
                  )}
                >
                  <Icon className={cn("h-4 w-4", active ? "text-cyan-300" : "text-slate-400")} />
                  <span className="text-sm font-semibold text-white">{option.label}</span>
                  <span className="text-[10px] leading-tight text-slate-400">{option.hint}</span>
                </button>
              );
            })}
          </div>
        </div>

        {/* Date range */}
        <div>
          <p className="mb-2 text-[10px] uppercase tracking-wider text-slate-400">Date range</p>
          <div className="flex flex-wrap items-center gap-2">
            <label className="flex items-center gap-2 rounded-xl border border-white/10 bg-white/5 px-3 py-2 text-xs text-slate-300">
              <CalendarDays className="h-3.5 w-3.5 text-cyan-400" />
              <span className="text-slate-400">From</span>
              <input
                type="date"
                value={dateFrom}
                min={dataBounds?.min}
                max={dateTo || dataBounds?.max}
                onChange={(event) => {
                  setDateFrom(event.target.value);
                  setStatus({ kind: "idle" });
                }}
                className="bg-transparent text-white focus:outline-none"
                style={{ colorScheme: "dark" }}
              />
            </label>
            <label className="flex items-center gap-2 rounded-xl border border-white/10 bg-white/5 px-3 py-2 text-xs text-slate-300">
              <CalendarDays className="h-3.5 w-3.5 text-cyan-400" />
              <span className="text-slate-400">To</span>
              <input
                type="date"
                value={dateTo}
                min={dateFrom || dataBounds?.min}
                max={dataBounds?.max}
                onChange={(event) => {
                  setDateTo(event.target.value);
                  setStatus({ kind: "idle" });
                }}
                className="bg-transparent text-white focus:outline-none"
                style={{ colorScheme: "dark" }}
              />
            </label>
            <div className="flex gap-2">
              <button
                onClick={() => {
                  setDateFrom("");
                  setDateTo("");
                  setStatus({ kind: "idle" });
                }}
                className="rounded-lg border border-white/10 bg-white/5 px-2.5 py-1.5 text-[11px] text-slate-300 hover:bg-white/10"
              >
                All time
              </button>
              <button
                onClick={() => {
                  const to = dataBounds?.max ?? new Date().toISOString().slice(0, 10);
                  const from = new Date(new Date(`${to}T12:00:00`).getTime() - 6 * 86400000)
                    .toISOString()
                    .slice(0, 10);
                  setDateFrom(from);
                  setDateTo(to);
                  setStatus({ kind: "idle" });
                }}
                className="rounded-lg border border-white/10 bg-white/5 px-2.5 py-1.5 text-[11px] text-slate-300 hover:bg-white/10"
              >
                Last 7 days
              </button>
              <button
                onClick={() => {
                  const to = dataBounds?.max ?? new Date().toISOString().slice(0, 10);
                  const from = new Date(new Date(`${to}T12:00:00`).getTime() - 29 * 86400000)
                    .toISOString()
                    .slice(0, 10);
                  setDateFrom(from);
                  setDateTo(to);
                  setStatus({ kind: "idle" });
                }}
                className="rounded-lg border border-white/10 bg-white/5 px-2.5 py-1.5 text-[11px] text-slate-300 hover:bg-white/10"
              >
                Last 30 days
              </button>
            </div>
          </div>
          <p className="mt-2 text-[11px] text-slate-400">
            {filteredLogDays} lifestyle day{filteredLogDays === 1 ? "" : "s"} · baseline{" "}
            {baseline ? "included" : "not set"} · {measurements.length} measurement
            {measurements.length === 1 ? "" : "s"} available. Missing values are shown as “—”, never
            invented.
          </p>
        </div>

        {/* Reports */}
        <div>
          <div className="mb-2 flex items-center justify-between">
            <p className="text-[10px] uppercase tracking-wider text-slate-400">
              Reports ({selected.size}/{REPORT_CATALOG.length})
            </p>
            <div className="flex gap-2">
              <button
                onClick={() => {
                  setSelected(new Set(ALL_REPORT_IDS));
                  setStatus({ kind: "idle" });
                }}
                className="text-[11px] font-medium text-cyan-300 hover:text-cyan-200"
              >
                Select all
              </button>
              <button
                onClick={() => {
                  setSelected(new Set());
                  setStatus({ kind: "idle" });
                }}
                className="text-[11px] font-medium text-slate-400 hover:text-slate-200"
              >
                Clear
              </button>
            </div>
          </div>
          <div className="bv-scrollbar max-h-56 space-y-1.5 overflow-y-auto pr-1">
            {REPORT_CATALOG.map((report) => {
              const checked = selected.has(report.id);
              return (
                <label
                  key={report.id}
                  className={cn(
                    "flex cursor-pointer items-start gap-3 rounded-xl border px-3 py-2 transition-colors",
                    checked
                      ? "border-cyan-400/40 bg-cyan-500/5"
                      : "border-white/10 bg-white/5 hover:bg-white/10",
                  )}
                >
                  <input
                    type="checkbox"
                    checked={checked}
                    onChange={() => toggleReport(report.id)}
                    className="mt-0.5 h-4 w-4 accent-cyan-500"
                  />
                  <span>
                    <span className="block text-xs font-semibold text-white">{report.title}</span>
                    <span className="block text-[10px] leading-tight text-slate-400">
                      {report.description}
                    </span>
                  </span>
                </label>
              );
            })}
          </div>
        </div>

        {/* Status */}
        {status.kind === "success" && (
          <div className="flex items-start gap-2 rounded-xl border border-emerald-400/20 bg-emerald-400/5 p-3 text-xs text-emerald-300">
            <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" />
            <span>{status.message}</span>
          </div>
        )}
        {status.kind === "error" && (
          <div className="flex items-start gap-2 rounded-xl border border-rose-400/20 bg-rose-400/5 p-3 text-xs text-rose-300">
            <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
            <span>{status.message}</span>
          </div>
        )}

        {/* Actions */}
        <div className="flex flex-wrap items-center justify-end gap-2">
          <button
            disabled={isLoading}
            onClick={() => runExport(ALL_REPORT_IDS, true)}
            className="flex items-center gap-2 rounded-xl border border-white/10 bg-white/5 px-4 py-2.5 text-sm font-medium text-slate-200 transition-colors hover:bg-white/10 disabled:opacity-50"
          >
            {isLoading ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : (
              <Sparkles className="h-4 w-4 text-cyan-400" />
            )}
            Export All Reports
          </button>
          <button
            disabled={isLoading}
            onClick={() => runExport([...selected], false)}
            className="flex items-center gap-2 rounded-xl bg-gradient-to-r from-cyan-500 to-blue-600 px-5 py-2.5 text-sm font-semibold text-white transition-all hover:brightness-110 bv-glow-cyan disabled:opacity-50"
          >
            {isLoading ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : (
              <Download className="h-4 w-4" />
            )}
            {isLoading ? "Generating…" : "Export Selected"}
          </button>
        </div>
      </DialogContent>
    </Dialog>
  );
}
