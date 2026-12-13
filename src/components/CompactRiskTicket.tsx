"use client";

import { useEffect, useMemo, useState } from "react";
import { Radio, ShieldAlert, TrendingUp } from "lucide-react";
import { computeRiskSizedPosition } from "@/lib/clmm-math";
import { formatPrice, formatUsd } from "@/lib/format";
import { RL_DICT, type Locale } from "@/lib/i18n";
import type { PaperPosition, PoolListing } from "@/lib/types";

interface Props {
  locale: Locale;
  pool: PoolListing;
  availableCashUsd: number;
  onOpenPaperSpot: (pos: PaperPosition) => void;
}

export function CompactRiskTicket({
  locale,
  pool,
  availableCashUsd,
  onOpenPaperSpot,
}: Props) {
  const t = RL_DICT[locale];
  const [equityUsd, setEquityUsd] = useState(100000);
  const [maxRiskPct, setMaxRiskPct] = useState(1.5);
  const [stopLossPct, setStopLossPct] = useState(6);
  const [takeProfitPct, setTakeProfitPct] = useState(18);
  const [jupQuote, setJupQuote] = useState<{
    outUsdc: number;
    priceImpactPct: number;
    routeSteps: number;
  } | null>(null);
  const [jupLoading, setJupLoading] = useState(false);

  const sizing = useMemo(() => {
    const stopPrice = pool.priceUsd * (1 - stopLossPct / 100);
    const tpPrice = pool.priceUsd * (1 + takeProfitPct / 100);
    return {
      stopPrice,
      tpPrice,
      ...computeRiskSizedPosition({
        equityUsd,
        maxRiskPct,
        maxSinglePositionPct: 25,
        entryPrice: pool.priceUsd,
        stopLossPrice: stopPrice,
        takeProfitPrice: tpPrice,
        poolReserveUsd: pool.reserveUsd,
        feeRate: pool.feeRate,
      }),
    };
  }, [pool, equityUsd, maxRiskPct, stopLossPct, takeProfitPct]);

  useEffect(() => {
    if (!sizing || pool.priceUsd <= 0 || sizing.recommendedSizeUsd < 50) {
      setJupQuote(null);
      setJupLoading(false);
      return;
    }
    let cancelled = false;
    const timer = setTimeout(async () => {
      setJupLoading(true);
      try {
        const res = await fetch(
          `/api/quote?mint=${encodeURIComponent(pool.baseMint)}&usd=${Math.round(
            sizing.recommendedSizeUsd
          )}&price=${pool.priceUsd}`
        );
        if (!res.ok) {
          if (!cancelled) setJupQuote(null);
          return;
        }
        const json = await res.json();
        if (
          !cancelled &&
          typeof json.outUsdc === "number" &&
          typeof json.priceImpactPct === "number" &&
          typeof json.routeSteps === "number"
        ) {
          setJupQuote(json);
        } else if (!cancelled) {
          setJupQuote(null);
        }
      } catch {
        if (!cancelled) setJupQuote(null);
      } finally {
        if (!cancelled) setJupLoading(false);
      }
    }, 350);
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [pool.baseMint, pool.priceUsd, sizing?.recommendedSizeUsd]);

  const deployCap = Math.min(sizing.recommendedSizeUsd, availableCashUsd);
  const canDeploy = pool.priceUsd > 0 && deployCap >= 10;

  const handleSubmit = () => {
    if (!canDeploy) return;
    onOpenPaperSpot({
      id: `spot-${Date.now()}`,
      mode: "spot-long",
      poolAddress: pool.address,
      poolName: pool.name,
      dex: pool.dex,
      baseSymbol: pool.baseSymbol,
      baseMint: pool.baseMint,
      openedAt: new Date().toISOString(),
      entryPrice: pool.priceUsd,
      capitalUsd: Math.round(deployCap * 100) / 100,
      feeRate: pool.feeRate,
      poolReserveUsd: pool.reserveUsd,
      poolVolume24hUsd: pool.volume24hUsd,
      stopLossPrice: sizing.stopPrice,
      takeProfitPrice: sizing.tpPrice,
      maxRiskPct,
    });
  };

  const constraintLabel =
    sizing.bindingConstraint === "Pool Liquidity (<2% Exit)"
      ? t.liqCap
      : sizing.bindingConstraint === "Max Exposure Cap"
        ? `${t.expCap} (25%)`
        : t.riskCap;

  return (
    <div className="flex flex-1 min-h-0 flex-col">
      <div className="flex-1 overflow-y-auto px-3.5 pb-3 space-y-3.5">
        {/* Hero Sized Recommendation Card */}
        <div className="rounded-lg border border-[var(--rl-border)] bg-[var(--rl-surface)] p-3">
          <div className="flex items-center justify-between text-[10px] uppercase tracking-wider text-[var(--rl-text-muted)]">
            <span>{t.recSize}</span>
            <span className="rounded bg-[var(--rl-accent-bg)] px-1.5 py-0.5 font-mono text-[10px] font-semibold text-[var(--rl-accent)]">
              R/R {sizing.rewardToRisk.toFixed(1)}×
            </span>
          </div>
          <div className="mt-1 font-mono text-2xl font-bold text-[var(--rl-text)] tabular-nums">
            {formatUsd(sizing.recommendedSizeUsd)}
          </div>
          <div className="mt-1 text-[10.5px] text-[var(--rl-text-muted)]">
            {t.cappedBy}:{" "}
            <span className="font-medium text-[var(--rl-text-sec)]">
              {constraintLabel}
            </span>
          </div>
          <div className="mt-1.5 flex items-center justify-between font-mono text-[10.5px] text-[var(--rl-text-sec)] tabular-nums">
            <span>
              {t.riskCap}: {formatUsd(sizing.riskBudgetSizeUsd, true)}
            </span>
            <span>
              {t.liqCap}: {formatUsd(sizing.liquiditySafeCapUsd, true)}
            </span>
          </div>
        </div>

        {/* Account Equity */}
        <div className="space-y-1.5 text-xs">
          <div className="flex items-center justify-between text-[var(--rl-text-sec)]">
            <span>{t.equity}</span>
            <div className="flex items-center rounded-md border border-[var(--rl-border-strong)] bg-[var(--rl-canvas)] px-2 py-1 font-mono text-xs font-bold text-[var(--rl-text)] focus-within:border-[var(--rl-accent)]">
              <span className="mr-1 text-[var(--rl-text-muted)]">$</span>
              <input
                type="number"
                min={1000}
                max={10000000}
                step={5000}
                value={equityUsd}
                onChange={(e) => {
                  const n = Number(e.target.value);
                  if (Number.isFinite(n) && n >= 0) setEquityUsd(n);
                }}
                className="w-20 bg-transparent text-right focus:outline-none tabular-nums"
              />
            </div>
          </div>
          <div className="grid grid-cols-4 gap-1 font-mono text-[10px]">
            {[25000, 50000, 100000, 250000].map((amt) => (
              <button
                key={amt}
                type="button"
                onClick={() => setEquityUsd(amt)}
                className={`rounded border py-1 font-semibold transition cursor-pointer ${
                  equityUsd === amt
                    ? "border-[var(--rl-accent)] bg-[var(--rl-accent-bg)] text-[var(--rl-accent)]"
                    : "border-[var(--rl-border)] bg-[var(--rl-surface)] text-[var(--rl-text-sec)] hover:text-[var(--rl-text)]"
                }`}
              >
                ${amt / 1000}K
              </button>
            ))}
          </div>
        </div>

        {/* Max Risk Per Trade */}
        <div className="space-y-1.5 text-xs">
          <div className="flex items-center justify-between text-[var(--rl-text-sec)]">
            <span>{t.maxRisk}</span>
            <span className="font-mono font-bold text-[var(--rl-warn)] tabular-nums">
              {maxRiskPct.toFixed(1)}% ({formatUsd((equityUsd * maxRiskPct) / 100)})
            </span>
          </div>
          <input
            type="range"
            min={0.5}
            max={5}
            step={0.5}
            value={maxRiskPct}
            onChange={(e) => setMaxRiskPct(Number(e.target.value))}
            className="quant-slider w-full"
          />
        </div>

        {/* Stop-Loss & Take-Profit Dual Cards */}
        <div className="grid grid-cols-2 gap-2">
          <div className="rounded-lg border border-[var(--rl-border)] bg-[var(--rl-surface)] p-2.5 space-y-1.5">
            <div className="flex items-center justify-between text-[11px] text-[var(--rl-text-sec)]">
              <span>{t.stopLoss}</span>
              <span className="font-mono font-bold text-[var(--rl-neg)] tabular-nums">
                -{stopLossPct}%
              </span>
            </div>
            <div className="font-mono text-sm font-bold text-[var(--rl-text)] tabular-nums">
              {formatPrice(sizing.stopPrice)}
            </div>
            <input
              type="range"
              min={2}
              max={25}
              step={1}
              value={stopLossPct}
              onChange={(e) => setStopLossPct(Number(e.target.value))}
              className="quant-slider w-full"
            />
          </div>

          <div className="rounded-lg border border-[var(--rl-border)] bg-[var(--rl-surface)] p-2.5 space-y-1.5">
            <div className="flex items-center justify-between text-[11px] text-[var(--rl-text-sec)]">
              <span>{t.takeProfit}</span>
              <span className="font-mono font-bold text-[var(--rl-pos)] tabular-nums">
                +{takeProfitPct}%
              </span>
            </div>
            <div className="font-mono text-sm font-bold text-[var(--rl-text)] tabular-nums">
              {formatPrice(sizing.tpPrice)}
            </div>
            <input
              type="range"
              min={4}
              max={60}
              step={2}
              value={takeProfitPct}
              onChange={(e) => setTakeProfitPct(Number(e.target.value))}
              className="quant-slider w-full"
            />
          </div>
        </div>

        {/* Live Solana Jupiter v1 Route Cross-Check */}
        <div className="rounded-lg border border-[var(--rl-border)] bg-[var(--rl-surface)] p-3 text-xs space-y-1.5">
          <div className="flex items-center justify-between">
            <span className="inline-flex items-center gap-1.5 font-mono text-[10px] font-semibold uppercase tracking-wider text-[var(--rl-accent)]">
              <Radio className="h-3 w-3" />
              {t.jupCheckTitle}
            </span>
          </div>
          {sizing.recommendedSizeUsd < 50 ? (
            <div className="text-[11px] text-[var(--rl-text-muted)]">
              {locale === "zh"
                ? "单笔开仓金额需 ≥ $50 方可查询 Jupiter 链上实盘路由。"
                : locale === "ja"
                  ? "Jupiter 実盤ルート確認には $50 以上が必要です。"
                  : locale === "ko"
                    ? "Jupiter 실거래 경로 확인은 $50 이상부터 지원됩니다."
                    : locale === "es"
                      ? "Se requieren al menos $50 para cotizar ruta en Jupiter."
                      : "Enter at least $50 order size to check live Jupiter route."}
            </div>
          ) : jupLoading ? (
            <div className="text-[11px] text-[var(--rl-text-muted)]">
              {t.jupChecking}
            </div>
          ) : jupQuote ? (
            <div className="flex items-center justify-between font-mono text-[11px] tabular-nums">
              <span className="text-[var(--rl-text-sec)]">
                {t.jupEstOut}:{" "}
                <strong className="text-[var(--rl-text)]">
                  {formatUsd(jupQuote.outUsdc)}
                </strong>
              </span>
              <span
                className={
                  jupQuote.priceImpactPct > 2
                    ? "font-semibold text-[var(--rl-neg)]"
                    : "font-semibold text-[var(--rl-pos)]"
                }
              >
                -{jupQuote.priceImpactPct.toFixed(2)}% ({jupQuote.routeSteps}{" "}
                {t.jupHops})
              </span>
            </div>
          ) : (
            <div className="flex items-center gap-1.5 text-[11px] text-[var(--rl-text-muted)]">
              <ShieldAlert className="h-3.5 w-3.5 shrink-0" />
              <span>{t.jupUnavail}</span>
            </div>
          )}
        </div>
      </div>

      {/* Sticky Bottom Execute CTA */}
      <div className="shrink-0 border-t border-[var(--rl-border)] bg-[var(--rl-panel)] p-3.5 space-y-2">
        <div className="flex items-center justify-between font-mono text-[11px] text-[var(--rl-text-sec)] tabular-nums">
          <span>{t.availCash}</span>
          <strong className="text-[var(--rl-text)]">
            {formatUsd(availableCashUsd)}
          </strong>
        </div>
        <button
          type="button"
          onClick={handleSubmit}
          disabled={!canDeploy}
          className="inline-flex h-10 w-full items-center justify-center gap-1.5 rounded-lg bg-[var(--rl-accent)] px-4 text-xs font-bold text-[var(--rl-accent-text)] transition hover:brightness-110 disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer"
        >
          <TrendingUp className="h-3.5 w-3.5" />
          {t.deployLong}
        </button>
      </div>
    </div>
  );
}
