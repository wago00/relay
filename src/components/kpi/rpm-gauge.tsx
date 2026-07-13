"use client";

import { PieChart, Pie, Cell, ResponsiveContainer } from "recharts";

interface RpmGaugeProps {
  liveRpm: number;
  rpmLimit: number | null;
  peakRpm: number;
  avgRpm: number;
}

function getGaugeColor(ratio: number): string {
  if (ratio >= 0.9) return "#ef4444";
  if (ratio >= 0.7) return "#eab308";
  return "#22c55e";
}

export function RpmGauge({ liveRpm, rpmLimit, peakRpm, avgRpm }: RpmGaugeProps) {
  const max = rpmLimit ?? Math.max(peakRpm, liveRpm, 1);
  const ratio = Math.min(liveRpm / max, 1);
  const color = getGaugeColor(ratio);

  const data = [
    { name: "used", value: ratio },
    { name: "remaining", value: 1 - ratio },
  ];

  return (
    <div className="flex flex-col items-center">
      <div className="relative h-40 w-full">
        <ResponsiveContainer width="100%" height="100%">
          <PieChart>
            <Pie
              data={data}
              startAngle={180}
              endAngle={0}
              innerRadius="65%"
              outerRadius="90%"
              dataKey="value"
              stroke="none"
            >
              <Cell fill={color} />
              <Cell fill="#e4e4e7" />
            </Pie>
          </PieChart>
        </ResponsiveContainer>
        <div className="absolute inset-0 flex flex-col items-center justify-end pb-2">
          <span className="text-3xl font-bold">{liveRpm}</span>
          <span className="text-xs text-zinc-500">RPM live</span>
        </div>
      </div>
      <div className="mt-2 grid w-full grid-cols-3 gap-2 text-center text-xs text-zinc-500">
        <div>
          <p className="font-medium text-zinc-900 dark:text-zinc-100">{peakRpm}</p>
          <p>Peak</p>
        </div>
        <div>
          <p className="font-medium text-zinc-900 dark:text-zinc-100">{avgRpm}</p>
          <p>Avg</p>
        </div>
        <div>
          <p className="font-medium text-zinc-900 dark:text-zinc-100">{rpmLimit ?? "—"}</p>
          <p>Limit</p>
        </div>
      </div>
    </div>
  );
}
