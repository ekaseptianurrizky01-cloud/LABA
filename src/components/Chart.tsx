"use client";

import { useEffect, useState } from "react";
import {
  ResponsiveContainer,
  AreaChart,
  Area,
  XAxis,
  YAxis,
  Tooltip,
  CartesianGrid,
} from "recharts";
import { money, type Sale } from "../types";

export default function Chart({ sales }: { sales: Sale[] }) {
  const [isLight, setIsLight] = useState(false);

  useEffect(() => {
    const sync = () => {
      setIsLight(document.documentElement.dataset.theme === "light");
    };
    sync();
    window.addEventListener("laba-theme-change", sync);
    return () => window.removeEventListener("laba-theme-change", sync);
  }, []);

  const data = Array.from({ length: 7 }, (_, i) => {
    const d = new Date();
    d.setDate(d.getDate() - 6 + i);
    const key = new Intl.DateTimeFormat("en-CA", {
      timeZone: "Asia/Jakarta",
    }).format(d);
    const paid = sales.filter(
      (s) => s.status === "paid" && s.business_day === key,
    );
    return {
      date: d.toLocaleDateString("id-ID", {
        day: "numeric",
        month: "short",
        timeZone: "Asia/Jakarta",
      }),
      omzet: paid.reduce((a, s) => a + s.total, 0),
      laba: paid.reduce((a, s) => a + s.profit, 0),
    };
  });

  const omzetStroke = isLight ? "#2563eb" : "#e4e4e7";
  const labaStroke = isLight ? "#059669" : "#10b981";
  const gridStroke = isLight ? "#e2e8f0" : "#27272e";
  const axisColor = isLight ? "#64748b" : "#8c8c96";

  return (
    <div style={{ height: 256, width: "100%" }}>
      <ResponsiveContainer width="100%" height="100%">
        <AreaChart
          data={data}
          margin={{ left: 0, right: 12, top: 12, bottom: 0 }}
        >
          <defs>
            <linearGradient id="labaOmzetFill" x1="0" y1="0" x2="0" y2="1">
              <stop
                offset="0%"
                stopColor={omzetStroke}
                stopOpacity={isLight ? 0.2 : 0.24}
              />
              <stop offset="100%" stopColor={omzetStroke} stopOpacity={0} />
            </linearGradient>
            <linearGradient id="labaProfitFill" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor={labaStroke} stopOpacity={0.28} />
              <stop offset="100%" stopColor={labaStroke} stopOpacity={0} />
            </linearGradient>
          </defs>
          <CartesianGrid
            stroke={gridStroke}
            vertical={false}
            strokeDasharray="3 4"
          />
          <XAxis
            dataKey="date"
            stroke={axisColor}
            fontSize={11}
            tickLine={false}
            axisLine={false}
          />
          <YAxis
            domain={[0, (maximum: number) => Math.max(100000, maximum)]}
            allowDecimals={false}
            stroke={axisColor}
            fontSize={10}
            tickLine={false}
            axisLine={false}
            tickFormatter={(v) => (v >= 1e6 ? v / 1e6 + "jt" : v / 1000 + "rb")}
          />
          <Tooltip
            contentStyle={{
              background: isLight ? "#ffffff" : "#17171b",
              border: `1px solid ${isLight ? "#cbd5e1" : "#35353c"}`,
              borderRadius: 10,
              fontSize: 12,
              color: isLight ? "#0f172a" : "#f4f4f5",
              boxShadow: isLight
                ? "0 8px 24px rgba(15, 23, 42, 0.08)"
                : "0 8px 24px rgba(0,0,0,0.45)",
            }}
            formatter={(v, name) => [
              money(Number(v)),
              name === "omzet" ? "Omzet" : "Laba kotor",
            ]}
          />
          <Area
            type="monotone"
            dataKey="omzet"
            stroke={omzetStroke}
            fill="url(#labaOmzetFill)"
            strokeWidth={2.2}
          />
          <Area
            type="monotone"
            dataKey="laba"
            stroke={labaStroke}
            fill="url(#labaProfitFill)"
            strokeWidth={2.2}
          />
        </AreaChart>
      </ResponsiveContainer>
    </div>
  );
}
