"use client";

import {
  AttendanceDonutChart,
  type IVisitTrendDatum,
  VisitTrendChart,
} from "@/components/utils/DashboardCharts";
import { useUser } from "@/components/UserContext";
import dayjs from "dayjs";
import "dayjs/locale/id";
import {
  AlertTriangle,
  ArrowDownRight,
  ArrowUpRight,
  Bell,
  CalendarDays,
  ChevronDown,
  ClipboardCheck,
  Download,
  FileSpreadsheet,
  Loader2,
  MapPin,
  RefreshCw,
  Search,
  Users,
} from "lucide-react";
import {
  useCallback,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from "react";

type AttendanceStatus = "ON_TIME" | "LATE" | "ABSENT";
type StatusFilter = "ALL" | AttendanceStatus;

interface DashboardTeamRow {
  id: string;
  fullname: string;
  position: string | null;
  cabang: string;
  area: string;
  checkInAt: string | null;
  status: AttendanceStatus;
  pulls: number;
  visits: number;
  lastActiveAt: string | null;
}

interface DashboardTrendPoint {
  date: string;
  visits: number;
  pulls: number;
}

interface DashboardResponse {
  date: string;
  summary: {
    users: { total: number; active: number; inactive: number };
    tarikData: {
      total: number;
      previousDay: number;
      deltaPercent: number;
      processed: number;
      weekTotal: number;
    };
    attendance: {
      present: number;
      onTime: number;
      late: number;
      notPresent: number;
      totalUsers: number;
      percentage: number;
    };
    visits: { total: number; uniqueUsers: number; linkedOts: number };
  };
  trend: DashboardTrendPoint[];
  team: DashboardTeamRow[];
}

const STATUS_META: Record<
  AttendanceStatus,
  { label: string; badgeClass: string; dotClass: string }
> = {
  ON_TIME: {
    label: "Hadir",
    badgeClass: "border-emerald-500/20 bg-emerald-500/15 text-emerald-400",
    dotClass: "bg-emerald-400",
  },
  LATE: {
    label: "Terlambat",
    badgeClass: "border-amber-500/20 bg-amber-500/15 text-amber-400",
    dotClass: "bg-amber-400",
  },
  ABSENT: {
    label: "Belum Absen",
    badgeClass: "border-rose-500/20 bg-rose-500/15 text-rose-400",
    dotClass: "bg-rose-500",
  },
};

const FILTER_TABS: { value: StatusFilter; label: string }[] = [
  { value: "ALL", label: "Semua Tim" },
  { value: "ON_TIME", label: "Hadir" },
  { value: "LATE", label: "Terlambat" },
  { value: "ABSENT", label: "Belum Absen" },
];

const getJakartaToday = () =>
  new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Jakarta" }).format(
    new Date(),
  );

const formatNumber = (value: number) =>
  new Intl.NumberFormat("id-ID").format(value);

const formatDateLabel = (value: string, pattern: string) =>
  dayjs(value).locale("id").format(pattern);

const formatTimeWib = (value: string | null) => {
  if (!value) return "-";
  const time = new Intl.DateTimeFormat("id-ID", {
    timeZone: "Asia/Jakarta",
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  }).format(new Date(value));
  return `${time} WIB`;
};

const formatUpdatedAt = (value: Date) =>
  `${new Intl.DateTimeFormat("id-ID", {
    timeZone: "Asia/Jakarta",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    hourCycle: "h23",
  }).format(value)} WIB`;

const getInitials = (name: string) =>
  name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part.charAt(0).toUpperCase())
    .join("") || "?";

export default function Page() {
  const user = useUser();
  const [date, setDate] = useState(() => getJakartaToday());
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState<StatusFilter>("ALL");
  const [data, setData] = useState<DashboardResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [lastUpdated, setLastUpdated] = useState<Date | null>(null);

  const loadData = useCallback(
    async (selectedDate: string, silent = false) => {
      if (silent) setRefreshing(true);
      else setLoading(true);
      setError(null);
      try {
        const response = await fetch(`/api/dashboard?date=${selectedDate}`, {
          cache: "no-store",
        });
        const result = await response.json();
        if (!response.ok) {
          throw new Error(result.msg || "Gagal memuat data dashboard.");
        }
        setData(result as DashboardResponse);
        setLastUpdated(new Date());
      } catch (err) {
        setError(
          err instanceof Error ? err.message : "Gagal memuat data dashboard.",
        );
      } finally {
        setLoading(false);
        setRefreshing(false);
      }
    },
    [],
  );

  useEffect(() => {
    const timeout = setTimeout(() => void loadData(date), 100);
    const interval =
      date === getJakartaToday()
        ? setInterval(() => void loadData(date, true), 60000)
        : null;
    return () => {
      clearTimeout(timeout);
      if (interval) clearInterval(interval);
    };
  }, [date, loadData]);

  const trendData = useMemo<IVisitTrendDatum[]>(
    () =>
      (data?.trend ?? []).map((point) => ({
        date: point.date,
        label: formatDateLabel(point.date, "dd"),
        visits: point.visits,
        pulls: point.pulls,
      })),
    [data],
  );

  const teamRows = useMemo(() => data?.team ?? [], [data]);

  const filteredTeam = useMemo(() => {
    const query = search.trim().toLowerCase();
    return teamRows.filter((row) => {
      const matchStatus =
        statusFilter === "ALL" || row.status === statusFilter;
      if (!matchStatus) return false;
      if (!query) return true;
      return [
        row.fullname,
        row.cabang,
        row.area,
        row.position ?? "",
        STATUS_META[row.status].label,
      ]
        .join(" ")
        .toLowerCase()
        .includes(query);
    });
  }, [teamRows, search, statusFilter]);

  const formatLastActive = useCallback(
    (value: string | null) => {
      if (!value) return "Belum aktif";
      if (date !== getJakartaToday()) return formatTimeWib(value);
      const diffSeconds = Math.max(
        0,
        Math.floor((Date.now() - new Date(value).getTime()) / 1000),
      );
      if (diffSeconds < 60) return "Baru saja";
      if (diffSeconds < 3600) {
        return `${Math.floor(diffSeconds / 60)} menit lalu`;
      }
      if (diffSeconds < 86400) {
        return `${Math.floor(diffSeconds / 3600)} jam lalu`;
      }
      return `${Math.floor(diffSeconds / 86400)} hari lalu`;
    },
    [date],
  );

  const exportCsv = () => {
    const header = [
      "Nama User",
      "Jabatan",
      "Cabang",
      "Area",
      "Jam Absen",
      "Tarik Data",
      "Data Visit",
      "Status Absen",
      "Terakhir Aktif",
    ];
    const lines = filteredTeam.map((row) => [
      row.fullname,
      row.position ?? "",
      row.cabang,
      row.area,
      formatTimeWib(row.checkInAt),
      row.pulls,
      row.visits,
      STATUS_META[row.status].label,
      formatLastActive(row.lastActiveAt),
    ]);
    const escapeCell = (value: string | number) => {
      const text = String(value);
      return /[",\n]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
    };
    const csv =
      "\uFEFF" +
      [header, ...lines]
        .map((line) => line.map(escapeCell).join(","))
        .join("\r\n");
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = `monitoring-tim-${date}.csv`;
    document.body.appendChild(link);
    link.click();
    link.remove();
    URL.revokeObjectURL(url);
  };

  const avatarName = user?.fullname || "User";
  const avatarRole = user?.Role?.name || user?.position || user?.cabang || "";

  return (
    <div className="min-h-screen rounded-2xl bg-[#070d19] p-4 font-sans text-slate-100 sm:p-6">
      <div className="mx-auto max-w-[1400px] space-y-5">
        <header className="flex flex-col gap-4 border-b border-slate-800/70 pb-4 xl:flex-row xl:items-center xl:justify-between">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-gradient-to-br from-sky-500 to-indigo-500 text-white shadow-lg shadow-sky-500/20">
              <MapPin size={20} />
            </div>
            <div>
              <h1 className="text-lg font-extrabold tracking-wide text-white">
                VISIT ONLINE
              </h1>
              <p className="text-[11px] text-slate-400">
                Monitoring & Real-Time Analytics Dashboard
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <label className="relative flex h-9 cursor-pointer items-center gap-2 rounded-xl border border-slate-700/80 bg-[#0f1a2e] px-3 text-xs font-medium text-slate-200 transition hover:border-slate-600">
              <CalendarDays size={14} className="text-slate-400" />
              <span>{formatDateLabel(date, "DD MMM YYYY")}</span>
              <ChevronDown size={14} className="text-slate-500" />
              <input
                type="date"
                value={date}
                onChange={(event) => {
                  if (event.target.value) setDate(event.target.value);
                }}
                aria-label="Pilih tanggal"
                className="absolute inset-0 h-full w-full cursor-pointer opacity-0"
              />
            </label>

            <div className="relative">
              <Search
                size={14}
                className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-slate-500"
              />
              <input
                value={search}
                onChange={(event) => setSearch(event.target.value)}
                placeholder="Cari user, wilayah, status..."
                className="h-9 w-full rounded-xl border border-slate-700/80 bg-[#0f1a2e] pl-8 pr-3 text-xs text-slate-100 outline-none transition placeholder:text-slate-500 focus:border-sky-500/60 sm:w-56"
              />
            </div>

            <button
              type="button"
              onClick={() => void loadData(date, true)}
              title="Muat ulang"
              aria-label="Muat ulang"
              className="flex h-9 w-9 items-center justify-center rounded-xl border border-slate-700/80 bg-[#0f1a2e] text-slate-300 transition hover:border-slate-600 hover:text-white"
            >
              <RefreshCw
                size={15}
                className={refreshing ? "animate-spin" : ""}
              />
            </button>

            <button
              type="button"
              title="Notifikasi"
              aria-label="Notifikasi"
              className="relative flex h-9 w-9 items-center justify-center rounded-xl border border-slate-700/80 bg-[#0f1a2e] text-slate-300 transition hover:border-slate-600 hover:text-white"
            >
              <Bell size={15} />
              <span className="absolute right-2.5 top-2.5 h-1.5 w-1.5 rounded-full bg-rose-500" />
            </button>

            <div className="flex items-center gap-2 rounded-xl border border-slate-700/80 bg-[#0f1a2e] px-2.5 py-1.5">
              <div className="flex h-7 w-7 items-center justify-center rounded-full bg-gradient-to-br from-emerald-400 to-sky-500 text-[10px] font-bold text-white">
                {getInitials(avatarName)}
              </div>
              <div className="leading-tight">
                <p className="max-w-[120px] truncate text-[11px] font-semibold text-slate-100">
                  {avatarName}
                </p>
                <p className="max-w-[120px] truncate text-[10px] text-slate-500">
                  {avatarRole}
                </p>
              </div>
            </div>
          </div>
        </header>

        <div className="flex flex-wrap items-center gap-2 text-[11px] text-slate-400">
          <span className="relative flex h-2 w-2">
            <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-emerald-400 opacity-70" />
            <span className="relative inline-flex h-2 w-2 rounded-full bg-emerald-400" />
          </span>
          <span className="font-semibold text-emerald-400">Live</span>
          <span className="text-slate-600">•</span>
          <span>Real-Time Monitoring</span>
          {lastUpdated && (
            <span className="text-slate-500">
              · Diperbarui {formatUpdatedAt(lastUpdated)}
            </span>
          )}
        </div>

        {error && data && (
          <div className="flex items-center gap-2 rounded-xl border border-rose-500/20 bg-rose-500/10 px-3 py-2 text-xs text-rose-300">
            <AlertTriangle size={14} />
            {error}
          </div>
        )}

        {!data ? (
          <div className="flex min-h-[320px] flex-col items-center justify-center gap-3 rounded-2xl border border-slate-800/80 bg-[#101a2c] p-6 text-center">
            {error && !loading ? (
              <>
                <AlertTriangle size={28} className="text-rose-400" />
                <p className="text-sm text-slate-300">{error}</p>
                <button
                  type="button"
                  onClick={() => void loadData(date)}
                  className="rounded-xl bg-sky-500 px-4 py-2 text-xs font-semibold text-white transition hover:bg-sky-400"
                >
                  Coba lagi
                </button>
              </>
            ) : (
              <>
                <Loader2 size={28} className="animate-spin text-sky-400" />
                <p className="text-sm text-slate-400">
                  Memuat data dashboard...
                </p>
              </>
            )}
          </div>
        ) : (
          <>
            <section className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
              <StatCard
                label="Jumlah User"
                icon={<Users size={18} />}
                iconClass="bg-sky-500/15 text-sky-400"
                value={formatNumber(data.summary.users.total)}
                sub={`${formatNumber(data.summary.users.active)} Aktif · ${formatNumber(data.summary.users.inactive)} Nonaktif`}
              />

              <StatCard
                label="Jumlah Tarik Data"
                icon={<Download size={18} />}
                iconClass="bg-violet-500/15 text-violet-400"
                value={formatNumber(data.summary.tarikData.total)}
                sub={
                  data.summary.tarikData.previousDay > 0 ||
                  data.summary.tarikData.total > 0 ? (
                    <span
                      className={
                        data.summary.tarikData.deltaPercent >= 0
                          ? "text-emerald-400"
                          : "text-rose-400"
                      }
                    >
                      <span className="inline-flex items-center gap-0.5 font-semibold">
                        {data.summary.tarikData.deltaPercent >= 0 ? (
                          <ArrowUpRight size={12} />
                        ) : (
                          <ArrowDownRight size={12} />
                        )}
                        {data.summary.tarikData.deltaPercent >= 0 ? "+" : ""}
                        {data.summary.tarikData.deltaPercent}%
                      </span>{" "}
                      dibanding hari sebelumnya
                    </span>
                  ) : (
                    "Belum ada data hari sebelumnya"
                  )
                }
                badge={`${formatNumber(data.summary.tarikData.processed)} OTS diproses`}
                badgeClass="bg-violet-500/15 text-violet-300"
              />

              <StatCard
                label="Absensi Masuk"
                icon={<ClipboardCheck size={18} />}
                iconClass="bg-emerald-500/15 text-emerald-400"
                value={`${formatNumber(data.summary.attendance.present)} / ${formatNumber(data.summary.attendance.totalUsers)}`}
                sub={`${data.summary.attendance.percentage}% Kehadiran`}
                badge={`${formatNumber(data.summary.attendance.late)} Terlambat · ${formatNumber(data.summary.attendance.notPresent)} Belum Absen`}
                badgeClass="bg-amber-500/15 text-amber-300"
              />

              <StatCard
                label="Total Data Visit"
                icon={<MapPin size={18} />}
                iconClass="bg-teal-500/15 text-teal-400"
                value={formatNumber(data.summary.visits.total)}
                sub={`${formatNumber(data.summary.visits.uniqueUsers)} user berkunjung`}
                badge={`${formatNumber(data.summary.visits.linkedOts)} kunjungan OTS`}
                badgeClass="bg-teal-500/15 text-teal-300"
              />
            </section>
            <section className="grid grid-cols-1 gap-4 xl:grid-cols-12">
              <div className="rounded-2xl border border-slate-800/80 bg-[#101a2c] p-4 xl:col-span-7">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <h2 className="text-sm font-semibold text-white">
                      Tren Harian Visit & Tarik Data
                    </h2>
                    <p className="text-[11px] text-slate-500">
                      7 hari terakhir hingga{" "}
                      {formatDateLabel(date, "DD MMM YYYY")}
                    </p>
                  </div>
                  <span className="hidden items-center rounded-full bg-slate-800/60 px-2 py-0.5 text-[10px] text-slate-400 sm:inline-flex">
                    {formatNumber(data.summary.tarikData.weekTotal)} tarik data
                    / 7 hari
                  </span>
                </div>
                <div className="mt-3 h-64">
                  <VisitTrendChart data={trendData} />
                </div>
              </div>

              <div className="rounded-2xl border border-slate-800/80 bg-[#101a2c] p-4 xl:col-span-5">
                <div>
                  <h2 className="text-sm font-semibold text-white">
                    Status Absensi Hari Ini
                  </h2>
                  <p className="text-[11px] text-slate-500">
                    {formatDateLabel(date, "dddd, DD MMM YYYY")}
                  </p>
                </div>
                <div className="mt-4 flex flex-col items-center gap-5 sm:flex-row sm:justify-between">
                  <div className="h-44 w-44 shrink-0">
                    <AttendanceDonutChart
                      onTime={data.summary.attendance.onTime}
                      late={data.summary.attendance.late}
                      notPresent={data.summary.attendance.notPresent}
                      percentage={data.summary.attendance.percentage}
                    />
                  </div>
                  <ul className="w-full space-y-3 sm:max-w-[190px]">
                    <LegendRow
                      dotClass="bg-emerald-400"
                      label="Tepat Waktu"
                      value={data.summary.attendance.onTime}
                      total={data.summary.attendance.totalUsers}
                    />
                    <LegendRow
                      dotClass="bg-amber-400"
                      label="Terlambat"
                      value={data.summary.attendance.late}
                      total={data.summary.attendance.totalUsers}
                    />
                    <LegendRow
                      dotClass="bg-rose-500"
                      label="Belum Absen"
                      value={data.summary.attendance.notPresent}
                      total={data.summary.attendance.totalUsers}
                    />
                  </ul>
                </div>
                <div className="mt-4 grid grid-cols-2 gap-2 border-t border-slate-800 pt-3">
                  <div className="rounded-xl bg-slate-900/60 px-3 py-2">
                    <p className="text-[10px] text-slate-500">Total User</p>
                    <p className="text-sm font-semibold text-white">
                      {formatNumber(data.summary.attendance.totalUsers)}
                    </p>
                  </div>
                  <div className="rounded-xl bg-slate-900/60 px-3 py-2">
                    <p className="text-[10px] text-slate-500">Hadir</p>
                    <p className="text-sm font-semibold text-emerald-400">
                      {formatNumber(data.summary.attendance.present)}
                    </p>
                  </div>
                </div>
              </div>
            </section>
            <section className="rounded-2xl border border-slate-800/80 bg-[#101a2c] p-4">
              <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
                <div>
                  <h2 className="text-sm font-semibold text-white">
                    Monitoring Tim & Aktivitas Hari Ini
                  </h2>
                  <p className="text-[11px] text-slate-500">
                    {formatNumber(filteredTeam.length)} dari{" "}
                    {formatNumber(teamRows.length)} user ·{" "}
                    {formatDateLabel(date, "dddd, DD MMM YYYY")}
                  </p>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <div className="flex items-center gap-1 rounded-xl border border-slate-700/80 bg-[#0f1a2e] p-1">
                    {FILTER_TABS.map((tab) => (
                      <button
                        key={tab.value}
                        type="button"
                        onClick={() => setStatusFilter(tab.value)}
                        className={`rounded-lg px-3 py-1.5 text-[11px] font-medium transition ${
                          statusFilter === tab.value
                            ? "bg-slate-700/80 text-white"
                            : "text-slate-400 hover:text-slate-200"
                        }`}
                      >
                        {tab.label}
                      </button>
                    ))}
                  </div>
                  <button
                    type="button"
                    onClick={exportCsv}
                    className="flex h-9 items-center gap-2 rounded-xl border border-slate-700/80 bg-[#0f1a2e] px-3 text-[11px] font-medium text-slate-200 transition hover:border-slate-600 hover:text-white"
                  >
                    <FileSpreadsheet size={14} />
                    Export CSV
                  </button>
                </div>
              </div>

              <div className="mt-4 overflow-x-auto">
                <table className="w-full min-w-[820px] border-collapse text-left">
                  <thead>
                    <tr className="border-b border-slate-800 text-[10px] uppercase tracking-wider text-slate-500">
                      <th className="px-3 py-2.5 font-semibold">Nama User</th>
                      <th className="px-3 py-2.5 font-semibold">Jam Absen</th>
                      <th className="px-3 py-2.5 font-semibold">Tarik Data</th>
                      <th className="px-3 py-2.5 font-semibold">Data Visit</th>
                      <th className="px-3 py-2.5 font-semibold">
                        Status Absen
                      </th>
                      <th className="px-3 py-2.5 font-semibold">
                        Terakhir Aktif
                      </th>
                    </tr>
                  </thead>
                  <tbody>
                    {filteredTeam.length === 0 ? (
                      <tr>
                        <td
                          colSpan={6}
                          className="px-3 py-8 text-center text-xs text-slate-500"
                        >
                          Tidak ada data yang cocok dengan filter.
                        </td>
                      </tr>
                    ) : (
                      filteredTeam.map((row) => {
                        const meta = STATUS_META[row.status];
                        return (
                          <tr
                            key={row.id}
                            className="border-b border-slate-800/60 last:border-0 hover:bg-slate-900/40"
                          >
                            <td className="px-3 py-3">
                              <div className="flex items-center gap-3">
                                <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-slate-700/70 text-[10px] font-bold text-slate-200">
                                  {getInitials(row.fullname)}
                                </div>
                                <div>
                                  <p className="text-xs font-semibold text-slate-100">
                                    {row.fullname}
                                  </p>
                                  <p className="text-[10px] text-slate-500">
                                    {[row.position, row.cabang]
                                      .filter(Boolean)
                                      .join(" · ")}
                                  </p>
                                </div>
                              </div>
                            </td>
                            <td className="px-3 py-3 text-xs font-medium text-slate-200">
                              {formatTimeWib(row.checkInAt)}
                            </td>
                            <td className="px-3 py-3 text-xs text-slate-300">
                              {formatNumber(row.pulls)} Kali
                            </td>
                            <td className="px-3 py-3 text-xs text-slate-300">
                              {formatNumber(row.visits)} Visit
                            </td>
                            <td className="px-3 py-3">
                              <span
                                className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-[10px] font-semibold ${meta.badgeClass}`}
                              >
                                <span
                                  className={`h-1.5 w-1.5 rounded-full ${meta.dotClass}`}
                                />
                                {meta.label}
                              </span>
                            </td>
                            <td className="px-3 py-3 text-xs text-slate-400">
                              {formatLastActive(row.lastActiveAt)}
                            </td>
                          </tr>
                        );
                      })
                    )}
                  </tbody>
                </table>
              </div>
            </section>
          </>
        )}
      </div>
    </div>
  );
}

const StatCard = ({
  label,
  icon,
  iconClass,
  value,
  sub,
  badge,
  badgeClass,
}: {
  label: string;
  icon: ReactNode;
  iconClass: string;
  value: string;
  sub: ReactNode;
  badge?: ReactNode;
  badgeClass?: string;
}) => (
  <div className="rounded-2xl border border-slate-800/80 bg-[#101a2c] p-4 shadow-[0_10px_30px_rgba(2,6,23,0.35)] transition hover:border-slate-700">
    <div className={`flex h-10 w-10 items-center justify-center rounded-xl ${iconClass}`}>
      {icon}
    </div>
    <p className="mt-3 text-[11px] font-medium text-slate-400">{label}</p>
    <p className="mt-1 text-2xl font-bold tracking-tight text-white">{value}</p>
    <p className="mt-1 text-[11px] text-slate-400">{sub}</p>
    {badge && (
      <span
        className={`mt-2 inline-flex items-center rounded-full px-2 py-0.5 text-[10px] font-semibold ${
          badgeClass ?? "bg-slate-700/40 text-slate-300"
        }`}
      >
        {badge}
      </span>
    )}
  </div>
);

const LegendRow = ({
  dotClass,
  label,
  value,
  total,
}: {
  dotClass: string;
  label: string;
  value: number;
  total: number;
}) => {
  const percentage = total > 0 ? Math.round((value / total) * 100) : 0;
  return (
    <li className="flex items-start gap-2.5">
      <span className={`mt-1 h-2 w-2 shrink-0 rounded-full ${dotClass}`} />
      <div className="leading-tight">
        <p className="text-[11px] font-medium text-slate-200">{label}</p>
        <p className="text-[10px] text-slate-500">
          {percentage}% · {formatNumber(value)} User
        </p>
      </div>
    </li>
  );
};

