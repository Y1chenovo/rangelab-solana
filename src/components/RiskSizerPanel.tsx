"use client";

import { useEffect, useMemo, useState } from "react";
import { AlertTriangle, CheckCircle2, Radio, TrendingUp } from "lucide-react";
import { computeRiskSizedPosition } from "@/lib/clmm-math";
import { formatPrice, formatUsd } from "@/lib/format";
import { localizeSizingSummary, RL_DICT, type Locale } from "@/lib/i18n";
import type { PaperPosition, PoolListing } from "@/lib/types";

interface Props {
  locale: Locale;
  pool: PoolListing | null;
  realizedVolAnnualPct: number;
  availableCashUsd: number;
  onOpenPaperSpot: (pos: PaperPosition) => void;
}

export function RiskSizerPanel({
  locale,
  pool,
  realizedVolAnnualPct,
  availableCashUsd,
  onOpenPaperSpot,
}: Props) {
  const t = RL_DICT[locale];
  const [equityUsd, setEquityUsd] = useState(100000);
  const [maxRiskPct, setMaxRiskPct] = useState(1.5);
  const [maxExposurePct, setMaxExposurePct] = useState(25);
  const [stopLossPct, setStopLossPct] = useState(6);
  const [takeProfitPct, setTakeProfitPct] = useState(18);
  const [submittedNotice, setSubmittedNotice] = useState<{
    text: string;
    isError: boolean;
  } | null>(null);
  const [jupQuote, setJupQuote] = useState<{
    outUsdc: number;
    priceImpactPct: number;
    routeSteps: number;
    inUsd: number;
  } | null>(null);
  const [jupLoading, setJupLoading] = useState(false);

  const sizing = useMemo(() => {
    if (!pool || pool.priceUsd <= 0) return null;
    const stopPrice = pool.priceUsd * (1 - stopLossPct / 100);
    const tpPrice = pool.priceUsd * (1 + takeProfitPct / 100);
    return {
      stopPrice,
      tpPrice,
      ...computeRiskSizedPosition({
        equityUsd,
        maxRiskPct,
        maxSinglePositionPct: maxExposurePct,
        entryPrice: pool.priceUsd,
        stopLossPrice: stopPrice,
        takeProfitPrice: tpPrice,
        poolReserveUsd: pool.reserveUsd,
        feeRate: pool.feeRate,
      }),
    };
  }, [pool, equityUsd, maxRiskPct, maxExposurePct, stopLossPct, takeProfitPct]);

  // Live Solana Jupiter v1 on-chain stop-loss route cross-check
  useEffect(() => {
    if (!pool || !sizing || pool.priceUsd <= 0 || sizing.recommendedSizeUsd < 50) {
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
  }, [pool, sizing?.recommendedSizeUsd]);

  if (!pool || !sizing) {
    return (
      <div className="p-8 text-center text-xs text-[var(--rl-text-sec)]">
        {t.sizerEmpty}
      </div>
    );
  }

  const handleOpenSpot = () => {
    const cap = Math.min(sizing.recommendedSizeUsd, availableCashUsd);
    if (cap < 10) {
      setSubmittedNotice({
        isError: true,
        text:
          locale === "zh"
            ? "可用模拟现金或开仓额不足（最低 $10）。"
            : locale === "ja"
              ? "利用可能な資金または注文額が不足しています（最低 $10）。"
              : locale === "ko"
                ? "사용 가능한 현금 또는 주문 금액이 부족합니다 (최소 $10)."
                : locale === "es"
                  ? "Efectivo disponible o tamaño insuficiente (mínimo $10)."
                  : "Insufficient available cash or order size (min $10).",
      });
      return;
    }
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
      capitalUsd: Math.round(cap * 100) / 100,
      feeRate: pool.feeRate,
      poolReserveUsd: pool.reserveUsd,
      poolVolume24hUsd: pool.volume24hUsd,
      stopLossPrice: sizing.stopPrice,
      takeProfitPrice: sizing.tpPrice,
      maxRiskPct,
    });
    setSubmittedNotice({
      isError: false,
      text:
        locale === "zh"
          ? `已部署 ${formatUsd(cap)} 止损保护多单（${pool.baseSymbol}，止损 ${formatPrice(sizing.stopPrice)} / 止盈 ${formatPrice(sizing.tpPrice)}）。`
          : locale === "ja"
            ? `${pool.baseSymbol} に ${formatUsd(cap)} の損切り付きロングを建玉しました（SL ${formatPrice(sizing.stopPrice)} / TP ${formatPrice(sizing.tpPrice)}）。`
            : locale === "ko"
              ? `${pool.baseSymbol} ${formatUsd(cap)} 손절 보호 롱 포지션을 배포했습니다 (SL ${formatPrice(sizing.stopPrice)} · TP ${formatPrice(sizing.tpPrice)}).`
              : locale === "es"
                ? `Largo con stop-loss desplegado: ${formatUsd(cap)} en ${pool.baseSymbol} (SL ${formatPrice(sizing.stopPrice)} · TP ${formatPrice(sizing.tpPrice)}).`
                : `Deployed risk-guarded ${formatUsd(cap)} long on ${pool.baseSymbol} (SL ${formatPrice(sizing.stopPrice)} · TP ${formatPrice(sizing.tpPrice)}).`,
    });
  };

  const constraintLabel =
    sizing.bindingConstraint === "Pool Liquidity (<2% Exit)"
      ? t.liqCap
      : sizing.bindingConstraint === "Max Exposure Cap"
        ? t.expCap
        : t.riskCap;

  return (
    <section className="grid min-h-full grid-cols-1 divide-y divide-[var(--rl-border)] lg:grid-cols-12 lg:divide-x lg:divide-y-0">
      {/* Left Editable Risk Constraints */}
      <div className="bg-[var(--rl-panel)] p-6 lg:col-span-5 space-y-5">
        <div className="border-b border-[var(--rl-border)] pb-3">
          <div className="font-mono text-[11px] font-bold uppercase tracking-wider text-[var(--rl-accent)]">
            {t.sizerTitle} · {pool.name}
          </div>
          <p className="mt-1 font-mono text-xs text-[var(--rl-text-sec)] tabular-nums">
            {pool.dex.toUpperCase()} · TVL {formatUsd(pool.reserveUsd, true)} ·
            σ {realizedVolAnnualPct.toFixed(0)}%
          </p>
        </div>

        <div className="space-y-4 text-xs">
          {/* Editable Treasury Equity */}
          <div className="space-y-1.5">
            <div className="flex items-center justify-between gap-2 text-[var(--rl-text-sec)]">
              <span>{t.equity}</span>
              <div className="flex items-center rounded border border-[var(--rl-border-strong)] bg-[var(--rl-canvas)] px-2 py-0.5 font-mono text-xs font-bold text-[var(--rl-text)] focus-within:border-[var(--rl-accent)]">
                <span className="mr-1 text-[var(--rl-text-muted)]">$</span>
                <input
                  type="number"
                  min={1000}
                  max={5000000}
                  step={1000}
                  aria-label="Account Equity"
                  value={equityUsd}
                  onChange={(e) => {
                    const n = Number(e.target.value);
                    if (Number.isFinite(n) && n >= 0) setEquityUsd(n);
                  }}
                  className="w-24 bg-transparent text-right focus:outline-none tabular-nums"
                />
              </div>
            </div>
            <input
              type="range"
              min={5000}
              max={500000}
              step={5000}
              value={Math.min(500000, Math.max(5000, equityUsd))}
              onChange={(e) => setEquityUsd(Number(e.target.value))}
              className="quant-slider w-full"
            />
          </div>

          {/* Editable Max Risk % */}
          <div className="space-y-1.5">
            <div className="flex items-center justify-between gap-2 text-[var(--rl-text-sec)]">
              <span>
                {t.maxRisk}{" "}
                <span className="font-mono text-[var(--rl-text-muted)]">
                  ({formatUsd(sizing.maxRiskDollars)})
                </span>
              </span>
              <div className="flex items-center rounded border border-[var(--rl-border-strong)] bg-[var(--rl-canvas)] px-2 py-0.5 font-mono text-xs font-bold text-[var(--rl-accent)] focus-within:border-[var(--rl-accent)]">
                <input
                  type="number"
                  min={0.1}
                  max={10}
                  step={0.25}
                  aria-label="Max Risk Percent"
                  value={maxRiskPct}
                  onChange={(e) => {
                    const n = Number(e.target.value);
                    if (Number.isFinite(n) && n > 0 && n <= 20) setMaxRiskPct(n);
                  }}
                  className="w-12 bg-transparent text-right focus:outline-none tabular-nums"
                />
                <span className="ml-0.5">%</span>
              </div>
            </div>
            <input
              type="range"
              min={0.5}
              max={5}
              step={0.25}
              value={Math.min(5, Math.max(0.5, maxRiskPct))}
              onChange={(e) => setMaxRiskPct(Number(e.target.value))}
              className="quant-slider w-full"
            />
          </div>

          {/* Editable Single-Asset Exposure Cap */}
          <div className="space-y-1.5">
            <div className="flex items-center justify-between gap-2 text-[var(--rl-text-sec)]">
              <span>
                {t.expCap}{" "}
                <span className="font-mono text-[var(--rl-text-muted)]">
                  ({formatUsd(sizing.equityCapUsd)})
                </span>
              </span>
              <div className="flex items-center rounded border border-[var(--rl-border-strong)] bg-[var(--rl-canvas)] px-2 py-0.5 font-mono text-xs font-bold text-[var(--rl-text)] focus-within:border-[var(--rl-accent)]">
                <input
                  type="number"
                  min={1}
                  max={100}
                  step={5}
                  aria-label="Exposure Cap Percent"
                  value={maxExposurePct}
                  onChange={(e) => {
                    const n = Number(e.target.value);
                    if (Number.isFinite(n) && n >= 1 && n <= 100)
                      setMaxExposurePct(n);
                  }}
                  className="w-12 bg-transparent text-right focus:outline-none tabular-nums"
                />
                <span className="ml-0.5">%</span>
              </div>
            </div>
            <input
              type="range"
              min={5}
              max={50}
              step={5}
              value={Math.min(50, Math.max(5, maxExposurePct))}
              onChange={(e) => setMaxExposurePct(Number(e.target.value))}
              className="quant-slider w-full"
            />
          </div>

          {/* Stop-Loss & Take-Profit with Editable Inputs */}
          <div className="grid grid-cols-2 gap-3 pt-1">
            <div className="desk-surface rounded-md p-3 space-y-2">
              <div className="flex items-center justify-between text-[var(--rl-text-sec)]">
                <span>{t.stopLoss}</span>
                <div className="flex items-center rounded border border-[var(--rl-border-strong)] bg-[var(--rl-canvas)] px-1.5 py-0.5 font-mono text-xs font-bold text-[var(--rl-neg)]">
                  <span>-</span>
                  <input
                    type="number"
                    min={1}
                    max={50}
                    step={1}
                    aria-label="Stop Loss Percent"
                    value={stopLossPct}
                    onChange={(e) => {
                      const n = Number(e.target.value);
                      if (Number.isFinite(n) && n >= 1 && n <= 50)
                        setStopLossPct(n);
                    }}
                    className="w-9 bg-transparent text-right focus:outline-none tabular-nums"
                  />
                  <span>%</span>
                </div>
              </div>
              <input
                type="range"
                min={2}
                max={25}
                step={1}
                value={Math.min(25, Math.max(2, stopLossPct))}
                onChange={(e) => setStopLossPct(Number(e.target.value))}
                className="quant-slider w-full"
              />
              <div className="font-mono text-[11px] text-[var(--rl-text-muted)] tabular-nums">
                {formatPrice(sizing.stopPrice)}
              </div>
            </div>

            <div className="desk-surface rounded-md p-3 space-y-2">
              <div className="flex items-center justify-between text-[var(--rl-text-sec)]">
                <span>{t.takeProfit}</span>
                <div className="flex items-center rounded border border-[var(--rl-border-strong)] bg-[var(--rl-canvas)] px-1.5 py-0.5 font-mono text-xs font-bold text-[var(--rl-pos)]">
                  <span>+</span>
                  <input
                    type="number"
                    min={2}
                    max={200}
                    step={2}
                    aria-label="Take Profit Percent"
                    value={takeProfitPct}
                    onChange={(e) => {
                      const n = Number(e.target.value);
                      if (Number.isFinite(n) && n >= 2 && n <= 200)
                        setTakeProfitPct(n);
                    }}
                    className="w-10 bg-transparent text-right focus:outline-none tabular-nums"
                  />
                  <span>%</span>
                </div>
              </div>
              <input
                type="range"
                min={4}
                max={60}
                step={2}
                value={Math.min(60, Math.max(4, takeProfitPct))}
                onChange={(e) => setTakeProfitPct(Number(e.target.value))}
                className="quant-slider w-full"
              />
              <div className="font-mono text-[11px] text-[var(--rl-text-muted)] tabular-nums">
                {formatPrice(sizing.tpPrice)}
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Right Computed Order Ticket */}
      <div className="bg-[var(--rl-panel)] p-6 lg:col-span-7 flex flex-col justify-between gap-5">
        <div className="space-y-5">
          <div className="flex flex-wrap items-start justify-between gap-3 border-b border-[var(--rl-border)] pb-4">
            <div>
              <div className="font-mono text-[10px] uppercase tracking-wider text-[var(--rl-text-muted)]">
                {t.recSize}
              </div>
              <div className="mt-1 font-mono text-3xl font-bold text-[var(--rl-text)] tabular-nums">
                {formatUsd(sizing.recommendedSizeUsd)}
              </div>
            </div>

            <span
              className={`inline-flex items-center gap-1.5 rounded border px-2.5 py-1 font-mono text-[11px] font-semibold ${
                sizing.bindingConstraint === "Pool Liquidity (<2% Exit)"
                  ? "border-[var(--rl-warn-border)] bg-[var(--rl-warn-bg)] text-[var(--rl-warn)]"
                  : "border-[var(--rl-accent-border)] bg-[var(--rl-accent-bg)] text-[var(--rl-accent)]"
              }`}
            >
              {sizing.bindingConstraint === "Pool Liquidity (<2% Exit)" ? (
                <AlertTriangle className="h-3.5 w-3.5" />
              ) : (
                <CheckCircle2 className="h-3.5 w-3.5" />
              )}
              {t.cappedBy}: {constraintLabel}
            </span>
          </div>

          <div className="grid grid-cols-1 divide-y divide-[var(--rl-border)] rounded-md border border-[var(--rl-border)] bg-[var(--rl-surface)] sm:grid-cols-3 sm:divide-x sm:divide-y-0 font-mono tabular-nums">
            <div className="p-3.5">
              <div className="font-sans text-[10px] uppercase tracking-wider text-[var(--rl-text-muted)]">
                {t.riskCap}
              </div>
              <div className="mt-1 text-base font-bold text-[var(--rl-text)]">
                {formatUsd(sizing.riskBudgetSizeUsd)}
              </div>
              <div className="text-[11px] text-[var(--rl-text-muted)]">
                {formatUsd(sizing.maxRiskDollars)} / {stopLossPct}%
              </div>
            </div>

            <div className="p-3.5">
              <div className="font-sans text-[10px] uppercase tracking-wider text-[var(--rl-text-muted)]">
                {t.liqCap}
              </div>
              <div className="mt-1 text-base font-bold text-[var(--rl-accent)]">
                {formatUsd(sizing.liquiditySafeCapUsd)}
              </div>
              <div className="text-[11px] text-[var(--rl-text-muted)]">
                {t.liqCapSub}
              </div>
            </div>

            <div className="p-3.5">
              <div className="font-sans text-[10px] uppercase tracking-wider text-[var(--rl-text-muted)]">
                {t.rrRatio}
              </div>
              <div
                className={`mt-1 text-base font-bold ${
                  sizing.rewardToRisk >= 2
                    ? "text-[var(--rl-pos)]"
                    : "text-[var(--rl-warn)]"
                }`}
              >
                {sizing.rewardToRisk.toFixed(2)}R
              </div>
              <div className="text-[11px] text-[var(--rl-text-muted)]">
                {t.stopSlip} {sizing.estimatedStopSlippagePct.toFixed(2)}%
              </div>
            </div>
          </div>

          {/* Live Solana Jupiter On-Chain Route Cross-Check */}
          <div className="rounded-md border border-[var(--rl-pos-border)] bg-[var(--rl-pos-bg)] px-3.5 py-2.5 text-xs">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="inline-flex items-center gap-1.5 font-mono text-[10px] font-bold uppercase tracking-wider text-[var(--rl-pos)]">
                <Radio className="h-3.5 w-3.5" />
                {t.jupCheckTitle}
              </span>
              {sizing.recommendedSizeUsd < 50 ? (
                <span className="text-[11px] text-[var(--rl-text-muted)]">
                  {locale === "zh"
                    ? "单笔开仓金额需 ≥ $50 方可查询 Jupiter 实盘路由。"
                    : locale === "ja"
                      ? "Jupiter 実盤ルート確認には $50 以上が必要です。"
                      : locale === "ko"
                        ? "Jupiter 실거래 경로 확인은 $50 이상부터 지원됩니다."
                        : locale === "es"
                          ? "Se requieren al menos $50 para cotizar ruta en Jupiter."
                          : "Enter at least $50 order size to check live Jupiter route."}
                </span>
              ) : jupLoading ? (
                <span className="font-mono text-[11px] text-[var(--rl-text-sec)]">
                  {t.jupChecking}
                </span>
              ) : jupQuote ? (
                <div className="flex flex-wrap items-center gap-3 font-mono text-[11px] tabular-nums">
                  <span className="text-[var(--rl-text)]">
                    {t.jupEstOut}:{" "}
                    <strong className="text-[var(--rl-pos)]">
                      {formatUsd(jupQuote.outUsdc)}
                    </strong>
                  </span>
                  <span className="text-[var(--rl-text-sec)]">
                    {t.jupImpact}:{" "}
                    <strong className="text-[var(--rl-text)]">
                      {jupQuote.priceImpactPct.toFixed(2)}%
                    </strong>{" "}
                    ({jupQuote.routeSteps} {t.jupHops})
                  </span>
                </div>
              ) : (
                <span className="text-[11px] text-[var(--rl-text-muted)]">
                  {t.jupUnavail}
                </span>
              )}
            </div>
          </div>

          <div className="desk-surface rounded-md p-3.5 text-xs text-[var(--rl-text-sec)] leading-relaxed tabular-nums">
            {localizeSizingSummary(
              {
                sizeUsd: sizing.recommendedSizeUsd,
                symbol: pool.baseSymbol,
                priceUsd: pool.priceUsd,
                stopLossPct,
                stopSlipPct: sizing.estimatedStopSlippagePct,
                effectiveLossUsd: sizing.effectiveLossAtStopUsd,
              },
              locale
            )}
          </div>
        </div>

        <div className="space-y-2.5 border-t border-[var(--rl-border)] pt-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <span className="font-mono text-xs text-[var(--rl-text-sec)] tabular-nums">
              {t.availCash}: {formatUsd(availableCashUsd)}
            </span>
            <button
              type="button"
              onClick={handleOpenSpot}
              className="inline-flex items-center gap-2 rounded-md bg-[var(--rl-accent)] px-4 py-2 text-xs font-bold text-[var(--rl-accent-text)] transition hover:opacity-90 cursor-pointer"
            >
              <TrendingUp className="h-3.5 w-3.5" />
              {t.deployLong}
            </button>
          </div>
          {submittedNotice && (
            <div
              className={`rounded-md border px-3 py-2 text-xs ${
                submittedNotice.isError
                  ? "border-[var(--rl-neg-border)] bg-[var(--rl-neg-bg)] text-[var(--rl-neg)]"
                  : "border-[var(--rl-pos-border)] bg-[var(--rl-pos-bg)] text-[var(--rl-pos)]"
              }`}
            >
              {submittedNotice.text}
            </div>
          )}
        </div>
      </div>
    </section>
  );
}
