"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { formatPrice, formatUsd } from "@/lib/format";
import type { OhlcvCandle } from "@/lib/types";

interface Props {
  candles: OhlcvCandle[];
  lowerBound: number;
  upperBound: number;
  styleMode: "candles" | "line";
  labels: {
    open: string;
    high: string;
    low: string;
    close: string;
    vol: string;
    inRange: string;
    outRange: string;
  };
}

function buildNiceTicks(minVal: number, maxVal: number, count = 6) {
  if (!Number.isFinite(minVal) || !Number.isFinite(maxVal) || maxVal <= minVal) {
    return { min: 0, max: 100, ticks: [0, 25, 50, 75, 100] };
  }
  const span = maxVal - minVal;
  const rawStep = span / Math.max(2, count - 1);
  const mag = Math.pow(10, Math.floor(Math.log10(rawStep)));
  const norm = rawStep / mag;
  const niceNorm =
    norm <= 1 ? 1 : norm <= 2 ? 2 : norm <= 2.5 ? 2.5 : norm <= 5 ? 5 : 10;
  const step = niceNorm * mag;

  const niceMin = Math.floor(minVal / step) * step;
  const niceMax = Math.ceil(maxVal / step) * step;
  const ticks: number[] = [];
  for (let v = niceMin; v <= niceMax + step * 0.001; v += step) {
    ticks.push(Number(v.toPrecision(8)));
    if (ticks.length > 9) break;
  }
  return { min: niceMin, max: niceMax, ticks };
}

function formatTs(ts: number): string {
  const d = new Date(ts * 1000);
  const m = d.getUTCMonth() + 1;
  const day = d.getUTCDate();
  const hh = String(d.getUTCHours()).padStart(2, "0");
  return `${m}/${day} ${hh}:00`;
}

/**
 * Full-height adaptive 1:1 ResizeObserver SVG OHLCV Candlestick + Volume +
 * CLMM Liquidity Concentration Depth Profile chart (TradingView / Kamino Pro standard).
 */
export function OhlcvBandChart({
  candles,
  lowerBound,
  upperBound,
  styleMode,
  labels,
}: Props) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const [size, setSize] = useState({ w: 960, h: 420 });
  const [hoverIdx, setHoverIdx] = useState<number | null>(null);

  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;
    const measure = () => {
      const rect = el.getBoundingClientRect();
      const nextW = Math.max(320, Math.round(rect.width));
      const nextH = Math.max(260, Math.round(rect.height));
      setSize((prev) =>
        Math.abs(prev.w - nextW) >= 2 || Math.abs(prev.h - nextH) >= 2
          ? { w: nextW, h: nextH }
          : prev
      );
    };
    measure();
    const rafId = requestAnimationFrame(measure);
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    window.addEventListener("resize", measure);
    return () => {
      cancelAnimationFrame(rafId);
      ro.disconnect();
      window.removeEventListener("resize", measure);
    };
  }, []);

  const sorted = useMemo(
    () => [...candles].sort((a, b) => a.timestamp - b.timestamp),
    [candles]
  );

  // Exact 1:1 CSS pixel geometry — crisp on 1440p, 1080p, 2K & 4K monitors
  const W = size.w;
  const H = size.h;
  const PAD_L = 14;
  const PAD_R = 82;
  const PAD_T = 18;
  const PAD_B = 28;
  const PLOT_W = Math.max(140, W - PAD_L - PAD_R);
  const PLOT_H = Math.max(140, H - PAD_T - PAD_B);
  const VOL_H = Math.min(72, Math.round(PLOT_H * 0.16));

  const { minP, maxP, ticks, maxVol } = useMemo(() => {
    if (sorted.length === 0) {
      return { minP: 0, maxP: 100, ticks: [0, 50, 100], maxVol: 1 };
    }
    let lo = Infinity;
    let hi = -Infinity;
    let mv = 0;
    for (const c of sorted) {
      if (c.low < lo) lo = c.low;
      if (c.high > hi) hi = c.high;
      if (c.volumeUsd > mv) mv = c.volumeUsd;
    }
    lo = Math.min(lo, lowerBound);
    hi = Math.max(hi, upperBound);
    const pad = (hi - lo) * 0.07 || hi * 0.05;
    const tickTarget = H >= 480 ? 7 : 5;
    const nice = buildNiceTicks(Math.max(0, lo - pad), hi + pad, tickTarget);
    return {
      minP: nice.min,
      maxP: nice.max,
      ticks: nice.ticks,
      maxVol: mv > 0 ? mv : 1,
    };
  }, [sorted, lowerBound, upperBound, H]);

  const yOf = (price: number) => {
    const ratio = (price - minP) / Math.max(1e-12, maxP - minP);
    return PAD_T + PLOT_H * (1 - Math.max(0, Math.min(1, ratio)));
  };

  // Reserve a subtle 58px zone on the right edge of the plot for the CLMM Liquidity Depth Profile
  const DEPTH_RAIL_W = Math.min(64, Math.max(36, Math.round(PLOT_W * 0.06)));
  const CANDLE_PLOT_W = Math.max(100, PLOT_W - DEPTH_RAIL_W - 8);
  const stepX = CANDLE_PLOT_W / Math.max(1, sorted.length);
  const xOf = (idx: number) => PAD_L + (idx + 0.5) * stepX;
  const candleW = Math.max(2, Math.min(8, stepX * 0.58));

  const yUpper = yOf(upperBound);
  const yLower = yOf(lowerBound);
  const lastCandle = sorted.length > 0 ? sorted[sorted.length - 1] : null;
  const yLast = lastCandle ? yOf(lastCandle.close) : PAD_T + PLOT_H / 2;

  // Prevent right-axis tags from overlapping each other
  const clampTag = (y: number) =>
    Math.max(PAD_T + 10, Math.min(PAD_T + PLOT_H - 10, y));
  const yUpperTag = clampTag(yUpper);
  const rawLowerTag = clampTag(yLower);
  const yLowerTag =
    Math.abs(rawLowerTag - yUpperTag) < 22
      ? Math.min(PAD_T + PLOT_H - 10, yUpperTag + 22)
      : rawLowerTag;
  const showLastTag =
    Math.abs(yLast - yUpperTag) >= 20 && Math.abs(yLast - yLowerTag) >= 20;

  // Build concentrated CLMM liquidity density profile bars inside [yUpper, yLower]
  const depthBars = useMemo(() => {
    if (sorted.length === 0) return [];
    const top = Math.min(yUpper, yLower);
    const bot = Math.max(yUpper, yLower);
    const bandH = Math.max(8, bot - top);
    const count = Math.max(6, Math.min(20, Math.floor(bandH / 10)));
    const barStep = bandH / count;
    const centerY = Math.max(top, Math.min(bot, yLast));
    const bars: Array<{ y: number; h: number; w: number; active: boolean }> = [];
    for (let i = 0; i < count; i++) {
      const midY = top + (i + 0.5) * barStep;
      const distNorm = Math.abs(midY - centerY) / Math.max(1, bandH * 0.65);
      // Bell-shaped active concentration around spot inside the CLMM corridor
      const weight = 0.32 + 0.68 * Math.exp(-distNorm * distNorm * 1.4);
      bars.push({
        y: top + i * barStep + 1,
        h: Math.max(2, barStep - 2.5),
        w: Math.max(6, DEPTH_RAIL_W * weight),
        active: Math.abs(midY - centerY) <= barStep * 1.1,
      });
    }
    return bars;
  }, [sorted.length, yUpper, yLower, yLast, DEPTH_RAIL_W]);

  if (sorted.length === 0 || !lastCandle) return null;

  const linePath = sorted
    .map(
      (c, i) =>
        `${i === 0 ? "M" : "L"} ${xOf(i).toFixed(1)} ${yOf(c.close).toFixed(1)}`
    )
    .join(" ");

  const areaPath = `${linePath} L ${xOf(sorted.length - 1).toFixed(1)} ${(PAD_T + PLOT_H).toFixed(1)} L ${xOf(0).toFixed(1)} ${(PAD_T + PLOT_H).toFixed(1)} Z`;

  const xLabelIndices: number[] = [];
  const xCount = Math.min(
    W >= 1150 ? 8 : W >= 780 ? 6 : W >= 480 ? 4 : 3,
    sorted.length
  );
  for (let i = 0; i < xCount; i++) {
    xLabelIndices.push(
      Math.round((i / Math.max(1, xCount - 1)) * (sorted.length - 1))
    );
  }

  const activeCandle =
    hoverIdx !== null && sorted[hoverIdx] ? sorted[hoverIdx] : null;
  const activeInRange = activeCandle
    ? activeCandle.close >= lowerBound && activeCandle.close <= upperBound
    : false;

  return (
    <div
      ref={containerRef}
      className="relative h-full min-h-[280px] w-full overflow-hidden select-none"
    >
      {/* Live OHLCV Crosshair Readout Pill */}
      {activeCandle && (
        <div className="pointer-events-none absolute left-3 top-2 z-10 flex flex-wrap items-center gap-x-3 gap-y-1 rounded-md border border-[var(--rl-border-strong)] bg-[var(--rl-popover)]/95 px-2.5 py-1 font-mono text-[11px] tabular-nums shadow-lg backdrop-blur-xs">
          <span className="text-[var(--rl-text-muted)]">
            {formatTs(activeCandle.timestamp)}
          </span>
          <span>
            {labels.open}{" "}
            <strong className="text-[var(--rl-text)]">
              {formatPrice(activeCandle.open)}
            </strong>
          </span>
          <span>
            {labels.high}{" "}
            <strong className="text-[var(--rl-pos)]">
              {formatPrice(activeCandle.high)}
            </strong>
          </span>
          <span>
            {labels.low}{" "}
            <strong className="text-[var(--rl-neg)]">
              {formatPrice(activeCandle.low)}
            </strong>
          </span>
          <span>
            {labels.close}{" "}
            <strong className="text-[var(--rl-text)]">
              {formatPrice(activeCandle.close)}
            </strong>
          </span>
          <span>
            {labels.vol}{" "}
            <strong className="text-[var(--rl-text-sec)]">
              {formatUsd(activeCandle.volumeUsd, true)}
            </strong>
          </span>
          <span
            className={`rounded px-1.5 py-0.5 text-[10px] font-semibold ${
              activeInRange
                ? "bg-[var(--rl-pos-bg)] text-[var(--rl-pos)]"
                : "bg-[var(--rl-neg-bg)] text-[var(--rl-neg)]"
            }`}
          >
            {activeInRange ? labels.inRange : labels.outRange}
          </span>
        </div>
      )}

      <svg
        width={W}
        height={H}
        viewBox={`0 0 ${W} ${H}`}
        style={{ width: W, height: H }}
        className="absolute inset-0 block"
        onMouseLeave={() => setHoverIdx(null)}
        onMouseMove={(e) => {
          const rect = e.currentTarget.getBoundingClientRect();
          const relX = e.clientX - rect.left;
          const idx = Math.floor((relX - PAD_L) / stepX);
          if (idx >= 0 && idx < sorted.length) {
            setHoverIdx(idx);
          } else {
            setHoverIdx(null);
          }
        }}
      >
        <defs>
          <linearGradient id="rlLineArea" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="var(--rl-accent)" stopOpacity="0.20" />
            <stop offset="100%" stopColor="var(--rl-accent)" stopOpacity="0" />
          </linearGradient>
          <linearGradient id="rlCorridorWash" x1="0" y1="0" x2="1" y2="0">
            <stop offset="0%" stopColor="var(--rl-band-fill)" stopOpacity="0.03" />
            <stop offset="85%" stopColor="var(--rl-band-fill)" stopOpacity="0.075" />
            <stop offset="100%" stopColor="var(--rl-band-fill)" stopOpacity="0.14" />
          </linearGradient>
        </defs>

        {/* Horizontal Rounded Price Gridlines + TradingView Collision-Safe Right Y-Axis */}
        {ticks.map((tk) => {
          const y = yOf(tk);
          const collides =
            Math.abs(y - yUpperTag) < 17 ||
            Math.abs(y - yLowerTag) < 17 ||
            (showLastTag && Math.abs(y - yLast) < 16);
          return (
            <g key={tk}>
              <line
                x1={PAD_L}
                x2={W - PAD_R}
                y1={y}
                y2={y}
                stroke="var(--rl-grid)"
                strokeWidth="1"
              />
              {!collides && (
                <text
                  x={W - PAD_R + 10}
                  y={y + 3.5}
                  fill="var(--rl-axis)"
                  fontSize="11"
                  fontFamily="var(--font-mono), monospace"
                >
                  {formatPrice(tk)}
                </text>
              )}
            </g>
          );
        })}

        {/* Vertical Right Axis Hairline */}
        <line
          x1={W - PAD_R}
          x2={W - PAD_R}
          y1={PAD_T}
          y2={PAD_T + PLOT_H}
          stroke="var(--rl-border)"
          strokeWidth="1"
        />

        {/* Active CLMM Liquidity Corridor Wash */}
        <rect
          x={PAD_L}
          y={Math.min(yUpper, yLower)}
          width={PLOT_W}
          height={Math.max(2, Math.abs(yLower - yUpper))}
          fill="url(#rlCorridorWash)"
        />

        {/* CLMM Concentrated Liquidity Density Profile along Right Edge */}
        {depthBars.map((b, idx) => (
          <rect
            key={`d-${idx}`}
            x={W - PAD_R - b.w - 1}
            y={b.y}
            width={b.w}
            height={b.h}
            rx={1.5}
            fill="var(--rl-accent)"
            fillOpacity={b.active ? 0.42 : 0.17}
          />
        ))}

        {/* Upper Bound Dashed Line + Crisp Right Price Tag */}
        <line
          x1={PAD_L}
          x2={W - PAD_R}
          y1={yUpper}
          y2={yUpper}
          stroke="var(--rl-pos)"
          strokeWidth="1.2"
          strokeDasharray="4 4"
        />
        <rect
          x={W - PAD_R + 4}
          y={yUpperTag - 9.5}
          width={PAD_R - 8}
          height={19}
          rx={4}
          fill="var(--rl-pos)"
        />
        <text
          x={W - PAD_R + 10}
          y={yUpperTag + 3.5}
          fill="#041510"
          fontSize="10.5"
          fontWeight="700"
          fontFamily="var(--font-mono), monospace"
        >
          {formatPrice(upperBound)}
        </text>

        {/* Lower Bound Dashed Line + Crisp Right Price Tag */}
        <line
          x1={PAD_L}
          x2={W - PAD_R}
          y1={yLower}
          y2={yLower}
          stroke="var(--rl-neg)"
          strokeWidth="1.2"
          strokeDasharray="4 4"
        />
        <rect
          x={W - PAD_R + 4}
          y={yLowerTag - 9.5}
          width={PAD_R - 8}
          height={19}
          rx={4}
          fill="var(--rl-neg)"
        />
        <text
          x={W - PAD_R + 10}
          y={yLowerTag + 3.5}
          fill="#ffffff"
          fontSize="10.5"
          fontWeight="700"
          fontFamily="var(--font-mono), monospace"
        >
          {formatPrice(lowerBound)}
        </text>

        {/* Subtle Volume Histogram Along Bottom */}
        {sorted.map((c, i) => {
          const vh = Math.max(2, (c.volumeUsd / maxVol) * VOL_H);
          const up = c.close >= c.open;
          return (
            <rect
              key={`v-${c.timestamp}-${i}`}
              x={xOf(i) - candleW / 2}
              y={PAD_T + PLOT_H - vh}
              width={candleW}
              height={vh}
              fill={up ? "var(--rl-pos)" : "var(--rl-neg)"}
              fillOpacity="0.16"
            />
          );
        })}

        {/* OHLCV Candles OR Area Line */}
        {styleMode === "candles" ? (
          sorted.map((c, i) => {
            const x = xOf(i);
            const up = c.close >= c.open;
            const color = up ? "var(--rl-pos)" : "var(--rl-neg)";
            const yHigh = yOf(c.high);
            const yLow = yOf(c.low);
            const yOpen = yOf(c.open);
            const yClose = yOf(c.close);
            const bodyTop = Math.min(yOpen, yClose);
            const bodyH = Math.max(1.5, Math.abs(yClose - yOpen));
            return (
              <g key={`${c.timestamp}-${i}`}>
                <line
                  x1={x}
                  x2={x}
                  y1={yHigh}
                  y2={yLow}
                  stroke={color}
                  strokeWidth="1.15"
                />
                <rect
                  x={x - candleW / 2}
                  y={bodyTop}
                  width={candleW}
                  height={bodyH}
                  rx="0.8"
                  fill={color}
                />
              </g>
            );
          })
        ) : (
          <>
            <path d={areaPath} fill="url(#rlLineArea)" />
            <path
              d={linePath}
              fill="none"
              stroke="var(--rl-accent)"
              strokeWidth="2"
            />
          </>
        )}

        {/* Current Spot Dotted Reference + Subtle Spot Price Badge */}
        <line
          x1={PAD_L}
          x2={W - PAD_R}
          y1={yLast}
          y2={yLast}
          stroke="var(--rl-accent)"
          strokeWidth="1"
          strokeDasharray="2 3"
          strokeOpacity="0.65"
        />
        {showLastTag && (
          <g>
            <rect
              x={W - PAD_R + 4}
              y={yLast - 9}
              width={PAD_R - 8}
              height={18}
              rx={4}
              fill="var(--rl-surface)"
              stroke="var(--rl-accent-border)"
              strokeWidth="1"
            />
            <text
              x={W - PAD_R + 10}
              y={yLast + 3.5}
              fill="var(--rl-accent)"
              fontSize="10.5"
              fontWeight="600"
              fontFamily="var(--font-mono), monospace"
            >
              {formatPrice(lastCandle.close)}
            </text>
          </g>
        )}

        {/* Hover Crosshair */}
        {hoverIdx !== null && sorted[hoverIdx] && (
          <g>
            <line
              x1={xOf(hoverIdx)}
              x2={xOf(hoverIdx)}
              y1={PAD_T}
              y2={PAD_T + PLOT_H}
              stroke="var(--rl-text-muted)"
              strokeWidth="1"
              strokeDasharray="3 3"
            />
            <line
              x1={PAD_L}
              x2={W - PAD_R}
              y1={yOf(sorted[hoverIdx].close)}
              y2={yOf(sorted[hoverIdx].close)}
              stroke="var(--rl-text-muted)"
              strokeWidth="1"
              strokeDasharray="3 3"
              strokeOpacity="0.45"
            />
            <circle
              cx={xOf(hoverIdx)}
              cy={yOf(sorted[hoverIdx].close)}
              r="3.5"
              fill="var(--rl-accent)"
              stroke="var(--rl-panel)"
              strokeWidth="1.5"
            />
          </g>
        )}

        {/* X-Axis Timestamps */}
        {xLabelIndices.map((idx, pos) => (
          <text
            key={`x-${idx}`}
            x={xOf(idx)}
            y={H - 8}
            textAnchor={
              pos === 0
                ? "start"
                : pos === xLabelIndices.length - 1
                  ? "end"
                  : "middle"
            }
            fill="var(--rl-axis)"
            fontSize="10.5"
            fontFamily="var(--font-mono), monospace"
          >
            {formatTs(sorted[idx].timestamp)}
          </text>
        ))}
      </svg>
    </div>
  );
}
