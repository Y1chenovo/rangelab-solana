import type {
  BacktestPoint,
  ClmmBacktestResult,
  OhlcvCandle,
  PaperPosition,
  PoolListing,
  RangePresetResult,
  StressPayoffPoint,
} from "./types";

/**
 * Exact Concentrated Liquidity (Uniswap v3 / Orca Whirlpool / Raydium CLMM)
 * initial deposit decomposition given deposit capital V0 in quote (USD),
 * spot price P0, and range [Pa, Pb] with Pa < P0 < Pb.
 */
export function computeClmmDeposit(
  depositUsd: number,
  spotPrice: number,
  lowerPrice: number,
  upperPrice: number
): {
  liquidity: number;
  baseAmount: number;
  quoteUsd: number;
  baseWeightPct: number;
  capitalEfficiency: number;
} {
  if (
    !Number.isFinite(spotPrice) ||
    spotPrice <= 0 ||
    !Number.isFinite(depositUsd) ||
    depositUsd < 0
  ) {
    return {
      liquidity: 0,
      baseAmount: 0,
      quoteUsd: 0,
      baseWeightPct: 50,
      capitalEfficiency: 1,
    };
  }
  const safeLower = Math.max(
    1e-12,
    Math.min(Number.isFinite(lowerPrice) ? lowerPrice : spotPrice * 0.85, spotPrice * 0.999)
  );
  const safeUpper = Math.max(
    spotPrice * 1.001,
    Number.isFinite(upperPrice) ? upperPrice : spotPrice * 1.15
  );
  const s0 = Math.sqrt(spotPrice);
  const sa = Math.sqrt(safeLower);
  const sb = Math.sqrt(safeUpper);

  const denom = (1 / s0 - 1 / sb) * spotPrice + (s0 - sa);
  const liquidity = denom > 0 ? depositUsd / denom : 0;
  const baseAmount = liquidity * (1 / s0 - 1 / sb);
  const quoteUsd = liquidity * (s0 - sa);
  const baseUsd = baseAmount * spotPrice;
  const baseWeightPct =
    depositUsd > 0 ? Math.min(100, Math.max(0, (baseUsd / depositUsd) * 100)) : 50;

  // Capital efficiency relative to full-range (v2) LP
  const ratio = Math.sqrt(safeLower / safeUpper);
  const capitalEfficiency = ratio < 0.9999 ? 1 / (1 - ratio) : 100;

  return {
    liquidity,
    baseAmount,
    quoteUsd,
    baseWeightPct,
    capitalEfficiency,
  };
}

/**
 * Exact CLMM position value, HODL benchmark value, and Impermanent Loss at target price P.
 */
export function evaluateClmmAtPrice(
  liquidity: number,
  initialBaseAmount: number,
  initialQuoteUsd: number,
  lowerPrice: number,
  upperPrice: number,
  targetPrice: number
): {
  lpValueUsd: number;
  hodlValueUsd: number;
  ilUsd: number;
  ilPct: number;
  inRange: boolean;
  baseAmountAtP: number;
  quoteUsdAtP: number;
} {
  const safeP = Math.max(1e-12, Number.isFinite(targetPrice) ? targetPrice : 1e-12);
  const safeLower = Math.max(1e-12, Number.isFinite(lowerPrice) ? lowerPrice : 1e-12);
  const safeUpper = Math.max(
    safeLower * 1.0002,
    Number.isFinite(upperPrice) ? upperPrice : safeLower * 1.0002
  );
  const sa = Math.sqrt(safeLower);
  const sb = Math.max(sa * 1.0001, Math.sqrt(safeUpper));

  let baseAmountAtP = 0;
  let quoteUsdAtP = 0;
  let inRange = false;

  if (safeP <= safeLower) {
    baseAmountAtP = liquidity * (1 / sa - 1 / sb);
    quoteUsdAtP = 0;
    inRange = false;
  } else if (safeP >= safeUpper) {
    baseAmountAtP = 0;
    quoteUsdAtP = liquidity * (sb - sa);
    inRange = false;
  } else {
    const sp = Math.sqrt(safeP);
    baseAmountAtP = liquidity * (1 / sp - 1 / sb);
    quoteUsdAtP = liquidity * (sp - sa);
    inRange = true;
  }

  const lpValueUsd = baseAmountAtP * safeP + quoteUsdAtP;
  const hodlValueUsd = initialBaseAmount * safeP + initialQuoteUsd;
  const ilUsd = lpValueUsd - hodlValueUsd;
  const ilPct = hodlValueUsd > 0 ? (ilUsd / hodlValueUsd) * 100 : 0;

  return {
    lpValueUsd,
    hodlValueUsd,
    ilUsd,
    ilPct,
    inRange,
    baseAmountAtP,
    quoteUsdAtP,
  };
}

/**
 * Computes fractional overlap of a candle's [low, high] bar with the LP range [Pa, Pb].
 */
function candleRangeOverlap(
  candleLow: number,
  candleHigh: number,
  lowerPrice: number,
  upperPrice: number
): number {
  const hi = Math.max(candleLow, candleHigh);
  const lo = Math.min(candleLow, candleHigh);
  if (hi <= lowerPrice || lo >= upperPrice) return 0;
  const span = hi - lo;
  if (span <= 1e-12) {
    return lo >= lowerPrice && lo <= upperPrice ? 1 : 0;
  }
  const overlapStart = Math.max(lo, lowerPrice);
  const overlapEnd = Math.min(hi, upperPrice);
  return Math.max(0, Math.min(1, (overlapEnd - overlapStart) / span));
}

/**
 * Computes annualized realized volatility from hourly log returns.
 */
export function computeRealizedVolatilityAnnualPct(
  candles: OhlcvCandle[]
): number {
  if (candles.length < 3) return 65; // fallback typical Solana vol
  const logReturns: number[] = [];
  for (let i = 1; i < candles.length; i++) {
    const prev = candles[i - 1].close;
    const curr = candles[i].close;
    if (prev > 0 && curr > 0) {
      logReturns.push(Math.log(curr / prev));
    }
  }
  if (logReturns.length < 2) return 65;
  const mean = logReturns.reduce((s, r) => s + r, 0) / logReturns.length;
  const variance =
    logReturns.reduce((s, r) => s + (r - mean) ** 2, 0) /
    (logReturns.length - 1);
  const hourlyStd = Math.sqrt(Math.max(0, variance));
  // Infer step hours from true median consecutive timestamp delta (immune to RWA weekend gaps)
  const deltas: number[] = [];
  for (let i = 1; i < candles.length; i++) {
    const dt = (candles[i].timestamp - candles[i - 1].timestamp) / 3600;
    if (Number.isFinite(dt) && dt > 0) deltas.push(dt);
  }
  deltas.sort((a, b) => a - b);
  const medianDt =
    deltas.length > 0 ? deltas[Math.floor(deltas.length / 2)] : 1;
  const dtHours = Math.max(1, Math.round(medianDt));
  const periodsPerYear = 8760 / dtHours;
  return Math.min(450, hourlyStd * Math.sqrt(periodsPerYear) * 100);
}

/**
 * Runs a full historical CLMM backtest over real CoinGecko Onchain OHLCV candles,
 * plus forward stress-test payoff curve & auto-range preset matrix.
 */
export function runClmmBacktest(
  pool: PoolListing,
  candles: OhlcvCandle[],
  depositUsd: number,
  lowerPriceInput: number,
  upperPriceInput: number,
  feeRateOverride?: number
): ClmmBacktestResult {
  const feeRate = feeRateOverride ?? pool.feeRate;
  const sortedCandles = [...candles].sort((a, b) => a.timestamp - b.timestamp);
  const startPrice =
    sortedCandles.length > 0 && sortedCandles[0].open > 0
      ? sortedCandles[0].open
      : pool.priceUsd;
  const currentPrice =
    sortedCandles.length > 0 && sortedCandles[sortedCandles.length - 1].close > 0
      ? sortedCandles[sortedCandles.length - 1].close
      : pool.priceUsd;

  // Map user-chosen % bounds around current price onto startPrice for clean historical backtest
  const lowerRatio =
    currentPrice > 0 ? Math.max(0.05, lowerPriceInput / currentPrice) : 0.85;
  const upperRatio =
    currentPrice > 0 ? Math.max(1.01, upperPriceInput / currentPrice) : 1.15;

  const btLower = startPrice * lowerRatio;
  const btUpper = startPrice * upperRatio;

  const sim = simulateOverCandles(
    pool,
    sortedCandles,
    depositUsd,
    startPrice,
    btLower,
    btUpper,
    feeRate,
    lowerRatio,
    upperRatio
  );

  const realizedVolAnnualPct = computeRealizedVolatilityAnnualPct(sortedCandles);
  // Parametric 95% 7-day VaR: 1.645 * sigma_annual * sqrt(7/365)
  const var95SevenDayPct = round2(
    Math.min(95, 1.645 * realizedVolAnnualPct * Math.sqrt(7 / 365))
  );

  // Forward Stress-Test Payoff Curve anchored at CURRENT spot price and user's [lowerPriceInput, upperPriceInput]
  const liveDep = computeClmmDeposit(
    depositUsd,
    currentPrice,
    lowerPriceInput,
    upperPriceInput
  );
  const shocks = [-50, -35, -25, -15, -10, -5, 0, 5, 10, 15, 25, 40, 65, 100];
  const stressCurve: StressPayoffPoint[] = shocks.map((shockPct) => {
    const p = currentPrice * (1 + shockPct / 100);
    const ev = evaluateClmmAtPrice(
      liveDep.liquidity,
      liveDep.baseAmount,
      liveDep.quoteUsd,
      lowerPriceInput,
      upperPriceInput,
      p
    );
    return {
      priceShockPct: shockPct,
      price: p,
      lpValueUsd: round2(ev.lpValueUsd),
      hodlValueUsd: round2(ev.hodlValueUsd),
      ilUsd: round2(ev.ilUsd),
      ilPct: round2(ev.ilPct),
      inRange: ev.inRange,
    };
  });

  // Edge Break-Even Days: how many days of projected fees cover IL at the lower edge
  const edgeEval = evaluateClmmAtPrice(
    liveDep.liquidity,
    liveDep.baseAmount,
    liveDep.quoteUsd,
    lowerPriceInput,
    upperPriceInput,
    lowerPriceInput
  );
  const dailyFeeUsd =
    sim.windowHours > 0 ? (sim.totalFeesEarnedUsd / sim.windowHours) * 24 : 0;
  const edgeBreakEvenDays =
    dailyFeeUsd > 0.01
      ? round2(Math.abs(edgeEval.ilUsd) / dailyFeeUsd)
      : null;

  // Auto-Range Preset Matrix (±5% to ±60%)
  const widths = [5, 10, 15, 25, 40, 60];
  const rawPresets: RangePresetResult[] = widths.map((w) => {
    const loRatio = Math.max(0.1, 1 - w / 100);
    const hiRatio = 1 + w / 100;
    const pSim = simulateOverCandles(
      pool,
      sortedCandles,
      depositUsd,
      startPrice,
      startPrice * loRatio,
      startPrice * hiRatio,
      feeRate,
      loRatio,
      hiRatio
    );
    const riskGrade: RangePresetResult["riskGrade"] =
      w <= 8
        ? "Degenerate"
        : w <= 15
          ? "Aggressive"
          : w <= 30
            ? "Balanced"
            : "Conservative";

    return {
      widthPct: w,
      label: `±${w}%`,
      lowerPrice: currentPrice * loRatio,
      upperPrice: currentPrice * hiRatio,
      capitalEfficiency: round2(pSim.capitalEfficiency),
      inRangePct: round2(pSim.inRangePct),
      feesEarnedUsd: round2(pSim.totalFeesEarnedUsd),
      endingIlUsd: round2(pSim.endingIlUsd),
      netPnlUsd: round2(pSim.netPnlUsd),
      netVsHodlUsd: round2(pSim.netVsHodlUsd),
      annualizedFeeAprPct: round2(pSim.projectedAnnualFeeAprPct),
      maxDrawdownPct: round2(pSim.maxDrawdownPct),
      riskGrade,
      recommended: false,
    };
  });

  // Mark best risk-adjusted preset (prioritize >= 65% in-range time & highest netVsHodlUsd)
  let bestIdx = 0;
  let bestScore = -Infinity;
  rawPresets.forEach((p, idx) => {
    const score =
      p.netVsHodlUsd -
      (p.inRangePct < 60 ? (60 - p.inRangePct) * (depositUsd * 0.002) : 0) -
      p.maxDrawdownPct * (depositUsd * 0.001);
    if (score > bestScore) {
      bestScore = score;
      bestIdx = idx;
    }
  });
  if (rawPresets[bestIdx]) rawPresets[bestIdx].recommended = true;

  // Risk Guard Alerts
  const riskAlerts: string[] = [];
  if (sim.inRangePct < 55) {
    riskAlerts.push(
      `Tight Range Alert: Price stayed inside your band only ${sim.inRangePct.toFixed(0)}% of the backtest window — high rebalance drag.`
    );
  }
  if (realizedVolAnnualPct > 110) {
    riskAlerts.push(
      `High Realized Volatility (${realizedVolAnnualPct.toFixed(0)}% annualized): consider widening to ±25%–±40% to avoid constant range-outs.`
    );
  }
  if (pool.reserveUsd < 100_000) {
    riskAlerts.push(
      `Thin Pool TVL ($${Math.round(pool.reserveUsd).toLocaleString("en-US")}): your deposit represents a large share of pool depth; exit slippage risk is elevated.`
    );
  }
  if (sim.netVsHodlUsd < 0) {
    riskAlerts.push(
      `Negative LP Alpha over window: fees ($${sim.totalFeesEarnedUsd.toFixed(0)}) did not offset impermanent loss ($${Math.abs(sim.endingIlUsd).toFixed(0)}) vs. simple HODL.`
    );
  }
  if (riskAlerts.length === 0) {
    riskAlerts.push(
      `Healthy Risk Profile: Range kept ${sim.inRangePct.toFixed(0)}% active time and outperformed HODL by +$${sim.netVsHodlUsd.toFixed(0)} over the window.`
    );
  }

  return {
    pool,
    depositUsd,
    feeRate,
    lowerPrice: lowerPriceInput,
    upperPrice: upperPriceInput,
    initialBaseAmount: liveDep.baseAmount,
    initialQuoteUsd: round2(liveDep.quoteUsd),
    initialBaseWeightPct: round2(liveDep.baseWeightPct),
    capitalEfficiency: round2(liveDep.capitalEfficiency),
    windowHours: sim.windowHours,
    realizedVolAnnualPct: round2(realizedVolAnnualPct),
    var95SevenDayPct,
    inRangePct: round2(sim.inRangePct),
    totalFeesEarnedUsd: round2(sim.totalFeesEarnedUsd),
    projectedAnnualFeeAprPct: round2(sim.projectedAnnualFeeAprPct),
    endingLpValueUsd: round2(sim.endingLpValueUsd),
    endingHodlValueUsd: round2(sim.endingHodlValueUsd),
    endingIlUsd: round2(sim.endingIlUsd),
    endingIlPct: round2(sim.endingIlPct),
    netPnlUsd: round2(sim.netPnlUsd),
    netVsHodlUsd: round2(sim.netVsHodlUsd),
    rebalancedNetPnlUsd: round2(sim.rebalancedNetPnlUsd),
    rebalancedVsStaticUsd: round2(sim.rebalancedVsStaticUsd),
    rebalanceCount: sim.rebalanceCount,
    rebalanceCostUsd: round2(sim.rebalanceCostUsd),
    maxDrawdownPct: round2(sim.maxDrawdownPct),
    edgeBreakEvenDays,
    riskAlerts,
    timeline: sim.timeline,
    stressCurve,
    presetMatrix: rawPresets,
  };
}

function simulateOverCandles(
  pool: PoolListing,
  candles: OhlcvCandle[],
  depositUsd: number,
  startPrice: number,
  lowerPrice: number,
  upperPrice: number,
  feeRate: number,
  lowerRatio = 0.85,
  upperRatio = 1.15
) {
  const dep = computeClmmDeposit(depositUsd, startPrice, lowerPrice, upperPrice);
  // Institutional active-tick share model:
  // On Solana CLMM/DLMM venues (Orca Whirlpools, Raydium CLMM, Meteora DLMM),
  // competing LPs are also concentrated around spot (avg ~4.5x vs v2 full-range).
  const isClmmVenue = /orca|clmm|meteora|whirlpool/i.test(pool.dex);
  const avgCompetingConcentration = isClmmVenue ? 4.5 : 1.0;
  const userEffectiveLiquidity = depositUsd * Math.min(dep.capitalEfficiency, 18);
  const poolActiveLiquidity = Math.max(
    pool.reserveUsd * 0.65 * avgCompetingConcentration,
    25_000
  );
  const feeShare = Math.min(
    0.75,
    userEffectiveLiquidity / (poolActiveLiquidity + userEffectiveLiquidity)
  );

  // Parallel Auto-Rebalance state (recuts range when candle closes outside [Pa, Pb])
  let rebLower = lowerPrice;
  let rebUpper = upperPrice;
  let rebDep = dep;
  let rebFeeShare = feeShare;
  let rebCumulativeFees = 0;
  let rebalanceCount = 0;
  let rebalanceCostUsd = 0;

  let cumulativeFees = 0;
  let totalOverlap = 0;
  let peakNet = depositUsd;
  let maxDrawdownPct = 0;

  const timeline: BacktestPoint[] = [];

  for (const c of candles) {
    // 1. Static CLMM LP
    const overlap = candleRangeOverlap(c.low, c.high, lowerPrice, upperPrice);
    totalOverlap += overlap;
    const candleFee = overlap * c.volumeUsd * feeRate * feeShare;
    cumulativeFees += candleFee;

    const ev = evaluateClmmAtPrice(
      dep.liquidity,
      dep.baseAmount,
      dep.quoteUsd,
      lowerPrice,
      upperPrice,
      c.close
    );
    const netLpValueUsd = ev.lpValueUsd + cumulativeFees;
    if (netLpValueUsd > peakNet) peakNet = netLpValueUsd;
    const dd = peakNet > 0 ? ((peakNet - netLpValueUsd) / peakNet) * 100 : 0;
    if (dd > maxDrawdownPct) maxDrawdownPct = dd;

    // 2. Auto-Rebalanced CLMM LP (with realistic swap + slippage drag on recut & dynamic feeShare)
    const rebOverlap = candleRangeOverlap(c.low, c.high, rebLower, rebUpper);
    rebCumulativeFees += rebOverlap * c.volumeUsd * feeRate * rebFeeShare;
    const rebEv = evaluateClmmAtPrice(
      rebDep.liquidity,
      rebDep.baseAmount,
      rebDep.quoteUsd,
      rebLower,
      rebUpper,
      c.close
    );
    let rebNetValue = rebEv.lpValueUsd + rebCumulativeFees;
    if ((c.close <= rebLower || c.close >= rebUpper) && rebEv.lpValueUsd > 50) {
      // Swapping ~50% of inventory to re-center incurs DEX fee + 0.15% slippage + $0.02 Solana priority fee
      const swapNotional = rebEv.lpValueUsd * 0.5;
      const cost = swapNotional * (feeRate + 0.0015) + 0.02;
      rebalanceCostUsd += cost;
      rebalanceCount += 1;
      const nextPrincipal = Math.max(0, rebEv.lpValueUsd - cost);
      rebLower = c.close * lowerRatio;
      rebUpper = c.close * upperRatio;
      rebDep = computeClmmDeposit(nextPrincipal, c.close, rebLower, rebUpper);
      const nextUserEff =
        nextPrincipal * Math.min(rebDep.capitalEfficiency, 18);
      rebFeeShare =
        nextUserEff > 0
          ? Math.min(0.75, nextUserEff / (poolActiveLiquidity + nextUserEff))
          : 0;
      rebNetValue = nextPrincipal + rebCumulativeFees;
    }

    timeline.push({
      timestamp: c.timestamp,
      label: c.label,
      price: c.close,
      lowerBound: lowerPrice,
      upperBound: upperPrice,
      inRange: ev.inRange,
      lpValueUsd: round2(ev.lpValueUsd),
      cumulativeFeesUsd: round2(cumulativeFees),
      netLpValueUsd: round2(netLpValueUsd),
      rebalancedNetValueUsd: round2(rebNetValue),
      hodlValueUsd: round2(ev.hodlValueUsd),
      ilPct: round2(ev.ilPct),
    });
  }

  const windowHours =
    candles.length >= 2
      ? Math.max(
          1,
          Math.round(
            (candles[candles.length - 1].timestamp - candles[0].timestamp) / 3600
          )
        )
      : 24;

  const inRangePct =
    candles.length > 0 ? (totalOverlap / candles.length) * 100 : 100;

  const last = timeline[timeline.length - 1];
  const endingLpValueUsd = last ? last.lpValueUsd : depositUsd;
  const endingHodlValueUsd = last ? last.hodlValueUsd : depositUsd;
  const endingIlUsd = endingLpValueUsd - endingHodlValueUsd;
  const endingIlPct =
    endingHodlValueUsd > 0 ? (endingIlUsd / endingHodlValueUsd) * 100 : 0;
  const netLpTotal = endingLpValueUsd + cumulativeFees;
  const netPnlUsd = netLpTotal - depositUsd;
  const netVsHodlUsd = netLpTotal - endingHodlValueUsd;
  const rebalancedEndTotal =
    rebalanceCount === 0
      ? netLpTotal
      : last
        ? last.rebalancedNetValueUsd
        : depositUsd;
  const rebalancedNetPnlUsd =
    rebalanceCount === 0 ? netPnlUsd : rebalancedEndTotal - depositUsd;
  const rebalancedVsStaticUsd =
    rebalanceCount === 0 ? 0 : rebalancedEndTotal - netLpTotal;
  const projectedAnnualFeeAprPct =
    depositUsd > 0 && windowHours > 0
      ? Math.min(
          999,
          (cumulativeFees / depositUsd) * (8760 / windowHours) * 100
        )
      : 0;

  return {
    capitalEfficiency: dep.capitalEfficiency,
    windowHours,
    inRangePct,
    totalFeesEarnedUsd: cumulativeFees,
    projectedAnnualFeeAprPct,
    endingLpValueUsd,
    endingHodlValueUsd,
    endingIlUsd,
    endingIlPct,
    netPnlUsd,
    netVsHodlUsd,
    rebalancedNetPnlUsd,
    rebalancedVsStaticUsd,
    rebalanceCount,
    rebalanceCostUsd,
    maxDrawdownPct,
    timeline,
  };
}

/**
 * Treasury & Trader Risk-Budget Position Sizer.
 * Combines fixed-fractional stop-loss risk budgeting with AMM pool liquidity caps
 * so an emergency market stop-loss never triggers catastrophic exit slippage.
 */
export function computeRiskSizedPosition(params: {
  equityUsd: number;
  maxRiskPct: number;
  maxSinglePositionPct: number;
  entryPrice: number;
  stopLossPrice: number;
  takeProfitPrice: number;
  poolReserveUsd: number;
  feeRate: number;
}): {
  stopDistancePct: number;
  rewardDistancePct: number;
  rewardToRisk: number;
  maxRiskDollars: number;
  riskBudgetSizeUsd: number;
  liquiditySafeCapUsd: number;
  equityCapUsd: number;
  recommendedSizeUsd: number;
  bindingConstraint: "Risk Budget" | "Pool Liquidity (<2% Exit)" | "Max Exposure Cap";
  estimatedStopSlippagePct: number;
  effectiveLossAtStopUsd: number;
  tokenQuantity: number;
} {
  const {
    equityUsd,
    maxRiskPct,
    maxSinglePositionPct,
    entryPrice,
    stopLossPrice,
    takeProfitPrice,
    poolReserveUsd,
    feeRate,
  } = params;

  const stopDistancePct =
    entryPrice > 0
      ? Math.max(0.5, (Math.abs(entryPrice - stopLossPrice) / entryPrice) * 100)
      : 5;
  const rewardDistancePct =
    entryPrice > 0
      ? Math.max(0.1, (Math.abs(takeProfitPrice - entryPrice) / entryPrice) * 100)
      : 10;
  const rewardToRisk = rewardDistancePct / stopDistancePct;

  const maxRiskDollars = equityUsd * (maxRiskPct / 100);
  const riskBudgetSizeUsd = maxRiskDollars / (stopDistancePct / 100);

  // Cap exit size so emergency stop-loss market sell suffers <= 2% pure price impact
  const quoteDepth = Math.max(poolReserveUsd / 2, 0);
  const liquiditySafeCapUsd = (quoteDepth * 0.02) / 0.98;
  const equityCapUsd = equityUsd * (maxSinglePositionPct / 100);

  const recommendedSizeUsd = Math.max(
    0,
    Math.min(riskBudgetSizeUsd, liquiditySafeCapUsd, equityCapUsd)
  );

  let bindingConstraint:
    | "Risk Budget"
    | "Pool Liquidity (<2% Exit)"
    | "Max Exposure Cap" = "Risk Budget";
  if (
    liquiditySafeCapUsd <= riskBudgetSizeUsd &&
    liquiditySafeCapUsd <= equityCapUsd
  ) {
    bindingConstraint = "Pool Liquidity (<2% Exit)";
  } else if (equityCapUsd <= riskBudgetSizeUsd) {
    bindingConstraint = "Max Exposure Cap";
  }

  // Estimate actual exit slippage when exiting recommendedSizeUsd at stop price
  const stopNotional = recommendedSizeUsd * (1 - stopDistancePct / 100);
  const netSell = stopNotional * (1 - feeRate);
  const actualExit =
    quoteDepth > 0 ? (quoteDepth * netSell) / (quoteDepth + netSell) : 0;
  const estimatedStopSlippagePct =
    stopNotional > 0 ? ((stopNotional - actualExit) / stopNotional) * 100 : 0;
  const effectiveLossAtStopUsd = Math.max(0, recommendedSizeUsd - actualExit);
  const tokenQuantity = entryPrice > 0 ? recommendedSizeUsd / entryPrice : 0;

  return {
    stopDistancePct: round2(stopDistancePct),
    rewardDistancePct: round2(rewardDistancePct),
    rewardToRisk: round2(rewardToRisk),
    maxRiskDollars: round2(maxRiskDollars),
    riskBudgetSizeUsd: round2(riskBudgetSizeUsd),
    liquiditySafeCapUsd: round2(liquiditySafeCapUsd),
    equityCapUsd: round2(equityCapUsd),
    recommendedSizeUsd: round2(recommendedSizeUsd),
    bindingConstraint,
    estimatedStopSlippagePct: round2(estimatedStopSlippagePct),
    effectiveLossAtStopUsd: round2(effectiveLossAtStopUsd),
    tokenQuantity,
  };
}

/**
 * Shared exact mark-to-market evaluator used identically by both the Terminal Positions Dock
 * and the full Simulated Portfolio panel.
 */
export function evaluatePaperPosition(
  pos: PaperPosition,
  liveMarkPriceUsd: number | undefined,
  nowMs: number
): {
  currentPrice: number;
  currentValueUsd: number;
  accruedFeesUsd: number;
  pnlUsd: number;
  pnlPct: number;
  inRange: boolean;
  alertType: "none" | "below-range" | "above-range" | "sl-hit" | "tp-hit";
} {
  const currentPrice =
    liveMarkPriceUsd && Number.isFinite(liveMarkPriceUsd) && liveMarkPriceUsd > 0
      ? liveMarkPriceUsd
      : pos.entryPrice;
  const openedMs = Date.parse(pos.openedAt);
  const hoursOpen = Number.isFinite(openedMs)
    ? Math.max(0, (nowMs - openedMs) / 3_600_000)
    : 0;

  if (pos.mode === "clmm-lp" && pos.lowerPrice && pos.upperPrice) {
    const dep = computeClmmDeposit(
      pos.capitalUsd,
      pos.entryPrice,
      pos.lowerPrice,
      pos.upperPrice
    );
    const ev = evaluateClmmAtPrice(
      dep.liquidity,
      dep.baseAmount,
      dep.quoteUsd,
      pos.lowerPrice,
      pos.upperPrice,
      currentPrice
    );
    const isClmmVenue = /orca|clmm|meteora|whirlpool/i.test(pos.dex);
    const avgConc = isClmmVenue ? 4.5 : 1.0;
    const userEff = pos.capitalUsd * Math.min(dep.capitalEfficiency, 18);
    const poolAct = Math.max(pos.poolReserveUsd * 0.65 * avgConc, 25_000);
    const share = userEff > 0 ? Math.min(0.75, userEff / (poolAct + userEff)) : 0;
    const accruedFeesUsd = ev.inRange
      ? (pos.poolVolume24hUsd / 24) * hoursOpen * pos.feeRate * share
      : 0;
    const currentValueUsd = ev.lpValueUsd + accruedFeesUsd;
    const pnlUsd = currentValueUsd - pos.capitalUsd;
    const pnlPct = pos.capitalUsd > 0 ? (pnlUsd / pos.capitalUsd) * 100 : 0;
    const alertType = !ev.inRange
      ? currentPrice <= pos.lowerPrice
        ? "below-range"
        : "above-range"
      : "none";
    return {
      currentPrice,
      currentValueUsd,
      accruedFeesUsd,
      pnlUsd,
      pnlPct,
      inRange: ev.inRange,
      alertType,
    };
  }

  const mult =
    pos.entryPrice > 0 && currentPrice > 0 ? currentPrice / pos.entryPrice : 1;
  const currentValueUsd = pos.capitalUsd * mult;
  const pnlUsd = currentValueUsd - pos.capitalUsd;
  const pnlPct = pos.capitalUsd > 0 ? (pnlUsd / pos.capitalUsd) * 100 : 0;
  const alertType =
    pos.stopLossPrice && currentPrice <= pos.stopLossPrice
      ? "sl-hit"
      : pos.takeProfitPrice && currentPrice >= pos.takeProfitPrice
        ? "tp-hit"
        : "none";
  return {
    currentPrice,
    currentValueUsd,
    accruedFeesUsd: 0,
    pnlUsd,
    pnlPct,
    inRange: true,
    alertType,
  };
}

function round2(n: number): number {
  if (!Number.isFinite(n)) return 0;
  return Math.round((n + Number.EPSILON) * 100) / 100;
}
