"use client";

import { useMemo } from "react";
import {
  AlertTriangle,
  ExternalLink,
  RefreshCw,
  RotateCcw,
  ShieldCheck,
  Sparkles,
  Trash2,
} from "lucide-react";
import { evaluatePaperPosition } from "@/lib/clmm-math";
import { formatPct, formatPrice, formatUsd } from "@/lib/format";
import { RL_DICT, type Locale } from "@/lib/i18n";
import type { PaperPosition } from "@/lib/types";

interface MarkMap {
  [poolAddress: string]: {
    priceUsd: number;
    reserveUsd: number;
    volume24hUsd: number;
  };
}

interface Props {
  locale: Locale;
  cashUsd: number;
  positions: PaperPosition[];
  marks: MarkMap;
  marking: boolean;
  onRefreshMarks: () => void;
  onClosePosition: (id: string, realizedUsd: number) => void;
  onResetTreasury: () => void;
  onLoadSamplePortfolio: () => void;
}

export function PaperDeskPanel({
  locale,
  cashUsd,
  positions,
  marks,
  marking,
  onRefreshMarks,
  onClosePosition,
  onResetTreasury,
  onLoadSamplePortfolio,
}: Props) {
  const t = RL_DICT[locale];

  const evaluated = useMemo(() => {
    const nowMs = Date.now();
    return positions.map((pos) => {
      const liveMark = marks[pos.poolAddress];
      const ev = evaluatePaperPosition(pos, liveMark?.priceUsd, nowMs);
      let statusAlert: string | null = null;
      if (ev.alertType === "below-range") {
        statusAlert =
          locale === "zh"
            ? "已跌破区间下界（100% 转为 Base 币，停止赚取手续费）"
            : locale === "ja"
              ? "レンジ下限割れ（100% Base 保有・手数料停止）"
              : locale === "ko"
                ? "구간 하단 이탈 (100% Base 전환 · 수수료 중단)"
                : locale === "es"
                  ? "FUERA DE RANGO (Bajo límite inferior — 100% Base)"
                  : "OUT OF RANGE (Below Lower Bound — 100% Base)";
      } else if (ev.alertType === "above-range") {
        statusAlert =
          locale === "zh"
            ? "已突破区间上界（100% 转为 Quote 币，停止赚取手续费）"
            : locale === "ja"
              ? "レンジ上限突破（100% Quote 保有・手数料停止）"
              : locale === "ko"
                ? "구간 상단 돌파 (100% Quote 전환 · 수수료 중단)"
                : locale === "es"
                  ? "FUERA DE RANGO (Sobre límite superior — 100% Quote)"
                  : "OUT OF RANGE (Above Upper Bound — 100% Quote)";
      } else if (ev.alertType === "sl-hit" && pos.stopLossPrice) {
        statusAlert =
          locale === "zh"
            ? `已击穿止损线（${formatPrice(pos.stopLossPrice)}）`
            : locale === "ja"
              ? `損切りライン到達（${formatPrice(pos.stopLossPrice)}）`
              : locale === "ko"
                ? `손절선 이탈 (${formatPrice(pos.stopLossPrice)})`
                : locale === "es"
                  ? `STOP-LOSS ALCANZADO (${formatPrice(pos.stopLossPrice)})`
                  : `STOP-LOSS BREACHED (${formatPrice(pos.stopLossPrice)})`;
      } else if (ev.alertType === "tp-hit" && pos.takeProfitPrice) {
        statusAlert =
          locale === "zh"
            ? `已触达止盈目标（${formatPrice(pos.takeProfitPrice)}）`
            : locale === "ja"
              ? `利確目標到達（${formatPrice(pos.takeProfitPrice)}）`
              : locale === "ko"
                ? `익절 목표 도달 (${formatPrice(pos.takeProfitPrice)})`
                : locale === "es"
                  ? `TAKE-PROFIT ALCANZADO (${formatPrice(pos.takeProfitPrice)})`
                  : `TAKE-PROFIT REACHED (${formatPrice(pos.takeProfitPrice)})`;
      }

      return {
        pos,
        currentPrice: ev.currentPrice,
        currentValueUsd: ev.currentValueUsd,
        pnlUsd: ev.pnlUsd,
        pnlPct: ev.pnlPct,
        statusAlert,
      };
    });
  }, [positions, marks, locale]);

  const deployedValueUsd = evaluated.reduce((s, x) => s + x.currentValueUsd, 0);
  const lpDeployedUsd = evaluated
    .filter((x) => x.pos.mode === "clmm-lp")
    .reduce((s, x) => s + x.currentValueUsd, 0);
  const spotDeployedUsd = evaluated
    .filter((x) => x.pos.mode === "spot-long")
    .reduce((s, x) => s + x.currentValueUsd, 0);
  const totalEquityUsd = cashUsd + deployedValueUsd;
  const totalPnlUsd = totalEquityUsd - 100_000;
  const totalPnlPct = (totalPnlUsd / 100_000) * 100;
  const activeAlertsCount = evaluated.filter((x) => x.statusAlert).length;

  return (
    <section className="divide-y divide-[var(--rl-border)]">
      {/* Portfolio Header & Auto-Mark Indicator */}
      <div className="bg-[var(--rl-panel)]">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--rl-border)] px-5 py-3.5">
          <div>
            <h2 className="text-sm font-bold text-[var(--rl-text)]">
              {t.paperTitle}
            </h2>
            <p className="text-[11px] text-[var(--rl-text-sec)]">{t.paperSub}</p>
          </div>
          <div className="flex items-center gap-2">
            <span className="inline-flex items-center gap-1.5 rounded border border-[var(--rl-border)] bg-[var(--rl-surface)] px-2.5 py-1 font-mono text-[11px] text-[var(--rl-text-sec)]">
              <span className="h-1.5 w-1.5 rounded-full bg-[var(--rl-pos)] animate-pulse" />
              {t.markLive}
            </span>
            <button
              type="button"
              onClick={onRefreshMarks}
              disabled={marking}
              aria-label="Refresh live prices"
              className="inline-flex h-7 w-7 items-center justify-center rounded border border-[var(--rl-border)] bg-[var(--rl-surface)] text-[var(--rl-text-sec)] hover:text-[var(--rl-text)] disabled:opacity-50 cursor-pointer"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${marking ? "animate-spin" : ""}`} />
            </button>
            {(positions.length > 0 || Math.abs(cashUsd - 100_000) > 0.01) && (
              <button
                type="button"
                onClick={onResetTreasury}
                title={t.reset}
                aria-label={t.reset}
                className="inline-flex h-7 w-7 items-center justify-center rounded border border-[var(--rl-border)] bg-[var(--rl-surface)] text-[var(--rl-text-muted)] hover:text-[var(--rl-neg)] cursor-pointer"
              >
                <RotateCcw className="h-3.5 w-3.5" />
              </button>
            )}
          </div>
        </div>

        <div className="grid grid-cols-2 divide-x divide-y divide-[var(--rl-border)] sm:grid-cols-4 sm:divide-y-0 font-mono tabular-nums">
          <div className="px-5 py-4">
            <div className="font-sans text-[10px] uppercase tracking-wider text-[var(--rl-text-muted)]">
              {t.totalEquity}
            </div>
            <div className="mt-1 text-xl font-bold text-[var(--rl-text)]">
              {formatUsd(totalEquityUsd)}
            </div>
          </div>
          <div className="px-5 py-4">
            <div className="font-sans text-[10px] uppercase tracking-wider text-[var(--rl-text-muted)]">
              {t.availCashCol}
            </div>
            <div className="mt-1 text-xl font-bold text-[var(--rl-accent)]">
              {formatUsd(cashUsd)}
            </div>
          </div>
          <div className="px-5 py-4">
            <div className="font-sans text-[10px] uppercase tracking-wider text-[var(--rl-text-muted)]">
              {t.netPnl}
            </div>
            <div
              className={`mt-1 text-xl font-bold ${
                totalPnlUsd >= 0 ? "text-[var(--rl-pos)]" : "text-[var(--rl-neg)]"
              }`}
            >
              {totalPnlUsd >= 0 ? "+" : ""}
              {formatUsd(totalPnlUsd)}{" "}
              <span className="text-xs font-medium">
                ({formatPct(totalPnlPct)})
              </span>
            </div>
          </div>
          <div className="px-5 py-4">
            <div className="font-sans text-[10px] uppercase tracking-wider text-[var(--rl-text-muted)]">
              {t.riskGuard}
            </div>
            <div className="mt-1.5 flex items-center gap-1.5 font-sans text-xs font-bold">
              {activeAlertsCount > 0 ? (
                <>
                  <AlertTriangle className="h-4 w-4 text-[var(--rl-warn)]" />
                  <span className="text-[var(--rl-warn)]">
                    {activeAlertsCount} {t.activeAlerts}
                  </span>
                </>
              ) : (
                <>
                  <ShieldCheck className="h-4 w-4 text-[var(--rl-pos)]" />
                  <span className="text-[var(--rl-pos)]">{t.nominal}</span>
                </>
              )}
            </div>
          </div>
        </div>

        {totalEquityUsd > 0 && (
          <div className="border-t border-[var(--rl-border)] bg-[var(--rl-surface)]/55 px-5 py-3">
            <div className="flex flex-wrap items-center justify-between gap-2 font-mono text-[11px] tabular-nums">
              <span className="font-sans text-[10px] font-semibold uppercase tracking-wider text-[var(--rl-text-muted)]">
                {t.allocation}
              </span>
              <div className="flex flex-wrap items-center gap-4">
                <span className="inline-flex items-center gap-1.5 text-[var(--rl-accent)]">
                  <span className="h-2 w-2 rounded-full bg-[var(--rl-accent)]" />
                  CLMM LP {((lpDeployedUsd / totalEquityUsd) * 100).toFixed(1)}%
                </span>
                <span className="inline-flex items-center gap-1.5 text-[var(--rl-pos)]">
                  <span className="h-2 w-2 rounded-full bg-[var(--rl-pos)]" />
                  Spot {((spotDeployedUsd / totalEquityUsd) * 100).toFixed(1)}%
                </span>
                <span className="inline-flex items-center gap-1.5 text-[var(--rl-text-muted)]">
                  <span className="h-2 w-2 rounded-full bg-[var(--rl-border-strong)]" />
                  {t.cash} {((cashUsd / totalEquityUsd) * 100).toFixed(1)}%
                </span>
              </div>
            </div>
            <div className="mt-2 flex h-1.5 w-full overflow-hidden rounded-full bg-[var(--rl-border)]">
              <div
                className="h-full bg-[var(--rl-accent)]"
                style={{ width: `${(lpDeployedUsd / totalEquityUsd) * 100}%` }}
              />
              <div
                className="h-full bg-[var(--rl-pos)]"
                style={{ width: `${(spotDeployedUsd / totalEquityUsd) * 100}%` }}
              />
            </div>
          </div>
        )}
      </div>

      {/* Positions List */}
      {evaluated.length === 0 ? (
        <div className="bg-[var(--rl-panel)] p-12 text-center space-y-3">
          <div className="text-sm font-semibold text-[var(--rl-text)]">
            {t.noPosTitle}
          </div>
          <p className="mx-auto max-w-md text-xs text-[var(--rl-text-sec)]">
            {t.noPosSub}
          </p>
          <button
            type="button"
            onClick={onLoadSamplePortfolio}
            className="inline-flex items-center gap-1.5 rounded-md border border-[var(--rl-border-strong)] bg-[var(--rl-surface)] px-3.5 py-2 text-xs font-semibold text-[var(--rl-text)] hover:border-[var(--rl-accent)] cursor-pointer"
          >
            <Sparkles className="h-3.5 w-3.5 text-[var(--rl-accent)]" />
            {t.loadSample}
          </button>
        </div>
      ) : (
        <div className="divide-y divide-[var(--rl-border)] bg-[var(--rl-panel)]">
          {evaluated.map((row) => (
            <div
              key={row.pos.id}
              className="px-5 py-4 transition hover:bg-[var(--rl-hover)]/45"
            >
              <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    <span
                      className={`rounded px-1.5 py-0.5 font-mono text-[10px] font-bold uppercase ${
                        row.pos.mode === "clmm-lp"
                          ? "bg-[var(--rl-accent-bg)] text-[var(--rl-accent)]"
                          : "bg-[var(--rl-pos-bg)] text-[var(--rl-pos)]"
                      }`}
                    >
                      {row.pos.mode === "clmm-lp" ? "CLMM LP" : "SPOT LONG"}
                    </span>
                    <span className="text-sm font-bold text-[var(--rl-text)]">
                      {row.pos.poolName}
                    </span>
                    <span className="font-mono text-[10px] uppercase text-[var(--rl-text-muted)]">
                      {row.pos.dex}
                    </span>
                  </div>

                  <div className="mt-1.5 flex flex-wrap gap-x-4 gap-y-1 font-mono text-xs text-[var(--rl-text-sec)] tabular-nums">
                    <span>{formatUsd(row.pos.capitalUsd)}</span>
                    <span>
                      {t.entryLbl}{" "}
                      <strong className="text-[var(--rl-text)]">
                        {formatPrice(row.pos.entryPrice)}
                      </strong>
                    </span>
                    <span>
                      {t.markLbl}{" "}
                      <strong className="text-[var(--rl-text)]">
                        {formatPrice(row.currentPrice)}
                      </strong>
                    </span>
                    {row.pos.mode === "clmm-lp" &&
                      row.pos.lowerPrice &&
                      row.pos.upperPrice && (
                        <span>
                          {t.bandLbl}{" "}
                          <strong className="text-[var(--rl-accent)]">
                            {formatPrice(row.pos.lowerPrice)} –{" "}
                            {formatPrice(row.pos.upperPrice)}
                          </strong>
                        </span>
                      )}
                    {row.pos.mode === "spot-long" && row.pos.stopLossPrice && (
                      <span>
                        {t.slLbl}{" "}
                        <strong className="text-[var(--rl-neg)]">
                          {formatPrice(row.pos.stopLossPrice)}
                        </strong>
                        {row.pos.takeProfitPrice && (
                          <>
                            {" "}
                            · {t.tpLbl}{" "}
                            <strong className="text-[var(--rl-pos)]">
                              {formatPrice(row.pos.takeProfitPrice)}
                            </strong>
                          </>
                        )}
                      </span>
                    )}
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-3 font-mono tabular-nums">
                  <div className="text-right">
                    <div className="text-sm font-bold text-[var(--rl-text)]">
                      {formatUsd(row.currentValueUsd)}
                    </div>
                    <div
                      className={`text-xs font-semibold ${
                        row.pnlUsd >= 0
                          ? "text-[var(--rl-pos)]"
                          : "text-[var(--rl-neg)]"
                      }`}
                    >
                      {row.pnlUsd >= 0 ? "+" : ""}
                      {formatUsd(row.pnlUsd)} ({formatPct(row.pnlPct)})
                    </div>
                  </div>

                  <a
                    href={`https://jup.ag/swap/EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v-${row.pos.baseMint}`}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1 rounded-md border border-[var(--rl-border-strong)] bg-[var(--rl-surface)] px-2.5 py-1.5 font-sans text-xs font-semibold text-[var(--rl-text)] hover:opacity-85"
                  >
                    {t.execute}
                    <ExternalLink className="h-3 w-3" />
                  </a>

                  <button
                    type="button"
                    onClick={() =>
                      onClosePosition(row.pos.id, row.currentValueUsd)
                    }
                    className="inline-flex items-center gap-1 rounded-md border border-[var(--rl-neg-border)] bg-[var(--rl-neg-bg)] px-2.5 py-1.5 font-sans text-xs font-semibold text-[var(--rl-neg)] hover:opacity-85 cursor-pointer"
                  >
                    <Trash2 className="h-3 w-3" />
                    {t.close}
                  </button>
                </div>
              </div>

              {row.statusAlert && (
                <div className="mt-2.5 flex items-center gap-2 rounded border border-[var(--rl-warn-border)] bg-[var(--rl-warn-bg)] px-3 py-1.5 font-mono text-[11px] font-semibold text-[var(--rl-warn)]">
                  <AlertTriangle className="h-3.5 w-3.5 shrink-0" />
                  <span>{row.statusAlert}</span>
                </div>
              )}
            </div>
          ))}
        </div>
      )}
    </section>
  );
}
