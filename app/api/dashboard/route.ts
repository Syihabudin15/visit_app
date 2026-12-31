import { getSession } from "@/libs/Auth";
import { hasAccessForPath, IAccessPermission } from "@/libs/AccessUtils";
import { getJakartaDay } from "@/libs/AbsenceUtils";
import prisma from "@/libs/Prisma";
import { EAbsenceTime, EOTSStatus, Prisma } from "@/generated/prisma/client";
import { GetUserSession } from "../utils/wheres";
import { NextRequest, NextResponse } from "next/server";

const DAY_MS = 24 * 60 * 60 * 1000;
const TREND_DAYS = 7;
// Absen masuk dianggap terlambat bila tercatat pada atau setelah 08:15 WIB.
const LATE_AFTER_MINUTES = 8 * 60 + 15;

type AttendanceStatus = "ON_TIME" | "LATE" | "ABSENT";
type OtsRow = { userId: string; get_date: Date };
type AbsenceRow = {
  type: EAbsenceTime;
  time: Date;
  oTSDetailId: string | null;
  Absence: { userId: string };
};

const hasDashboardAccess = (permission: string | null | undefined) => {
  try {
    return hasAccessForPath(
      JSON.parse(permission || "[]") as IAccessPermission[],
      "/dashboard",
      "read",
    );
  } catch {
    return false;
  }
};

const parseDateStart = (value: string) => {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return null;
  const checkDate = new Date(`${value}T00:00:00.000Z`);
  if (
    Number.isNaN(checkDate.getTime()) ||
    checkDate.toISOString().slice(0, 10) !== value
  ) {
    return null;
  }
  return new Date(`${value}T00:00:00.000+07:00`);
};

// WIB tidak memakai DST sehingga offset +7 jam cukup untuk kunci tanggal.
const jakartaDateKey = (value: Date) =>
  new Date(value.getTime() + 7 * 60 * 60 * 1000).toISOString().slice(0, 10);

const getJakartaMinutes = (value: Date) => {
  const parts = new Intl.DateTimeFormat("en-GB", {
    timeZone: "Asia/Jakarta",
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  }).formatToParts(value);
  const hour = Number(parts.find((part) => part.type === "hour")?.value ?? 0);
  const minute = Number(
    parts.find((part) => part.type === "minute")?.value ?? 0,
  );
  return hour * 60 + minute;
};

const getAttendanceStatus = (checkIn: Date | null): AttendanceStatus => {
  if (!checkIn) return "ABSENT";
  return getJakartaMinutes(checkIn) >= LATE_AFTER_MINUTES ? "LATE" : "ON_TIME";
};

export async function GET(request: NextRequest) {
  const session = await getSession();
  if (!session) {
    return NextResponse.json({ msg: "Sesi berakhir." }, { status: 401 });
  }
  const user = await GetUserSession(session);
  if (!user || !hasDashboardAccess(user.Role?.permission)) {
    return NextResponse.json({ msg: "Akses ditolak." }, { status: 403 });
  }

  const dateParam = request.nextUrl.searchParams.get("date") || "";
  const today = getJakartaDay();
  const dayStart = dateParam ? parseDateStart(dateParam) : today.start;
  if (!dayStart) {
    return NextResponse.json({ msg: "Tanggal tidak valid." }, { status: 400 });
  }

  const dayEnd = new Date(dayStart.getTime() + DAY_MS);
  const previousDayStart = new Date(dayStart.getTime() - DAY_MS);
  const trendStart = new Date(dayStart.getTime() - (TREND_DAYS - 1) * DAY_MS);

  const userScope: Prisma.UserWhereInput =
    user.Role.data_status === "USER"
      ? { id: user.id }
      : user.Role.data_status === "CABANG"
        ? { cabangId: user.cabangId }
        : user.Role.data_status === "AREA"
          ? { Cabang: { areaId: user.Cabang.areaId } }
          : {};

  try {
    const users = await prisma.user.findMany({
      where: userScope,
      select: {
        id: true,
        fullname: true,
        position: true,
        status: true,
        Cabang: {
          select: {
            id: true,
            name: true,
            Area: { select: { id: true, name: true } },
          },
        },
      },
      orderBy: { fullname: "asc" },
    });
    const userIds = users.map((item) => item.id);

    let otsRows: OtsRow[] = [];
    let absenceRows: AbsenceRow[] = [];
    let processedOts = 0;
    if (userIds.length > 0) {
      [otsRows, absenceRows, processedOts] = await Promise.all([
        prisma.oTSData.findMany({
          where: {
            userId: { in: userIds },
            get_date: { gte: trendStart, lt: dayEnd },
          },
          select: { userId: true, get_date: true },
        }),
        prisma.absenceDetail.findMany({
          where: {
            type: {
              in: [EAbsenceTime.IN, EAbsenceTime.VISIT, EAbsenceTime.LEAVE],
            },
            time: { gte: trendStart, lt: dayEnd },
            Absence: { userId: { in: userIds } },
          },
          select: {
            type: true,
            time: true,
            oTSDetailId: true,
            Absence: { select: { userId: true } },
          },
        }),
        prisma.oTSDetail.count({
          where: {
            ots_status: EOTSStatus.PROSES,
            OTSData: {
              userId: { in: userIds },
              get_date: { gte: dayStart, lt: dayEnd },
            },
          },
        }),
      ]);
    }

    const selectedKey = jakartaDateKey(dayStart);
    const previousKey = jakartaDateKey(previousDayStart);
    const trendKeys: string[] = [];
    for (let i = TREND_DAYS - 1; i >= 0; i -= 1) {
      trendKeys.push(jakartaDateKey(new Date(dayStart.getTime() - i * DAY_MS)));
    }
    const visitByDate = new Map<string, number>(
      trendKeys.map((key) => [key, 0]),
    );
    const pullByDate = new Map<string, number>(
      trendKeys.map((key) => [key, 0]),
    );
    const inByUser = new Map<string, Date>();
    const pullsByUser = new Map<string, number>();
    const visitsByUser = new Map<string, number>();
    const lastActiveByUser = new Map<string, Date>();
    let linkedOtsVisits = 0;

    for (const row of otsRows) {
      const key = jakartaDateKey(row.get_date);
      if (pullByDate.has(key)) {
        pullByDate.set(key, (pullByDate.get(key) || 0) + 1);
      }
      if (key !== selectedKey) continue;
      pullsByUser.set(row.userId, (pullsByUser.get(row.userId) || 0) + 1);
      const currentLast = lastActiveByUser.get(row.userId);
      if (!currentLast || row.get_date > currentLast) {
        lastActiveByUser.set(row.userId, row.get_date);
      }
    }

    for (const row of absenceRows) {
      const ownerId = row.Absence.userId;
      const key = jakartaDateKey(row.time);
      if (row.type === EAbsenceTime.VISIT) {
        if (visitByDate.has(key)) {
          visitByDate.set(key, (visitByDate.get(key) || 0) + 1);
        }
        if (key === selectedKey) {
          visitsByUser.set(ownerId, (visitsByUser.get(ownerId) || 0) + 1);
          if (row.oTSDetailId) linkedOtsVisits += 1;
        }
      }
      if (key !== selectedKey) continue;
      if (row.type === EAbsenceTime.IN) {
        const currentIn = inByUser.get(ownerId);
        if (!currentIn || row.time < currentIn) {
          inByUser.set(ownerId, row.time);
        }
      }
      const currentLast = lastActiveByUser.get(ownerId);
      if (!currentLast || row.time > currentLast) {
        lastActiveByUser.set(ownerId, row.time);
      }
    }

    const totalUsers = users.length;
    const activeUsers = users.filter((item) => item.status).length;
    const inactiveUsers = totalUsers - activeUsers;

    let onTime = 0;
    let late = 0;
    for (const checkIn of inByUser.values()) {
      if (getAttendanceStatus(checkIn) === "LATE") late += 1;
      else onTime += 1;
    }
    const present = inByUser.size;
    const notPresent = Math.max(0, totalUsers - present);
    const percentage =
      totalUsers > 0 ? Math.round((present / totalUsers) * 100) : 0;

    const tarikDataTotal = pullByDate.get(selectedKey) || 0;
    const previousDayTotal = pullByDate.get(previousKey) || 0;
    const deltaPercent =
      previousDayTotal > 0
        ? Math.round(
            ((tarikDataTotal - previousDayTotal) / previousDayTotal) * 100,
          )
        : tarikDataTotal > 0
          ? 100
          : 0;
    const weekTotal = trendKeys.reduce(
      (sum, key) => sum + (pullByDate.get(key) || 0),
      0,
    );

    const team = users.map((item) => {
      const checkIn = inByUser.get(item.id) || null;
      return {
        id: item.id,
        fullname: item.fullname,
        position: item.position,
        cabang: item.Cabang.name,
        area: item.Cabang.Area.name,
        checkInAt: checkIn ? checkIn.toISOString() : null,
        status: getAttendanceStatus(checkIn),
        pulls: pullsByUser.get(item.id) || 0,
        visits: visitsByUser.get(item.id) || 0,
        lastActiveAt: lastActiveByUser.get(item.id)?.toISOString() ?? null,
      };
    });

    const trend = trendKeys.map((key) => ({
      date: key,
      visits: visitByDate.get(key) || 0,
      pulls: pullByDate.get(key) || 0,
    }));

    return NextResponse.json({
      date: selectedKey,
      summary: {
        users: {
          total: totalUsers,
          active: activeUsers,
          inactive: inactiveUsers,
        },
        tarikData: {
          total: tarikDataTotal,
          previousDay: previousDayTotal,
          deltaPercent,
          processed: processedOts,
          weekTotal,
        },
        attendance: {
          present,
          onTime,
          late,
          notPresent,
          totalUsers,
          percentage,
        },
        visits: {
          total: visitByDate.get(selectedKey) || 0,
          uniqueUsers: visitsByUser.size,
          linkedOts: linkedOtsVisits,
        },
      },
      trend,
      team,
    });
  } catch (error) {
    console.error("Gagal mengambil data dashboard:", error);
    return NextResponse.json(
      { msg: "Gagal mengambil data dashboard." },
      { status: 500 },
    );
  }
}

