"use client";
import React from "react";

// A small line chart without any library. series: [{ name, color, points: [number | null] }], labels: [text].
// Values are percentages (0 to 100). A gap (null) breaks the line.
const TrendChart = ({ labels, series, height = 180 }) => {
  const W = 560;
  const H = height;
  const pad = { l: 34, r: 12, t: 12, b: 26 };
  const n = labels.length;
  if (n === 0) return null;
  const x = (i) => pad.l + (n === 1 ? (W - pad.l - pad.r) / 2 : (i * (W - pad.l - pad.r)) / (n - 1));
  const y = (v) => pad.t + ((100 - v) * (H - pad.t - pad.b)) / 100;

  const pathOf = (points) => {
    let d = "";
    let pen = false;
    points.forEach((v, i) => {
      if (v === null || v === undefined) {
        pen = false;
        return;
      }
      d += `${pen ? "L" : "M"}${x(i).toFixed(1)} ${y(v).toFixed(1)} `;
      pen = true;
    });
    return d.trim();
  };

  return (
    <div>
      <svg viewBox={`0 0 ${W} ${H}`} className="w-full" role="img" aria-label="Marks trend in percent">
        {[0, 25, 50, 75, 100].map((g) => (
          <g key={g}>
            <line x1={pad.l} x2={W - pad.r} y1={y(g)} y2={y(g)} stroke="#e7e5e4" strokeDasharray={g === 0 ? "" : "3 3"} />
            <text x={pad.l - 6} y={y(g) + 3} textAnchor="end" fontSize="10" fill="#78716c">
              {g}%
            </text>
          </g>
        ))}
        {labels.map((l, i) => (
          <text key={i} x={x(i)} y={H - 8} textAnchor="middle" fontSize="10" fill="#78716c">
            {l}
          </text>
        ))}
        {series.map((s) => (
          <g key={s.name}>
            <path d={pathOf(s.points)} fill="none" stroke={s.color} strokeWidth={s.dashed ? 1.5 : 2.5} strokeDasharray={s.dashed ? "5 4" : ""} />
            {!s.dashed &&
              s.points.map((v, i) =>
                v === null || v === undefined ? null : (
                  <circle key={i} cx={x(i)} cy={y(v)} r="3.5" fill={s.color}>
                    <title>{`${labels[i]}: ${v}%`}</title>
                  </circle>
                ),
              )}
          </g>
        ))}
      </svg>
      <div className="mt-1 flex flex-wrap gap-4 text-xs text-slate-600">
        {series.map((s) => (
          <span key={s.name} className="inline-flex items-center gap-1.5">
            <span className="inline-block h-0.5 w-5" style={{ background: s.color }} />
            {s.name}
          </span>
        ))}
      </div>
    </div>
  );
};

export default TrendChart;
