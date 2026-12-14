"use client";

import {
  Activity,
  ArrowDownToLine,
  ArrowUpRight,
  BarChart3,
  CalendarDays,
  Check,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  CircleHelp,
  Clock3,
  Database,
  FileSpreadsheet,
  Filter,
  LayoutDashboard,
  LogOut,
  Menu,
  Pencil,
  Plus,
  Search,
  Settings,
  ShieldCheck,
  Sparkles,
  Trash2,
  Upload,
  X,
} from "lucide-react";
import { getSupabase, fetchAllRounds } from "@/lib/supabase";
import {
  calculateStreaks,
  formatDateTime,
  formatNumber,
  getTimeZoneOptions,
  isoToWallTime,
  sameRoundKey,
  wallTimeToIso,
  type Candidate,
  type ImportBatch,
  type Round,
} from "@/lib/domain";
import { createWorkbookBlob } from "@/lib/workbook";
import type { Session } from "@supabase/supabase-js";
import { useCallback, useEffect, useMemo, useState, type FormEvent } from "react";
import readXlsxFile from "read-excel-file/browser";

type View =
  | "dashboard"
  | "add"
  | "import"
  | "history"
  | "analysis"
  | "simulator"
  | "settings";
type Notice = { kind: "success" | "error" | "info"; message: string };
type EditState = { round: Round; startTime: string; multiplier: string; notes: string };

const navigation: { id: View; label: string; icon: typeof LayoutDashboard }[] = [
  { id: "dashboard", label: "Dashboard", icon: LayoutDashboard },
  { id: "add", label: "Add round", icon: Plus },
  { id: "import", label: "Import Excel", icon: FileSpreadsheet },
  { id: "history", label: "Round history", icon: Clock3 },
  { id: "analysis", label: "Analysis", icon: BarChart3 },
  { id: "simulator", label: "Simulator", icon: Activity },
  { id: "settings", label: "Settings", icon: Settings },
];

const TIME_ZONES = getTimeZoneOptions();

function errorMessage(error: unknown): string {
  if (error instanceof Error) return error.message;
  if (typeof error === "object" && error !== null && "message" in error) {
    return String(error.message);
  }
  return "An unexpected error occurred.";
}

function downloadBlob(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = filename;
  anchor.click();
  URL.revokeObjectURL(url);
}

async function exportWorkbook(rounds: Round[], timezone: string) {
  const rows: (string | number)[][] = [
    ["start_time", "multiplier", "notes", "source", "round_id"],
    ...rounds.map((round) => [
      isoToWallTime(round.start_time_utc, timezone).replace("T", " "),
      Number(round.multiplier),
      round.notes,
      round.source,
      round.round_id,
    ]),
  ];
  downloadBlob(createWorkbookBlob(rows), "aviator-rounds.xlsx");
}

async function createTemplate() {
  const templateRows: (string | number)[][] = [
    ["start_time", "multiplier", "notes"],
    ["2026-12-14 01:20:00", 1.22, "Example only"],
    ["2026-12-14 01:22:00", 3.71, "Example only"],
    ["2026-12-14 01:24:00", 1.47, "Example only"],
  ];
  downloadBlob(createWorkbookBlob(templateRows), "aviator-rounds-template.xlsx");
}

function asWallTime(value: unknown): string | null {
  if (typeof value === "number") {
    if (!Number.isFinite(value) || value < 0 || value > 2958465) return null;
    const date = new Date(Date.UTC(1899, 11, 30) + Math.round(value * 86400000));
    return `${String(date.getUTCFullYear()).padStart(4, "0")}-${String(date.getUTCMonth() + 1).padStart(2, "0")}-${String(date.getUTCDate()).padStart(2, "0")} ${String(date.getUTCHours()).padStart(2, "0")}:${String(date.getUTCMinutes()).padStart(2, "0")}:${String(date.getUTCSeconds()).padStart(2, "0")}`;
  }
  if (value instanceof Date && !Number.isNaN(value.getTime())) {
    return `${value.getUTCFullYear()}-${String(value.getUTCMonth() + 1).padStart(2, "0")}-${String(value.getUTCDate()).padStart(2, "0")} ${String(value.getUTCHours()).padStart(2, "0")}:${String(value.getUTCMinutes()).padStart(2, "0")}:${String(value.getUTCSeconds()).padStart(2, "0")}`;
  }
  if (typeof value !== "string") return null;
  const normalized = value.trim().replace("T", " ");
  return /^\d{4}-\d{2}-\d{2} \d{2}:\d{2}(?::\d{2})?$/.test(normalized)
    ? normalized
    : null;
}

function LineChart({ rounds, timezone }: { rounds: Round[]; timezone: string }) {
  const plotted = rounds.slice(-120);
  if (plotted.length < 2) {
    return (
      <div className="chart-empty">
        <Activity size={21} />
        Add at least two rounds to see the historical trend.
      </div>
    );
  }
  const values = plotted.map((round) => Number(round.multiplier));
  const max = Math.max(2, ...values);
  const points = values
    .map((value, index) => {
      const x = 28 + (index / (values.length - 1)) * 684;
      const y = 172 - (value / max) * 145;
      return `${x},${y}`;
    })
    .join(" ");
  return (
    <div className="line-chart-wrap">
      <div className="chart-axis-labels">
        <span>{formatNumber(max)}x</span>
        <span>{formatNumber(max / 2)}x</span>
        <span>0x</span>
      </div>
      <svg viewBox="0 0 740 190" role="img" aria-label="Historical multiplier chart">
        <defs>
          <linearGradient id="chartFill" x1="0" x2="0" y1="0" y2="1">
            <stop offset="0%" stopColor="#52c8a4" stopOpacity=".22" />
            <stop offset="100%" stopColor="#52c8a4" stopOpacity="0" />
          </linearGradient>
        </defs>
        {[27, 99, 172].map((y) => (
          <line key={y} x1="28" x2="712" y1={y} y2={y} className="chart-grid" />
        ))}
        <polygon points={`28,172 ${points} 712,172`} fill="url(#chartFill)" />
        <polyline points={points} fill="none" className="chart-line" />
      </svg>
      <div className="chart-dates">
        <span>{formatDateTime(plotted[0].start_time_utc, timezone)}</span>
        <span>{formatDateTime(plotted[plotted.length - 1].start_time_utc, timezone)}</span>
      </div>
      <p className="chart-footnote">Last {plotted.length} recorded rounds · historical data only</p>
    </div>
  );
}

function BalanceChart({ values }: { values: number[] }) {
  if (values.length < 2) return null;
  const min = Math.min(...values);
  const max = Math.max(...values);
  const spread = Math.max(1, max - min);
  const points = values
    .map((value, index) => {
      const x = 25 + (index / (values.length - 1)) * 550;
      const y = 104 - ((value - min) / spread) * 82;
      return `${x},${y}`;
    })
    .join(" ");
  return (
    <div className="balance-chart">
      <div className="chart-caption"><span>Virtual balance over replay</span><span>{values.length - 1} rounds</span></div>
      <svg viewBox="0 0 600 122" role="img" aria-label="Virtual balance over the historical replay">
        <line x1="25" x2="575" y1="104" y2="104" className="chart-grid" />
        <polyline points={points} fill="none" className="chart-line" />
      </svg>
      <div className="chart-dates"><span>Start: {formatNumber(values[0], 2)}</span><span>End: {formatNumber(values[values.length - 1], 2)}</span></div>
    </div>
  );
}

function Distribution({ rounds }: { rounds: Round[] }) {
  const bands = [
    { label: "Below 1.20x", test: (value: number) => value < 1.2, color: "var(--coral)" },
    { label: "1.20–1.49x", test: (value: number) => value >= 1.2 && value < 1.5, color: "#e9ab6a" },
    { label: "1.50–1.99x", test: (value: number) => value >= 1.5 && value < 2, color: "#d8c57c" },
    { label: "2.00–4.99x", test: (value: number) => value >= 2 && value < 5, color: "var(--mint)" },
    { label: "5.00x or more", test: (value: number) => value >= 5, color: "#7fb4e8" },
  ];
  return (
    <div className="distribution">
      {bands.map((band) => {
        const count = rounds.filter((round) => band.test(Number(round.multiplier))).length;
        const percent = rounds.length ? (count / rounds.length) * 100 : 0;
        return (
          <div className="distribution-row" key={band.label}>
            <div className="distribution-label">
              <span>{band.label}</span>
              <span>{count} <small>({percent.toFixed(1)}%)</small></span>
            </div>
            <div className="progress-track">
              <span style={{ width: `${percent}%`, background: band.color }} />
            </div>
          </div>
        );
      })}
    </div>
  );
}

function MetricCard({
  label,
  value,
  detail,
  icon: Icon,
  tone = "mint",
}: {
  label: string;
  value: string;
  detail: string;
  icon: typeof Activity;
  tone?: "mint" | "coral" | "blue" | "gold";
}) {
  return (
    <article className="metric-card">
      <div className={`metric-icon ${tone}`}><Icon size={18} /></div>
      <span className="metric-label">{label}</span>
      <strong className="metric-value">{value}</strong>
      <span className="metric-detail">{detail}</span>
    </article>
  );
}

export default function Home() {
  const supabase = getSupabase();
  const [session, setSession] = useState<Session | null>(null);
  const [authLoading, setAuthLoading] = useState(true);
  const [rounds, setRounds] = useState<Round[]>([]);
  const [importBatches, setImportBatches] = useState<ImportBatch[]>([]);
  const [timezone, setTimezone] = useState("UTC");
  const [view, setView] = useState<View>("dashboard");
  const [notice, setNotice] = useState<Notice | null>(null);
  const [busy, setBusy] = useState(false);
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [mobileNavOpen, setMobileNavOpen] = useState(false);
  const [rangeStart, setRangeStart] = useState("");
  const [rangeEnd, setRangeEnd] = useState("");
  const [threshold, setThreshold] = useState("2");
  const [startTime, setStartTime] = useState("");
  const [multiplier, setMultiplier] = useState("");
  const [notes, setNotes] = useState("");
  const [search, setSearch] = useState("");
  const [historyPage, setHistoryPage] = useState(0);
  const [edit, setEdit] = useState<EditState | null>(null);
  const [fileName, setFileName] = useState("");
  const [candidates, setCandidates] = useState<Candidate[]>([]);
  const [allowDuplicates, setAllowDuplicates] = useState(false);
  const [simulationBalance, setSimulationBalance] = useState("100000");
  const [simulationStake, setSimulationStake] = useState("1000");
  const [simulationTarget, setSimulationTarget] = useState("1.5");
  const [simulationCount, setSimulationCount] = useState("100");

  const notify = useCallback((kind: Notice["kind"], message: string) => {
    setNotice({ kind, message });
    if (kind !== "error") window.setTimeout(() => setNotice(null), 5500);
  }, []);

  const refreshData = useCallback(async () => {
    if (!supabase) return;
    try {
      const [roundData, settingsResult, batchResult] = await Promise.all([
        fetchAllRounds(supabase),
        supabase.from("app_settings").select("selected_timezone").eq("setting_key", "default").maybeSingle(),
        supabase.from("import_batches").select("*").order("imported_at", { ascending: false }).limit(10),
      ]);
      if (settingsResult.error) throw settingsResult.error;
      if (batchResult.error) throw batchResult.error;
      setRounds(roundData as Round[]);
      setImportBatches(batchResult.data as ImportBatch[]);
      if (settingsResult.data?.selected_timezone) setTimezone(settingsResult.data.selected_timezone);
    } catch (error) {
      notify("error", `Could not load saved data: ${errorMessage(error)}`);
    }
  }, [notify, supabase]);

  useEffect(() => {
    if (!supabase) return;
    let active = true;
    supabase.auth.getSession().then(({ data, error }) => {
      if (!active) return;
      if (error) notify("error", `Could not restore sign-in: ${error.message}`);
      setSession(data.session);
      setAuthLoading(false);
      if (data.session) void refreshData();
    });
    const { data: { subscription } } = supabase.auth.onAuthStateChange((event, nextSession) => {
      setSession(nextSession);
      setAuthLoading(false);
      if (event === "SIGNED_IN") void refreshData();
    });
    return () => {
      active = false;
      subscription.unsubscribe();
    };
  }, [notify, refreshData, supabase]);

  const filteredRounds = useMemo(() => {
    let from: number | null = null;
    let to: number | null = null;
    try {
      if (rangeStart) from = new Date(wallTimeToIso(`${rangeStart} 00:00:00`, timezone)).getTime();
      if (rangeEnd) to = new Date(wallTimeToIso(`${rangeEnd} 23:59:59`, timezone)).getTime();
    } catch {
      from = null;
      to = null;
    }
    return rounds.filter((round) => {
      const timestamp = new Date(round.start_time_utc).getTime();
      return (from === null || timestamp >= from) && (to === null || timestamp <= to);
    });
  }, [rangeEnd, rangeStart, rounds, timezone]);

  const sortedFiltered = useMemo(
    () => [...filteredRounds].sort((a, b) => new Date(b.start_time_utc).getTime() - new Date(a.start_time_utc).getTime()),
    [filteredRounds],
  );
  const values = filteredRounds.map((round) => Number(round.multiplier));
  const average = values.length ? values.reduce((sum, value) => sum + value, 0) / values.length : 0;
  const sortedValues = [...values].sort((a, b) => a - b);
  const median = sortedValues.length
    ? sortedValues.length % 2
      ? sortedValues[Math.floor(sortedValues.length / 2)]
      : (sortedValues[sortedValues.length / 2 - 1] + sortedValues[sortedValues.length / 2]) / 2
    : 0;
  const parsedThreshold = Number(threshold);
  const streaks = calculateStreaks(filteredRounds, Number.isFinite(parsedThreshold) && parsedThreshold > 0 ? parsedThreshold : 2);

  const displayedHistory = sortedFiltered.filter((round) => {
    const query = search.trim().toLowerCase();
    if (!query) return true;
    return (
      round.round_id.toLowerCase().includes(query) ||
      round.source.toLowerCase().includes(query) ||
      round.notes.toLowerCase().includes(query) ||
      String(round.multiplier).includes(query) ||
      formatDateTime(round.start_time_utc, timezone).toLowerCase().includes(query)
    );
  });
  const pageSize = 20;
  const pageCount = Math.max(1, Math.ceil(displayedHistory.length / pageSize));
  const activeHistoryPage = Math.min(historyPage, pageCount - 1);
  const visibleHistory = displayedHistory.slice(activeHistoryPage * pageSize, (activeHistoryPage + 1) * pageSize);

  async function handleSignIn(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!supabase) return;
    setBusy(true);
    const { error } = await supabase.auth.signInWithPassword({ email, password });
    setBusy(false);
    if (error) notify("error", `Sign in failed: ${error.message}`);
  }

  async function handleSignOut() {
    if (!supabase) return;
    const { error } = await supabase.auth.signOut();
    if (error) notify("error", `Sign out failed: ${error.message}`);
    else {
      setRounds([]);
      setView("dashboard");
    }
  }

  async function addRound(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!supabase) return;
    const numericMultiplier = Number(multiplier);
    if (!Number.isFinite(numericMultiplier) || numericMultiplier <= 0) {
      notify("error", "Multiplier must be a positive number.");
      return;
    }
    if (notes.length > 500) {
      notify("error", "Notes must be 500 characters or fewer.");
      return;
    }
    let timestamp: string;
    try {
      timestamp = wallTimeToIso(startTime, timezone);
    } catch (error) {
      notify("error", errorMessage(error));
      return;
    }
    const key = sameRoundKey(timestamp, numericMultiplier);
    const duplicate = rounds.some((round) => sameRoundKey(round.start_time_utc, Number(round.multiplier)) === key);
    if (duplicate && !window.confirm("A round with this start time and multiplier already exists. Save another copy?")) return;
    setBusy(true);
    const { error } = await supabase.from("rounds").insert({
      start_time_utc: timestamp,
      multiplier: numericMultiplier,
      source: "Manual",
      notes: notes.trim(),
    });
    setBusy(false);
    if (error) {
      notify("error", `Could not save this round: ${error.message}`);
      return;
    }
    setStartTime("");
    setMultiplier("");
    setNotes("");
    notify("success", "Round saved.");
    setView("history");
    await refreshData();
  }

  async function previewWorkbook(file: File | undefined) {
    if (!file) return;
    setCandidates([]);
    setFileName("");
    setAllowDuplicates(false);
    if (!file.name.toLowerCase().endsWith(".xlsx")) {
      notify("error", "Choose an .xlsx workbook.");
      return;
    }
    if (file.size > 5 * 1024 * 1024) {
      notify("error", "Workbook is larger than the 5 MB upload limit.");
      return;
    }
    try {
      const workbook = await readXlsxFile(file);
      const worksheet = workbook.find((sheet) => sheet.sheet === "Rounds")?.data;
      if (!worksheet) throw new Error("The workbook must contain a worksheet named “Rounds”.");
      const headers = (worksheet[0] ?? []).map((cell) => String(cell ?? "").trim().toLowerCase());
      const timeColumn = headers.indexOf("start_time");
      const multiplierColumn = headers.indexOf("multiplier");
      const notesColumn = headers.indexOf("notes");
      if (timeColumn < 0 || multiplierColumn < 0) {
        throw new Error("Required headings are start_time and multiplier; notes is optional.");
      }

      const existing = new Set(
        rounds.map((round) => sameRoundKey(round.start_time_utc, Number(round.multiplier))),
      );
      const seen = new Set<string>();
      const preview: Candidate[] = [];
      for (let rowIndex = 1; rowIndex < worksheet.length; rowIndex += 1) {
        const row = worksheet[rowIndex];
        const rowNumber = rowIndex + 1;
        const rawTime = row[timeColumn];
        const rawMultiplier = row[multiplierColumn];
        const rawNotes = notesColumn < 0 ? "" : row[notesColumn];
        if ([rawTime, rawMultiplier, rawNotes].every((value) => value === "" || value == null)) continue;
        const errors: string[] = [];
        const wallTime = asWallTime(rawTime);
        let timestamp: string | null = null;
        if (!wallTime) {
          errors.push("Invalid or missing start_time.");
        } else {
          try {
            timestamp = wallTimeToIso(wallTime, timezone);
          } catch (error) {
            errors.push(errorMessage(error));
          }
        }
        const multiplierText = typeof rawMultiplier === "number" ? String(rawMultiplier) : String(rawMultiplier).trim();
        const numeric = /^\d+(?:\.\d+)?$/.test(multiplierText) ? Number(multiplierText) : Number.NaN;
        const validMultiplier = Number.isFinite(numeric) && numeric > 0;
        if (!validMultiplier) errors.push("Multiplier must be a positive numeric value.");
        const noteText = rawNotes == null ? "" : String(rawNotes).trim();
        if (noteText.length > 500) errors.push("Notes exceed 500 characters.");
        const duplicate =
          timestamp !== null &&
          validMultiplier &&
          (existing.has(sameRoundKey(timestamp, numeric)) || seen.has(sameRoundKey(timestamp, numeric)));
        if (timestamp && validMultiplier) seen.add(sameRoundKey(timestamp, numeric));
        preview.push({
          rowNumber,
          startTime: timestamp,
          multiplier: validMultiplier ? numeric : null,
          notes: noteText,
          errors,
          duplicate,
        });
      }
      if (!preview.length) throw new Error("No non-empty data rows were found below the column headings.");
      setCandidates(preview);
      setFileName(file.name);
      notify("info", `Preview ready: ${preview.length} non-empty rows checked.`);
    } catch (error) {
      notify("error", `Could not preview workbook: ${errorMessage(error)}`);
    }
  }

  const acceptedCandidates = candidates.filter(
    (candidate) => candidate.errors.length === 0 && (allowDuplicates || !candidate.duplicate),
  );
  const rejectedCount = candidates.length - acceptedCandidates.length;

  async function importWorkbook() {
    if (!supabase || acceptedCandidates.length === 0) return;
    setBusy(true);
    let batchId: string | null = null;
    try {
      const { data: batch, error: batchError } = await supabase
        .from("import_batches")
        .insert({
          filename: fileName,
          timezone,
          rows_seen: candidates.length,
          rows_accepted: acceptedCandidates.length,
          rows_rejected: rejectedCount,
        })
        .select("batch_id")
        .single();
      if (batchError) throw batchError;
      batchId = batch.batch_id;
      const { error: roundsError } = await supabase.from("rounds").insert(
        acceptedCandidates.map((candidate) => ({
          start_time_utc: candidate.startTime,
          multiplier: candidate.multiplier,
          notes: candidate.notes,
          source: "Excel import",
          import_batch_id: batchId,
        })),
      );
      if (roundsError) throw roundsError;
      setCandidates([]);
      setFileName("");
      notify("success", `${acceptedCandidates.length} rounds imported. ${rejectedCount} row(s) were skipped.`);
      await refreshData();
    } catch (error) {
      let message = errorMessage(error);
      if (batchId) {
        const { error: cleanupError } = await supabase.from("import_batches").delete().eq("batch_id", batchId);
        if (cleanupError) message += ` The empty import batch could not be removed: ${cleanupError.message}`;
      }
      notify("error", `Import failed: ${message}`);
    } finally {
      setBusy(false);
    }
  }

  function downloadImportErrors() {
    const rows = candidates
      .filter((candidate) => candidate.errors.length > 0 || (candidate.duplicate && !allowDuplicates))
      .map((candidate) => ({
        row_number: candidate.rowNumber,
        start_time: candidate.startTime ?? "",
        multiplier: candidate.multiplier ?? "",
        reason: [...candidate.errors, ...(candidate.duplicate ? ["Possible duplicate"] : [])].join("; "),
      }));
    if (!rows.length) return;
    const csvValue = (value: string | number) => `"${String(value).replaceAll('"', '""')}"`;
    const csv = [
      ["row_number", "start_time", "multiplier", "reason"].map(csvValue).join(","),
      ...rows.map((row) => [row.row_number, row.start_time, row.multiplier, row.reason].map(csvValue).join(",")),
    ].join("\r\n");
    downloadBlob(new Blob([csv], { type: "text/csv;charset=utf-8" }), "aviator-import-errors.csv");
  }

  function beginEdit(round: Round) {
    setEdit({
      round,
      startTime: isoToWallTime(round.start_time_utc, timezone),
      multiplier: String(round.multiplier),
      notes: round.notes,
    });
  }

  async function saveEdit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!supabase || !edit) return;
    const numericMultiplier = Number(edit.multiplier);
    if (!Number.isFinite(numericMultiplier) || numericMultiplier <= 0 || edit.notes.length > 500) {
      notify("error", "Enter a positive multiplier and notes up to 500 characters.");
      return;
    }
    let timestamp: string;
    try {
      timestamp = wallTimeToIso(edit.startTime, timezone);
    } catch (error) {
      notify("error", errorMessage(error));
      return;
    }
    setBusy(true);
    const { data, error } = await supabase
      .from("rounds")
      .update({ start_time_utc: timestamp, multiplier: numericMultiplier, notes: edit.notes.trim() })
      .eq("round_id", edit.round.round_id)
      .select("round_id");
    setBusy(false);
    if (error) {
      notify("error", `Could not update round: ${error.message}`);
      return;
    }
    if (!data?.length) {
      notify("error", "This round was not updated; it may have already been removed.");
      return;
    }
    setEdit(null);
    notify("success", "Round updated.");
    await refreshData();
  }

  async function deleteRound(round: Round) {
    if (!supabase || !window.confirm(`Permanently delete the ${round.multiplier}x round?`)) return;
    const { data, error } = await supabase
      .from("rounds")
      .delete()
      .eq("round_id", round.round_id)
      .select("round_id");
    if (error) {
      notify("error", `Could not delete round: ${error.message}`);
      return;
    }
    if (!data?.length) {
      notify("error", "This round was not deleted; it may have already been removed.");
      return;
    }
    notify("success", "Round deleted.");
    await refreshData();
  }

  async function saveSettings(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!supabase) return;
    setBusy(true);
    const { error } = await supabase.from("app_settings").upsert({
      setting_key: "default",
      selected_timezone: timezone,
      updated_at: new Date().toISOString(),
    });
    setBusy(false);
    if (error) {
      notify("error", `Could not save settings: ${error.message}`);
      return;
    }
    notify("success", "Timezone preference saved.");
    await refreshData();
  }

  const simulation = useMemo(() => {
    const initial = Number(simulationBalance);
    const stake = Number(simulationStake);
    const target = Number(simulationTarget);
    const count = Math.floor(Number(simulationCount));
    if (
      !Number.isFinite(initial) || initial <= 0 ||
      !Number.isFinite(stake) || stake <= 0 ||
      !Number.isFinite(target) || target <= 1 ||
      !Number.isFinite(count) || count <= 0
    ) return null;
    const sample = rounds.slice(-Math.min(count, 10000));
    let balance = initial;
    let peak = initial;
    let maxDrawdown = 0;
    let wins = 0;
    let losses = 0;
    let played = 0;
    let grossReturns = 0;
    const balanceSeries = [initial];
    for (const round of sample) {
      if (balance < stake) break;
      played += 1;
      if (Number(round.multiplier) >= target) {
        balance += stake * (target - 1);
        grossReturns += stake * target;
        wins += 1;
      } else {
        balance -= stake;
        losses += 1;
      }
      balanceSeries.push(balance);
      peak = Math.max(peak, balance);
      maxDrawdown = Math.max(maxDrawdown, peak - balance);
    }
    return {
      initial,
      balance,
      wins,
      losses,
      played,
      skipped: sample.length - played,
      maxDrawdown,
      net: balance - initial,
      grossReturns,
      balanceSeries,
      rounds: sample.length,
    };
  }, [rounds, simulationBalance, simulationCount, simulationStake, simulationTarget]);

  if (authLoading && supabase) {
    return <main className="center-screen"><div className="loading-pulse" /><span>Loading your workspace…</span></main>;
  }

  if (!supabase) {
    return (
      <main className="setup-screen">
        <div className="setup-card">
          <div className="brand-mark"><Activity size={22} /></div>
          <p className="eyebrow">FIRST-TIME SETUP</p>
          <h1>Connect your Supabase project</h1>
          <p className="muted">Add your project URL and publishable anon key to <code>.env.local</code>, then run the SQL in <code>supabase/schema.sql</code> in the Supabase SQL Editor.</p>
          <div className="setup-command">NEXT_PUBLIC_SUPABASE_URL=…<br />NEXT_PUBLIC_SUPABASE_ANON_KEY=…</div>
          <p className="tiny-note">Use the anon/publishable key only. Never put a Supabase service-role key in browser-exposed environment variables.</p>
        </div>
      </main>
    );
  }

  if (!session) {
    return (
      <main className="login-screen">
        <div className="login-decoration decoration-one" />
        <div className="login-decoration decoration-two" />
        <section className="login-card">
          <div className="brand-mark"><Activity size={22} /></div>
          <p className="eyebrow">PRIVATE WORKSPACE</p>
          <h1>Welcome back</h1>
          <p className="muted">Sign in to your Aviator Analyzer workspace.</p>
          <form onSubmit={handleSignIn} className="form-stack">
            <label>Email address<input type="email" autoComplete="email" required value={email} onChange={(event) => setEmail(event.target.value)} placeholder="you@example.com" /></label>
            <label>Password<input type="password" autoComplete="current-password" required value={password} onChange={(event) => setPassword(event.target.value)} placeholder="Your password" /></label>
            <button className="button primary full-width" type="submit" disabled={busy}>{busy ? "Signing in…" : "Sign in"} <ArrowUpRight size={16} /></button>
          </form>
          <div className="security-note"><ShieldCheck size={16} /><span>Private access · accounts are managed in Supabase</span></div>
        </section>
        {notice && <Toast notice={notice} dismiss={() => setNotice(null)} />}
      </main>
    );
  }

  return (
    <div className="app-shell">
      <aside className={`sidebar ${mobileNavOpen ? "sidebar-open" : ""}`}>
        <a className="brand" href="#" onClick={(event) => { event.preventDefault(); setView("dashboard"); }}>
          <span className="brand-mark"><Activity size={20} /></span>
          <span><strong>aviator</strong><small>ANALYZER</small></span>
        </a>
        <div className="sidebar-caption">WORKSPACE</div>
        <nav className="side-nav" aria-label="Main navigation">
          {navigation.map((item) => (
            <button
              key={item.id}
              className={`nav-item ${view === item.id ? "active" : ""}`}
              onClick={() => { setView(item.id); setMobileNavOpen(false); }}
            >
              <item.icon size={18} strokeWidth={1.8} /><span>{item.label}</span>
              {item.id === "add" && <span className="nav-shortcut"><Plus size={13} /></span>}
            </button>
          ))}
        </nav>
        <div className="sidebar-bottom">
          <div className="privacy-card">
            <ShieldCheck size={17} />
            <div><strong>Private by design</strong><span>Your records are protected by Supabase login.</span></div>
          </div>
          <div className="user-row">
            <div className="avatar">{(session.user.email ?? "U").slice(0, 1).toUpperCase()}</div>
            <div className="user-copy"><strong>{session.user.email}</strong><span>Administrator</span></div>
            <button className="icon-button signout-button" onClick={handleSignOut} title="Sign out" aria-label="Sign out"><LogOut size={17} /></button>
          </div>
        </div>
      </aside>

      <main className="main-area">
        <header className="topbar">
          <div className="topbar-left">
            <button className="icon-button mobile-menu" onClick={() => setMobileNavOpen(!mobileNavOpen)} aria-label="Toggle navigation"><Menu size={20} /></button>
            <div className="breadcrumb"><span>Workspace</span><ChevronRight size={14} /><strong>{navigation.find((item) => item.id === view)?.label}</strong></div>
          </div>
          <div className="topbar-right">
            <span className="timezone-pill"><span className="status-dot" />{timezone}</span>
            <button className="button primary compact" onClick={() => setView("add")}><Plus size={16} /> Add round</button>
          </div>
        </header>

        <div className="content-area">
          {view === "dashboard" && (
            <>
              <PageHeading eyebrow="YOUR DATA, AT A GLANCE" title="Dashboard" description={`A clear view of ${filteredRounds.length.toLocaleString()} recorded rounds. Historical summaries only — not a prediction.`} />
              <DateFilter start={rangeStart} end={rangeEnd} setStart={setRangeStart} setEnd={setRangeEnd} timezone={timezone} />
              <div className="metric-grid">
                <MetricCard label="Total rounds" value={filteredRounds.length.toLocaleString()} detail="in selected date range" icon={Activity} />
                <MetricCard label="Average multiplier" value={`${formatNumber(average)}x`} detail="arithmetic mean" icon={BarChart3} tone="blue" />
                <MetricCard label="Median multiplier" value={`${formatNumber(median)}x`} detail="middle recorded value" icon={Sparkles} tone="gold" />
                <MetricCard label="Observed range" value={`${values.length ? formatNumber(Math.min(...values)) : "—"}x – ${values.length ? formatNumber(Math.max(...values)) : "—"}x`} detail="lowest to highest" icon={ArrowUpRight} tone="coral" />
              </div>
              <div className="dashboard-grid">
                <section className="panel trend-panel">
                  <PanelHeading title="Multiplier history" subtitle="Recorded results in start-time order" action={<span className="panel-tag"><span className="status-dot" /> Historical</span>} />
                  <LineChart rounds={filteredRounds} timezone={timezone} />
                </section>
                <section className="panel distribution-panel">
                  <PanelHeading title="Distribution" subtitle="Share of rounds in each multiplier band" />
                  <Distribution rounds={filteredRounds} />
                  <div className="sample-note">{filteredRounds.length.toLocaleString()} rounds in this view</div>
                </section>
              </div>
              <div className="dashboard-grid lower-grid">
                <section className="panel threshold-panel">
                  <PanelHeading title="Threshold frequency" subtitle="Descriptive counts in the selected range" />
                  <div className="threshold-grid">
                    {[
                      { key: "below-1.2", label: "Below 1.20x", test: (value: number) => value < 1.2 },
                      { key: "below-1.5", label: "Below 1.50x", test: (value: number) => value < 1.5 },
                      { key: "below-2", label: "Below 2.00x", test: (value: number) => value < 2 },
                      { key: "at-least-2", label: "At/above 2.00x", test: (value: number) => value >= 2 },
                      { key: "at-least-5", label: "At/above 5.00x", test: (value: number) => value >= 5 },
                    ].map((item) => {
                      const count = values.filter(item.test).length;
                      return <div className="threshold-stat" key={item.key}><span>{item.label}</span><strong>{count}</strong><small>{values.length ? `${((count / values.length) * 100).toFixed(1)}% of sample` : "No data"}</small></div>;
                    })}
                  </div>
                </section>
                <section className="panel recent-panel">
                  <PanelHeading title="Latest rounds" subtitle="Most recently started rounds" action={<button className="text-button" onClick={() => setView("history")}>View all <ChevronRight size={14} /></button>} />
                  {sortedFiltered.length === 0 ? <EmptyState text="No rounds recorded in this date range." /> : (
                    <div className="recent-list">
                      {sortedFiltered.slice(0, 4).map((round) => <div className="recent-row" key={round.round_id}><span className="recent-dot" /><span className="recent-time">{formatDateTime(round.start_time_utc, timezone)}</span><strong className={Number(round.multiplier) < 1.5 ? "value-low" : ""}>{formatNumber(Number(round.multiplier))}x</strong></div>)}
                    </div>
                  )}
                </section>
              </div>
            </>
          )}

          {view === "add" && (
            <>
              <PageHeading eyebrow="MANUAL DATA ENTRY" title="Add a round" description="Record one completed historical round. A timestamp and positive multiplier are required." />
              <div className="form-layout">
                <section className="panel form-panel">
                  <PanelHeading title="Round details" subtitle={`Times are entered in ${timezone} and stored in UTC.`} />
                  <form className="form-stack" onSubmit={addRound}>
                    <label>Round start time <span className="field-note">({timezone})</span><input type="datetime-local" step="1" required value={startTime} onChange={(event) => setStartTime(event.target.value)} /></label>
                    <label>Final multiplier<input type="number" min="0.0001" step="any" required value={multiplier} onChange={(event) => setMultiplier(event.target.value)} placeholder="e.g. 1.22" /><small>Enter a positive number only — do not include the “x”.</small></label>
                    <label>Notes <span className="field-note">Optional</span><textarea rows={3} maxLength={500} value={notes} onChange={(event) => setNotes(event.target.value)} placeholder="Optional context about this entry" /></label>
                    <div className="form-actions"><span className="field-note">{notes.length}/500 characters</span><button className="button primary" disabled={busy} type="submit"><Check size={16} />{busy ? "Saving…" : "Save round"}</button></div>
                  </form>
                </section>
                <aside className="panel info-panel">
                  <div className="info-icon"><CircleHelp size={20} /></div>
                  <h3>Keep your data consistent</h3>
                  <p>Enter the time the round started, not when you recorded it. The selected timezone is shown above and saved in UTC behind the scenes.</p>
                  <div className="info-divider" />
                  <p>Existing rounds with the same timestamp and multiplier will trigger a duplicate review before saving.</p>
                  <div className="safety-callout"><ShieldCheck size={17} /><span>Historical records do not predict the next game outcome.</span></div>
                </aside>
              </div>
            </>
          )}

          {view === "import" && (
            <>
              <PageHeading eyebrow="BULK DATA ENTRY" title="Import Excel" description="Preview and validate every row before it is added to your historical dataset." />
              <section className="panel import-panel">
                <div className="import-topline">
                  <div><h2>Upload a workbook</h2><p>Choose an .xlsx file with a <strong>Rounds</strong> worksheet.</p></div>
                  <button className="button secondary" onClick={() => { void createTemplate().catch((error) => notify("error", `Could not create template: ${errorMessage(error)}`)); }}><ArrowDownToLine size={16} /> Download template</button>
                </div>
                <label className="drop-zone">
                  <input type="file" accept=".xlsx,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" onChange={(event) => void previewWorkbook(event.target.files?.[0])} />
                  <span className="upload-icon"><Upload size={20} /></span>
                  <strong>Choose an Excel workbook</strong>
                  <span>Maximum file size: 5 MB · .xlsx format only</span>
                </label>
                <div className="import-guidance"><span><Check size={14} /> Worksheet named <code>Rounds</code></span><span><Check size={14} /> Required columns: <code>start_time</code>, <code>multiplier</code></span><span><Clock3 size={14} /> Timezone applied: <strong>{timezone}</strong></span></div>
              </section>
              {candidates.length > 0 && (
                <section className="panel preview-panel">
                  <div className="preview-heading">
                    <div><span className="eyebrow">IMPORT PREVIEW</span><h2>{fileName}</h2><p>{candidates.length} non-empty rows found · {timezone} timestamps</p></div>
                    <div className="preview-counts"><span className="accepted-count"><Check size={14} />{acceptedCandidates.length} accepted</span><span className="rejected-count"><X size={14} />{rejectedCount} skipped</span></div>
                  </div>
                  {candidates.some((candidate) => candidate.duplicate) && <label className="duplicate-option"><input type="checkbox" checked={allowDuplicates} onChange={(event) => setAllowDuplicates(event.target.checked)} />Allow rows marked as possible duplicates <small>Duplicates are skipped by default; enabling this imports a separate copy.</small></label>}
                  <div className="table-wrap">
                    <table><thead><tr><th>Excel row</th><th>Start time ({timezone})</th><th>Multiplier</th><th>Validation</th></tr></thead><tbody>
                      {candidates.slice(0, 100).map((candidate) => {
                        const accepted = candidate.errors.length === 0 && (allowDuplicates || !candidate.duplicate);
                        return <tr key={candidate.rowNumber}><td>{candidate.rowNumber}</td><td>{candidate.startTime ? formatDateTime(candidate.startTime, timezone) : "—"}</td><td>{candidate.multiplier === null ? "—" : `${formatNumber(candidate.multiplier)}x`}</td><td>{accepted ? <span className="status-label good"><Check size={13} />Ready</span> : <span className="status-label bad"><X size={13} />{[...candidate.errors, ...(candidate.duplicate && !allowDuplicates ? ["Possible duplicate"] : [])].join(" · ")}</span>}</td></tr>;
                      })}
                    </tbody></table>
                  </div>
                  {candidates.length > 100 && <p className="tiny-note">Showing the first 100 rows; all {candidates.length} rows are included in validation and import.</p>}
                  <div className="form-actions import-actions">
                    <button className="text-button" onClick={downloadImportErrors} disabled={rejectedCount === 0}><ArrowDownToLine size={15} /> Download skipped-row report</button>
                    <button className="button primary" onClick={() => void importWorkbook()} disabled={busy || acceptedCandidates.length === 0}><Check size={16} />{busy ? "Importing…" : `Confirm import (${acceptedCandidates.length})`}</button>
                  </div>
                </section>
              )}
              <section className="panel import-log-panel">
                <PanelHeading title="Recent import batches" subtitle="Import activity recorded for traceability." />
                {importBatches.length === 0 ? <EmptyState text="No Excel import batches yet." /> : (
                  <div className="import-log-list">
                    {importBatches.map((batch) => (
                      <div className="import-log-row" key={batch.batch_id}>
                        <div className="import-log-file"><FileSpreadsheet size={16} /><div><strong>{batch.filename}</strong><span>{formatDateTime(batch.imported_at, timezone)} · {batch.timezone}</span></div></div>
                        <div className="import-log-counts"><span className="accepted-count"><Check size={13} />{batch.rows_accepted} accepted</span><span className="rejected-count"><X size={13} />{batch.rows_rejected} skipped</span></div>
                      </div>
                    ))}
                  </div>
                )}
              </section>
              <p className="disclaimer"><ShieldCheck size={16} /> Possible duplicates are skipped by default. Import batches are recorded for traceability.</p>
            </>
          )}

          {view === "history" && (
            <>
              <PageHeading eyebrow="YOUR RECORDS" title="Round history" description={`${filteredRounds.length.toLocaleString()} rounds in the selected date range. Review, edit, delete, or export your records.`} />
              <DateFilter start={rangeStart} end={rangeEnd} setStart={setRangeStart} setEnd={setRangeEnd} timezone={timezone} />
              <section className="panel history-panel">
                <div className="history-toolbar">
                  <label className="search-field"><Search size={16} /><input value={search} onChange={(event) => { setSearch(event.target.value); setHistoryPage(0); }} placeholder="Search date, multiplier, notes…" /></label>
                  <button className="button secondary" onClick={() => { void exportWorkbook(displayedHistory, timezone).catch((error) => notify("error", `Could not export rounds: ${errorMessage(error)}`)); }} disabled={!displayedHistory.length}><ArrowDownToLine size={16} /> Export Excel</button>
                </div>
                <div className="table-wrap">
                  <table><thead><tr><th>Round start time</th><th>Multiplier</th><th>Source</th><th>Notes</th><th>Record ID</th><th><span className="sr-only">Actions</span></th></tr></thead><tbody>
                    {visibleHistory.map((round) => <tr key={round.round_id}><td><span className="table-date">{formatDateTime(round.start_time_utc, timezone)}</span></td><td><strong className={Number(round.multiplier) < 1.5 ? "value-low" : "value-high"}>{formatNumber(Number(round.multiplier))}x</strong></td><td><span className={`source-pill ${round.source === "Excel import" ? "source-import" : ""}`}>{round.source}</span></td><td className="notes-cell">{round.notes || <span className="field-note">—</span>}</td><td><code>{round.round_id.slice(0, 8)}</code></td><td><div className="row-actions"><button className="icon-button" aria-label="Edit round" title="Edit" onClick={() => beginEdit(round)}><Pencil size={15} /></button><button className="icon-button danger-hover" aria-label="Delete round" title="Delete" onClick={() => void deleteRound(round)}><Trash2 size={15} /></button></div></td></tr>)}
                  </tbody></table>
                  {visibleHistory.length === 0 && <EmptyState text={search ? "No rounds match your search." : "No rounds recorded in this date range."} />}
                </div>
                <div className="table-footer"><span>Showing {displayedHistory.length ? activeHistoryPage * pageSize + 1 : 0}–{Math.min((activeHistoryPage + 1) * pageSize, displayedHistory.length)} of {displayedHistory.length}</span><div className="pagination"><button className="icon-button" disabled={activeHistoryPage === 0} onClick={() => setHistoryPage(Math.max(0, activeHistoryPage - 1))} aria-label="Previous page"><ChevronLeft size={16} /></button><span>{activeHistoryPage + 1} / {pageCount}</span><button className="icon-button" disabled={activeHistoryPage + 1 >= pageCount} onClick={() => setHistoryPage(Math.min(pageCount - 1, activeHistoryPage + 1))} aria-label="Next page"><ChevronRight size={16} /></button></div></div>
              </section>
            </>
          )}

          {view === "analysis" && (
            <>
              <PageHeading eyebrow="DESCRIPTIVE STATISTICS" title="Analysis" description="Explore historical frequencies, streaks, and time-of-day summaries. Sample sizes are shown for context." />
              <DateFilter start={rangeStart} end={rangeEnd} setStart={setRangeStart} setEnd={setRangeEnd} timezone={timezone} />
              <section className="panel analysis-controls"><label>Streak threshold<input type="number" min="0.01" step="0.01" value={threshold} onChange={(event) => setThreshold(event.target.value)} /> <span className="field-note">x · current date range: {filteredRounds.length} rounds</span></label></section>
              <div className="analysis-grid">
                <section className="panel analysis-card"><PanelHeading title="Threshold frequencies" subtitle="Observed count and share of the selected sample" /><div className="frequency-table">{[
                  { key: "below-1.2", label: "Below 1.20x", test: (value: number) => value < 1.2 },
                  { key: "below-1.5", label: "Below 1.50x", test: (value: number) => value < 1.5 },
                  { key: "below-2", label: "Below 2.00x", test: (value: number) => value < 2 },
                  { key: "at-least-2", label: "At or above 2.00x", test: (value: number) => value >= 2 },
                  { key: "at-least-5", label: "At or above 5.00x", test: (value: number) => value >= 5 },
                ].map((item) => { const count = values.filter(item.test).length; const percent = values.length ? (count / values.length) * 100 : 0; return <div className="frequency-row" key={item.key}><div><strong>{item.label}</strong><span>{count} of {values.length} rounds</span></div><strong>{percent.toFixed(1)}%</strong></div>; })}</div></section>
                <section className="panel analysis-card"><PanelHeading title={`Streaks below ${formatNumber(Number(threshold) || 2)}x`} subtitle="Consecutive rounds in chronological order" /><div className="streak-summary"><div><strong>{streaks.longest}</strong><span>Longest observed streak</span></div><div><strong>{streaks.latest}</strong><span>Current streak at end of sample</span></div></div><p className="tiny-note">A streak describes only the recorded sample. It does not imply what will happen in a future round.</p></section>
                <section className="panel analysis-card distribution-analysis"><PanelHeading title="Multiplier bands" subtitle={`Distribution of ${filteredRounds.length} recorded rounds`} /><Distribution rounds={filteredRounds} /></section>
                <section className="panel analysis-card hourly-analysis"><PanelHeading title="By hour of day" subtitle={`Start time shown in ${timezone}`} />{filteredRounds.length < 20 ? <div className="chart-empty compact-empty">At least 20 rounds are needed to display time-of-day summaries. Current sample: {filteredRounds.length}.</div> : <HourlySummary rounds={filteredRounds} timezone={timezone} />}</section>
                <section className="panel analysis-card quality-analysis"><PanelHeading title="Data quality" subtitle={`Coverage and duplicate review · ${filteredRounds.length} rounds in sample`} /><DataQuality rounds={filteredRounds} timezone={timezone} /></section>
              </div>
              <p className="disclaimer"><CircleHelp size={16} /> Historical frequency is not the probability of the next round. No prediction or guaranteed outcome is provided.</p>
            </>
          )}

          {view === "simulator" && (
            <>
              <PageHeading eyebrow="HYPOTHETICAL REPLAY" title="Strategy simulator" description="Replay a slice of recorded rounds against virtual assumptions. No bets are placed and this is not a forecast." />
              <div className="simulator-layout">
                <section className="panel simulator-settings">
                  <PanelHeading title="Simulation assumptions" subtitle="Adjust values to explore historical outcomes." />
                  <div className="form-stack">
                    <label>Starting virtual balance<input type="number" min="0.01" step="any" value={simulationBalance} onChange={(event) => setSimulationBalance(event.target.value)} /><small>Virtual units only; no currency is transferred.</small></label>
                    <label>Virtual stake per round<input type="number" min="0.01" step="any" value={simulationStake} onChange={(event) => setSimulationStake(event.target.value)} /></label>
                    <label>Cash-out target<input type="number" min="1.01" step="0.01" value={simulationTarget} onChange={(event) => setSimulationTarget(event.target.value)} /><small>Replay win rule: recorded multiplier reaches or exceeds this target.</small></label>
                    <label>Latest rounds to replay<input type="number" min="1" max="10000" step="1" value={simulationCount} onChange={(event) => setSimulationCount(event.target.value)} /><small>{rounds.length.toLocaleString()} historical rounds available · maximum 10,000.</small></label>
                  </div>
                </section>
                <section className="panel simulator-results">
                  <PanelHeading title="Replay results" subtitle={`${simulation?.played ?? 0} virtual rounds replayed in start-time order`} />
                  {!simulation ? <EmptyState text="Enter a positive balance and stake, a target above 1.00x, and a valid number of rounds." /> : rounds.length === 0 ? <EmptyState text="Add historical rounds to run a virtual replay." /> : (
                    <>
                      <div className="simulation-balance"><span>Ending virtual balance</span><strong className={simulation.net < 0 ? "value-low" : "value-high"}>{formatNumber(simulation.balance, 2)}</strong><small className={simulation.net < 0 ? "value-low" : "value-high"}>{simulation.net >= 0 ? "+" : ""}{formatNumber(simulation.net, 2)} net · from {formatNumber(simulation.initial, 2)}</small></div>
                      <div className="simulation-stats"><div><span>Wins</span><strong>{simulation.wins}</strong></div><div><span>Losses</span><strong>{simulation.losses}</strong></div><div><span>Win share</span><strong>{simulation.played ? `${((simulation.wins / simulation.played) * 100).toFixed(1)}%` : "—"}</strong></div><div><span>Max drawdown</span><strong>{formatNumber(simulation.maxDrawdown, 2)}</strong></div></div>
                      <div className="simulation-stats gross-return"><div><span>Gross virtual returns</span><strong>{formatNumber(simulation.grossReturns, 2)}</strong></div><div><span>Rounds selected</span><strong>{simulation.rounds}</strong></div></div>
                      <BalanceChart values={simulation.balanceSeries} />
                      {simulation.skipped > 0 && <p className="tiny-note">{simulation.skipped} rounds were not replayed because the remaining virtual balance was below one stake.</p>}
                      <div className="simulation-formula"><strong>Return assumption</strong><span>On a win, stake × target is returned (including stake); on a loss, the virtual stake is deducted. No fees or real-world payout differences are modeled.</span></div>
                    </>
                  )}
                </section>
              </div>
              <div className="safety-callout wide-callout"><ShieldCheck size={18} /><span>Past replay results do not predict future results and do not establish that a strategy will remain profitable.</span></div>
            </>
          )}

          {view === "settings" && (
            <>
              <PageHeading eyebrow="WORKSPACE PREFERENCES" title="Settings" description="Choose how round times are entered and displayed across the application." />
              <section className="panel settings-panel">
                <PanelHeading title="Timezone" subtitle="Used when entering/importing local timestamps and displaying saved UTC times." />
                <form onSubmit={saveSettings} className="form-stack">
                  <label>Selected timezone<select value={timezone} onChange={(event) => setTimezone(event.target.value)}>{TIME_ZONES.map((zone) => <option value={zone} key={zone}>{zone}</option>)}</select><small>Excel timestamps without timezone information are interpreted in this timezone.</small></label>
                  <div className="form-actions"><span className="field-note">Timestamps are stored in UTC.</span><button className="button primary" disabled={busy} type="submit"><Check size={16} />{busy ? "Saving…" : "Save preferences"}</button></div>
                </form>
              </section>
              <section className="panel security-settings">
                <div className="info-icon"><Database size={19} /></div><div><h3>Storage and access</h3><p>Round records and preferences are stored in your Supabase database. Sign-in is managed by Supabase Auth; disable public sign-ups in Supabase before deployment and create administrator accounts yourself.</p></div>
              </section>
              <section className="panel security-settings">
                <div className="info-icon"><ArrowDownToLine size={19} /></div><div><h3>Back up your records</h3><p>Export an Excel copy from Round history. Schedule database backups in your Supabase project for long-term recovery.</p><button className="button secondary" onClick={() => { void exportWorkbook(rounds, timezone).catch((error) => notify("error", `Could not export rounds: ${errorMessage(error)}`)); }} disabled={!rounds.length}><ArrowDownToLine size={15} /> Export all rounds</button></div>
              </section>
            </>
          )}
        </div>
        <footer className="app-footer"><span>AVIATOR ANALYZER <span className="footer-separator">·</span> Historical data, honestly presented.</span><span>{timezone} <ChevronDown size={13} /></span></footer>
      </main>

      {mobileNavOpen && <button className="mobile-backdrop" onClick={() => setMobileNavOpen(false)} aria-label="Close navigation" />}
      {notice && <Toast notice={notice} dismiss={() => setNotice(null)} />}
      {edit && (
        <div className="modal-backdrop" role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget) setEdit(null); }}>
          <section className="modal-card" role="dialog" aria-modal="true" aria-labelledby="edit-title">
            <div className="modal-heading"><div><span className="eyebrow">ROUND HISTORY</span><h2 id="edit-title">Edit round</h2></div><button className="icon-button" onClick={() => setEdit(null)} aria-label="Close dialog"><X size={18} /></button></div>
            <form className="form-stack" onSubmit={saveEdit}>
              <label>Round start time <span className="field-note">({timezone})</span><input type="datetime-local" step="1" required value={edit.startTime} onChange={(event) => setEdit({ ...edit, startTime: event.target.value })} /></label>
              <label>Final multiplier<input type="number" min="0.0001" step="any" required value={edit.multiplier} onChange={(event) => setEdit({ ...edit, multiplier: event.target.value })} /></label>
              <label>Notes <textarea rows={3} maxLength={500} value={edit.notes} onChange={(event) => setEdit({ ...edit, notes: event.target.value })} /></label>
              <div className="form-actions"><button className="button secondary" type="button" onClick={() => setEdit(null)}>Cancel</button><button className="button primary" type="submit" disabled={busy}>{busy ? "Saving…" : "Save changes"}</button></div>
            </form>
          </section>
        </div>
      )}
    </div>
  );
}

function PageHeading({ eyebrow, title, description }: { eyebrow: string; title: string; description: string }) {
  return <div className="page-heading"><div><span className="eyebrow">{eyebrow}</span><h1>{title}</h1><p>{description}</p></div></div>;
}

function PanelHeading({
  title,
  subtitle,
  action,
}: {
  title: string;
  subtitle: string;
  action?: React.ReactNode;
}) {
  return <div className="panel-heading"><div><h2>{title}</h2><p>{subtitle}</p></div>{action}</div>;
}

function DateFilter({
  start,
  end,
  setStart,
  setEnd,
  timezone,
}: {
  start: string;
  end: string;
  setStart: (value: string) => void;
  setEnd: (value: string) => void;
  timezone: string;
}) {
  return (
    <div className="date-filter">
      <div className="filter-label"><Filter size={15} /><span>Date range</span></div>
      <label><span>From</span><input type="date" value={start} onChange={(event) => setStart(event.target.value)} aria-label={`Start date (${timezone})`} /></label>
      <span className="date-dash">—</span>
      <label><span>To</span><input type="date" value={end} onChange={(event) => setEnd(event.target.value)} aria-label={`End date (${timezone})`} /></label>
      {(start || end) && <button className="text-button clear-filter" onClick={() => { setStart(""); setEnd(""); }}>Clear</button>}
      <span className="filter-zone">{timezone}</span>
    </div>
  );
}

function EmptyState({ text }: { text: string }) {
  return <div className="empty-state"><div><CalendarDays size={20} /></div><span>{text}</span></div>;
}

function Toast({ notice, dismiss }: { notice: Notice; dismiss: () => void }) {
  return <div className={`toast toast-${notice.kind}`} role={notice.kind === "error" ? "alert" : "status"}><span className="toast-icon">{notice.kind === "success" ? <Check size={16} /> : notice.kind === "error" ? <X size={16} /> : <Sparkles size={16} />}</span><span>{notice.message}</span><button onClick={dismiss} aria-label="Dismiss notification"><X size={15} /></button></div>;
}

function DataQuality({ rounds, timezone }: { rounds: Round[]; timezone: string }) {
  const keys = new Set(rounds.map((round) => sameRoundKey(round.start_time_utc, Number(round.multiplier))));
  const duplicates = rounds.length - keys.size;
  const ordered = [...rounds].sort((a, b) => new Date(a.start_time_utc).getTime() - new Date(b.start_time_utc).getTime());
  const start = ordered[0]?.start_time_utc;
  const end = ordered[ordered.length - 1]?.start_time_utc;
  return (
    <div className="quality-grid">
      <div><span>Possible duplicate records</span><strong>{duplicates}</strong></div>
      <div><span>Missing/invalid saved values</span><strong>0 <small>database validated</small></strong></div>
      <div><span>Manually entered</span><strong>{rounds.filter((round) => round.source === "Manual").length}</strong></div>
      <div><span>Excel imported</span><strong>{rounds.filter((round) => round.source === "Excel import").length}</strong></div>
      <div className="quality-coverage"><span>Timestamp coverage ({timezone})</span><strong>{start && end ? `${formatDateTime(start, timezone)} — ${formatDateTime(end, timezone)}` : "No recorded timestamps"}</strong></div>
    </div>
  );
}

function HourlySummary({ rounds, timezone }: { rounds: Round[]; timezone: string }) {
  const hourly = Array.from({ length: 24 }, (_, hour) => {
    const data = rounds.filter((round) => Number(new Intl.DateTimeFormat("en-US", { timeZone: timezone, hour: "2-digit", hourCycle: "h23" }).format(new Date(round.start_time_utc))) === hour);
    return { hour, count: data.length, average: data.length ? data.reduce((sum, round) => sum + Number(round.multiplier), 0) / data.length : 0 };
  });
  const maxCount = Math.max(1, ...hourly.map((item) => item.count));
  return <div className="hourly-grid">{hourly.map((item) => <div className="hour-column" key={item.hour} title={`${String(item.hour).padStart(2, "0")}:00 · ${item.count} rounds · average ${formatNumber(item.average)}x`}><span className="hour-count">{item.count || ""}</span><div className="hour-bar-track"><span style={{ height: `${(item.count / maxCount) * 100}%` }} /></div><span className="hour-label">{item.hour % 3 === 0 ? String(item.hour).padStart(2, "0") : ""}</span></div>)}</div>;
}
