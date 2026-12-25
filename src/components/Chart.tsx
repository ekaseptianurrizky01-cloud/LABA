"use client";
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
  const data = Array.from({ length: 7 }, (_, i) => {
    const d = new Date();
    d.setDate(d.getDate() - 6 + i);
    const key = new Intl.DateTimeFormat("en-CA", {
      timeZone: "Asia/Jakarta",
    }).format(d);
    const daySales = sales.filter(
      (s) => s.status === "paid" && s.business_day === key,
    );
    return {
      date: new Intl.DateTimeFormat("id-ID", {
        timeZone: "Asia/Jakarta",
        day: "numeric",
        month: "short",
      }).format(d),
      omzet: daySales.reduce((a, s) => a + s.total, 0),
      laba: daySales.reduce((a, s) => a + s.profit, 0),
    };
  });

  return (
    <div style={{ height: 265, width: "100%" }}>
      <ResponsiveContainer width="100%" height="100%">
        <AreaChart
          data={data}
          margin={{ left: 0, right: 14, top: 12, bottom: 0 }}
        >
          <defs>
            <linearGradient id="omzetFill" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="var(--accent)" stopOpacity={0.35} />
              <stop
                offset="100%"
                stopColor="var(--accent)"
                stopOpacity={0.02}
              />
            </linearGradient>
            <linearGradient id="labaFill" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="var(--success)" stopOpacity={0.28} />
              <stop
                offset="100%"
                stopColor="var(--success)"
                stopOpacity={0.02}
              />
            </linearGradient>
          </defs>
          <CartesianGrid stroke="var(--chart-grid)" vertical={false} />
          <XAxis dataKey="date" stroke="var(--chart-axis)" fontSize={11} />
          <YAxis
            domain={[0, (maximum: number) => Math.max(100000, maximum)]}
            allowDecimals={false}
            stroke="var(--chart-axis)"
            fontSize={10}
            tickFormatter={(v) =>
              v >= 1_000_000
                ? `${(v / 1_000_000).toFixed(1).replace(/\.0$/, "")}jt`
                : `${v / 1000}rb`
            }
          />
          <Tooltip
            contentStyle={{
              background: "var(--tooltip-bg)",
              border: "1px solid var(--tooltip-border)",
              borderRadius: 10,
              fontSize: 12,
              color: "var(--text)",
            }}
            formatter={(value, name) => [
              money(Number(value ?? 0)),
              name === "omzet" ? "Omzet" : "Laba kotor",
            ]}
          />
          <Area
            type="monotone"
            dataKey="omzet"
            stroke="var(--accent)"
            fill="url(#omzetFill)"
            strokeWidth={2.2}
          />
          <Area
            type="monotone"
            dataKey="laba"
            stroke="var(--success)"
            fill="url(#labaFill)"
            strokeWidth={2.2}
          />
        </AreaChart>
      </ResponsiveContainer>
    </div>
  );
}
