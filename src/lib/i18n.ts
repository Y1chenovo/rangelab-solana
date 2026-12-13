import { formatPrice, formatUsd } from "@/lib/format";

export type Locale = "en" | "zh" | "ja" | "ko" | "es";

export const LOCALE_OPTIONS: Array<{
  code: Locale;
  short: string;
  label: string;
}> = [
  { code: "en", short: "EN", label: "English" },
  { code: "zh", short: "中文", label: "简体中文" },
  { code: "ja", short: "日本語", label: "日本語" },
  { code: "ko", short: "한국어", label: "한국어" },
  { code: "es", short: "ES", label: "Español" },
];

export function detectBrowserLocale(): Locale {
  if (typeof navigator === "undefined") return "en";
  const lang = (navigator.language || "en").toLowerCase();
  if (lang.startsWith("zh")) return "zh";
  if (lang.startsWith("ja")) return "ja";
  if (lang.startsWith("ko")) return "ko";
  if (lang.startsWith("es")) return "es";
  return "en";
}

export const RL_DICT = {
  en: {
    tabBacktest: "Terminal",
    tabSizer: "Risk Sizer",
    tabPaper: "Portfolio",
    dockGrid: "Grid Optimizer",
    dockAttr: "PnL & Rebalance",
    dockVenues: "Cross-Venue",
    dockPositions: "Positions",
    ticketLp: "CLMM LP",
    ticketSpot: "Risk Trade",
    marketsTitle: "Solana Markets",
    modelBtn: "Model",
    cash: "Cash",
    connect: "Connect",
    candlesLbl: "Candles",
    lineLbl: "Line",
    ohlcO: "O",
    ohlcH: "H",
    ohlcL: "L",
    ohlcC: "C",
    ohlcV: "Vol",
    tagInRange: "IN RANGE",
    tagOutRange: "OUT OF RANGE",
    statusLive: "Solana Live · Auto-Mark Active",
    searchPh: "Search SOL, NVDAx, PAXG...",
    clear: "Clear",
    catTop: "Top",
    catRwa: "RWA",
    catOrca: "Orca",
    catRay: "Ray",
    catMet: "Met",
    colPoolVenue: "Pool / Venue",
    colPriceApr: "Price · Base APR",
    spot: "SPOT",
    tvl: "TVL",
    vol24h: "24H VOL",
    volVar: "REALIZED σ / 7D VaR",
    shareLink: "Share",
    linkCopied: "Copied",
    tearSheet: "Tear Sheet",
    deployLp: "Deploy Paper LP",
    kpiStaticPnl: "Static LP PnL",
    alphaVsHodl: "Alpha vs HODL",
    kpiFeeYield: "Fee Yield",
    annApr: "ann. APR",
    kpiInRange: "Time In-Range",
    realBars: "real OHLCV bars",
    kpiIlDd: "Impermanent Loss / DD",
    maxDd: "Max DD",
    // PnL Attribution
    attrTitle: "LP PnL Attribution (Exact Reconciliation)",
    attrHodl: "Price Exposure (HODL)",
    attrIl: "Impermanent Loss",
    attrFees: "CLMM Fee Yield",
    attrNet: "Static Net PnL",
    chartPriceBand: "Price & Range Band",
    chartEquity: "Static vs Rebalance Equity",
    chartStress: "Forward IL Stress",
    ticketTitle: "CLMM Range Ticket",
    entrySpotSub: "New position @ spot",
    depositCap: "Deposit Capital",
    lower: "Lower",
    upper: "Upper",
    backtestUpper: "Backtest Upper",
    backtestLower: "Backtest Lower",
    capEff: "Cap. Efficiency",
    vsV2: "vs v2",
    openDex: "Open DEX",
    poolInfo: "Pool Info",
    autoRebTitle: "Auto-Rebalance vs. Static Hold",
    rebPnl: "Rebalanced PnL",
    recuts: "recut(s)",
    swapDrag: "swap drag",
    rebWins: "Rebalance wins",
    staticWins: "Static Hold wins",
    crossVenueTitle: "Cross-Venue DEX Compare",
    optTitle: "Auto-Range Grid Optimizer",
    optHint: "Click row to apply band",
    colBand: "Band",
    colEff: "Eff.",
    colInRange: "In-Range",
    colFees: "Fees",
    colApr: "Ann. APR",
    colIl: "Ending IL",
    colAlpha: "Alpha vs HODL",
    colMaxDd: "Max DD",
    colTier: "Tier",
    optimal: "Optimal",
    applyOptimal: "Apply Optimal",
    verdictLabel: "DESK VERDICT",
    loadingOhlcv: "Loading real CoinGecko Pro OHLCV candles…",
    // Risk Sizer
    sizerTitle: "Risk Constraints",
    sizerEmpty:
      "Select a Solana pool from the left watchlist to calculate liquidity-capped position sizing.",
    equity: "Treasury / Account Equity",
    maxRisk: "Max Risk Per Trade",
    expCap: "Single-Asset Exposure Cap",
    stopLoss: "Stop-Loss",
    takeProfit: "Take-Profit",
    recSize: "Recommended Order Size",
    cappedBy: "Capped by",
    riskCap: "Risk-Budget Cap",
    liqCap: "Pool Liquidity Cap",
    liqCapSub: "<2% emergency exit impact",
    rrRatio: "Reward / Risk",
    stopSlip: "Stop slip",
    jupCheckTitle: "Live Solana Jupiter On-Chain Route Check",
    jupChecking: "Checking live Jupiter v1 exit route…",
    jupEstOut: "Executable Exit",
    jupImpact: "Live Route Impact",
    jupHops: "hops",
    jupUnavail: "Direct Jupiter route unavailable for this synthetic/thin asset.",
    availCash: "Available Paper Cash",
    deployLong: "Deploy Sized Long to Paper Desk",
    // Paper Desk
    paperTitle: "Simulated Portfolio ($100K Paper Treasury)",
    paperSub:
      "Auto-marked live every 30s with real-time out-of-range and stop-loss monitoring.",
    loadSample: "Try 3-Position Preset",
    markLive: "Live · 30s",
    reset: "Reset",
    totalEquity: "Total Equity",
    availCashCol: "Available Cash",
    netPnl: "Net Unrealized PnL",
    riskGuard: "Risk Guard",
    nominal: "Nominal",
    activeAlerts: "Active Alert(s)",
    allocation: "Treasury Capital Allocation",
    noPosTitle: "No open paper positions",
    noPosSub:
      "Deploy a CLMM LP range from the Backtester, size a directional trade in the Risk Sizer, or load a live 3-position sample treasury.",
    execute: "Execute",
    close: "Close",
    entryLbl: "Entry",
    markLbl: "Mark",
    bandLbl: "Band",
    slLbl: "SL",
    tpLbl: "TP",
    // Footer & Model Modal
    footerText:
      "Survive first, compound second. Solana CLMM backtesting & risk-managed paper desk — simulation only.",
    dataBy: "Data provided by",
    modelTitle: "RangeLab Quantitative Model & Assumptions",
    modelIntro:
      "Every figure in RangeLab is mathematically derived from live CoinGecko Pro OHLCV candles — zero black-box APYs.",
    m1Title: "1. Exact Concentrated Liquidity Geometry (Uniswap v3 / CLMM)",
    m1Body:
      "Given deposit V₀, spot P₀, and range [Pₐ, P_b], RangeLab computes exact liquidity L, base/quote token split (x₀, y₀), and exact mark-to-market LP value vs. HODL benchmark at every candle close and price shock.",
    m2Title: "2. Realistic Competing-LP Active-Tick Share",
    m2Body:
      "Instead of inflating APR by assuming other LPs are full-range v2, RangeLab models competing CLMM liquidity as ~4.5× concentrated across 65% of reported TVL — keeping fee projections grounded in real Solana venue economics.",
    m3Title: "3. Auto-Rebalance Drag & Jupiter-Verified Liquidity Sizing",
    m3Body:
      "Auto-Rebalance re-centers whenever a candle closes out-of-range, charging pool fee + 15 bps slippage + $0.02 priority fee on ~50% swapped inventory. Risk Sizer caps trade size at <2% AMM impact and cross-checks live Jupiter v1 Solana swap routes.",
    gotIt: "Close",
  },
  zh: {
    tabBacktest: "交易终端",
    tabSizer: "风控仓位",
    tabPaper: "模拟组合",
    dockGrid: "区间网格",
    dockAttr: "归因与再平衡",
    dockVenues: "跨 DEX 对比",
    dockPositions: "模拟仓位",
    ticketLp: "CLMM 流动性",
    ticketSpot: "风控下单",
    marketsTitle: "Solana 市场",
    modelBtn: "数学模型",
    cash: "现金",
    connect: "连接钱包",
    candlesLbl: "K 线",
    lineLbl: "折线",
    ohlcO: "开",
    ohlcH: "高",
    ohlcL: "低",
    ohlcC: "收",
    ohlcV: "量",
    tagInRange: "在区间内",
    tagOutRange: "已出界",
    statusLive: "Solana 实盘行情 · 自动盯市运行中",
    searchPh: "搜 SOL, NVDAx, PAXG...",
    clear: "清空",
    catTop: "热门",
    catRwa: "美股/金",
    catOrca: "Orca",
    catRay: "Ray",
    catMet: "Met",
    colPoolVenue: "流动性池 / 交易所",
    colPriceApr: "现价 · 基础年化",
    spot: "现价",
    tvl: "池子 TVL",
    vol24h: "24H 成交额",
    volVar: "年化波动率 / 7日 VaR",
    shareLink: "分享策略",
    linkCopied: "已复制",
    tearSheet: "导出简报",
    deployLp: "部署模拟 LP",
    kpiStaticPnl: "静态 LP 净盈亏",
    alphaVsHodl: "跑赢 HODL",
    kpiFeeYield: "预估手续费收益",
    annApr: "年化 APR",
    kpiInRange: "在区间有效时间",
    realBars: "根真实 K 线",
    kpiIlDd: "无常损失 / 最大回撤",
    maxDd: "最大回撤",
    attrTitle: "LP 收益三段式归因拆解（逐分精确勾稽）",
    attrHodl: "标的涨跌 (HODL)",
    attrIl: "无常损失 (IL)",
    attrFees: "CLMM 手续费收益",
    attrNet: "静态 LP 净盈亏",
    chartPriceBand: "价格与上下界区间",
    chartEquity: "静态 vs 自动再平衡曲线",
    chartStress: "前瞻无常损失压测",
    ticketTitle: "CLMM 区间参数单",
    entrySpotSub: "按当前现价新建仓",
    depositCap: "投入本金",
    lower: "下界",
    upper: "上界",
    backtestUpper: "回测上界",
    backtestLower: "回测下界",
    capEff: "资金效率倍数",
    vsV2: "对比全区间",
    openDex: "前往 DEX",
    poolInfo: "池子详情",
    autoRebTitle: "自动再平衡 vs 静态持仓对比",
    rebPnl: "再平衡净盈亏",
    recuts: "次调仓",
    swapDrag: "调仓摩擦成本",
    rebWins: "自动再平衡胜出",
    staticWins: "静态持仓胜出",
    crossVenueTitle: "跨 DEX 同交易对横向比价",
    optTitle: "自动区间网格优化器",
    optHint: "点击任意行直接应用区间",
    colBand: "区间宽度",
    colEff: "效率",
    colInRange: "在区间%",
    colFees: "手续费",
    colApr: "预估年化",
    colIl: "期末无常损失",
    colAlpha: "相对 HODL 超额",
    colMaxDd: "最大回撤",
    colTier: "风格",
    optimal: "最优推荐",
    applyOptimal: "一键应用最优",
    verdictLabel: "量化决策建议",
    loadingOhlcv: "正在拉取 CoinGecko Pro 真实历史 K 线…",
    sizerTitle: "风险约束条件",
    sizerEmpty: "请先从左侧列表选择一个 Solana 流动性池进行风控仓位测算。",
    equity: "账户 / 金库总资金",
    maxRisk: "单笔最大止损风险",
    expCap: "单标的仓位上限",
    stopLoss: "止损幅度",
    takeProfit: "止盈目标",
    recSize: "建议安全开仓金额",
    cappedBy: "当前核心约束",
    riskCap: "止损风险预算上限",
    liqCap: "池子流动性硬上限",
    liqCapSub: "确保紧急止损滑点 <2%",
    rrRatio: "盈亏比 (R:R)",
    stopSlip: "止损滑点",
    jupCheckTitle: "Solana Jupiter 链上实盘路由滑点对照",
    jupChecking: "正在拉取 Jupiter v1 实时退出路由报价…",
    jupEstOut: "实盘可卖出金额",
    jupImpact: "链上实测滑点",
    jupHops: "跳路由",
    jupUnavail: "当前标的暂无可用 Jupiter 直连 USDC 退出路由。",
    availCash: "可用模拟现金",
    deployLong: "按安全仓位部署模拟多单",
    paperTitle: "模拟投资组合（$100K 虚拟金库）",
    paperSub: "每 30 秒自动按链上实盘盯市估值，实时监控 LP 出界与止损触发。",
    loadSample: "加载 3 仓位预设示例",
    markLive: "自动盯市 · 30s",
    reset: "重置",
    totalEquity: "模拟总权益",
    availCashCol: "可用 USDC 现金",
    netPnl: "净未实现盈亏",
    riskGuard: "风控守卫状态",
    nominal: "全部正常",
    activeAlerts: "条风控告警",
    allocation: "金库资金配置结构",
    noPosTitle: "暂无持仓",
    noPosSub:
      "可在回测页一键部署 CLMM LP，在风控页开具流动性限额多单，或点击下方一键加载实时样本组合。",
    execute: "实盘执行",
    close: "平仓",
    entryLbl: "建仓价",
    markLbl: "最新价",
    bandLbl: "区间",
    slLbl: "止损",
    tpLbl: "止盈",
    footerText:
      "先活下来，再谈复利。Solana CLMM 量化回测与风控模拟工作台，仅供策略研究。",
    dataBy: "链上数据支持：",
    modelTitle: "RangeLab 量化数学模型与假设说明",
    modelIntro:
      "每一项指标均基于 CoinGecko Pro 真实历史 OHLCV K 线严格推导，拒绝虚假千倍表面 APY：",
    m1Title: "1. 精确集中流动性几何方程（Uniswap v3 / CLMM）",
    m1Body:
      "给定本金 V₀、现价 P₀ 与区间 [Pₐ, P_b]，精确求解流动性 L、初始 Base/Quote 资金配比，并在每根 K 线收盘与压力测试点精确计算 LP 净值与相对 HODL 的无常损失。",
    m2Title: "2. 机构级竞争 LP 活跃刻度份额模型",
    m2Body:
      "不同于简单假设对手盘全是全区间 v2 而虚标 APR，本模型假设 Orca / Raydium CLMM / Meteora 的活跃流动性平均已集中约 4.5 倍（占总 TVL 的 65%），保证年化手续费估算贴近真实收益。",
    m3Title: "3. 自动再平衡磨损与 Jupiter 链上滑点核验",
    m3Body:
      "K 线收盘出界时自动重新居中并扣除池子费率 + 15bps 滑点 + $0.02 优先费；仓位风控器将紧急止损控制在 2% AMM 冲击内，并直接调用 Jupiter v1 链上路由实测核验。",
    gotIt: "关闭",
  },
  ja: {
    tabBacktest: "ターミナル",
    tabSizer: "リスク計算",
    tabPaper: "ポートフォリオ",
    dockGrid: "グリッド最適化",
    dockAttr: "損益帰属・再調整",
    dockVenues: "DEX比較",
    dockPositions: "ポジション",
    ticketLp: "CLMM流動性",
    ticketSpot: "リスク注文",
    marketsTitle: "Solana 市場",
    modelBtn: "モデル",
    cash: "現金",
    connect: "接続",
    candlesLbl: "ローソク",
    lineLbl: "ライン",
    ohlcO: "始",
    ohlcH: "高",
    ohlcL: "安",
    ohlcC: "終",
    ohlcV: "出来高",
    tagInRange: "レンジ内",
    tagOutRange: "レンジ外",
    statusLive: "Solana ライブ · 自動時価更新中",
    searchPh: "SOL, NVDAx, PAXG を検索...",
    clear: "クリア",
    catTop: "人気",
    catRwa: "RWA",
    catOrca: "Orca",
    catRay: "Ray",
    catMet: "Met",
    colPoolVenue: "プール / DEX",
    colPriceApr: "価格 · 基礎APR",
    spot: "現値",
    tvl: "TVL",
    vol24h: "24h 出来高",
    volVar: "年率σ / 7日VaR",
    shareLink: "共有",
    linkCopied: "コピー済",
    tearSheet: "レポート出力",
    deployLp: "模擬LPを構築",
    kpiStaticPnl: "静的 LP 損益",
    alphaVsHodl: "対 HODL 超過",
    kpiFeeYield: "手数料収益",
    annApr: "年率 APR",
    kpiInRange: "レンジ内稼働率",
    realBars: "本の OHLCV 足",
    kpiIlDd: "IL / 最大ドローダウン",
    maxDd: "最大DD",
    attrTitle: "LP 損益要因分解（完全一致）",
    attrHodl: "価格変動 (HODL)",
    attrIl: "インパーマネントロス",
    attrFees: "CLMM 手数料収益",
    attrNet: "静的 LP 純損益",
    chartPriceBand: "価格とレンジ帯",
    chartEquity: "静的 vs リバランス資産曲線",
    chartStress: "IL ストレステスト",
    ticketTitle: "CLMM レンジ設定",
    entrySpotSub: "現在価格基準の新規レンジ",
    depositCap: "投入元本",
    lower: "下限",
    upper: "上限",
    backtestUpper: "検証上限",
    backtestLower: "検証下限",
    capEff: "資本効率",
    vsV2: "対全範囲",
    openDex: "DEXを開く",
    poolInfo: "プール詳細",
    autoRebTitle: "自動リバランス vs 静的保有",
    rebPnl: "リバランス損益",
    recuts: "回調整",
    swapDrag: "調整コスト",
    rebWins: "リバランス優勢",
    staticWins: "静的保有優勢",
    crossVenueTitle: "DEX 横断比較",
    optTitle: "最適レンジグリッド解析",
    optHint: "行をクリックしてレンジ適用",
    colBand: "レンジ幅",
    colEff: "効率",
    colInRange: "稼働率",
    colFees: "手数料",
    colApr: "年率APR",
    colIl: "期末IL",
    colAlpha: "対HODL",
    colMaxDd: "最大DD",
    colTier: "リスク層",
    optimal: "最適",
    applyOptimal: "最適レンジ適用",
    verdictLabel: "デスク判定",
    loadingOhlcv: "CoinGecko Pro 実履歴 OHLCV を取得中…",
    sizerTitle: "リスク制約パラメータ",
    sizerEmpty: "左のリストから Solana プールを選択してください。",
    equity: "運用総資金",
    maxRisk: "1取引あたり最大許容損失",
    expCap: "単一銘柄エクスポージャー上限",
    stopLoss: "損切り幅",
    takeProfit: "利確目標",
    recSize: "推奨安全ポジションサイズ",
    cappedBy: "支配的制約",
    riskCap: "損切り予算上限",
    liqCap: "プール流動性上限",
    liqCapSub: "緊急損切り時 <2% 衝撃",
    rrRatio: "リスクリワード",
    stopSlip: "損切りスリッページ",
    jupCheckTitle: "Solana Jupiter オンチェーン実測ルート検証",
    jupChecking: "Jupiter v1 実勢イグジット見積を取得中…",
    jupEstOut: "実執行受取額",
    jupImpact: "実測スリッページ",
    jupHops: "ホップ",
    jupUnavail: "この銘柄は Jupiter 直結ルートを取得できません。",
    availCash: "利用可能模擬現金",
    deployLong: "安全サイズで模擬ロング発注",
    paperTitle: "模擬執行 & リスクデスク（$100K 仮想資金）",
    paperSub:
      "CoinGecko Pro /pools/multi でリアルタイム時価評価し、レンジ離脱・損切りを自動監視。",
    loadSample: "3ポジション見本を読込",
    markLive: "時価更新",
    reset: "リセット",
    totalEquity: "模擬総資産",
    availCashCol: "利用可能 USDC",
    netPnl: "未実現損益合計",
    riskGuard: "リスクガード",
    nominal: "正常",
    activeAlerts: "件の警告",
    allocation: "資金配分構成",
    noPosTitle: "保有中の模擬ポジションなし",
    noPosSub:
      "バックテストから CLMM LP を構築するか、リスク計算からロング発注、または見本ポートフォリオを読み込んでください。",
    execute: "実執行",
    close: "決済",
    entryLbl: "参入価格",
    markLbl: "現在価格",
    bandLbl: "レンジ",
    slLbl: "損切",
    tpLbl: "利確",
    footerText:
      "まず生き残り、次に複利を効かせる。Solana CLMM 検証・リスク管理ワークベンチ。",
    dataBy: "データ提供：",
    modelTitle: "RangeLab 数理モデルと前提条件",
    modelIntro:
      "すべての数値は CoinGecko Pro の実 OHLCV 足から厳密に算出しています：",
    m1Title: "1. 厳密な集中流動性幾何学（Uniswap v3 / CLMM）",
    m1Body:
      "投入元本 V₀・価格 P₀・レンジ [Pₐ, P_b] から流動性 L と資産比率を厳密計算し、各足および価格ショック時の LP 価値と HODL 比較を算出します。",
    m2Title: "2. 競合 LP 集中度を考慮した手数料シェアモデル",
    m2Body:
      "他 LP を全範囲 v2 と仮定した過大 APR を避け、TVL の 65% が平均 4.5 倍集中している前提で現実的な手数料を見積もります。",
    m3Title: "3. 自動リバランス摩擦 & Jupiter 実測サイズ制御",
    m3Body:
      "レンジ外終値ごとに手数料 + 15bps + $0.02 で再構築を計上し、リスク計算機は AMM <2% 上限と Jupiter v1 実ルート見積を並列検証します。",
    gotIt: "閉じる",
  },
  ko: {
    tabBacktest: "터미널",
    tabSizer: "리스크",
    tabPaper: "포트폴리오",
    dockGrid: "그리드 최적화",
    dockAttr: "손익 귀속·리밸런스",
    dockVenues: "DEX 비교",
    dockPositions: "포지션",
    ticketLp: "CLMM 유동성",
    ticketSpot: "리스크 주문",
    marketsTitle: "Solana 마켓",
    modelBtn: "모델",
    cash: "현금",
    connect: "연결",
    candlesLbl: "캔들",
    lineLbl: "라인",
    ohlcO: "시",
    ohlcH: "고",
    ohlcL: "저",
    ohlcC: "종",
    ohlcV: "거래량",
    tagInRange: "구간 내",
    tagOutRange: "구간 이탈",
    statusLive: "Solana 실시간 · 자동 시가평가 중",
    searchPh: "SOL, NVDAx, PAXG 검색...",
    clear: "지우기",
    catTop: "인기",
    catRwa: "RWA",
    catOrca: "Orca",
    catRay: "Ray",
    catMet: "Met",
    colPoolVenue: "풀 / 거래소",
    colPriceApr: "가격 · 기본 APR",
    spot: "현재가",
    tvl: "TVL",
    vol24h: "24h 거래량",
    volVar: "연변동성 / 7일 VaR",
    shareLink: "공유",
    linkCopied: "복사됨",
    tearSheet: "리포트",
    deployLp: "모의 LP 배포",
    kpiStaticPnl: "정적 LP 손익",
    alphaVsHodl: "HODL 대비 알파",
    kpiFeeYield: "수수료 수익",
    annApr: "연환산 APR",
    kpiInRange: "구간 내 체류율",
    realBars: "개 실제 OHLCV 캔들",
    kpiIlDd: "비영구적 손실 / 낙폭",
    maxDd: "최대 낙폭",
    attrTitle: "LP 손익 3단계 요인 분해 (정확 일치)",
    attrHodl: "가격 변동 (HODL)",
    attrIl: "비영구적 손실 (IL)",
    attrFees: "CLMM 수수료 수익",
    attrNet: "정적 LP 순손익",
    chartPriceBand: "가격 및 레인지 구간",
    chartEquity: "정적 vs 리밸런싱 수익 곡선",
    chartStress: "선행 IL 스트레스",
    ticketTitle: "CLMM 구간 티켓",
    entrySpotSub: "현재가 기준 신규 구간",
    depositCap: "투입 자본",
    lower: "하단",
    upper: "상단",
    backtestUpper: "백테스트 상단",
    backtestLower: "백테스트 하단",
    capEff: "자본 효율",
    vsV2: "전구간 대비",
    openDex: "DEX 열기",
    poolInfo: "풀 정보",
    autoRebTitle: "자동 리밸런싱 vs 정적 보유",
    rebPnl: "리밸런싱 손익",
    recuts: "회 조정",
    swapDrag: "스왑 비용",
    rebWins: "리밸런싱 우세",
    staticWins: "정적 보유 우세",
    crossVenueTitle: "DEX 교차 비교",
    optTitle: "자동 구간 그리드 최적화",
    optHint: "행을 클릭해 구간 즉시 적용",
    colBand: "구간 폭",
    colEff: "효율",
    colInRange: "체류율",
    colFees: "수수료",
    colApr: "연 APR",
    colIl: "기말 IL",
    colAlpha: "대비 알파",
    colMaxDd: "최대낙폭",
    colTier: "성향",
    optimal: "최적",
    applyOptimal: "최적 구간 적용",
    verdictLabel: "데스크 제언",
    loadingOhlcv: "CoinGecko Pro 실제 OHLCV 캔들 로딩 중…",
    sizerTitle: "리스크 제약 조건",
    sizerEmpty: "좌측 목록에서 솔라나 유동성 풀을 선택하세요.",
    equity: "계좌 / 금고 총자본",
    maxRisk: "거래당 최대 손실 위험",
    expCap: "단일 자산 비중 한도",
    stopLoss: "손절 폭",
    takeProfit: "익절 목표",
    recSize: "권장 안전 주문 규모",
    cappedBy: "핵심 제약 요인",
    riskCap: "손절 예산 한도",
    liqCap: "풀 유동성 한도",
    liqCapSub: "긴급 손절 시 <2% 충격",
    rrRatio: "손익비 (R:R)",
    stopSlip: "손절 슬리피지",
    jupCheckTitle: "솔라나 Jupiter 온체인 실측 라우트 검증",
    jupChecking: "Jupiter v1 실시간 출구 견적 조회 중…",
    jupEstOut: "실체결 출금액",
    jupImpact: "실측 라우트 충격",
    jupHops: "홉",
    jupUnavail: "이 자산은 현재 Jupiter 직결 USDC 견적이 불가합니다.",
    availCash: "가용 모의 현금",
    deployLong: "안전 규모 모의 롱 배포",
    paperTitle: "모의 집행 & 리스크 데스크 ($100K 가상 금고)",
    paperSub:
      "CoinGecko Pro /pools/multi 실시간 시가평가와 자동 구간 이탈·손절 경보.",
    loadSample: "3포지션 샘플 불러오기",
    markLive: "실시간 평가",
    reset: "초기화",
    totalEquity: "총 평가 자산",
    availCashCol: "가용 USDC 현금",
    netPnl: "미실현 순손익",
    riskGuard: "리스크 가드",
    nominal: "정상",
    activeAlerts: "건 경보",
    allocation: "금고 자본 배분 구조",
    noPosTitle: "열린 모의 포지션 없음",
    noPosSub:
      "백테스터에서 CLMM LP를 배포하거나 리스크 사이저에서 롱 포지션을 추가하거나 샘플 포트폴리오를 불러오세요.",
    execute: "실전 집행",
    close: "청산",
    entryLbl: "진입가",
    markLbl: "현재가",
    bandLbl: "구간",
    slLbl: "손절",
    tpLbl: "익절",
    footerText:
      "생존이 먼저, 복리는 그다음. 솔라나 CLMM 백테스트 & 리스크 관리 워크벤치.",
    dataBy: "데이터 제공:",
    modelTitle: "RangeLab 정량 수학 모델 및 가정",
    modelIntro:
      "모든 지표는 CoinGecko Pro 실제 OHLCV 캔들에서 엄밀하게 도출됩니다:",
    m1Title: "1. 정밀 집중 유동성 방정식 (Uniswap v3 / CLMM)",
    m1Body:
      "자본 V₀, 현재가 P₀, 구간 [Pₐ, P_b]에서 정확한 유동성 L과 자산 비율을 계산해 모든 캔들 종가에서 LP 가치와 HODL 대비 IL을 산출합니다.",
    m2Title: "2. 경쟁 LP 활성 틱 점유율 모델",
    m2Body:
      "타 LP를 전구간 v2로 가정해 APR을 과장하지 않고, 보고 TVL의 65%가 평균 4.5배 집중된 것으로 가정해 현실적 수수료를 추정합니다.",
    m3Title: "3. 자동 리밸런싱 비용 & Jupiter 온체인 슬리피지 검증",
    m3Body:
      "구간 이탈 종가마다 풀 수수료 + 15bps + $0.02 비용으로 재조정하며, 리스크 사이저는 AMM <2% 상한과 Jupiter v1 실라우트 견적을 병렬 대조합니다.",
    gotIt: "닫기",
  },
  es: {
    tabBacktest: "Terminal",
    tabSizer: "Riesgo",
    tabPaper: "Portafolio",
    dockGrid: "Optimizador",
    dockAttr: "PnL y Rebalanceo",
    dockVenues: "DEX Comparativa",
    dockPositions: "Posiciones",
    ticketLp: "CLMM LP",
    ticketSpot: "Orden Riesgo",
    marketsTitle: "Mercados Solana",
    modelBtn: "Modelo",
    cash: "Efectivo",
    connect: "Conectar",
    candlesLbl: "Velas",
    lineLbl: "Línea",
    ohlcO: "A",
    ohlcH: "Max",
    ohlcL: "Min",
    ohlcC: "C",
    ohlcV: "Vol",
    tagInRange: "EN RANGO",
    tagOutRange: "FUERA RANGO",
    statusLive: "Solana En Vivo · Valuación Automática",
    searchPh: "Buscar SOL, NVDAx, PAXG...",
    clear: "Limpiar",
    catTop: "Top",
    catRwa: "RWA",
    catOrca: "Orca",
    catRay: "Ray",
    catMet: "Met",
    colPoolVenue: "Pool / DEX",
    colPriceApr: "Precio · APR Base",
    spot: "SPOT",
    tvl: "TVL",
    vol24h: "VOL 24H",
    volVar: "σ ANUAL / VaR 7D",
    shareLink: "Compartir",
    linkCopied: "Copiado",
    tearSheet: "Informe",
    deployLp: "Desplegar LP",
    kpiStaticPnl: "PnL LP Estático",
    alphaVsHodl: "Alpha vs HODL",
    kpiFeeYield: "Comisiones",
    annApr: "APR anual",
    kpiInRange: "Tiempo en Rango",
    realBars: "velas OHLCV reales",
    kpiIlDd: "Pérdida Imp. / DD",
    maxDd: "Max DD",
    attrTitle: "Atribución de PnL LP (Conciliación Exacta)",
    attrHodl: "Exposición Precio (HODL)",
    attrIl: "Pérdida Impermanente",
    attrFees: "Comisiones CLMM",
    attrNet: "PnL Neto Estático",
    chartPriceBand: "Precio y Banda",
    chartEquity: "Estático vs Rebalanceo",
    chartStress: "Estrés IL Futuro",
    ticketTitle: "Ticket de Rango CLMM",
    entrySpotSub: "Nueva posición @ spot",
    depositCap: "Capital a Depositar",
    lower: "Inferior",
    upper: "Superior",
    backtestUpper: "Superior Backtest",
    backtestLower: "Inferior Backtest",
    capEff: "Eficiencia Cap.",
    vsV2: "vs v2",
    openDex: "Abrir DEX",
    poolInfo: "Info Pool",
    autoRebTitle: "Auto-Rebalanceo vs. Estático",
    rebPnl: "PnL Rebalanceado",
    recuts: "ajustes",
    swapDrag: "costo swap",
    rebWins: "Gana Rebalanceo",
    staticWins: "Gana Estático",
    crossVenueTitle: "Comparativa Multi-DEX",
    optTitle: "Optimizador de Rango en Grilla",
    optHint: "Clic en una fila para aplicar",
    colBand: "Banda",
    colEff: "Ef.",
    colInRange: "En Rango",
    colFees: "Fees",
    colApr: "APR An.",
    colIl: "IL Final",
    colAlpha: "Alpha vs HODL",
    colMaxDd: "Max DD",
    colTier: "Perfil",
    optimal: "Óptimo",
    applyOptimal: "Aplicar Óptimo",
    verdictLabel: "VEREDICTO",
    loadingOhlcv: "Cargando velas OHLCV reales de CoinGecko Pro…",
    sizerTitle: "Restricciones de Riesgo",
    sizerEmpty: "Selecciona un pool de Solana a la izquierda para dimensionar tu posición.",
    equity: "Capital Total / Tesorería",
    maxRisk: "Riesgo Máx. por Operación",
    expCap: "Límite de Exposición",
    stopLoss: "Stop-Loss",
    takeProfit: "Take-Profit",
    recSize: "Tamaño de Orden Recomendado",
    cappedBy: "Limitado por",
    riskCap: "Límite por Riesgo",
    liqCap: "Límite de Liquidez Pool",
    liqCapSub: "<2% impacto en stop de emergencia",
    rrRatio: "Beneficio / Riesgo",
    stopSlip: "Slippage stop",
    jupCheckTitle: "Verificación de Ruta Real en Jupiter Solana",
    jupChecking: "Consultando ruta real de salida Jupiter v1…",
    jupEstOut: "Salida Ejecutable",
    jupImpact: "Impacto Real",
    jupHops: "saltos",
    jupUnavail: "Ruta directa Jupiter no disponible para este activo.",
    availCash: "Efectivo Paper Disponible",
    deployLong: "Desplegar Long Dimensionado",
    paperTitle: "Mesa de Ejecución y Riesgo Paper ($100K Simulados)",
    paperSub:
      "Valuación en vivo vía CoinGecko Pro /pools/multi con alertas automáticas de rango y stop-loss.",
    loadSample: "Cargar Portafolio Ejemplo",
    markLive: "Valuar en Vivo",
    reset: "Reiniciar",
    totalEquity: "Patrimonio Total",
    availCashCol: "Efectivo Disponible",
    netPnl: "PnL No Realizado",
    riskGuard: "Guardia Riesgo",
    nominal: "Normal",
    activeAlerts: "Alerta(s)",
    allocation: "Asignación de Capital",
    noPosTitle: "Sin posiciones paper abiertas",
    noPosSub:
      "Despliega un LP desde el Backtester, dimensiona un trade en Gestor Riesgo o carga el ejemplo en vivo.",
    execute: "Ejecutar",
    close: "Cerrar",
    entryLbl: "Entrada",
    markLbl: "Marca",
    bandLbl: "Banda",
    slLbl: "SL",
    tpLbl: "TP",
    footerText:
      "Sobrevive primero, compone después. Backtester CLMM en Solana y mesa paper — solo simulación.",
    dataBy: "Datos provistos por",
    modelTitle: "Modelo Cuantitativo y Supuestos de RangeLab",
    modelIntro:
      "Cada métrica deriva matemáticamente de velas OHLCV reales de CoinGecko Pro:",
    m1Title: "1. Geometría Exacta de Liquidez Concentrada (CLMM)",
    m1Body:
      "Dado capital V₀, spot P₀ y rango [Pₐ, P_b], calculamos liquidez L exacta, división base/quote y valuación mark-to-market frente a HODL.",
    m2Title: "2. Cuota Realista de Liquidez Activa Competidora",
    m2Body:
      "Modelamos LPs competidores concentrados ~4.5× sobre 65% del TVL reportado para evitar APRs irreales de tipo v2.",
    m3Title: "3. Fricción de Rebalanceo y Validación Jupiter On-Chain",
    m3Body:
      "El auto-rebalanceo descuenta comisión + 15 bps + $0.02 por recorte; el Gestor Riesgo limita el stop a <2% AMM y lo valida en vivo con Jupiter v1.",
    gotIt: "Cerrar",
  },
} as const;

export function localizeRiskGrade(grade: string, locale: Locale): string {
  if (locale === "en") return grade;
  const map: Record<Exclude<Locale, "en">, Record<string, string>> = {
    zh: {
      Degenerate: "极窄高频",
      Aggressive: "进攻型",
      Balanced: "均衡型",
      Conservative: "稳健防御",
    },
    ja: {
      Degenerate: "超狭帯",
      Aggressive: "攻撃型",
      Balanced: "均衡型",
      Conservative: "守備型",
    },
    ko: {
      Degenerate: "초협소",
      Aggressive: "공격형",
      Balanced: "균형형",
      Conservative: "안정형",
    },
    es: {
      Degenerate: "Ultra-estrecho",
      Aggressive: "Agresivo",
      Balanced: "Equilibrado",
      Conservative: "Conservador",
    },
  };
  return map[locale][grade] || grade;
}

export function localizeRiskAlert(alert: string, locale: Locale): string {
  if (locale === "en") return alert;

  const tightMatch = alert.match(/only (\d+)% of the backtest window/i);
  if (tightMatch) {
    if (locale === "zh")
      return `窄区间预警：回测窗口内价格仅有 ${tightMatch[1]}% 的时间留在区间内，频繁出界与再平衡摩擦较高。`;
    if (locale === "ja")
      return `狭レンジ警告：検証期間中、価格がレンジ内に留まったのは ${tightMatch[1]}% のみでリバランス負荷が高めです。`;
    if (locale === "ko")
      return `좁은 구간 경보: 백테스트 기간 중 가격이 구간 내에 머문 시간은 ${tightMatch[1]}%에 불과합니다.`;
    return `Alerta de banda estrecha: el precio permaneció en rango solo el ${tightMatch[1]}% de la ventana.`;
  }
  const volMatch = alert.match(/High Realized Volatility \((\d+)% annualized\)/i);
  if (volMatch) {
    if (locale === "zh")
      return `高年化波动率提示（实际年化 ${volMatch[1]}%）：建议将区间放宽至 ±25%–±40%，避免频繁跌穿出界。`;
    if (locale === "ja")
      return `高ボラティリティ注意（実現年率 ${volMatch[1]}%）：レンジ離脱を抑えるため ±25%〜±40% への拡大を推奨します。`;
    if (locale === "ko")
      return `고변동성 경고(실현 연변동성 ${volMatch[1]}%): 잦은 이탈을 막기 위해 ±25%–±40%로 넓히는 것을 권장합니다.`;
    return `Alta volatilidad realizada (${volMatch[1]}% anual): considera ampliar a ±25%–±40%.`;
  }
  const thinMatch = alert.match(/Thin Pool TVL \(\$([\d,]+)\)/i);
  if (thinMatch) {
    if (locale === "zh")
      return `浅池预警（TVL $${thinMatch[1]}）：当前投入资金占池子深度比重偏高，撤池退出存在滑点风险。`;
    if (locale === "ja")
      return `薄いプール警告（TVL $${thinMatch[1]}）：投入比率が高く、撤退時スリッページのリスクがあります。`;
    if (locale === "ko")
      return `얇은 풀 TVL($${thinMatch[1]}): 풀 깊이 대비 투입 비중이 높아 출구 슬리피지 위험이 큽니다.`;
    return `TVL bajo ($${thinMatch[1]}): tu depósito pesa demasiado frente a la profundidad del pool.`;
  }
  const negAlphaMatch = alert.match(
    /fees \(\$(\d+)\) did not offset impermanent loss \(\$(\d+)\)/i
  );
  if (negAlphaMatch) {
    if (locale === "zh")
      return `窗口期负超额提示：手续费收益（$${negAlphaMatch[1]}）未能覆盖无常损失（$${negAlphaMatch[2]}），静态 LP 暂跑输现货 HODL。`;
    if (locale === "ja")
      return `対HODL劣後：手数料収益（$${negAlphaMatch[1]}）が無常損失（$${negAlphaMatch[2]}）を下回りました。`;
    if (locale === "ko")
      return `음의 알파 경고: 수수료($${negAlphaMatch[1]})가 비영구적 손실($${negAlphaMatch[2]})을 상쇄하지 못했습니다.`;
    return `Alpha negativo: comisiones ($${negAlphaMatch[1]}) no compensaron la pérdida impermanente ($${negAlphaMatch[2]}).`;
  }
  const healthyMatch = alert.match(
    /kept (\d+)% active time and outperformed HODL by \+\$(\d+)/i
  );
  if (healthyMatch) {
    if (locale === "zh")
      return `风险收益结构健康：本区间保持了 ${healthyMatch[1]}% 的有效在区间时间，并相对纯 HODL 跑赢 +$${healthyMatch[2]}。`;
    if (locale === "ja")
      return `健全なリスク構造：稼働率 ${healthyMatch[1]}% を維持し、単純 HODL を +$${healthyMatch[2]} 上回りました。`;
    if (locale === "ko")
      return `건전한 손익 구조: 구간 내 ${healthyMatch[1]}% 체류하며 단순 HODL 대비 +$${healthyMatch[2]} 초과 수익을 기록했습니다.`;
    return `Perfil saludable: ${healthyMatch[1]}% en rango y superó a HODL por +$${healthyMatch[2]}.`;
  }
  return alert;
}

export function localizeDeskVerdict(
  params: {
    isOptimal: boolean;
    windowDays: number;
    lowerPct: number;
    upperPct: number;
    inRangePct: number;
    optimalWidth: number;
    optimalInRangePct: number;
    optimalAlphaUsd: number;
    alphaGainUsd: number;
  },
  locale: Locale
): string {
  const {
    isOptimal,
    windowDays,
    lowerPct,
    upperPct,
    inRangePct,
    optimalWidth,
    optimalInRangePct,
    optimalAlphaUsd,
    alphaGainUsd,
  } = params;
  const optAlphaStr = `${optimalAlphaUsd >= 0 ? "+" : ""}${formatUsd(optimalAlphaUsd)}`;
  const gainStr = `+${formatUsd(alphaGainUsd)}`;
  const widen = optimalWidth > Math.max(lowerPct, upperPct);

  if (isOptimal) {
    if (locale === "zh")
      return `已对齐当前 ${windowDays} 日风险调整最优区间（±${optimalWidth}%）：在区间时间 ${optimalInRangePct.toFixed(1)}%，相对 HODL 超额 ${optAlphaStr}。`;
    if (locale === "ja")
      return `${windowDays}日リスク調整最適レンジ（±${optimalWidth}%）に一致：稼働率 ${optimalInRangePct.toFixed(1)}%、対 HODL ${optAlphaStr}。`;
    if (locale === "ko")
      return `${windowDays}일 리스크 조정 최적 구간(±${optimalWidth}%) 적용 중: 체류율 ${optimalInRangePct.toFixed(1)}%, HODL 대비 ${optAlphaStr}.`;
    if (locale === "es")
      return `Alineado con el corredor óptimo ${windowDays}D (±${optimalWidth}%): ${optimalInRangePct.toFixed(1)}% en rango y ${optAlphaStr} Alpha vs HODL.`;
    return `Aligned with the ${windowDays}D risk-adjusted optimal corridor (±${optimalWidth}%): ${optimalInRangePct.toFixed(1)}% in-range with ${optAlphaStr} Alpha vs HODL.`;
  }

  if (locale === "zh") {
    const dir = widen ? `放宽至 ±${optimalWidth}%` : `收窄至 ±${optimalWidth}%`;
    return `当前 -${lowerPct}% / +${upperPct}% 区间在区间时间 ${inRangePct.toFixed(1)}%。${dir}可将有效在区间时间调至 ${optimalInRangePct.toFixed(1)}%${alphaGainUsd > 5 ? `，并相对 HODL 多赚 ${gainStr}` : ""}。`;
  }
  if (locale === "ja") {
    const dir = widen ? `±${optimalWidth}% へ拡大` : `±${optimalWidth}% へ縮小`;
    return `現在の -${lowerPct}%/+${upperPct}% は稼働率 ${inRangePct.toFixed(1)}%。${dir}すると稼働率 ${optimalInRangePct.toFixed(1)}%${alphaGainUsd > 5 ? `、対 HODL ${gainStr} 改善` : ""}。`;
  }
  if (locale === "ko") {
    const dir = widen ? `±${optimalWidth}%로 확대` : `±${optimalWidth}%로 축소`;
    return `현재 -${lowerPct}%/+${upperPct}% 체류율은 ${inRangePct.toFixed(1)}%입니다. ${dir} 시 체류율 ${optimalInRangePct.toFixed(1)}%${alphaGainUsd > 5 ? `, HODL 대비 ${gainStr} 개선` : ""}.`;
  }
  if (locale === "es") {
    const dir = widen ? `Ampliar a ±${optimalWidth}%` : `Ajustar a ±${optimalWidth}%`;
    return `Banda -${lowerPct}%/+${upperPct}% estuvo ${inRangePct.toFixed(1)}% en rango. ${dir} logra ${optimalInRangePct.toFixed(1)}%${alphaGainUsd > 5 ? ` y suma ${gainStr} Alpha vs HODL` : ""}.`;
  }
  const dirEn = widen ? `Widening to ±${optimalWidth}%` : `Tightening to ±${optimalWidth}%`;
  return `Current -${lowerPct}%/+${upperPct}% band stayed in-range ${inRangePct.toFixed(1)}% of the window. ${dirEn} achieves ${optimalInRangePct.toFixed(1)}% in-range${alphaGainUsd > 5 ? ` and adds ${gainStr} Alpha vs HODL` : ""}.`;
}

export function localizeSizingSummary(
  params: {
    sizeUsd: number;
    symbol: string;
    priceUsd: number;
    stopLossPct: number;
    stopSlipPct: number;
    effectiveLossUsd: number;
  },
  locale: Locale
): string {
  const sz = formatUsd(params.sizeUsd);
  const px = formatPrice(params.priceUsd);
  const loss = formatUsd(params.effectiveLossUsd);
  const sl = params.stopLossPct;
  const slip = params.stopSlipPct.toFixed(2);
  if (locale === "zh")
    return `以 ${px} 开仓 ${sz} 的 ${params.symbol}，触发 -${sl}% 止损时预计附带 ${slip}% 池子退出滑点，真实最坏亏损约 -${loss}。`;
  if (locale === "ja")
    return `${px} で ${params.symbol} を ${sz} 建てた場合、-${sl}% 損切り時の推定スリッページは ${slip}%、実質最大損失は約 -${loss} です。`;
  if (locale === "ko")
    return `${px}에 ${params.symbol} ${sz} 진입 시 -${sl}% 손절에 예상 슬리피지 ${slip}%가 더해져 실질 최대 손실은 약 -${loss}입니다.`;
  if (locale === "es")
    return `Entrar con ${sz} en ${params.symbol} @ ${px} con stop -${sl}% incurre ~${slip}% de slippage, dejando una pérdida máxima real de -${loss}.`;
  return `Entering ${sz} of ${params.symbol} @ ${px} with -${sl}% stop incurs an estimated ${slip}% exit slippage, yielding a real worst-case loss of -${loss}.`;
}
