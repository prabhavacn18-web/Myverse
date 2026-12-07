import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from "react";
import {
  BODYVERSE_STORAGE_KEY,
  BODY_SYSTEMS,
  createSeedState,
  parseBodyverseState,
  type BaselineProfile,
  type BodySystemId,
  type BodyverseState,
  type DailyLog,
  type MeasurementEntry,
  type PersonalTargets,
} from "./data";

type BodyverseContextValue = BodyverseState & {
  addOrUpdateLog: (log: DailyLog) => void;
  deleteLog: (date: string) => void;
  setTargets: (targets: PersonalTargets) => void;
  setSelectedSystem: (system: BodySystemId) => void;
  setBaseline: (profile: BaselineProfile) => void;
  addMeasurement: (entry: MeasurementEntry) => void;
  clearBaseline: () => void;
  resetDemo: () => void;
};

const BodyverseContext = createContext<BodyverseContextValue | null>(null);

const SEED = createSeedState();

function upsertMeasurement(measurements: MeasurementEntry[], entry: MeasurementEntry) {
  return [...measurements.filter((m) => m.date !== entry.date), entry].sort((a, b) =>
    a.date.localeCompare(b.date),
  );
}

function loadState(): BodyverseState {
  if (typeof window === "undefined") return SEED;
  try {
    const raw = window.localStorage.getItem(BODYVERSE_STORAGE_KEY);
    if (!raw) return SEED;
    const parsed = parseBodyverseState(raw);
    return parsed ?? SEED;
  } catch {
    return SEED;
  }
}

export function BodyverseProvider({ children }: { children: ReactNode }) {
  const [state, setState] = useState<BodyverseState>(SEED);
  const [hydrated, setHydrated] = useState(false);

  useEffect(() => {
    setState(loadState());
    setHydrated(true);
  }, []);

  useEffect(() => {
    if (!hydrated) return;
    try {
      window.localStorage.setItem(BODYVERSE_STORAGE_KEY, JSON.stringify(state));
    } catch {
      /* ignore quota errors */
    }
  }, [state, hydrated]);

  const addOrUpdateLog = useCallback((log: DailyLog) => {
    setState((prev) => {
      const existing = prev.logs.findIndex((l) => l.date === log.date);
      const logs =
        existing >= 0
          ? prev.logs.map((l, i) => (i === existing ? log : l))
          : [...prev.logs, log];
      return { ...prev, logs: logs.sort((a, b) => a.date.localeCompare(b.date)) };
    });
  }, []);

  const deleteLog = useCallback((date: string) => {
    setState((prev) => ({
      ...prev,
      logs: prev.logs.filter((l) => l.date !== date),
    }));
  }, []);

  const setTargets = useCallback((targets: PersonalTargets) => {
    setState((prev) => ({ ...prev, targets }));
  }, []);

  const setSelectedSystem = useCallback((selectedSystem: BodySystemId) => {
    setState((prev) => ({ ...prev, selectedSystem }));
  }, []);

  const setBaseline = useCallback((profile: BaselineProfile) => {
    const snapshot: MeasurementEntry = {
      date: profile.createdAt.slice(0, 10),
      weightKg: profile.weightKg,
      waistCm: profile.waistCm,
      chestCm: profile.chestCm,
      hipsCm: profile.hipsCm,
      bodyFatPct: profile.bodyFatPct,
      restingHeartRate: profile.restingHeartRate,
    };
    setState((prev) => ({
      ...prev,
      baseline: profile,
      measurements: upsertMeasurement(prev.measurements, snapshot),
    }));
  }, []);

  const addMeasurement = useCallback((entry: MeasurementEntry) => {
    setState((prev) => ({
      ...prev,
      measurements: upsertMeasurement(prev.measurements, entry),
    }));
  }, []);

  const clearBaseline = useCallback(() => {
    setState((prev) => ({ ...prev, baseline: null, measurements: [] }));
  }, []);

  const resetDemo = useCallback(() => {
    setState(createSeedState());
  }, []);

  const value = useMemo<BodyverseContextValue>(
    () => ({
      ...state,
      addOrUpdateLog,
      deleteLog,
      setTargets,
      setSelectedSystem,
      setBaseline,
      addMeasurement,
      clearBaseline,
      resetDemo,
    }),
    [
      state,
      addOrUpdateLog,
      deleteLog,
      setTargets,
      setSelectedSystem,
      setBaseline,
      addMeasurement,
      clearBaseline,
      resetDemo,
    ],
  );

  // The demo state is derived from the current date and localStorage, neither of
  // which exists during SSR. Rendering only after mount keeps the server HTML and
  // the first client render identical, which prevents React hydration mismatches
  // (dates, `Intl` formatting, Recharts sizing, and the R3F canvas).
  if (!hydrated) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[oklch(0.12_0.02_260)] text-slate-100">
        <div className="flex flex-col items-center gap-4">
          <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-gradient-to-br from-cyan-400 to-blue-600 bv-glow-cyan">
            <span className="text-lg font-bold text-white">B</span>
          </div>
          <p className="text-sm tracking-wide text-slate-400">
            Initializing BODYVERSE…
          </p>
        </div>
      </div>
    );
  }

  return <BodyverseContext.Provider value={value}>{children}</BodyverseContext.Provider>;
}

export function useBodyverse() {
  const ctx = useContext(BodyverseContext);
  if (!ctx) throw new Error("useBodyverse must be used within BodyverseProvider");
  return ctx;
}

export { BODY_SYSTEMS };
