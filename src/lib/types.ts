export type DataSourceTier =
  | "coingecko-pro"
  | "coingecko-demo"
  | "geckoterminal-public";

export interface PoolListing {
  address: string;
  name: string;
  baseSymbol: string;
  quoteSymbol: string;
  baseMint: string;
  quoteMint: string;
  baseImageUrl: string | null;
  quoteImageUrl: string | null;
  dex: string;
  priceUsd: number;
  priceChange24hPct: number | null;
  reserveUsd: number;
  volume24hUsd: number;
  feeRate: number;
  estimatedBaseAprPct: number;
  txns24h: number;
  createdAt: string | null;
  geckoTerminalUrl: string;
  dexLaunchUrl: string;
}

export interface OhlcvCandle {
  timestamp: number; // unix seconds
  label: string;
  open: number;
  high: number;
  low: number;
  close: number;
  volumeUsd: number;
}

export interface BacktestPoint {
  timestamp: number;
  label: string;
  price: number;
  lowerBound: number;
  upperBound: number;
  inRange: boolean;
  lpValueUsd: number;
  cumulativeFeesUsd: number;
  netLpValueUsd: number;
  rebalancedNetValueUsd: number;
  hodlValueUsd: number;
  ilPct: number;
}

export interface StressPayoffPoint {
  priceShockPct: number;
  price: number;
  lpValueUsd: number;
  hodlValueUsd: number;
  ilUsd: number;
  ilPct: number;
  inRange: boolean;
}

export interface RangePresetResult {
  widthPct: number;
  label: string;
  lowerPrice: number;
  upperPrice: number;
  capitalEfficiency: number;
  inRangePct: number;
  feesEarnedUsd: number;
  endingIlUsd: number;
  netPnlUsd: number;
  netVsHodlUsd: number;
  annualizedFeeAprPct: number;
  maxDrawdownPct: number;
  riskGrade: "Conservative" | "Balanced" | "Aggressive" | "Degenerate";
  recommended: boolean;
}

export interface ClmmBacktestResult {
  pool: PoolListing;
  depositUsd: number;
  feeRate: number;
  lowerPrice: number;
  upperPrice: number;
  initialBaseAmount: number;
  initialQuoteUsd: number;
  initialBaseWeightPct: number;
  capitalEfficiency: number;
  windowHours: number;
  realizedVolAnnualPct: number;
  var95SevenDayPct: number;
  inRangePct: number;
  totalFeesEarnedUsd: number;
  projectedAnnualFeeAprPct: number;
  endingLpValueUsd: number;
  endingHodlValueUsd: number;
  endingIlUsd: number;
  endingIlPct: number;
  netPnlUsd: number;
  netVsHodlUsd: number;
  rebalancedNetPnlUsd: number;
  rebalancedVsStaticUsd: number;
  rebalanceCount: number;
  rebalanceCostUsd: number;
  maxDrawdownPct: number;
  edgeBreakEvenDays: number | null;
  riskAlerts: string[];
  timeline: BacktestPoint[];
  stressCurve: StressPayoffPoint[];
  presetMatrix: RangePresetResult[];
}

export interface PaperPosition {
  id: string;
  mode: "clmm-lp" | "spot-long";
  poolAddress: string;
  poolName: string;
  dex: string;
  baseSymbol: string;
  baseMint: string;
  openedAt: string;
  entryPrice: number;
  capitalUsd: number;
  feeRate: number;
  poolReserveUsd: number;
  poolVolume24hUsd: number;
  // CLMM LP specific
  lowerPrice?: number;
  upperPrice?: number;
  // Spot risk-managed specific
  stopLossPrice?: number;
  takeProfitPrice?: number;
  maxRiskPct?: number;
}
