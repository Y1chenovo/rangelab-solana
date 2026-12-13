import test from "node:test";
import assert from "node:assert/strict";
import {
  computeClmmDeposit,
  computeRealizedVolatilityAnnualPct,
  computeRiskSizedPosition,
  evaluateClmmAtPrice,
  evaluatePaperPosition,
  runClmmBacktest,
} from "../src/lib/clmm-math.ts";

test("CLMM initial deposit conserves exact capital V0 at spot P0", () => {
  const dep = computeClmmDeposit(25000, 100, 85, 115);
  const atSpot = evaluateClmmAtPrice(
    dep.liquidity,
    dep.baseAmount,
    dep.quoteUsd,
    85,
    115,
    100
  );
  assert.ok(Math.abs(atSpot.lpValueUsd - 25000) < 1e-6);
  assert.ok(Math.abs(atSpot.ilUsd) < 1e-6);
});

test("CLMM impermanent loss is strictly negative when price moves away from entry", () => {
  const dep = computeClmmDeposit(10000, 100, 80, 125);
  const down = evaluateClmmAtPrice(dep.liquidity, dep.baseAmount, dep.quoteUsd, 80, 125, 75);
  const up = evaluateClmmAtPrice(dep.liquidity, dep.baseAmount, dep.quoteUsd, 80, 125, 140);
  assert.ok(down.ilUsd < 0, `Expected negative IL on drop, got ${down.ilUsd}`);
  assert.ok(up.ilUsd < 0, `Expected negative IL on rally, got ${up.ilUsd}`);
});

test("Zero/negative/NaN inputs never propagate NaN in CLMM math", () => {
  const depZero = computeClmmDeposit(25000, 0, 85, 115);
  assert.equal(depZero.liquidity, 0);
  assert.equal(depZero.baseAmount, 0);
  const depNeg = computeClmmDeposit(-100, 100, 85, 115);
  assert.equal(depNeg.liquidity, 0);
  const evNegBound = evaluateClmmAtPrice(10, 1, 100, -5, -1, 100);
  assert.ok(Number.isFinite(evNegBound.lpValueUsd));
  assert.ok(Number.isFinite(evNegBound.ilUsd));
});

test("Realized volatility uses true median delta and ignores weekend RWA candle gaps", () => {
  const baseTs = 1_700_000_000;
  // First two candles separated by a 48h weekend gap, remaining candles 1h apart
  const candles = [
    { timestamp: baseTs, label: "1", open: 100, high: 101, low: 99, close: 100, volumeUsd: 10000 },
    { timestamp: baseTs + 48 * 3600, label: "2", open: 100, high: 102, low: 99, close: 101, volumeUsd: 10000 },
  ];
  for (let i = 1; i <= 24; i++) {
    const p = 101 + (i % 2 === 0 ? 1 : -1);
    candles.push({
      timestamp: baseTs + (48 + i) * 3600,
      label: String(i + 2),
      open: p,
      high: p + 0.5,
      low: p - 0.5,
      close: p,
      volumeUsd: 10000,
    });
  }
  const volWithGap = computeRealizedVolatilityAnnualPct(candles);
  // Compare against same closes with uniform 1h spacing
  const uniform = candles.map((c, idx) => ({ ...c, timestamp: baseTs + idx * 3600 }));
  const volUniform = computeRealizedVolatilityAnnualPct(uniform);
  assert.ok(
    Math.abs(volWithGap - volUniform) < 1e-6,
    `Weekend gap skewed vol: gap=${volWithGap} vs uniform=${volUniform}`
  );
});

test("Backtest 3-part PnL attribution reconciles exactly and Paper Position gives 0 phantom fees at t=0", () => {
  const pool = {
    address: "Czfq3xZZDmsdGdUyrNLtRhGc47cXcZtLG4crryfu44zE",
    name: "SOL / USDC",
    baseSymbol: "SOL",
    quoteSymbol: "USDC",
    baseMint: "So11111111111111111111111111111111111111112",
    quoteMint: "EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v",
    baseImageUrl: null,
    quoteImageUrl: null,
    dex: "orca",
    priceUsd: 100,
    priceChange24hPct: 2,
    reserveUsd: 10_000_000,
    volume24hUsd: 25_000_000,
    feeRate: 0.0004,
    estimatedBaseAprPct: 30,
    txns24h: 5000,
    createdAt: null,
    geckoTerminalUrl: "https://example.com",
    dexLaunchUrl: "https://example.com",
  };
  const candles = Array.from({ length: 24 }, (_, i) => {
    const p = 100 + Math.sin(i / 3) * 12;
    return {
      timestamp: 1_700_000_000 + i * 3600,
      label: `1/1 ${String(i).padStart(2, "0")}:00`,
      open: p,
      high: p + 2,
      low: p - 2,
      close: p,
      volumeUsd: 1_000_000,
    };
  });
  const bt = runClmmBacktest(pool, candles, 25000, 85, 115);
  const hodlDelta = bt.endingHodlValueUsd - 25000;
  const reconstructed = hodlDelta + bt.endingIlUsd + bt.totalFeesEarnedUsd;
  assert.ok(
    Math.abs(reconstructed - bt.netPnlUsd) <= 0.02,
    `PnL drift: ${reconstructed} vs ${bt.netPnlUsd}`
  );

  // Instant t=0 evaluation must credit $0 fees (no 30-min phantom fee glitch)
  const now = Date.now();
  const evNow = evaluatePaperPosition(
    {
      id: "lp-1",
      mode: "clmm-lp",
      poolAddress: pool.address,
      poolName: pool.name,
      dex: pool.dex,
      baseSymbol: pool.baseSymbol,
      baseMint: pool.baseMint,
      openedAt: new Date(now).toISOString(),
      entryPrice: 100,
      capitalUsd: 10000,
      feeRate: 0.0004,
      poolReserveUsd: pool.reserveUsd,
      poolVolume24hUsd: pool.volume24hUsd,
      lowerPrice: 85,
      upperPrice: 115,
    },
    100,
    now
  );
  assert.equal(evNow.accruedFeesUsd, 0);
  assert.ok(Math.abs(evNow.pnlUsd) < 1e-6);
});

test("Liquidity cap restricts position size on thin pools below risk-budget size", () => {
  const res = computeRiskSizedPosition({
    equityUsd: 100000,
    maxRiskPct: 2,
    maxSinglePositionPct: 25,
    entryPrice: 10,
    stopLossPrice: 9.5,
    takeProfitPrice: 11.5,
    poolReserveUsd: 60000,
    feeRate: 0.0025,
  });
  assert.equal(res.bindingConstraint, "Pool Liquidity (<2% Exit)");
  assert.ok(res.recommendedSizeUsd < res.riskBudgetSizeUsd);
  assert.ok(res.recommendedSizeUsd > 600 && res.recommendedSizeUsd < 620);
});
