# RangeLab — Solana CLMM Range Backtester & Risk-Managed Execution Terminal

> **Survive first, compound second.**  
> Built for the **CoinGecko × Superteam Long Tail Hackathon — Trading & Financial Markets Track**.

[![Live Demo](https://img.shields.io/badge/Live%20Demo-rangelab--solana.vercel.app-10B981?logo=vercel)](https://rangelab-solana.vercel.app)
[![Demo Video](https://img.shields.io/badge/Demo%20Video-YouTube%20(2m03s)-FF0000?logo=youtube)](https://youtu.be/WOttCgLogwQ)
[![Next.js 15](https://img.shields.io/badge/Next.js-15-000000?logo=nextdotjs)](https://nextjs.org/)
[![Solana CLMM](https://img.shields.io/badge/Solana-Orca%20%7C%20Raydium%20CLMM%20%7C%20Meteora-1AD6A5?logo=solana)](https://solana.com/)
[![CoinGecko Pro OHLCV](https://img.shields.io/badge/Data-CoinGecko%20Onchain%20OHLCV%20%26%20GeckoTerminal-8DC63F)](https://www.coingecko.com/en/api)
[![Languages](https://img.shields.io/badge/i18n-EN%20%7C%20%E4%B8%AD%E6%96%87%20%7C%20%E6%97%A5%E6%9C%AC%E8%AA%9E%20%7C%20%ED%95%9C%EA%B5%AD%EC%96%B4%20%7C%20ES-0D9488)](#global-product-experience)

---

## The Trading & LP Problem on Solana

Concentrated Liquidity Market Makers (Orca Whirlpools, Raydium CLMM, Meteora DLMM) advertise dazzling headline APRs — often `200%–300%+` — while hiding the three forces that wipe out real LPs and directional traders:

1. **Out-of-Range Bleed & Impermanent Loss**: Tight bands like `±5%` look great on paper until realized volatility knocks the position out of range, converting 100% into the falling asset while fee income drops to zero.
2. **Competing-LP Concentration Illusion**: Naive calculators assume other LPs are full-range v2, drastically overstating fee capture. Real Solana CLMM pools have concentrated competing liquidity around spot.
3. **Hidden Stop-Loss Slippage**: Sizing a directional trade purely by account risk budget ignores thin pool reserves — turning a planned `-6%` stop-loss into a `-18%` realized wipeout.

**RangeLab** is an institutional 3-column Solana trading and LP workstation that backtests exact Uniswap v3 / CLMM geometry against real CoinGecko Pro OHLCV candles, reconciles PnL to the exact cent, cross-checks directional risk sizing against live Solana Jupiter v1 routing, and tracks live auto-marked paper positions in real time.

---

## Product Showcase

### 1. Commercial 3-Column Obsidian Terminal: 1:1 OHLCV Candlesticks, CLMM Liquidity Depth Profile & Grid Optimizer
![RangeLab Obsidian Dark Terminal](docs/01-terminal-dark.png)

### 2. Tokenized RWA Equities (`NVDAx/USDC`): Exact 3-Part PnL Reconciliation Waterfall & Auto-Rebalance (Light Theme)
![RangeLab RWA Light Theme & PnL Waterfall](docs/02-rwa-light-waterfall.png)

### 3. Liquidity-Capped Risk Sizer with Live Solana Jupiter v1 On-Chain Route Verification
![RangeLab Risk Sizer & Jupiter Check](docs/03-risk-sizer-jupiter.png)

### 4. Simulated \$100K Paper Treasury with Live 30s Auto-Marking & Real-Time Out-of-Range Guards
![RangeLab Live Auto-Marked Portfolio](docs/04-portfolio-live.png)

---

## Key Quant & Trading Capabilities

- **Full-Viewport Adaptive 3-Column Exchange Workstation**: Left Solana Markets Rail (dual overlapping circular token logos, venue protocol badges for Orca / Raydium / Meteora, live debounced search, `RWA` tokenized equity/gold screener) + Center Full-Flex Chart & 4-Tab Quant Dock + Right Full-Height Execution Ticket (`CLMM LP` / `Risk Trade`).
- **1:1 `ResizeObserver` OHLCV Candlestick + CLMM Liquidity Concentration Profile**: Renders crisp native-pixel candlesticks, volume histogram, TradingView collision-safe right-axis price tags, and a live stepped concentrated liquidity depth profile inside the `[Backtest Lower, Backtest Upper]` corridor.
- **Exact 3-Part LP PnL Attribution Reconciliation**: Breaks down every strategy cleanly to the exact cent:
  $$\text{Price Exposure (HODL)} + \text{Impermanent Loss (IL)} + \text{CLMM Fee Yield} = \text{Static Net PnL}$$
- **Auto-Range Grid Optimizer (`±5%` to `±60%`) & Auto-Rebalance Simulator**: Sweeps 6 symmetric corridors in real time, highlights the risk-adjusted optimal band (1-click apply), and simulates auto-rebalancing with realistic DEX fees, slippage drag, Solana priority fee, and post-recut `feeShare` updates.
- **Liquidity-Capped Risk Sizer + Live Solana Jupiter v1 Route Check**: Computes `min(Risk-Budget Cap, <2% Pool Liquidity Cap, Exposure Cap)` and cross-checks live on-chain executable swap output (`baseMint → USDC`) via `lite-api.jup.ag/swap/v1/quote` with exact on-chain SPL mint decimal resolution.
- **Live 30s Auto-Marked Paper Treasury & Shareable Strategy Deep Links**: Deploy simulated CLMM LP or stop-guarded spot positions from a persistent `\$100K` treasury (`localStorage`), monitor live Out-of-Range / Stop-Loss / Take-Profit guards via `/api/mark`, share deep links (`?pool=...&lo=...&hi=...&d=...&cap=...`), and export Markdown Quant Tear Sheets.

---

## How CoinGecko API Is Used

All CoinGecko requests execute **server-side** inside Next.js Route Handlers with zero client-side key exposure and automatic fallback (**CoinGecko Pro API** → **CoinGecko Demo API** → **GeckoTerminal Public v2**):

| Endpoint / Route | CoinGecko Onchain API Usage | Purpose in RangeLab |
| :--- | :--- | :--- |
| `GET /api/pools` | `/onchain/networks/solana/dexes/{orca,raydium-clmm,meteora}/pools?include=base_token,quote_token,dex` + `/onchain/search/pools` + `/onchain/networks/solana/pools/{address}` | Feeds the Markets Rail, RWA tokenized equities/gold screener (`NVDAx`, `TSLAx`, `AAPLx`, `SPYx`, `GLDx`, `XAUT`, `PAXG`), cross-venue DEX comparison, dual token logos, and deep-link pool hydration. |
| `GET /api/backtest` | `/onchain/networks/solana/pools/{address}/ohlcv/hour?aggregate={1,4}&limit={168,180}&currency=usd` | Supplies real 7D (1h × 168 bars) and 30D (4h × 180 bars) OHLCV candles + USD volume for exact CLMM backtesting, median-step realized volatility (`σ`), 7D 95% VaR, and auto-rebalance simulation. |
| `GET /api/mark` | `/onchain/networks/solana/pools/multi/{addresses}` | Batch-marks up to 30 Base58-validated Solana pools every 30 seconds for live Paper Portfolio PnL, Out-of-Range, Stop-Loss, and Take-Profit monitoring. |

*Market and pool OHLCV data provided by **[CoinGecko API](https://www.coingecko.com/en/api)** & **[GeckoTerminal](https://www.geckoterminal.com/solana/pools)**.*

---

## How Solana Is Used

1. **Solana CLMM / DLMM Protocol Coverage**: Native pool indexing, fee tier inference, and direct execution launch links for **Orca Whirlpools**, **Raydium CLMM**, and **Meteora DLMM** — including Solana **Tokenized Equities & Gold (RWA xStocks / PAXG / XAUT)**.
2. **On-Chain SPL Mint Decimal Resolution & Live Jupiter v1 Route Verification** (`src/app/api/quote/route.ts`): Queries Solana Mainnet RPC `getAccountInfo` (`jsonParsed`) to resolve exact SPL mint decimals, scales order size safely with `BigInt` (`<= u64::MAX`), and verifies live stop-loss exit execution on `lite-api.jup.ag/swap/v1/quote`.
3. **Solana Wallet Connection (Read-Only)**: Supports Phantom / Solflare browser wallet detection and read-only public-key connection alongside frictionless paper execution.

---

## Setup & Local Development

### Prerequisites
- Node.js `>= 20.x` (tested on Node `24.x`)
- Optional: CoinGecko Pro or Demo API key (falls back cleanly to public GeckoTerminal v2 API when omitted)

### 1. Install Dependencies
```bash
npm install
```

### 2. Configure Environment Variables
Copy `.env.example` to `.env.local` (never commit `.env.local`):
```bash
cp .env.example .env.local
```

```env
# Optional — CoinGecko Analyst/Pro API key (server-side only; never prefixed with NEXT_PUBLIC_)
COINGECKO_PRO_API_KEY=

# Optional — CoinGecko Demo API key fallback
COINGECKO_DEMO_API_KEY=

# Optional — Custom Solana Mainnet RPC endpoint for SPL mint decimal lookup
SOLANA_RPC_URL=
```

### 3. Run Locally & Verify Tests
```bash
# Run real-source CLMM math, RWA volatility median & PnL reconciliation tests (6/6)
npm test

# Type-check & build production bundle
npx tsc --noEmit
npm run build

# Start production server on http://localhost:3001
npx next start -p 3001
```

---

## Architecture Overview

```text
src/
├── app/api/
│   ├── backtest/route.ts             # Pool detail + 7D/30D CoinGecko Pro OHLCV loader
│   ├── health/route.ts               # Runtime health & active CoinGecko tier
│   ├── mark/route.ts                 # Base58-validated multi-pool live 30s price marker
│   ├── pools/route.ts                # Curated CLMM/RWA screener, search & deep-link loader
│   └── quote/route.ts                # On-chain SPL decimal resolver + Jupiter v1 verifier
├── components/
│   ├── RangeLabTerminal.tsx          # 3-column adaptive exchange shell & 4-tab Quant Dock
│   ├── OhlcvBandChart.tsx            # 1:1 ResizeObserver SVG candlesticks & CLMM depth profile
│   ├── CompactRiskTicket.tsx         # Embedded right-ticket Risk Trade & Jupiter check
│   ├── RiskSizerPanel.tsx            # Standalone Liquidity-Capped Risk Sizer workspace
│   ├── PaperDeskPanel.tsx            # Simulated $100K Treasury & real-time Risk Guard
│   ├── TokenPairAvatar.tsx           # Dual overlapping circular token logos & venue badges
│   ├── LanguagePopover.tsx           # Custom animated 5-language switcher
│   └── QuantModelModal.tsx           # Mathematical formulas & assumptions modal
└── lib/
    ├── clmm-math.ts                  # Exact Uniswap v3/CLMM engine, VaR, rebalance & shared mark
    ├── coingecko.ts                  # CoinGecko Pro / Demo / GeckoTerminal client & cache
    ├── i18n.ts                       # Full 5-language dictionary (143 keys each)
    └── format.ts / types.ts          # Exact-cents formatters & TypeScript schemas
```

---

## Global Product Experience

- **5 Full Languages**: English (`EN`), 简体中文 (`中文`), 日本語 (`日本語`), 한국어 (`한국어`), Español (`ES`) with 100% key parity across UI, alerts, and toasts.
- **Commercial Dual Themes**: Obsidian Pro Dark (`#0E1118` + Signature Mint-Emerald `#1AD6A5`) & Institutional Alabaster Light (`#FFFFFF` + Deep Teal `#0D9488`).
