"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  Area,
  CartesianGrid,
  ComposedChart,
  Line,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import {
  AlertTriangle,
  BookOpen,
  Briefcase,
  CandlestickChart,
  Check,
  CheckCircle2,
  Compass,
  Download,
  ExternalLink,
  LineChart as LineChartIcon,
  Link2,
  Moon,
  PlusCircle,
  RefreshCw,
  Search,
  Sparkles,
  Sun,
  Trash2,
  Wallet,
} from "lucide-react";
import { evaluatePaperPosition, runClmmBacktest } from "@/lib/clmm-math";
import { formatPct, formatPrice, formatUsd } from "@/lib/format";
import {
  detectBrowserLocale,
  LOCALE_OPTIONS,
  localizeRiskAlert,
  localizeRiskGrade,
  RL_DICT,
  type Locale,
} from "@/lib/i18n";
import type { OhlcvCandle, PaperPosition, PoolListing } from "@/lib/types";
import { CompactRiskTicket } from "./CompactRiskTicket";
import { LanguagePopover } from "./LanguagePopover";
import { OhlcvBandChart } from "./OhlcvBandChart";
import { PaperDeskPanel } from "./PaperDeskPanel";
import { QuantModelModal } from "./QuantModelModal";
import { RiskSizerPanel } from "./RiskSizerPanel";
import { getVenueStyle, TokenPairAvatar } from "./TokenPairAvatar";

type ActiveTab = "backtest" | "sizer" | "paper";
type ChartMode = "price-band" | "equity" | "stress";
type DockTab = "grid" | "attr" | "venues" | "positions";
type TicketMode = "lp" | "spot";
type ScreenerCat = "all" | "rwa" | "orca" | "raydium" | "meteora";
type ThemeMode = "dark" | "light";

const STORAGE_KEY = "rangelab_paper_desk_v1";
const RANGE_PRESETS = [5, 10, 15, 25, 40, 60];
const QUICK_CAPS = [5000, 10000, 25000, 100000];

interface SolanaProvider {
  connect: () => Promise<{ publicKey: { toString(): string } }>;
  publicKey?: { toString(): string };
}

declare global {
  interface Window {
    phantom?: { solana?: SolanaProvider };
    solflare?: SolanaProvider;
    solana?: SolanaProvider;
  }
}

export function RangeLabTerminal() {
  const [locale, setLocale] = useState<Locale>("en");
  const [theme, setTheme] = useState<ThemeMode>("dark");
  const [modelOpen, setModelOpen] = useState(false);

  const [activeTab, setActiveTab] = useState<ActiveTab>("backtest");
  const [chartMode, setChartMode] = useState<ChartMode>("price-band");
  const [priceStyle, setPriceStyle] = useState<"candles" | "line">("candles");
  const [dockTab, setDockTab] = useState<DockTab>("grid");
  const [ticketMode, setTicketMode] = useState<TicketMode>("lp");

  const [category, setCategory] = useState<ScreenerCat>("all");
  const [pools, setPools] = useState<PoolListing[]>([]);
  const [poolsLoading, setPoolsLoading] = useState(true);
  const [searchQuery, setSearchQuery] = useState("");
  const [selectedPool, setSelectedPool] = useState<PoolListing | null>(null);

  const [windowDays, setWindowDays] = useState<7 | 30>(7);
  const [candles, setCandles] = useState<OhlcvCandle[]>([]);
  const [candlesPoolAddress, setCandlesPoolAddress] = useState<string | null>(
    null
  );
  const [candlesWindowDays, setCandlesWindowDays] = useState<7 | 30 | null>(
    null
  );
  const [candlesLoading, setCandlesLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const poolsReqRef = useRef(0);
  const ohlcvReqRef = useRef(0);
  const searchMountedRef = useRef(false);
  const toastTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const [depositUsd, setDepositUsd] = useState(25000);
  const [lowerPct, setLowerPct] = useState(15);
  const [upperPct, setUpperPct] = useState(15);

  const [connectedWallet, setConnectedWallet] = useState<string | null>(null);

  const [paperCash, setPaperCash] = useState(100000);
  const [paperPositions, setPaperPositions] = useState<PaperPosition[]>([]);
  const [paperHydrated, setPaperHydrated] = useState(false);
  const [marks, setMarks] = useState<
    Record<string, { priceUsd: number; reserveUsd: number; volume24hUsd: number }>
  >({});
  const [marking, setMarking] = useState(false);
  const [deployToast, setDeployToast] = useState<string | null>(null);
  const [linkCopied, setLinkCopied] = useState(false);
  const initialPoolParamRef = useRef<string | null>(null);

  const t = RL_DICT[locale];

  // Hydrate locale, theme, portfolio, and shareable URL parameters (StrictMode-safe)
  useEffect(() => {
    try {
      const savedLocale = localStorage.getItem(
        "rangelab_locale"
      ) as Locale | null;
      if (savedLocale && LOCALE_OPTIONS.some((o) => o.code === savedLocale)) {
        setLocale(savedLocale);
      } else {
        setLocale(detectBrowserLocale());
      }
      const savedTheme = localStorage.getItem("rangelab_theme");
      if (savedTheme === "light" || savedTheme === "dark") {
        setTheme(savedTheme);
        document.documentElement.setAttribute("data-theme", savedTheme);
      }
      const raw = localStorage.getItem(STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw) as {
          cash?: number;
          positions?: PaperPosition[];
        };
        if (
          typeof parsed.cash === "number" &&
          Number.isFinite(parsed.cash) &&
          parsed.cash >= 0
        ) {
          setPaperCash(parsed.cash);
        }
        if (Array.isArray(parsed.positions)) {
          setPaperPositions(
            parsed.positions.filter(
              (p): p is PaperPosition =>
                Boolean(
                  p &&
                    typeof p === "object" &&
                    typeof p.id === "string" &&
                    typeof p.poolAddress === "string" &&
                    typeof p.capitalUsd === "number" &&
                    Number.isFinite(p.capitalUsd)
                )
            )
          );
        }
      }
      const params = new URLSearchParams(window.location.search);
      const p = params.get("pool");
      if (p) initialPoolParamRef.current = p;
      const lo = Number(params.get("lo"));
      const hi = Number(params.get("hi"));
      const d = Number(params.get("d"));
      const cap = Number(params.get("cap"));
      if (Number.isFinite(lo) && lo >= 2 && lo <= 70) setLowerPct(Math.round(lo));
      if (Number.isFinite(hi) && hi >= 2 && hi <= 120) setUpperPct(Math.round(hi));
      if (d === 7 || d === 30) setWindowDays(d);
      if (Number.isFinite(cap) && cap >= 500 && cap <= 1_000_000) {
        setDepositUsd(Math.round(cap));
      }
    } catch {
      // ignore
    } finally {
      setPaperHydrated(true);
    }
  }, []);

  useEffect(() => {
    if (!paperHydrated) return;
    try {
      localStorage.setItem(
        STORAGE_KEY,
        JSON.stringify({ cash: paperCash, positions: paperPositions })
      );
    } catch {
      // ignore
    }
  }, [paperHydrated, paperCash, paperPositions]);

  useEffect(() => {
    return () => {
      if (toastTimerRef.current) clearTimeout(toastTimerRef.current);
    };
  }, []);

  const toggleTheme = () => {
    const next: ThemeMode = theme === "dark" ? "light" : "dark";
    setTheme(next);
    document.documentElement.setAttribute("data-theme", next);
    try {
      localStorage.setItem("rangelab_theme", next);
    } catch {
      // ignore
    }
  };

  const handleLocaleChange = (next: Locale) => {
    setLocale(next);
    try {
      localStorage.setItem("rangelab_locale", next);
    } catch {
      // ignore
    }
  };

  const showToast = useCallback((msg: string) => {
    if (toastTimerRef.current) clearTimeout(toastTimerRef.current);
    setDeployToast(msg);
    toastTimerRef.current = setTimeout(() => setDeployToast(null), 3500);
  }, []);

  const handleCopyStrategyLink = async () => {
    if (!selectedPool || typeof window === "undefined") return;
    const url = new URL(window.location.href);
    url.searchParams.set("pool", selectedPool.address);
    url.searchParams.set("lo", String(lowerPct));
    url.searchParams.set("hi", String(upperPct));
    url.searchParams.set("d", String(windowDays));
    url.searchParams.set("cap", String(depositUsd));
    window.history.replaceState({}, "", url.toString());
    try {
      await navigator.clipboard.writeText(url.toString());
    } catch {
      // fallback still updates URL
    }
    setLinkCopied(true);
    showToast(
      locale === "zh"
        ? "策略分享链接已复制"
        : locale === "ja"
          ? "戦略リンクをコピーしました"
          : locale === "ko"
            ? "전략 링크가 복사되었습니다"
            : locale === "es"
              ? "Enlace de estrategia copiado"
              : "Strategy link copied to clipboard"
    );
    setTimeout(() => setLinkCopied(false), 2000);
  };

  const loadPools = useCallback(async (q = "", cat: ScreenerCat = "all") => {
    const reqId = ++poolsReqRef.current;
    setPoolsLoading(true);
    setError(null);
    try {
      const url = q.trim()
        ? `/api/pools?q=${encodeURIComponent(q.trim())}`
        : `/api/pools?category=${cat}`;
      const res = await fetch(url);
      const json = await res.json();
      if (reqId !== poolsReqRef.current) return;
      if (!res.ok) throw new Error(json.error || "Failed to load Solana pools");
      let list = (json.pools || []) as PoolListing[];

      const deepAddr = initialPoolParamRef.current;
      if (deepAddr) {
        initialPoolParamRef.current = null;
        let deepPool = list.find((p) => p.address === deepAddr) || null;
        if (!deepPool) {
          try {
            const pRes = await fetch(
              `/api/pools?address=${encodeURIComponent(deepAddr)}`
            );
            if (pRes.ok) {
              const pJson = await pRes.json();
              if (reqId !== poolsReqRef.current) return;
              if (pJson.pool) {
                deepPool = pJson.pool as PoolListing;
                list = [deepPool, ...list];
              }
            }
          } catch {
            // fallback to list[0]
          }
        }
        setPools(list);
        if (deepPool) {
          setSelectedPool(deepPool);
          return;
        }
      } else {
        setPools(list);
      }

      if (list.length > 0) {
        setSelectedPool((prev) =>
          prev && !q.trim() && list.some((p) => p.address === prev.address)
            ? prev
            : list[0]
        );
      }
    } catch (err) {
      if (reqId !== poolsReqRef.current) return;
      setError(err instanceof Error ? err.message : "Failed to load pools");
    } finally {
      if (reqId === poolsReqRef.current) setPoolsLoading(false);
    }
  }, []);

  const loadBacktestCandles = useCallback(
    async (poolAddr: string, days: 7 | 30) => {
      const reqId = ++ohlcvReqRef.current;
      setCandlesLoading(true);
      setError(null);
      try {
        const res = await fetch(
          `/api/backtest?pool=${encodeURIComponent(poolAddr)}&window=${days}&deposit=25000&lowerPct=15&upperPct=15`
        );
        const json = await res.json();
        if (reqId !== ohlcvReqRef.current) return;
        if (!res.ok)
          throw new Error(json.error || "Failed to load OHLCV candles");
        setCandles((json.candles || []) as OhlcvCandle[]);
        setCandlesPoolAddress(poolAddr);
        setCandlesWindowDays(days);
      } catch (err) {
        if (reqId !== ohlcvReqRef.current) return;
        setCandles([]);
        setCandlesPoolAddress(null);
        setCandlesWindowDays(null);
        setError(err instanceof Error ? err.message : "OHLCV fetch failed");
      } finally {
        if (reqId === ohlcvReqRef.current) setCandlesLoading(false);
      }
    },
    []
  );

  useEffect(() => {
    void loadPools();
  }, [loadPools]);

  // Debounced live watchlist search + automatic restoration when cleared
  useEffect(() => {
    if (!searchMountedRef.current) {
      searchMountedRef.current = true;
      return;
    }
    const trimmed = searchQuery.trim();
    const timer = setTimeout(() => {
      void loadPools(trimmed, category);
    }, trimmed ? 350 : 0);
    return () => clearTimeout(timer);
  }, [searchQuery, category, loadPools]);

  useEffect(() => {
    if (selectedPool) {
      void loadBacktestCandles(selectedPool.address, windowDays);
    }
  }, [selectedPool, windowDays, loadBacktestCandles]);

  const backtest = useMemo(() => {
    if (
      !selectedPool ||
      candles.length === 0 ||
      candlesPoolAddress !== selectedPool.address ||
      candlesWindowDays !== windowDays
    ) {
      return null;
    }
    const spot = candles[candles.length - 1]?.close || selectedPool.priceUsd;
    const lowerPrice = spot * (1 - lowerPct / 100);
    const upperPrice = spot * (1 + upperPct / 100);
    return runClmmBacktest(
      selectedPool,
      candles,
      depositUsd,
      lowerPrice,
      upperPrice
    );
  }, [
    selectedPool,
    candles,
    candlesPoolAddress,
    candlesWindowDays,
    windowDays,
    depositUsd,
    lowerPct,
    upperPct,
  ]);

  const optimalPreset = useMemo(() => {
    if (!backtest) return null;
    return backtest.presetMatrix.find((r) => r.recommended) || null;
  }, [backtest]);

  const isAlreadyOptimal = Boolean(
    optimalPreset &&
      lowerPct === optimalPreset.widthPct &&
      upperPct === optimalPreset.widthPct
  );

  const refreshPaperMarks = useCallback(async () => {
    if (paperPositions.length === 0) return;
    setMarking(true);
    try {
      const addrs = Array.from(
        new Set(paperPositions.map((p) => p.poolAddress))
      );
      const res = await fetch(
        `/api/mark?pools=${encodeURIComponent(addrs.join(","))}`
      );
      const json = await res.json();
      if (res.ok && json.marks) setMarks(json.marks);
    } catch {
      // ignore
    } finally {
      setMarking(false);
    }
  }, [paperPositions]);

  useEffect(() => {
    if (paperPositions.length === 0) return;
    void refreshPaperMarks();
    const id = setInterval(() => void refreshPaperMarks(), 30_000);
    return () => clearInterval(id);
  }, [paperPositions.length, refreshPaperMarks]);

  const handleDeployPaperLp = () => {
    if (!backtest || !selectedPool) return;
    const cap = Math.min(depositUsd, paperCash);
    if (cap < 100) {
      showToast(
        locale === "zh"
          ? "可用模拟现金不足，请先平仓或重置金库。"
          : locale === "ja"
            ? "利用可能資金が不足しています。ポジションを決済するかリセットしてください。"
            : locale === "ko"
              ? "사용 가능한 현금이 부족합니다. 포지션을 종료하거나 초기화하세요."
              : locale === "es"
                ? "Efectivo insuficiente — cierra una posición o reinicia."
                : "Insufficient cash — close a position or reset."
      );
      return;
    }
    const spot = candles[candles.length - 1]?.close || selectedPool.priceUsd;
    const newPos: PaperPosition = {
      id: `lp-${Date.now()}`,
      mode: "clmm-lp",
      poolAddress: selectedPool.address,
      poolName: selectedPool.name,
      dex: selectedPool.dex,
      baseSymbol: selectedPool.baseSymbol,
      baseMint: selectedPool.baseMint,
      openedAt: new Date().toISOString(),
      entryPrice: spot,
      capitalUsd: cap,
      feeRate: selectedPool.feeRate,
      poolReserveUsd: selectedPool.reserveUsd,
      poolVolume24hUsd: selectedPool.volume24hUsd,
      lowerPrice: backtest.lowerPrice,
      upperPrice: backtest.upperPrice,
    };
    setPaperCash((c) => Math.max(0, Math.round((c - cap) * 100) / 100));
    setPaperPositions((prev) => [newPos, ...prev]);
    setDockTab("positions");
    const pair = `${selectedPool.baseSymbol}/${selectedPool.quoteSymbol}`;
    showToast(
      locale === "zh"
        ? `已部署 ${formatUsd(cap)} CLMM LP（${pair}，-${lowerPct}% / +${upperPct}%）`
        : locale === "ja"
          ? `${pair} に ${formatUsd(cap)} の CLMM LP を配備しました（-${lowerPct}% / +${upperPct}%）`
          : locale === "ko"
            ? `${pair}에 ${formatUsd(cap)} CLMM LP 배포 완료 (-${lowerPct}% / +${upperPct}%)`
            : locale === "es"
              ? `LP CLMM desplegado: ${formatUsd(cap)} en ${pair} (-${lowerPct}% / +${upperPct}%)`
              : `Deployed ${formatUsd(cap)} CLMM LP on ${pair} (-${lowerPct}% / +${upperPct}%)`
    );
  };

  const handleOpenPaperSpot = (pos: PaperPosition) => {
    setPaperCash((c) =>
      Math.max(0, Math.round((c - pos.capitalUsd) * 100) / 100)
    );
    setPaperPositions((prev) => [pos, ...prev]);
    setDockTab("positions");
    showToast(
      locale === "zh"
        ? `已开仓 ${formatUsd(pos.capitalUsd)} 风控多单（${pos.baseSymbol}）`
        : locale === "ja"
          ? `${pos.baseSymbol} に ${formatUsd(pos.capitalUsd)} の損切り付きロングを建玉しました`
          : locale === "ko"
            ? `${pos.baseSymbol} ${formatUsd(pos.capitalUsd)} 손절 보호 롱 포지션 오픈`
            : locale === "es"
              ? `Largo con stop-loss abierto: ${formatUsd(pos.capitalUsd)} en ${pos.baseSymbol}`
              : `Opened ${formatUsd(pos.capitalUsd)} stop-guarded long on ${pos.baseSymbol}`
    );
  };

  const handleClosePaperPosition = (id: string, realizedUsd: number) => {
    setPaperPositions((prev) => prev.filter((p) => p.id !== id));
    setPaperCash((c) => Math.round((c + realizedUsd) * 100) / 100);
  };

  const handleLoadSamplePortfolio = () => {
    if (pools.length === 0) return;
    const p1 = pools[0];
    const p2 = pools[1] || pools[0];
    const p3 = pools[2] || pools[0];
    const samplePositions: PaperPosition[] = [
      {
        id: `lp-sample-1-${Date.now()}`,
        mode: "clmm-lp",
        poolAddress: p1.address,
        poolName: p1.name,
        dex: p1.dex,
        baseSymbol: p1.baseSymbol,
        baseMint: p1.baseMint,
        openedAt: new Date(Date.now() - 18 * 3_600_000).toISOString(),
        entryPrice: p1.priceUsd * 0.99,
        capitalUsd: 30000,
        feeRate: p1.feeRate,
        poolReserveUsd: p1.reserveUsd,
        poolVolume24hUsd: p1.volume24hUsd,
        lowerPrice: p1.priceUsd * 0.78,
        upperPrice: p1.priceUsd * 1.22,
      },
      {
        id: `lp-sample-2-${Date.now() + 1}`,
        mode: "clmm-lp",
        poolAddress: p2.address,
        poolName: p2.name,
        dex: p2.dex,
        baseSymbol: p2.baseSymbol,
        baseMint: p2.baseMint,
        openedAt: new Date(Date.now() - 12 * 3_600_000).toISOString(),
        entryPrice: p2.priceUsd * 1.07,
        capitalUsd: 15000,
        feeRate: p2.feeRate,
        poolReserveUsd: p2.reserveUsd,
        poolVolume24hUsd: p2.volume24hUsd,
        lowerPrice: p2.priceUsd * 1.02,
        upperPrice: p2.priceUsd * 1.12,
      },
      {
        id: `spot-sample-3-${Date.now() + 2}`,
        mode: "spot-long",
        poolAddress: p3.address,
        poolName: p3.name,
        dex: p3.dex,
        baseSymbol: p3.baseSymbol,
        baseMint: p3.baseMint,
        openedAt: new Date(Date.now() - 8 * 3_600_000).toISOString(),
        entryPrice: p3.priceUsd * 0.985,
        capitalUsd: 20000,
        feeRate: p3.feeRate,
        poolReserveUsd: p3.reserveUsd,
        poolVolume24hUsd: p3.volume24hUsd,
        stopLossPrice: p3.priceUsd * 0.92,
        takeProfitPrice: p3.priceUsd * 1.18,
        maxRiskPct: 1.5,
      },
    ];
    setPaperPositions(samplePositions);
    setPaperCash(35000);
  };

  const handleExportTearSheet = () => {
    if (!backtest || !selectedPool) return;
    const md = [
      `# RangeLab Quant Tear Sheet — ${selectedPool.name} (${selectedPool.dex})`,
      `Generated: ${new Date().toISOString()}`,
      `Data Source: CoinGecko API & GeckoTerminal`,
      ``,
      `## Parameters`,
      `- Pool: \`${selectedPool.address}\``,
      `- Deposit Capital: ${formatUsd(depositUsd, false, true)}`,
      `- Historical Backtest Band (T0 anchor): -${lowerPct}% (${formatPrice(backtestLower)}) to +${upperPct}% (${formatPrice(backtestUpper)})`,
      `- New Position Spot Band: -${lowerPct}% (${formatPrice(backtest.lowerPrice)}) to +${upperPct}% (${formatPrice(backtest.upperPrice)})`,
      `- Capital Efficiency vs v2: ${backtest.capitalEfficiency.toFixed(2)}x`,
      `- Window: ${windowDays}D (${backtest.timeline.length} bars)`,
      ``,
      `## Results & PnL Attribution`,
      `- Price Exposure (HODL): ${formatUsd(backtest.endingHodlValueUsd - depositUsd)}`,
      `- Impermanent Loss: ${formatUsd(backtest.endingIlUsd)} (${formatPct(backtest.endingIlPct)})`,
      `- Fee Revenue: +${formatUsd(backtest.totalFeesEarnedUsd)} (~${backtest.projectedAnnualFeeAprPct.toFixed(1)}% ann. APR)`,
      `- Static CLMM Net PnL: ${formatUsd(backtest.netPnlUsd)} (Alpha vs HODL: ${formatUsd(backtest.netVsHodlUsd)})`,
      `- Auto-Rebalanced Net PnL: ${formatUsd(backtest.rebalancedNetPnlUsd)} (${backtest.rebalanceCount} recuts, drag ${formatUsd(backtest.rebalanceCostUsd)})`,
      `- Time In-Range: ${backtest.inRangePct.toFixed(1)}%`,
      `- Realized Vol / 7D 95% VaR: ${backtest.realizedVolAnnualPct.toFixed(1)}% / -${backtest.var95SevenDayPct.toFixed(1)}%`,
    ].join("\n");

    const blob = new Blob([md], { type: "text/markdown;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `rangelab-${selectedPool.baseSymbol.toLowerCase()}-${selectedPool.quoteSymbol.toLowerCase()}-${windowDays}d.md`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleConnectWallet = async () => {
    const provider =
      window.phantom?.solana || window.solflare || window.solana;
    if (!provider) {
      showToast(
        locale === "zh"
          ? "未检测到 Phantom / Solflare 钱包插件，当前仍可完整使用模拟交易功能。"
          : locale === "ja"
            ? "Phantom / Solflare 拡張機能が見つかりません。シミュレーションはそのまま利用可能です。"
            : locale === "ko"
              ? "Phantom / Solflare 지갑 확장이 감지되지 않았습니다. 시뮬레이션 기능은 그대로 사용 가능합니다."
              : locale === "es"
                ? "No se detectó Phantom / Solflare. Puedes usar el simulador sin conectar."
                : "No Solana wallet extension detected — paper desk works without connecting."
      );
      return;
    }
    try {
      const resp = await provider.connect();
      const pk = resp?.publicKey?.toString() || provider.publicKey?.toString();
      if (pk) setConnectedWallet(pk);
    } catch {
      // cancelled
    }
  };

  const peerVenuePools = useMemo(() => {
    if (!selectedPool) return [];
    const key =
      `${selectedPool.baseSymbol}/${selectedPool.quoteSymbol}`.toUpperCase();
    return pools
      .filter(
        (p) =>
          `${p.baseSymbol}/${p.quoteSymbol}`.toUpperCase() === key &&
          p.reserveUsd > 0
      )
      .sort((a, b) => b.estimatedBaseAprPct - a.estimatedBaseAprPct);
  }, [pools, selectedPool]);

  const dockEvaluatedPositions = useMemo(() => {
    const nowMs = Date.now();
    return paperPositions.map((pos) => {
      const liveMark = marks[pos.poolAddress];
      const ev = evaluatePaperPosition(pos, liveMark?.priceUsd, nowMs);
      return {
        pos,
        currentPrice: ev.currentPrice,
        currentValue: ev.currentValueUsd,
        pnlUsd: ev.pnlUsd,
        pnlPct: ev.pnlPct,
        inRange: ev.inRange,
        alertType: ev.alertType,
      };
    });
  }, [paperPositions, marks]);

  const currentSpot =
    candlesPoolAddress === selectedPool?.address && candles.length > 0
      ? candles[candles.length - 1].close
      : selectedPool?.priceUsd || 0;

  const screenerCats: Array<{ id: ScreenerCat; label: string }> = [
    { id: "all", label: t.catTop },
    { id: "rwa", label: t.catRwa },
    { id: "orca", label: t.catOrca },
    { id: "raydium", label: t.catRay },
    { id: "meteora", label: t.catMet },
  ];

  const backtestUpper =
    backtest?.timeline[0]?.upperBound ?? backtest?.upperPrice ?? 0;
  const backtestLower =
    backtest?.timeline[0]?.lowerBound ?? backtest?.lowerPrice ?? 0;

  const selectedVenue = selectedPool ? getVenueStyle(selectedPool.dex) : null;

  /* Reusable Left Markets Watchlist Rail */
  const renderMarketsRail = () => (
    <aside className="flex min-h-0 flex-col bg-[var(--rl-panel)]">
      {/* Search + Category Filter Pills */}
      <div className="shrink-0 space-y-2.5 border-b border-[var(--rl-border)] p-3">
        <form
          onSubmit={(e) => {
            e.preventDefault();
            void loadPools(searchQuery, category);
          }}
          className="relative"
        >
          <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[var(--rl-text-muted)]" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder={t.searchPh}
            className="h-8 w-full rounded-md border border-[var(--rl-border)] bg-[var(--rl-canvas)] pl-8 pr-11 text-xs text-[var(--rl-text)] placeholder:text-[var(--rl-text-muted)] focus:border-[var(--rl-accent)] focus:outline-none"
          />
          {searchQuery && (
            <button
              type="button"
              onClick={() => {
                setSearchQuery("");
                void loadPools("", category);
              }}
              className="absolute right-2 top-1/2 -translate-y-1/2 text-[10px] font-medium text-[var(--rl-text-muted)] hover:text-[var(--rl-text)] cursor-pointer"
            >
              {t.clear}
            </button>
          )}
        </form>

        <div className="grid grid-cols-5 gap-1">
          {screenerCats.map((cat) => (
            <button
              key={cat.id}
              type="button"
              onClick={() => {
                setCategory(cat.id);
                setSearchQuery("");
                void loadPools("", cat.id);
              }}
              className={`rounded-md py-1 text-[11px] font-semibold transition cursor-pointer ${
                category === cat.id && !searchQuery
                  ? "bg-[var(--rl-accent-bg)] text-[var(--rl-accent)] ring-1 ring-inset ring-[var(--rl-accent-border)]"
                  : "bg-transparent text-[var(--rl-text-muted)] hover:bg-[var(--rl-surface)] hover:text-[var(--rl-text)]"
              }`}
            >
              {cat.label}
            </button>
          ))}
        </div>
      </div>

      {/* Column Micro-Header */}
      <div className="flex shrink-0 items-center justify-between border-b border-[var(--rl-border)] px-3 py-1.5 text-[10px] font-medium uppercase tracking-wider text-[var(--rl-text-muted)]">
        <span>{t.colPoolVenue}</span>
        <span>{t.colPriceApr}</span>
      </div>

      {/* Scrollable Commercial Markets Feed */}
      <div className="flex-1 overflow-y-auto divide-y divide-[var(--rl-border)]">
        {poolsLoading ? (
          <div className="space-y-2 p-3">
            {[0, 1, 2, 3, 4, 5, 6, 7].map((n) => (
              <div key={n} className="rl-skeleton h-12 rounded-md" />
            ))}
          </div>
        ) : pools.length === 0 ? (
          <div className="flex flex-col items-center justify-center gap-2.5 px-4 py-10 text-center">
            <p className="text-xs text-[var(--rl-text-sec)]">
              {locale === "zh"
                ? "未找到匹配的 Solana 流动池。"
                : locale === "ja"
                  ? "一致する Solana プールが見つかりません。"
                  : locale === "ko"
                    ? "일치하는 Solana 풀을 찾을 수 없습니다."
                    : locale === "es"
                      ? "No se encontraron pools de Solana."
                      : "No matching Solana pools found."}
            </p>
            <button
              type="button"
              onClick={() => {
                setSearchQuery("");
                setCategory("all");
                void loadPools("", "all");
              }}
              className="rounded-md border border-[var(--rl-border-strong)] bg-[var(--rl-surface)] px-3 py-1 text-xs font-semibold text-[var(--rl-text)] hover:border-[var(--rl-accent)] hover:text-[var(--rl-accent)] cursor-pointer"
            >
              {t.clear}
            </button>
          </div>
        ) : (
          pools.map((pool) => {
            const active = selectedPool?.address === pool.address;
            const venue = getVenueStyle(pool.dex);
            const chg = pool.priceChange24hPct;
            return (
              <button
                key={pool.address}
                type="button"
                onClick={() => setSelectedPool(pool)}
                className={`relative flex w-full items-center justify-between gap-2 px-3 py-2.5 text-left transition cursor-pointer ${
                  active
                    ? "bg-[var(--rl-active-row)]"
                    : "hover:bg-[var(--rl-surface)]/70"
                }`}
              >
                {active && (
                  <span className="absolute bottom-1.5 left-0 top-1.5 w-[2.5px] rounded-r bg-[var(--rl-accent)]" />
                )}
                <div className="flex min-w-0 items-center gap-2.5">
                  <TokenPairAvatar
                    baseSymbol={pool.baseSymbol}
                    quoteSymbol={pool.quoteSymbol}
                    baseImageUrl={pool.baseImageUrl}
                    quoteImageUrl={pool.quoteImageUrl}
                    size={22}
                  />
                  <div className="min-w-0">
                    <div className="flex items-center gap-1.5">
                      <span className="truncate text-xs font-semibold text-[var(--rl-text)]">
                        {pool.baseSymbol}/{pool.quoteSymbol}
                      </span>
                      <span className="inline-flex shrink-0 items-center gap-1 rounded bg-[var(--rl-surface)] px-1.5 py-0.5 font-mono text-[9px] font-medium text-[var(--rl-text-sec)]">
                        <span
                          className="h-1.5 w-1.5 rounded-full"
                          style={{ backgroundColor: venue.dotColor }}
                        />
                        {venue.short}
                      </span>
                    </div>
                    <div className="mt-0.5 truncate font-mono text-[10px] text-[var(--rl-text-muted)] tabular-nums">
                      TVL {formatUsd(pool.reserveUsd, true)} · 24h{" "}
                      {formatUsd(pool.volume24hUsd, true)}
                    </div>
                  </div>
                </div>

                <div className="shrink-0 text-right font-mono tabular-nums">
                  <div className="text-xs font-semibold text-[var(--rl-text)]">
                    {formatPrice(pool.priceUsd)}
                  </div>
                  <div className="mt-0.5 flex items-center justify-end gap-1.5 text-[10px]">
                    {chg !== null && Number.isFinite(chg) && (
                      <span
                        className={
                          chg >= 0
                            ? "text-[var(--rl-pos)]"
                            : "text-[var(--rl-neg)]"
                        }
                      >
                        {chg >= 0 ? "+" : ""}
                        {chg.toFixed(1)}%
                      </span>
                    )}
                    <span className="font-semibold text-[var(--rl-accent)]">
                      {pool.estimatedBaseAprPct >= 300
                        ? "300%+"
                        : `${pool.estimatedBaseAprPct.toFixed(0)}%`}
                    </span>
                  </div>
                </div>
              </button>
            );
          })
        )}
      </div>
    </aside>
  );

  return (
    <div className="flex min-h-screen flex-col bg-[var(--rl-gutter)] text-[var(--rl-text)] lg:h-screen lg:overflow-hidden">
      {/* FULL-BLEED 50px COMMERCIAL EXCHANGE HEADER */}
      <header className="z-40 shrink-0 border-b border-[var(--rl-border)] bg-[var(--rl-header)]">
        <div className="flex h-[50px] w-full items-center justify-between gap-3 px-4">
          <div className="flex items-center gap-6">
            <div className="flex items-center gap-2.5">
              <img src="/icon.svg" alt="RangeLab" className="h-7 w-7 rounded-lg" />
              <div className="flex items-center gap-2">
                <span className="text-[15px] font-bold tracking-tight text-[var(--rl-text)]">
                  RangeLab
                </span>
                <span className="hidden rounded border border-[var(--rl-accent-border)] bg-[var(--rl-accent-bg)] px-1.5 py-0.5 font-mono text-[9px] font-semibold uppercase tracking-wider text-[var(--rl-accent)] sm:inline-block">
                  SOLANA
                </span>
              </div>
            </div>

            <nav className="hidden h-[50px] items-center gap-1 md:flex">
              {(
                [
                  ["backtest", t.tabBacktest],
                  ["sizer", t.tabSizer],
                  [
                    "paper",
                    paperPositions.length > 0
                      ? `${t.tabPaper} (${paperPositions.length})`
                      : t.tabPaper,
                  ],
                ] as const
              ).map(([tab, label]) => (
                <button
                  key={tab}
                  type="button"
                  onClick={() => setActiveTab(tab)}
                  className={`relative flex h-full items-center px-3.5 text-xs font-semibold transition cursor-pointer ${
                    activeTab === tab
                      ? "text-[var(--rl-text)]"
                      : "text-[var(--rl-text-muted)] hover:text-[var(--rl-text)]"
                  }`}
                >
                  {label}
                  {activeTab === tab && (
                    <span className="absolute bottom-0 left-2.5 right-2.5 h-[2px] rounded-full bg-[var(--rl-accent)]" />
                  )}
                </button>
              ))}
            </nav>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setModelOpen(true)}
              className="hidden h-8 items-center gap-1.5 rounded-md border border-[var(--rl-border)] bg-[var(--rl-surface)] px-2.5 text-xs font-medium text-[var(--rl-text-sec)] hover:border-[var(--rl-border-strong)] hover:text-[var(--rl-text)] sm:inline-flex cursor-pointer"
            >
              <BookOpen className="h-3.5 w-3.5 text-[var(--rl-text-muted)]" />
              {t.modelBtn}
            </button>

            <LanguagePopover locale={locale} onChange={handleLocaleChange} />

            <button
              type="button"
              onClick={toggleTheme}
              aria-label="Toggle Theme"
              className="inline-flex h-8 w-8 items-center justify-center rounded-md border border-[var(--rl-border)] bg-[var(--rl-surface)] text-[var(--rl-text-sec)] hover:border-[var(--rl-border-strong)] hover:text-[var(--rl-text)] cursor-pointer"
            >
              {theme === "dark" ? (
                <Sun className="h-3.5 w-3.5" />
              ) : (
                <Moon className="h-3.5 w-3.5" />
              )}
            </button>

            <button
              type="button"
              onClick={() => setActiveTab("paper")}
              className="hidden h-8 items-center gap-1.5 rounded-md border border-[var(--rl-border)] bg-[var(--rl-surface)] px-2.5 font-mono text-xs font-semibold text-[var(--rl-text)] hover:border-[var(--rl-border-strong)] sm:inline-flex tabular-nums cursor-pointer"
            >
              <Briefcase className="h-3.5 w-3.5 text-[var(--rl-accent)]" />
              <span className="text-[var(--rl-text-muted)] font-sans font-medium">
                {t.cash}
              </span>
              {formatUsd(paperCash, true)}
            </button>

            <button
              type="button"
              onClick={handleConnectWallet}
              className="inline-flex h-8 items-center gap-1.5 rounded-md bg-[var(--rl-text)] px-3 text-xs font-semibold text-[var(--rl-panel)] transition hover:opacity-90 cursor-pointer"
            >
              <Wallet className="h-3.5 w-3.5" />
              {connectedWallet
                ? `${connectedWallet.slice(0, 4)}…${connectedWallet.slice(-4)}`
                : t.connect}
            </button>
          </div>
        </div>

        {/* Compact Mobile / Tablet Navigation Strip (< 768px) */}
        <div className="flex items-center justify-between gap-1 border-t border-[var(--rl-border)] px-3 py-1.5 md:hidden">
          <div className="flex items-center gap-1">
            {(
              [
                ["backtest", t.tabBacktest],
                ["sizer", t.tabSizer],
                [
                  "paper",
                  paperPositions.length > 0
                    ? `${t.tabPaper} (${paperPositions.length})`
                    : t.tabPaper,
                ],
              ] as const
            ).map(([tab, label]) => (
              <button
                key={tab}
                type="button"
                onClick={() => setActiveTab(tab)}
                className={`rounded-md px-2.5 py-1 text-xs font-semibold transition cursor-pointer ${
                  activeTab === tab
                    ? "bg-[var(--rl-accent-bg)] text-[var(--rl-accent)]"
                    : "text-[var(--rl-text-muted)] hover:text-[var(--rl-text)]"
                }`}
              >
                {label}
              </button>
            ))}
          </div>
          <button
            type="button"
            onClick={() => setModelOpen(true)}
            className="rounded-md border border-[var(--rl-border)] bg-[var(--rl-surface)] px-2 py-1 text-[11px] font-medium text-[var(--rl-text-sec)] sm:hidden cursor-pointer"
          >
            {t.modelBtn}
          </button>
        </div>
      </header>

      {/* FLOATING NON-INTRUSIVE ACTION TOAST */}
      {deployToast && (
        <div className="fixed bottom-10 left-1/2 z-50 flex -translate-x-1/2 items-center gap-2 rounded-full border border-[var(--rl-accent-border)] bg-[var(--rl-popover)] px-4 py-2 text-xs font-medium text-[var(--rl-text)] shadow-2xl">
          <CheckCircle2 className="h-4 w-4 shrink-0 text-[var(--rl-accent)]" />
          <span>{deployToast}</span>
        </div>
      )}

      {/* =====================================================================
          MODE 1: COMMERCIAL 3-COLUMN ADAPTIVE PRO TRADING TERMINAL
          Left Markets | Center Full-Flex Chart + Tabbed Dock | Right Full-Height Ticket
         ===================================================================== */}
      {activeTab === "backtest" && (
        <div className="grid flex-1 min-h-0 grid-cols-1 gap-px bg-[var(--rl-gutter)] lg:grid-cols-[244px_minmax(0,1fr)_324px] xl:grid-cols-[284px_minmax(0,1fr)_364px] 2xl:grid-cols-[312px_minmax(0,1fr)_396px]">
          {/* COLUMN 1: LEFT MARKETS RAIL */}
          {renderMarketsRail()}

          {/* COLUMN 2: CENTER CHART STAGE + BOTTOM TABBED QUANT DOCK */}
          <main className="flex min-h-0 min-w-0 flex-col gap-px bg-[var(--rl-gutter)]">
            {error && (
              <div className="flex shrink-0 items-center gap-2 bg-[var(--rl-neg-bg)] px-4 py-2 text-xs text-[var(--rl-neg)]">
                <AlertTriangle className="h-3.5 w-3.5 shrink-0" />
                {error}
              </div>
            )}

            {/* 2A. RESPONSIVE MARKET TICKER BAR */}
            {selectedPool && selectedVenue && (
              <div className="flex min-h-[56px] shrink-0 flex-wrap items-center justify-between gap-x-3 gap-y-2 bg-[var(--rl-panel)] px-3.5 py-2 sm:h-[56px] sm:flex-nowrap sm:px-4 sm:py-0">
                <div className="flex min-w-0 flex-wrap items-center gap-x-3.5 gap-y-1 sm:flex-nowrap sm:gap-5">
                  <div className="flex shrink-0 items-center gap-2">
                    <TokenPairAvatar
                      baseSymbol={selectedPool.baseSymbol}
                      quoteSymbol={selectedPool.quoteSymbol}
                      baseImageUrl={selectedPool.baseImageUrl}
                      quoteImageUrl={selectedPool.quoteImageUrl}
                      size={28}
                    />
                    <div className="min-w-0">
                      <div className="flex items-center gap-2">
                        <h1 className="whitespace-nowrap text-[15px] font-bold tracking-tight text-[var(--rl-text)]">
                          {selectedPool.baseSymbol}/{selectedPool.quoteSymbol}
                        </h1>
                        <span className="inline-flex shrink-0 whitespace-nowrap items-center gap-1 rounded bg-[var(--rl-surface)] px-1.5 py-0.5 font-mono text-[10px] font-semibold text-[var(--rl-text-sec)]">
                          <span
                            className="h-1.5 w-1.5 rounded-full"
                            style={{ backgroundColor: selectedVenue.dotColor }}
                          />
                          {selectedVenue.short} ·{" "}
                          {(selectedPool.feeRate * 100).toFixed(2)}%
                        </span>
                      </div>
                    </div>
                  </div>

                  {/* Spot Price + 24h Badge */}
                  <div className="flex shrink-0 items-baseline gap-2 font-mono tabular-nums">
                    <span className="text-base font-bold text-[var(--rl-text)] sm:text-lg">
                      {formatPrice(currentSpot)}
                    </span>
                    {selectedPool.priceChange24hPct !== null && (
                      <span
                        className={`rounded px-1.5 py-0.5 text-[11px] font-semibold ${
                          selectedPool.priceChange24hPct >= 0
                            ? "bg-[var(--rl-pos-bg)] text-[var(--rl-pos)]"
                            : "bg-[var(--rl-neg-bg)] text-[var(--rl-neg)]"
                        }`}
                      >
                        {selectedPool.priceChange24hPct >= 0 ? "+" : ""}
                        {selectedPool.priceChange24hPct.toFixed(2)}%
                      </span>
                    )}
                  </div>

                  {/* Compact Institutional Stats (shown cleanly from 2xl / 1536px+ so 1280p never overlaps) */}
                  <div className="hidden items-center gap-6 border-l border-[var(--rl-border)] pl-5 font-mono text-[11px] tabular-nums 2xl:flex">
                    <div>
                      <div className="font-sans text-[10px] uppercase tracking-wider text-[var(--rl-text-muted)]">
                        {t.tvl}
                      </div>
                      <div className="font-semibold text-[var(--rl-text)]">
                        {formatUsd(selectedPool.reserveUsd, true)}
                      </div>
                    </div>
                    <div>
                      <div className="font-sans text-[10px] uppercase tracking-wider text-[var(--rl-text-muted)]">
                        {t.vol24h}
                      </div>
                      <div className="font-semibold text-[var(--rl-text)]">
                        {formatUsd(selectedPool.volume24hUsd, true)}
                      </div>
                    </div>
                    {backtest && (
                      <div>
                        <div className="font-sans text-[10px] uppercase tracking-wider text-[var(--rl-text-muted)]">
                          {t.volVar}
                        </div>
                        <div className="font-semibold text-[var(--rl-warn)]">
                          {backtest.realizedVolAnnualPct.toFixed(0)}% / -
                          {backtest.var95SevenDayPct.toFixed(1)}%
                        </div>
                      </div>
                    )}
                  </div>
                </div>

                {/* Right Compact Window & Share Controls */}
                <div className="flex shrink-0 items-center gap-1.5">
                  <div className="inline-flex rounded-md border border-[var(--rl-border)] bg-[var(--rl-canvas)] p-0.5 font-mono text-[11px]">
                    {([7, 30] as const).map((d) => (
                      <button
                        key={d}
                        type="button"
                        onClick={() => setWindowDays(d)}
                        className={`rounded px-2.5 py-1 font-semibold transition cursor-pointer ${
                          windowDays === d
                            ? "bg-[var(--rl-surface)] text-[var(--rl-accent)]"
                            : "text-[var(--rl-text-muted)] hover:text-[var(--rl-text)]"
                        }`}
                      >
                        {d}D
                      </button>
                    ))}
                  </div>

                  <button
                    type="button"
                    onClick={handleCopyStrategyLink}
                    className="inline-flex h-8 items-center gap-1.5 rounded-md border border-[var(--rl-border)] bg-[var(--rl-surface)] px-2.5 text-xs font-medium text-[var(--rl-text-sec)] hover:border-[var(--rl-border-strong)] hover:text-[var(--rl-text)] cursor-pointer"
                  >
                    {linkCopied ? (
                      <Check className="h-3.5 w-3.5 text-[var(--rl-pos)]" />
                    ) : (
                      <Link2 className="h-3.5 w-3.5" />
                    )}
                    <span className="hidden 2xl:inline">
                      {linkCopied ? t.linkCopied : t.shareLink}
                    </span>
                  </button>

                  <button
                    type="button"
                    onClick={handleExportTearSheet}
                    disabled={!backtest}
                    className="inline-flex h-8 items-center gap-1.5 rounded-md border border-[var(--rl-border)] bg-[var(--rl-surface)] px-2.5 text-xs font-medium text-[var(--rl-text-sec)] hover:border-[var(--rl-border-strong)] hover:text-[var(--rl-text)] disabled:opacity-40 cursor-pointer"
                  >
                    <Download className="h-3.5 w-3.5" />
                    <span className="hidden 2xl:inline">{t.tearSheet}</span>
                  </button>
                </div>
              </div>
            )}

            {/* 2B. ADAPTIVE FULL-FLEX HERO CHART STAGE */}
            <div className="flex min-h-[290px] flex-1 flex-col bg-[var(--rl-panel)]">
              {/* Unified Responsive Chart Toolbar */}
              <div className="flex min-h-[40px] shrink-0 flex-wrap items-center justify-between gap-x-2 gap-y-1.5 border-b border-[var(--rl-border)] px-3.5 py-1.5">
                <div className="flex flex-wrap items-center gap-1.5">
                  <div className="inline-flex shrink-0 items-center gap-1">
                    {(
                      [
                        ["price-band", t.chartPriceBand],
                        ["equity", t.chartEquity],
                        ["stress", t.chartStress],
                      ] as const
                    ).map(([mode, label]) => (
                      <button
                        key={mode}
                        type="button"
                        onClick={() => setChartMode(mode)}
                        className={`whitespace-nowrap rounded-md px-2.5 py-1 text-[11px] font-semibold transition cursor-pointer ${
                          chartMode === mode
                            ? "bg-[var(--rl-surface)] text-[var(--rl-text)]"
                            : "text-[var(--rl-text-muted)] hover:text-[var(--rl-text)]"
                        }`}
                      >
                        {label}
                      </button>
                    ))}
                  </div>

                  {chartMode === "price-band" && (
                    <div className="inline-flex shrink-0 rounded-md border border-[var(--rl-border)] bg-[var(--rl-canvas)] p-0.5 text-[11px]">
                      <button
                        type="button"
                        onClick={() => setPriceStyle("candles")}
                        className={`inline-flex items-center gap-1 whitespace-nowrap rounded px-2 py-0.5 font-medium cursor-pointer ${
                          priceStyle === "candles"
                            ? "bg-[var(--rl-surface)] text-[var(--rl-text)]"
                            : "text-[var(--rl-text-muted)] hover:text-[var(--rl-text)]"
                        }`}
                      >
                        <CandlestickChart className="h-3 w-3" />
                        {t.candlesLbl}
                      </button>
                      <button
                        type="button"
                        onClick={() => setPriceStyle("line")}
                        className={`inline-flex items-center gap-1 whitespace-nowrap rounded px-2 py-0.5 font-medium cursor-pointer ${
                          priceStyle === "line"
                            ? "bg-[var(--rl-surface)] text-[var(--rl-text)]"
                            : "text-[var(--rl-text-muted)] hover:text-[var(--rl-text)]"
                        }`}
                      >
                        <LineChartIcon className="h-3 w-3" />
                        {t.lineLbl}
                      </button>
                    </div>
                  )}
                </div>

                {/* Right Chart Legends + Inline 1-Click Optimizer Pill */}
                <div className="flex shrink-0 items-center gap-3 font-mono text-[11px] tabular-nums">
                  {chartMode === "price-band" && backtest && (
                    <div className="hidden items-center gap-3 2xl:flex whitespace-nowrap">
                      <span className="text-[var(--rl-pos)]">
                        {t.backtestUpper} {formatPrice(backtestUpper)}
                      </span>
                      <span className="text-[var(--rl-neg)]">
                        {t.backtestLower} {formatPrice(backtestLower)}
                      </span>
                    </div>
                  )}
                  {chartMode === "equity" && (
                    <div className="hidden items-center gap-3 text-[10.5px] xl:flex whitespace-nowrap">
                      <span className="text-[var(--rl-accent)]">
                        ● {t.kpiStaticPnl}
                      </span>
                      <span className="text-[var(--rl-pos)]">
                        ● {t.rebPnl}
                      </span>
                      <span className="text-[var(--rl-text-muted)]">--- HODL</span>
                    </div>
                  )}
                  {optimalPreset && !isAlreadyOptimal && (
                    <button
                      type="button"
                      onClick={() => {
                        setLowerPct(optimalPreset.widthPct);
                        setUpperPct(optimalPreset.widthPct);
                      }}
                      className="inline-flex shrink-0 whitespace-nowrap items-center gap-1.5 rounded-full border border-[var(--rl-accent-border)] bg-[var(--rl-accent-bg)] px-2.5 py-0.5 font-sans text-[11px] font-semibold text-[var(--rl-accent)] transition hover:brightness-110 cursor-pointer"
                    >
                      <Compass className="h-3 w-3" />
                      {t.applyOptimal} ±{optimalPreset.widthPct}%
                    </button>
                  )}
                </div>
              </div>

              {/* Adaptive Chart Body (fills 100% of remaining center height on 900p, 1080p, 2K 1440p!) */}
              <div className="min-h-0 flex-1 p-1.5">
                {candlesLoading ? (
                  <div className="flex h-full min-h-[260px] flex-col items-center justify-center gap-2 text-xs text-[var(--rl-text-sec)]">
                    <RefreshCw className="h-4 w-4 animate-spin text-[var(--rl-accent)]" />
                    <span>{t.loadingOhlcv}</span>
                  </div>
                ) : !backtest ? (
                  <div className="flex h-full min-h-[260px] flex-col items-center justify-center gap-2 text-xs text-[var(--rl-text-sec)]">
                    <AlertTriangle className="h-4 w-4 text-[var(--rl-warn)]" />
                    <span>
                      {error ||
                        (locale === "zh"
                          ? "该池子暂无可用 OHLCV K 线数据，请切换其他流动池。"
                          : "No OHLCV candle history available for this pool.")}
                    </span>
                  </div>
                ) : chartMode === "price-band" ? (
                  <OhlcvBandChart
                    candles={candles}
                    lowerBound={backtestLower}
                    upperBound={backtestUpper}
                    styleMode={priceStyle}
                    labels={{
                      open: t.ohlcO,
                      high: t.ohlcH,
                      low: t.ohlcL,
                      close: t.ohlcC,
                      vol: t.ohlcV,
                      inRange: t.tagInRange,
                      outRange: t.tagOutRange,
                    }}
                  />
                ) : chartMode === "equity" ? (
                  <div className="h-full min-h-[260px] w-full p-2">
                    <ResponsiveContainer width="100%" height="100%">
                      <ComposedChart
                        data={backtest.timeline}
                        margin={{ top: 10, right: 16, left: 6, bottom: 4 }}
                      >
                        <CartesianGrid
                          stroke="var(--rl-grid)"
                          strokeDasharray="2 3"
                          vertical={false}
                        />
                        <XAxis
                          dataKey="label"
                          stroke="var(--rl-axis)"
                          fontSize={10}
                          minTickGap={42}
                        />
                        <YAxis
                          orientation="right"
                          stroke="var(--rl-axis)"
                          fontSize={10}
                          width={72}
                          domain={["auto", "auto"]}
                          tickFormatter={(v) => formatUsd(Number(v), true)}
                        />
                        <Tooltip
                          contentStyle={{
                            backgroundColor: "var(--rl-popover)",
                            borderColor: "var(--rl-border-strong)",
                            borderRadius: "6px",
                            fontSize: "11px",
                            color: "var(--rl-text)",
                            fontFamily: "var(--font-mono)",
                          }}
                          formatter={(v: unknown, name: string) => [
                            formatUsd(Number(v)),
                            name === "netLpValueUsd"
                              ? t.kpiStaticPnl
                              : name === "rebalancedNetValueUsd"
                                ? t.rebPnl
                                : "HODL",
                          ]}
                        />
                        <Area
                          type="monotone"
                          dataKey="netLpValueUsd"
                          stroke="var(--rl-accent)"
                          strokeWidth={2}
                          fill="var(--rl-accent)"
                          fillOpacity={0.1}
                          dot={false}
                          isAnimationActive={false}
                        />
                        <Line
                          type="monotone"
                          dataKey="rebalancedNetValueUsd"
                          stroke="var(--rl-pos)"
                          strokeWidth={1.8}
                          dot={false}
                          isAnimationActive={false}
                        />
                        <Line
                          type="monotone"
                          dataKey="hodlValueUsd"
                          stroke="var(--rl-axis)"
                          strokeWidth={1.4}
                          strokeDasharray="4 4"
                          dot={false}
                          isAnimationActive={false}
                        />
                      </ComposedChart>
                    </ResponsiveContainer>
                  </div>
                ) : (
                  <div className="h-full min-h-[260px] w-full p-2">
                    <ResponsiveContainer width="100%" height="100%">
                      <ComposedChart
                        data={backtest.stressCurve}
                        margin={{ top: 10, right: 16, left: 6, bottom: 4 }}
                      >
                        <CartesianGrid
                          stroke="var(--rl-grid)"
                          strokeDasharray="2 3"
                          vertical={false}
                        />
                        <XAxis
                          dataKey="priceShockPct"
                          tickFormatter={(v) => `${v > 0 ? "+" : ""}${v}%`}
                          stroke="var(--rl-axis)"
                          fontSize={10}
                        />
                        <YAxis
                          orientation="right"
                          tickFormatter={(v) => formatUsd(Number(v), true)}
                          stroke="var(--rl-axis)"
                          fontSize={10}
                          width={72}
                        />
                        <Tooltip
                          contentStyle={{
                            backgroundColor: "var(--rl-popover)",
                            borderColor: "var(--rl-border-strong)",
                            borderRadius: "6px",
                            fontSize: "11px",
                            color: "var(--rl-text)",
                            fontFamily: "var(--font-mono)",
                          }}
                          formatter={(v: unknown, name: string) => [
                            formatUsd(Number(v)),
                            name === "lpValueUsd" ? "CLMM LP" : "HODL",
                          ]}
                        />
                        <ReferenceLine
                          x={0}
                          stroke="var(--rl-border-strong)"
                          strokeDasharray="3 3"
                        />
                        <Line
                          type="monotone"
                          dataKey="hodlValueUsd"
                          stroke="var(--rl-axis)"
                          strokeWidth={1.5}
                          strokeDasharray="4 4"
                          dot={false}
                          isAnimationActive={false}
                        />
                        <Line
                          type="monotone"
                          dataKey="lpValueUsd"
                          stroke="var(--rl-accent)"
                          strokeWidth={2.2}
                          dot={false}
                          isAnimationActive={false}
                        />
                      </ComposedChart>
                    </ResponsiveContainer>
                  </div>
                )}
              </div>
            </div>

            {/* 2C. BOTTOM TABBED QUANT DOCK (Exchange Positions/Optimizer Architecture) */}
            <div className="flex h-[244px] shrink-0 flex-col bg-[var(--rl-panel)] xl:h-[268px] 2xl:h-[304px]">
              {/* Dock Tab Strip */}
              <div className="flex h-[38px] shrink-0 items-center justify-between gap-2 border-b border-[var(--rl-border)] px-3.5">
                <div className="flex h-full min-w-0 flex-1 items-center gap-1 overflow-x-auto">
                  {(
                    [
                      ["grid", `${t.dockGrid} (${windowDays}D)`],
                      ["attr", t.dockAttr],
                      [
                        "venues",
                        peerVenuePools.length > 0
                          ? `${t.dockVenues} (${peerVenuePools.length})`
                          : t.dockVenues,
                      ],
                      [
                        "positions",
                        `${t.dockPositions} (${paperPositions.length})`,
                      ],
                    ] as const
                  ).map(([tab, label]) => (
                    <button
                      key={tab}
                      type="button"
                      onClick={() => setDockTab(tab)}
                      className={`relative flex h-full shrink-0 whitespace-nowrap items-center px-2.5 text-xs font-semibold transition cursor-pointer sm:px-3 ${
                        dockTab === tab
                          ? "text-[var(--rl-text)]"
                          : "text-[var(--rl-text-muted)] hover:text-[var(--rl-text)]"
                      }`}
                    >
                      {label}
                      {dockTab === tab && (
                        <span className="absolute bottom-0 left-2 right-2 h-[2px] rounded-full bg-[var(--rl-accent)]" />
                      )}
                    </button>
                  ))}
                </div>

                <div className="hidden shrink-0 items-center gap-2 text-[11px] text-[var(--rl-text-muted)] xl:flex">
                  {dockTab === "grid" && (
                    <span className="hidden 2xl:inline">{t.optHint}</span>
                  )}
                  {dockTab === "positions" && (
                    <button
                      type="button"
                      onClick={() => void refreshPaperMarks()}
                      className="inline-flex items-center gap-1.5 font-mono text-[11px] text-[var(--rl-pos)] hover:opacity-80 cursor-pointer"
                    >
                      <span className="h-1.5 w-1.5 rounded-full bg-[var(--rl-pos)]" />
                      {t.markLive}
                      {marking && <RefreshCw className="h-3 w-3 animate-spin" />}
                    </button>
                  )}
                </div>
              </div>

              {/* Dock Content Body */}
              <div className="flex-1 overflow-y-auto">
                {/* DOCK TAB 1: GRID OPTIMIZER */}
                {dockTab === "grid" && backtest && (
                  <div className="flex h-full flex-col justify-between">
                    <div className="overflow-x-auto">
                      <table className="w-full text-left font-mono text-xs tabular-nums">
                        <thead className="sticky top-0 bg-[var(--rl-panel)] font-sans text-[10px] uppercase tracking-wider text-[var(--rl-text-muted)]">
                          <tr className="border-b border-[var(--rl-border)]">
                            <th className="whitespace-nowrap px-3 py-2 font-medium xl:px-4">{t.colBand}</th>
                            <th className="whitespace-nowrap px-2 py-2 text-right font-medium xl:px-3">{t.colEff}</th>
                            <th className="whitespace-nowrap px-2 py-2 text-right font-medium xl:px-3">{t.colInRange}</th>
                            <th className="whitespace-nowrap px-2 py-2 text-right font-medium xl:px-3">{t.colFees}</th>
                            <th className="whitespace-nowrap px-2 py-2 text-right font-medium xl:px-3">{t.colApr}</th>
                            <th className="whitespace-nowrap px-2 py-2 text-right font-medium xl:px-3">{t.colIl}</th>
                            <th className="whitespace-nowrap px-2 py-2 text-right font-medium xl:px-3">{t.colAlpha}</th>
                            <th className="hidden whitespace-nowrap px-2 py-2 text-right font-medium 2xl:table-cell 2xl:px-3">{t.colMaxDd}</th>
                            <th className="hidden whitespace-nowrap px-3 py-2 text-right font-medium 2xl:table-cell 2xl:px-4">{t.colTier}</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-[var(--rl-border)]">
                          {backtest.presetMatrix.map((row) => {
                            const selected =
                              lowerPct === row.widthPct &&
                              upperPct === row.widthPct;
                            return (
                              <tr
                                key={row.widthPct}
                                onClick={() => {
                                  setLowerPct(row.widthPct);
                                  setUpperPct(row.widthPct);
                                }}
                                className={`cursor-pointer transition ${
                                  selected
                                    ? "bg-[var(--rl-active-row)]"
                                    : "hover:bg-[var(--rl-surface)]/70"
                                }`}
                              >
                                <td className="whitespace-nowrap px-3 py-2 font-semibold text-[var(--rl-text)] xl:px-4">
                                  <span className="inline-flex items-center gap-1.5">
                                    <span>{row.label}</span>
                                    {row.recommended && (
                                      <span className="rounded bg-[var(--rl-accent-bg)] px-1.5 py-0.5 font-sans text-[9px] font-bold text-[var(--rl-accent)] ring-1 ring-inset ring-[var(--rl-accent-border)]">
                                        {t.optimal}
                                      </span>
                                    )}
                                  </span>
                                </td>
                                <td className="whitespace-nowrap px-2 py-2 text-right text-[var(--rl-accent)] xl:px-3">
                                  {row.capitalEfficiency.toFixed(1)}×
                                </td>
                                <td className="whitespace-nowrap px-2 py-2 text-right text-[var(--rl-text)] xl:px-3">
                                  {row.inRangePct.toFixed(1)}%
                                </td>
                                <td className="whitespace-nowrap px-2 py-2 text-right text-[var(--rl-pos)] xl:px-3">
                                  +{formatUsd(row.feesEarnedUsd)}
                                </td>
                                <td className="whitespace-nowrap px-2 py-2 text-right text-[var(--rl-text)] xl:px-3">
                                  {row.annualizedFeeAprPct >= 300
                                    ? "300%+"
                                    : `${row.annualizedFeeAprPct.toFixed(1)}%`}
                                </td>
                                <td className="whitespace-nowrap px-2 py-2 text-right text-[var(--rl-warn)] xl:px-3">
                                  {formatUsd(row.endingIlUsd)}
                                </td>
                                <td
                                  className={`whitespace-nowrap px-2 py-2 text-right font-semibold xl:px-3 ${
                                    row.netVsHodlUsd >= 0
                                      ? "text-[var(--rl-pos)]"
                                      : "text-[var(--rl-neg)]"
                                  }`}
                                >
                                  {row.netVsHodlUsd >= 0 ? "+" : ""}
                                  {formatUsd(row.netVsHodlUsd)}
                                </td>
                                <td className="hidden whitespace-nowrap px-2 py-2 text-right text-[var(--rl-text-sec)] 2xl:table-cell 2xl:px-3">
                                  -{row.maxDrawdownPct.toFixed(1)}%
                                </td>
                                <td className="hidden whitespace-nowrap px-3 py-2 text-right font-sans text-[11px] text-[var(--rl-text-sec)] 2xl:table-cell 2xl:px-4">
                                  {localizeRiskGrade(row.riskGrade, locale)}
                                </td>
                              </tr>
                            );
                          })}
                        </tbody>
                      </table>
                    </div>

                    {backtest.riskAlerts.length > 0 && (
                      <div className="flex shrink-0 items-center gap-2 border-t border-[var(--rl-border)] bg-[var(--rl-canvas)]/60 px-4 py-1.5 text-[11px] text-[var(--rl-warn)]">
                        <AlertTriangle className="h-3.5 w-3.5 shrink-0" />
                        <span className="truncate">
                          {localizeRiskAlert(backtest.riskAlerts[0], locale)}
                        </span>
                      </div>
                    )}
                  </div>
                )}

                {/* DOCK TAB 2: PNL ATTRIBUTION WATERFALL & AUTO-REBALANCE */}
                {dockTab === "attr" && backtest && (() => {
                  const hodlDelta = backtest.endingHodlValueUsd - depositUsd;
                  const ilDelta = backtest.endingIlUsd;
                  const feeDelta = backtest.totalFeesEarnedUsd;
                  const netDelta = backtest.netPnlUsd;
                  const maxAbs = Math.max(
                    1,
                    Math.abs(hodlDelta),
                    Math.abs(ilDelta),
                    Math.abs(feeDelta),
                    Math.abs(netDelta)
                  );
                  const rows = [
                    {
                      label: t.attrHodl,
                      val: hodlDelta,
                      color: hodlDelta >= 0 ? "var(--rl-pos)" : "var(--rl-neg)",
                    },
                    {
                      label: t.attrIl,
                      val: ilDelta,
                      color: "var(--rl-warn)",
                    },
                    {
                      label: t.attrFees,
                      val: feeDelta,
                      color: "var(--rl-accent)",
                    },
                    {
                      label: t.attrNet,
                      val: netDelta,
                      color: netDelta >= 0 ? "var(--rl-pos)" : "var(--rl-neg)",
                      bold: true,
                    },
                  ];
                  return (
                    <div className="grid grid-cols-1 gap-4 p-4 xl:grid-cols-2">
                      {/* 3-Part PnL Waterfall Card */}
                      <div className="rounded-lg border border-[var(--rl-border)] bg-[var(--rl-surface)]/55 p-3.5 space-y-2.5">
                        <div className="flex items-center justify-between">
                          <span className="text-xs font-semibold text-[var(--rl-text)]">
                            {t.attrTitle}
                          </span>
                          <span className="font-mono text-[10px] text-[var(--rl-text-muted)]">
                            {windowDays}D · {formatUsd(depositUsd, true)}
                          </span>
                        </div>
                        <div className="space-y-2">
                          {rows.map((r) => (
                            <div
                              key={r.label}
                              className={`grid grid-cols-[140px_1fr_84px] items-center gap-3 text-xs ${
                                r.bold
                                  ? "border-t border-[var(--rl-border)] pt-2 font-semibold"
                                  : ""
                              }`}
                            >
                              <span className="truncate text-[var(--rl-text-sec)]">
                                {r.label}
                              </span>
                              <div className="h-1.5 w-full overflow-hidden rounded-full bg-[var(--rl-canvas)]">
                                <div
                                  className="h-full rounded-full"
                                  style={{
                                    width: `${Math.max(4, (Math.abs(r.val) / maxAbs) * 100)}%`,
                                    backgroundColor: r.color,
                                  }}
                                />
                              </div>
                              <span
                                className="text-right font-mono tabular-nums"
                                style={{ color: r.color }}
                              >
                                {r.val >= 0 ? "+" : ""}
                                {formatUsd(r.val, false, true)}
                              </span>
                            </div>
                          ))}
                        </div>
                      </div>

                      {/* Auto-Rebalance vs Static Hold Card */}
                      <div className="rounded-lg border border-[var(--rl-border)] bg-[var(--rl-surface)]/55 p-3.5 flex flex-col justify-between gap-3">
                        <div className="flex items-center justify-between gap-2">
                          <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-[var(--rl-text)]">
                            <RefreshCw className="h-3.5 w-3.5 text-[var(--rl-accent)]" />
                            {t.autoRebTitle}
                          </span>
                          <span
                            className={`rounded-md px-2 py-0.5 font-mono text-[11px] font-bold ${
                              backtest.rebalancedVsStaticUsd >= 0
                                ? "bg-[var(--rl-pos-bg)] text-[var(--rl-pos)]"
                                : "bg-[var(--rl-warn-bg)] text-[var(--rl-warn)]"
                            }`}
                          >
                            {backtest.rebalancedVsStaticUsd >= 0
                              ? `${t.rebWins} +${formatUsd(backtest.rebalancedVsStaticUsd)}`
                              : `${t.staticWins} +${formatUsd(Math.abs(backtest.rebalancedVsStaticUsd))}`}
                          </span>
                        </div>

                        <div className="grid grid-cols-3 gap-2 font-mono tabular-nums">
                          <div className="rounded-md bg-[var(--rl-canvas)] p-2.5">
                            <div className="font-sans text-[10px] text-[var(--rl-text-muted)]">
                              {t.kpiStaticPnl}
                            </div>
                            <div
                              className={`mt-1 text-sm font-bold ${
                                backtest.netPnlUsd >= 0
                                  ? "text-[var(--rl-pos)]"
                                  : "text-[var(--rl-neg)]"
                              }`}
                            >
                              {backtest.netPnlUsd >= 0 ? "+" : ""}
                              {formatUsd(backtest.netPnlUsd)}
                            </div>
                          </div>
                          <div className="rounded-md bg-[var(--rl-canvas)] p-2.5">
                            <div className="font-sans text-[10px] text-[var(--rl-text-muted)]">
                              {t.rebPnl}
                            </div>
                            <div
                              className={`mt-1 text-sm font-bold ${
                                backtest.rebalancedNetPnlUsd >= 0
                                  ? "text-[var(--rl-pos)]"
                                  : "text-[var(--rl-neg)]"
                              }`}
                            >
                              {backtest.rebalancedNetPnlUsd >= 0 ? "+" : ""}
                              {formatUsd(backtest.rebalancedNetPnlUsd)}
                            </div>
                          </div>
                          <div className="rounded-md bg-[var(--rl-canvas)] p-2.5">
                            <div className="font-sans text-[10px] text-[var(--rl-text-muted)]">
                              {backtest.rebalanceCount} {t.recuts}
                            </div>
                            <div className="mt-1 text-sm font-bold text-[var(--rl-text)]">
                              {formatUsd(backtest.rebalanceCostUsd)}
                            </div>
                          </div>
                        </div>

                        <div className="text-[11px] text-[var(--rl-text-muted)]">
                          {t.swapDrag}:{" "}
                          <span className="font-mono text-[var(--rl-text-sec)]">
                            {formatUsd(backtest.rebalanceCostUsd)}
                          </span>{" "}
                          · {t.alphaVsHodl}:{" "}
                          <span
                            className={`font-mono font-semibold ${
                              backtest.netVsHodlUsd >= 0
                                ? "text-[var(--rl-pos)]"
                                : "text-[var(--rl-neg)]"
                            }`}
                          >
                            {backtest.netVsHodlUsd >= 0 ? "+" : ""}
                            {formatUsd(backtest.netVsHodlUsd)}
                          </span>
                        </div>
                      </div>
                    </div>
                  );
                })()}

                {/* DOCK TAB 3: CROSS-VENUE DEX COMPARE */}
                {dockTab === "venues" && selectedPool && (
                  <div className="p-4">
                    {peerVenuePools.length === 0 ? (
                      <div className="py-8 text-center text-xs text-[var(--rl-text-muted)]">
                        {selectedPool.baseSymbol}/{selectedPool.quoteSymbol}
                      </div>
                    ) : (
                      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-3">
                        {peerVenuePools.slice(0, 6).map((p) => {
                          const isCur = p.address === selectedPool.address;
                          const v = getVenueStyle(p.dex);
                          return (
                            <button
                              key={p.address}
                              type="button"
                              onClick={() => setSelectedPool(p)}
                              className={`flex items-center justify-between rounded-lg border p-3 text-left transition cursor-pointer ${
                                isCur
                                  ? "border-[var(--rl-accent-border)] bg-[var(--rl-active-row)]"
                                  : "border-[var(--rl-border)] bg-[var(--rl-surface)]/60 hover:border-[var(--rl-border-strong)]"
                              }`}
                            >
                              <div className="flex items-center gap-2.5 min-w-0">
                                <TokenPairAvatar
                                  baseSymbol={p.baseSymbol}
                                  quoteSymbol={p.quoteSymbol}
                                  baseImageUrl={p.baseImageUrl}
                                  quoteImageUrl={p.quoteImageUrl}
                                  size={24}
                                />
                                <div className="min-w-0">
                                  <div className="flex items-center gap-1.5 text-xs font-semibold text-[var(--rl-text)]">
                                    <span
                                      className="h-2 w-2 rounded-full"
                                      style={{ backgroundColor: v.dotColor }}
                                    />
                                    <span>{v.name}</span>
                                    <span className="font-mono text-[10px] text-[var(--rl-text-muted)]">
                                      {(p.feeRate * 100).toFixed(2)}%
                                    </span>
                                  </div>
                                  <div className="mt-0.5 font-mono text-[10.5px] text-[var(--rl-text-muted)] tabular-nums">
                                    TVL {formatUsd(p.reserveUsd, true)} · 24h{" "}
                                    {formatUsd(p.volume24hUsd, true)}
                                  </div>
                                </div>
                              </div>
                              <div className="text-right font-mono tabular-nums">
                                <div className="text-sm font-bold text-[var(--rl-accent)]">
                                  {p.estimatedBaseAprPct >= 300
                                    ? "300%+"
                                    : `${p.estimatedBaseAprPct.toFixed(0)}%`}
                                </div>
                                <div className="text-[10px] text-[var(--rl-text-muted)]">
                                  APR
                                </div>
                              </div>
                            </button>
                          );
                        })}
                      </div>
                    )}
                  </div>
                )}

                {/* DOCK TAB 4: LIVE AUTO-MARKED POSITIONS */}
                {dockTab === "positions" && (
                  <div>
                    {dockEvaluatedPositions.length === 0 ? (
                      <div className="flex h-[200px] flex-col items-center justify-center gap-2.5 text-center">
                        <p className="text-xs text-[var(--rl-text-sec)]">
                          {t.noPosTitle}
                        </p>
                        <button
                          type="button"
                          onClick={handleLoadSamplePortfolio}
                          className="inline-flex items-center gap-1.5 rounded-md border border-[var(--rl-border-strong)] bg-[var(--rl-surface)] px-3 py-1.5 text-xs font-semibold text-[var(--rl-text)] hover:border-[var(--rl-accent)] hover:text-[var(--rl-accent)] cursor-pointer"
                        >
                          <Sparkles className="h-3.5 w-3.5 text-[var(--rl-accent)]" />
                          {t.loadSample}
                        </button>
                      </div>
                    ) : (
                      <div className="overflow-x-auto">
                        <table className="w-full text-left font-mono text-xs tabular-nums">
                          <thead className="sticky top-0 bg-[var(--rl-panel)] font-sans text-[10px] uppercase tracking-wider text-[var(--rl-text-muted)]">
                            <tr className="border-b border-[var(--rl-border)]">
                              <th className="whitespace-nowrap px-3 py-2 font-medium xl:px-4">{t.colPoolVenue}</th>
                              <th className="whitespace-nowrap px-2 py-2 text-right font-medium xl:px-3">{t.depositCap}</th>
                              <th className="whitespace-nowrap px-2 py-2 text-right font-medium xl:px-3">
                                {t.entryLbl} / {t.markLbl}
                              </th>
                              <th className="whitespace-nowrap px-2 py-2 text-right font-medium xl:px-3">
                                {t.bandLbl} / {t.slLbl}
                              </th>
                              <th className="whitespace-nowrap px-2 py-2 text-right font-medium xl:px-3">{t.netPnl}</th>
                              <th className="whitespace-nowrap px-3 py-2 text-right font-medium xl:px-4">{t.close}</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-[var(--rl-border)]">
                            {dockEvaluatedPositions.map((row) => (
                              <tr
                                key={row.pos.id}
                                className="hover:bg-[var(--rl-surface)]/60"
                              >
                                <td className="whitespace-nowrap px-4 py-2.5 font-sans">
                                  <div className="flex items-center gap-2">
                                    <span className="font-semibold text-[var(--rl-text)]">
                                      {row.pos.poolName}
                                    </span>
                                    <span className="rounded bg-[var(--rl-surface)] px-1.5 py-0.5 font-mono text-[9.5px] font-semibold text-[var(--rl-accent)]">
                                      {row.pos.mode === "clmm-lp" ? "CLMM" : "SPOT"}
                                    </span>
                                    {row.alertType === "tp-hit" && (
                                      <span className="rounded bg-[var(--rl-pos-bg)] px-1.5 py-0.5 font-mono text-[9.5px] font-semibold text-[var(--rl-pos)]">
                                        TP
                                      </span>
                                    )}
                                    {(row.alertType === "sl-hit" ||
                                      row.alertType === "below-range" ||
                                      row.alertType === "above-range") && (
                                      <span className="rounded bg-[var(--rl-neg-bg)] px-1.5 py-0.5 font-mono text-[9.5px] font-semibold text-[var(--rl-neg)]">
                                        {row.alertType === "sl-hit" ? "SL" : "OOR"}
                                      </span>
                                    )}
                                  </div>
                                </td>
                                <td className="whitespace-nowrap px-3 py-2.5 text-right text-[var(--rl-text)]">
                                  {formatUsd(row.pos.capitalUsd)}
                                </td>
                                <td className="whitespace-nowrap px-3 py-2.5 text-right text-[var(--rl-text-sec)]">
                                  {formatPrice(row.pos.entryPrice)} →{" "}
                                  <span className="text-[var(--rl-text)]">
                                    {formatPrice(row.currentPrice)}
                                  </span>
                                </td>
                                <td className="whitespace-nowrap px-3 py-2.5 text-right text-[var(--rl-text-sec)]">
                                  {row.pos.mode === "clmm-lp" &&
                                  row.pos.lowerPrice &&
                                  row.pos.upperPrice
                                    ? `${formatPrice(row.pos.lowerPrice)} – ${formatPrice(row.pos.upperPrice)}`
                                    : `${formatPrice(row.pos.stopLossPrice || 0)} / ${formatPrice(row.pos.takeProfitPrice || 0)}`}
                                </td>
                                <td
                                  className={`whitespace-nowrap px-3 py-2.5 text-right font-semibold ${
                                    row.pnlUsd >= 0
                                      ? "text-[var(--rl-pos)]"
                                      : "text-[var(--rl-neg)]"
                                  }`}
                                >
                                  {row.pnlUsd >= 0 ? "+" : ""}
                                  {formatUsd(row.pnlUsd)} (
                                  {formatPct(row.pnlPct)})
                                </td>
                                <td className="px-4 py-2.5 text-right">
                                  <button
                                    type="button"
                                    onClick={() =>
                                      handleClosePaperPosition(
                                        row.pos.id,
                                        row.currentValue
                                      )
                                    }
                                    className="inline-flex items-center gap-1 rounded border border-[var(--rl-border-strong)] bg-[var(--rl-surface)] px-2 py-1 font-sans text-[11px] font-medium text-[var(--rl-text-sec)] hover:border-[var(--rl-neg)] hover:text-[var(--rl-neg)] cursor-pointer"
                                  >
                                    <Trash2 className="h-3 w-3" />
                                    {t.close}
                                  </button>
                                </td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    )}
                  </div>
                )}
              </div>
            </div>
          </main>

          {/* COLUMN 3: RIGHT FULL-HEIGHT COMMERCIAL EXECUTION & STRATEGY TICKET */}
          <section className="flex min-h-0 flex-col bg-[var(--rl-panel)]">
            {/* Segmented Exchange Ticket Mode */}
            <div className="shrink-0 border-b border-[var(--rl-border)] p-3">
              <div className="grid grid-cols-2 rounded-lg bg-[var(--rl-canvas)] p-1 text-xs font-semibold">
                <button
                  type="button"
                  onClick={() => setTicketMode("lp")}
                  className={`rounded-md py-1.5 transition cursor-pointer ${
                    ticketMode === "lp"
                      ? "bg-[var(--rl-surface)] text-[var(--rl-accent)] shadow-xs"
                      : "text-[var(--rl-text-muted)] hover:text-[var(--rl-text)]"
                  }`}
                >
                  {t.ticketLp}
                </button>
                <button
                  type="button"
                  onClick={() => setTicketMode("spot")}
                  className={`rounded-md py-1.5 transition cursor-pointer ${
                    ticketMode === "spot"
                      ? "bg-[var(--rl-surface)] text-[var(--rl-accent)] shadow-xs"
                      : "text-[var(--rl-text-muted)] hover:text-[var(--rl-text)]"
                  }`}
                >
                  {t.ticketSpot}
                </button>
              </div>
            </div>

            {ticketMode === "spot" && selectedPool ? (
              <CompactRiskTicket
                locale={locale}
                pool={selectedPool}
                availableCashUsd={paperCash}
                onOpenPaperSpot={handleOpenPaperSpot}
              />
            ) : (
              <div className="flex min-h-0 flex-1 flex-col">
                <div className="flex-1 overflow-y-auto px-3.5 py-3 space-y-3.5">
                  {/* 2x2 Tight Institutional Telemetry Grid (Real-Time Slider Feedback) */}
                  {backtest ? (
                    <div className="grid grid-cols-2 gap-2 font-mono tabular-nums">
                      <div className="rounded-lg border border-[var(--rl-border)] bg-[var(--rl-surface)] p-2.5">
                        <div className="font-sans text-[10px] text-[var(--rl-text-muted)]">
                          {windowDays}D {t.kpiStaticPnl}
                        </div>
                        <div
                          className={`mt-0.5 text-base font-bold ${
                            backtest.netPnlUsd >= 0
                              ? "text-[var(--rl-pos)]"
                              : "text-[var(--rl-neg)]"
                          }`}
                        >
                          {backtest.netPnlUsd >= 0 ? "+" : ""}
                          {formatUsd(backtest.netPnlUsd)}
                        </div>
                        <div className="mt-0.5 truncate font-sans text-[10px] text-[var(--rl-text-sec)]">
                          vs HODL{" "}
                          <span
                            className={`font-mono ${
                              backtest.netVsHodlUsd >= 0
                                ? "text-[var(--rl-pos)]"
                                : "text-[var(--rl-neg)]"
                            }`}
                          >
                            {backtest.netVsHodlUsd >= 0 ? "+" : ""}
                            {formatUsd(backtest.netVsHodlUsd)}
                          </span>
                        </div>
                      </div>

                      <div className="rounded-lg border border-[var(--rl-border)] bg-[var(--rl-surface)] p-2.5">
                        <div className="font-sans text-[10px] text-[var(--rl-text-muted)]">
                          {t.kpiFeeYield} ({windowDays}D)
                        </div>
                        <div className="mt-0.5 text-base font-bold text-[var(--rl-accent)]">
                          +{formatUsd(backtest.totalFeesEarnedUsd)}
                        </div>
                        <div className="mt-0.5 font-mono text-[10px] text-[var(--rl-text-sec)]">
                          ~{backtest.projectedAnnualFeeAprPct.toFixed(0)}% APR
                        </div>
                      </div>

                      <div className="rounded-lg border border-[var(--rl-border)] bg-[var(--rl-surface)] p-2.5">
                        <div className="font-sans text-[10px] text-[var(--rl-text-muted)]">
                          {t.kpiInRange}
                        </div>
                        <div
                          className={`mt-0.5 text-base font-bold ${
                            backtest.inRangePct >= 70
                              ? "text-[var(--rl-pos)]"
                              : backtest.inRangePct >= 45
                                ? "text-[var(--rl-warn)]"
                                : "text-[var(--rl-neg)]"
                          }`}
                        >
                          {backtest.inRangePct.toFixed(1)}%
                        </div>
                        <div className="mt-0.5 truncate font-mono text-[10px] text-[var(--rl-text-sec)]">
                          {backtest.timeline.length} {t.realBars}
                        </div>
                      </div>

                      <div className="rounded-lg border border-[var(--rl-border)] bg-[var(--rl-surface)] p-2.5">
                        <div className="font-sans text-[10px] text-[var(--rl-text-muted)]">
                          {t.kpiIlDd}
                        </div>
                        <div className="mt-0.5 text-base font-bold text-[var(--rl-warn)]">
                          {formatUsd(backtest.endingIlUsd)}
                        </div>
                        <div className="mt-0.5 truncate font-mono text-[10px] text-[var(--rl-text-sec)]">
                          {t.maxDd} -{backtest.maxDrawdownPct.toFixed(1)}%
                        </div>
                      </div>
                    </div>
                  ) : (
                    <div className="grid grid-cols-2 gap-2">
                      {[0, 1, 2, 3].map((k) => (
                        <div key={k} className="rl-skeleton h-[72px] rounded-lg" />
                      ))}
                    </div>
                  )}

                  {/* Quick Symmetric Band Pills */}
                  <div className="space-y-1.5">
                    <div className="flex items-center justify-between text-[11px] text-[var(--rl-text-sec)]">
                      <span>{t.colBand}</span>
                      <span className="font-mono text-[10px] text-[var(--rl-text-muted)]">
                        {t.entrySpotSub}
                      </span>
                    </div>
                    <div className="grid grid-cols-6 gap-1 font-mono text-[10.5px]">
                      {RANGE_PRESETS.map((w) => {
                        const active = lowerPct === w && upperPct === w;
                        const isOpt = optimalPreset?.widthPct === w;
                        return (
                          <button
                            key={w}
                            type="button"
                            onClick={() => {
                              setLowerPct(w);
                              setUpperPct(w);
                            }}
                            className={`relative rounded-md border py-1.5 font-semibold transition cursor-pointer ${
                              active
                                ? "border-[var(--rl-accent)] bg-[var(--rl-accent-bg)] text-[var(--rl-accent)]"
                                : "border-[var(--rl-border)] bg-[var(--rl-surface)] text-[var(--rl-text-sec)] hover:text-[var(--rl-text)]"
                            }`}
                          >
                            ±{w}%
                            {isOpt && (
                              <span className="absolute right-1 top-1 h-1.5 w-1.5 rounded-full bg-[var(--rl-accent)]" />
                            )}
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  {/* Deposit Capital Box + Quick Chips */}
                  <div className="space-y-2 text-xs">
                    <div className="flex items-center justify-between text-[var(--rl-text-sec)]">
                      <span>{t.depositCap}</span>
                      <div className="flex items-center rounded-md border border-[var(--rl-border-strong)] bg-[var(--rl-canvas)] px-2.5 py-1 font-mono text-xs font-bold text-[var(--rl-text)] focus-within:border-[var(--rl-accent)]">
                        <span className="mr-1 text-[var(--rl-text-muted)]">$</span>
                        <input
                          type="number"
                          min={500}
                          max={1000000}
                          step={1000}
                          aria-label="Deposit Capital"
                          value={depositUsd}
                          onChange={(e) => {
                            const n = Number(e.target.value);
                            if (Number.isFinite(n) && n >= 0) setDepositUsd(n);
                          }}
                          className="w-20 bg-transparent text-right focus:outline-none tabular-nums"
                        />
                      </div>
                    </div>
                    <div className="grid grid-cols-4 gap-1 font-mono text-[10.5px]">
                      {QUICK_CAPS.map((amt) => (
                        <button
                          key={amt}
                          type="button"
                          onClick={() => setDepositUsd(amt)}
                          className={`rounded-md border py-1 font-semibold transition cursor-pointer ${
                            depositUsd === amt
                              ? "border-[var(--rl-accent)] bg-[var(--rl-accent-bg)] text-[var(--rl-accent)]"
                              : "border-[var(--rl-border)] bg-[var(--rl-surface)] text-[var(--rl-text-sec)] hover:text-[var(--rl-text)]"
                          }`}
                        >
                          ${amt / 1000}K
                        </button>
                      ))}
                    </div>
                    <input
                      type="range"
                      min={1000}
                      max={250000}
                      step={1000}
                      value={Math.min(250000, Math.max(1000, depositUsd))}
                      onChange={(e) => setDepositUsd(Number(e.target.value))}
                      className="quant-slider w-full"
                    />
                  </div>

                  {/* Editable Lower & Upper Range Cards */}
                  {backtest && (
                    <div className="grid grid-cols-2 gap-2">
                      <div className="rounded-lg border border-[var(--rl-border)] bg-[var(--rl-surface)] p-2.5 space-y-1.5">
                        <div className="flex items-center justify-between text-[11px] text-[var(--rl-text-sec)]">
                          <span>{t.lower}</span>
                          <div className="flex items-center font-mono font-bold text-[var(--rl-neg)]">
                            <span>-</span>
                            <input
                              type="number"
                              min={2}
                              max={70}
                              aria-label="Lower Bound Percent"
                              value={lowerPct}
                              onChange={(e) => {
                                const n = Number(e.target.value);
                                if (Number.isFinite(n) && n >= 2 && n <= 70)
                                  setLowerPct(n);
                              }}
                              className="w-7 bg-transparent text-right focus:outline-none tabular-nums"
                            />
                            <span>%</span>
                          </div>
                        </div>
                        <div className="font-mono text-sm font-bold text-[var(--rl-text)] tabular-nums">
                          {formatPrice(backtest.lowerPrice)}
                        </div>
                        <input
                          type="range"
                          min={2}
                          max={70}
                          step={1}
                          value={lowerPct}
                          onChange={(e) => setLowerPct(Number(e.target.value))}
                          className="quant-slider w-full"
                        />
                      </div>

                      <div className="rounded-lg border border-[var(--rl-border)] bg-[var(--rl-surface)] p-2.5 space-y-1.5">
                        <div className="flex items-center justify-between text-[11px] text-[var(--rl-text-sec)]">
                          <span>{t.upper}</span>
                          <div className="flex items-center font-mono font-bold text-[var(--rl-pos)]">
                            <span>+</span>
                            <input
                              type="number"
                              min={2}
                              max={120}
                              aria-label="Upper Bound Percent"
                              value={upperPct}
                              onChange={(e) => {
                                const n = Number(e.target.value);
                                if (Number.isFinite(n) && n >= 2 && n <= 120)
                                  setUpperPct(n);
                              }}
                              className="w-7 bg-transparent text-right focus:outline-none tabular-nums"
                            />
                            <span>%</span>
                          </div>
                        </div>
                        <div className="font-mono text-sm font-bold text-[var(--rl-text)] tabular-nums">
                          {formatPrice(backtest.upperPrice)}
                        </div>
                        <input
                          type="range"
                          min={2}
                          max={120}
                          step={1}
                          value={upperPct}
                          onChange={(e) => setUpperPct(Number(e.target.value))}
                          className="quant-slider w-full"
                        />
                      </div>
                    </div>
                  )}

                  {/* Dual-Token Initial Deposit Split + Efficiency */}
                  {backtest && selectedPool && (
                    <div className="rounded-lg border border-[var(--rl-border)] bg-[var(--rl-surface)] p-3 space-y-2 font-mono text-xs tabular-nums">
                      <div className="flex items-center justify-between text-[11px]">
                        <span className="font-semibold text-[var(--rl-accent)]">
                          {backtest.initialBaseWeightPct.toFixed(0)}%{" "}
                          {selectedPool.baseSymbol}
                        </span>
                        <span className="font-semibold text-[var(--rl-text-sec)]">
                          {(100 - backtest.initialBaseWeightPct).toFixed(0)}%{" "}
                          {selectedPool.quoteSymbol}
                        </span>
                      </div>
                      <div className="flex h-1.5 w-full overflow-hidden rounded-full bg-[var(--rl-canvas)]">
                        <div
                          className="h-full bg-[var(--rl-accent)]"
                          style={{ width: `${backtest.initialBaseWeightPct}%` }}
                        />
                      </div>
                      <div className="flex justify-between text-[10.5px] text-[var(--rl-text-muted)]">
                        <span>
                          {formatUsd(
                            (depositUsd * backtest.initialBaseWeightPct) / 100
                          )}
                        </span>
                        <span>
                          {formatUsd(
                            (depositUsd *
                              (100 - backtest.initialBaseWeightPct)) /
                              100
                          )}
                        </span>
                      </div>
                      <div className="space-y-1.5 border-t border-[var(--rl-border)] pt-2 text-[11px]">
                        <div className="flex justify-between text-[var(--rl-text-sec)]">
                          <span className="font-sans">{t.capEff}</span>
                          <strong className="text-[var(--rl-text)]">
                            {backtest.capitalEfficiency.toFixed(2)}× {t.vsV2}
                          </strong>
                        </div>
                        <div className="flex justify-between text-[var(--rl-text-sec)]">
                          <span className="font-sans">
                            {t.kpiFeeYield} / d
                          </span>
                          <strong className="text-[var(--rl-accent)]">
                            +
                            {formatUsd(
                              backtest.totalFeesEarnedUsd /
                                Math.max(1, backtest.windowHours / 24)
                            )}
                            /d
                          </strong>
                        </div>
                      </div>
                    </div>
                  )}

                  {/* Strategy Risk & Rebalance Summary (balances right ticket cleanly on 2K) */}
                  {backtest && (
                    <div className="rounded-lg border border-[var(--rl-border)] bg-[var(--rl-surface)] p-3 space-y-2 text-[11px]">
                      <div className="flex items-center justify-between font-mono tabular-nums">
                        <span className="font-sans text-[var(--rl-text-muted)]">
                          {t.volVar}
                        </span>
                        <strong className="text-[var(--rl-warn)]">
                          {backtest.realizedVolAnnualPct.toFixed(0)}% / -
                          {backtest.var95SevenDayPct.toFixed(1)}%
                        </strong>
                      </div>
                      <div className="flex items-center justify-between font-mono tabular-nums">
                        <span className="font-sans text-[var(--rl-text-muted)]">
                          {t.autoRebTitle}
                        </span>
                        <strong
                          className={
                            backtest.rebalancedVsStaticUsd >= 0
                              ? "text-[var(--rl-pos)]"
                              : "text-[var(--rl-text-sec)]"
                          }
                        >
                          {backtest.rebalancedVsStaticUsd >= 0
                            ? `+${formatUsd(backtest.rebalancedVsStaticUsd)}`
                            : formatUsd(backtest.rebalancedVsStaticUsd)}
                        </strong>
                      </div>
                      <div className="flex items-center justify-between font-mono tabular-nums">
                        <span className="font-sans text-[var(--rl-text-muted)]">
                          {t.recuts} / {t.swapDrag}
                        </span>
                        <strong className="text-[var(--rl-text-sec)]">
                          {backtest.rebalanceCount} ·{" "}
                          {formatUsd(backtest.rebalanceCostUsd)}
                        </strong>
                      </div>

                      {optimalPreset && !isAlreadyOptimal && (
                        <div className="mt-1 flex items-center justify-between gap-2 rounded-md border border-[var(--rl-accent-border)] bg-[var(--rl-accent-bg)] px-2.5 py-2">
                          <div className="min-w-0">
                            <div className="text-[10px] font-semibold uppercase tracking-wider text-[var(--rl-accent)]">
                              {t.optimal} ±{optimalPreset.widthPct}%
                            </div>
                            <div className="truncate font-mono text-[10.5px] text-[var(--rl-text-sec)] tabular-nums">
                              {optimalPreset.inRangePct.toFixed(0)}% · vs HODL{" "}
                              {optimalPreset.netVsHodlUsd >= 0 ? "+" : ""}
                              {formatUsd(optimalPreset.netVsHodlUsd)}
                            </div>
                          </div>
                          <button
                            type="button"
                            onClick={() => {
                              setLowerPct(optimalPreset.widthPct);
                              setUpperPct(optimalPreset.widthPct);
                            }}
                            className="shrink-0 rounded bg-[var(--rl-accent)] px-2.5 py-1 text-[10.5px] font-bold text-[var(--rl-accent-text)] hover:brightness-110 cursor-pointer"
                          >
                            ±{optimalPreset.widthPct}%
                          </button>
                        </div>
                      )}
                    </div>
                  )}
                </div>

                {/* STICKY COMMERCIAL EXECUTION FOOTER */}
                <div className="shrink-0 space-y-2 border-t border-[var(--rl-border)] bg-[var(--rl-panel)] p-3.5">
                  <button
                    type="button"
                    onClick={handleDeployPaperLp}
                    disabled={!backtest}
                    className="inline-flex h-10 w-full items-center justify-center gap-1.5 rounded-lg bg-[var(--rl-accent)] px-4 text-xs font-bold text-[var(--rl-accent-text)] transition hover:brightness-110 disabled:opacity-40 cursor-pointer"
                  >
                    <PlusCircle className="h-4 w-4" />
                    {t.deployLp}
                  </button>

                  {selectedPool && (
                    <div className="grid grid-cols-2 gap-2">
                      <a
                        href={selectedPool.dexLaunchUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex h-8 items-center justify-center gap-1 rounded-md border border-[var(--rl-border)] bg-[var(--rl-surface)] text-[11px] font-semibold text-[var(--rl-text-sec)] hover:border-[var(--rl-border-strong)] hover:text-[var(--rl-text)]"
                      >
                        {t.openDex}
                        <ExternalLink className="h-3 w-3" />
                      </a>
                      <a
                        href={selectedPool.geckoTerminalUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex h-8 items-center justify-center gap-1 rounded-md border border-[var(--rl-border)] bg-[var(--rl-surface)] text-[11px] font-semibold text-[var(--rl-text-sec)] hover:border-[var(--rl-border-strong)] hover:text-[var(--rl-text)]"
                      >
                        {t.poolInfo}
                        <ExternalLink className="h-3 w-3" />
                      </a>
                    </div>
                  )}
                </div>
              </div>
            )}
          </section>
        </div>
      )}

      {/* =====================================================================
          MODE 2: FULL RISK SIZER WORKSPACE (Left Markets + Clean Bounded Canvas)
         ===================================================================== */}
      {activeTab === "sizer" && (
        <div className="grid flex-1 min-h-0 grid-cols-1 gap-px bg-[var(--rl-gutter)] lg:grid-cols-[276px_minmax(0,1fr)] xl:grid-cols-[300px_minmax(0,1fr)]">
          {renderMarketsRail()}
          <main className="flex-1 overflow-y-auto bg-[var(--rl-canvas)] p-6">
            <div className="mx-auto max-w-[1200px] overflow-hidden rounded-xl border border-[var(--rl-border)] bg-[var(--rl-panel)]">
              <RiskSizerPanel
                locale={locale}
                pool={selectedPool}
                realizedVolAnnualPct={backtest?.realizedVolAnnualPct ?? 85}
                availableCashUsd={paperCash}
                onOpenPaperSpot={handleOpenPaperSpot}
              />
            </div>
          </main>
        </div>
      )}

      {/* =====================================================================
          MODE 3: FULL SIMULATED PORTFOLIO (Clean Bounded 2K Canvas)
         ===================================================================== */}
      {activeTab === "paper" && (
        <main className="flex-1 min-h-0 overflow-y-auto bg-[var(--rl-canvas)] p-6">
          <div className="mx-auto max-w-[1360px] overflow-hidden rounded-xl border border-[var(--rl-border)] bg-[var(--rl-panel)]">
            <PaperDeskPanel
              locale={locale}
              cashUsd={paperCash}
              positions={paperPositions}
              marks={marks}
              marking={marking}
              onRefreshMarks={() => void refreshPaperMarks()}
              onClosePosition={handleClosePaperPosition}
              onResetTreasury={() => {
                setPaperCash(100000);
                setPaperPositions([]);
              }}
              onLoadSamplePortfolio={handleLoadSamplePortfolio}
            />
          </div>
        </main>
      )}

      {/* FULL-WIDTH 30px TERMINAL STATUS FOOTER */}
      <footer className="flex h-[30px] shrink-0 items-center justify-between border-t border-[var(--rl-border)] bg-[var(--rl-header)] px-4 text-[10.5px] text-[var(--rl-text-muted)]">
        <div className="flex items-center gap-3 truncate">
          <span className="inline-flex items-center gap-1.5 font-mono text-[var(--rl-pos)]">
            <span className="h-1.5 w-1.5 rounded-full bg-[var(--rl-pos)]" />
            {t.statusLive}
          </span>
          <span className="hidden truncate md:inline">{t.footerText}</span>
        </div>
        <div className="flex shrink-0 items-center gap-1.5">
          <span>{t.dataBy}</span>
          <a
            href="https://www.coingecko.com/en/api"
            target="_blank"
            rel="noopener noreferrer"
            className="font-semibold text-[var(--rl-accent)] hover:underline"
          >
            CoinGecko API
          </a>
          <span>&amp;</span>
          <a
            href="https://www.geckoterminal.com/solana/pools"
            target="_blank"
            rel="noopener noreferrer"
            className="font-semibold text-[var(--rl-accent)] hover:underline"
          >
            GeckoTerminal
          </a>
        </div>
      </footer>

      <QuantModelModal
        locale={locale}
        open={modelOpen}
        onClose={() => setModelOpen(false)}
      />
    </div>
  );
}
