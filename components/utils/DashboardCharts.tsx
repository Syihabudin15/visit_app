"use client";

import dynamic from "next/dynamic";

const Chart = dynamic(() => import("react-apexcharts"), {
  ssr: false,
});

export interface IVisitTrendDatum {
  date: string;
  label: string;
  visits: number;
  pulls: number;
}

export const VisitTrendChart = ({ data }: { data: IVisitTrendDatum[] }) => {
  const options: ApexCharts.ApexOptions = {
    chart: {
      type: "line",
      background: "transparent",
      foreColor: "#94a3b8",
      fontFamily: "inherit",
      toolbar: { show: false },
      zoom: { enabled: false },
    },
    colors: ["#2dd4bf", "#8b5cf6"],
    grid: {
      borderColor: "#1e293b",
      strokeDashArray: 4,
      padding: { left: 4, right: 8, top: 0, bottom: 0 },
    },
    plotOptions: {
      bar: {
        borderRadius: 6,
        columnWidth: "36%",
      },
    },
    stroke: {
      curve: "smooth",
      width: [0, 3],
    },
    markers: {
      size: [0, 4],
      strokeWidth: 0,
      hover: { size: 6 },
    },
    fill: {
      type: "gradient",
      gradient: {
        shade: "dark",
        type: "vertical",
        shadeIntensity: 0.4,
        opacityFrom: 0.95,
        opacityTo: 0.45,
        stops: [0, 100],
      },
    },
    dataLabels: { enabled: false },
    xaxis: {
      categories: data.map((item) => item.label),
      axisBorder: { show: false },
      axisTicks: { show: false },
      labels: { style: { colors: "#94a3b8", fontSize: "11px" } },
    },
    yaxis: {
      min: 0,
      forceNiceScale: true,
      labels: { style: { colors: "#64748b", fontSize: "11px" } },
    },
    legend: {
      show: true,
      position: "top",
      horizontalAlign: "right",
      labels: { colors: "#cbd5e1" },
      markers: { size: 5 },
      itemMargin: { horizontal: 8 },
    },
    tooltip: { theme: "dark" },
  };

  const series = [
    {
      name: "Data Visit",
      type: "column",
      data: data.map((item) => item.visits),
    },
    {
      name: "Tarik Data",
      type: "line",
      data: data.map((item) => item.pulls),
    },
  ];

  return (
    <div className="h-full w-full">
      <Chart
        options={options}
        series={series}
        type="line"
        width="100%"
        height="100%"
      />
    </div>
  );
};

export const AttendanceDonutChart = ({
  onTime,
  late,
  notPresent,
  percentage,
}: {
  onTime: number;
  late: number;
  notPresent: number;
  percentage: number;
}) => {
  const total = onTime + late + notPresent;
  const hasData = total > 0;
  const options: ApexCharts.ApexOptions = {
    chart: {
      type: "donut",
      background: "transparent",
      foreColor: "#94a3b8",
    },
    labels: ["Tepat Waktu", "Terlambat", "Belum Absen"],
    colors: hasData ? ["#10b981", "#f59e0b", "#f43f5e"] : ["#1e293b"],
    stroke: { colors: ["#101a2c"], width: 2 },
    dataLabels: { enabled: false },
    legend: { show: false },
    plotOptions: {
      pie: {
        expandOnClick: false,
        donut: {
          size: "74%",
          labels: { show: false },
        },
      },
    },
    tooltip: {
      enabled: hasData,
      theme: "dark",
      y: {
        formatter: (value: number) => `${value} user`,
      },
    },
  };

  return (
    <div className="relative h-full w-full">
      <Chart
        options={options}
        series={hasData ? [onTime, late, notPresent] : [1]}
        type="donut"
        width="100%"
        height="100%"
      />
      <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center">
        <span className="text-2xl font-bold text-white">{percentage}%</span>
        <span className="text-[11px] text-slate-400">Hadir</span>
      </div>
    </div>
  );
};
