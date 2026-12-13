import { NextRequest, NextResponse } from "next/server";

export const dynamic = "force-dynamic";

const USDC_MINT = "EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v";
const USDT_MINT = "Es9vMFrzaCERmJfrF4H2FYD4KCoNkY11McCe8BenwNYB";
const BASE58_RE = /^[1-9A-HJ-NP-Za-km-z]{32,44}$/;
const U64_MAX = 18_446_744_073_709_551_615n;
const MAX_CACHE_ENTRIES = 400;

const KNOWN_DECIMALS: Record<string, number> = {
  So11111111111111111111111111111111111111112: 9,
  [USDC_MINT]: 6,
  [USDT_MINT]: 6,
  "7vfCXTUXx5WJV5JADk17DUJ4ksgau7utNKj4b963voxs": 8,
  cbbtcf3aa214zXHbiAZQwf4122FBYbraNdFqgw4iMij: 8,
  "3NZ9JMVBmGAqocybic2c7LQCJScmgsAZ6vQqTDzcqmJh": 8,
  Xsc9qvGR1efVDFGLrVsmkzv3qi45LTBjeUKSPmx9qEh: 8,
};

const decimalsCache = new Map<string, number>();
const quoteCache = new Map<
  string,
  {
    expiresAt: number;
    data: {
      outUsdc: number;
      priceImpactPct: number;
      routeSteps: number;
      inUsd: number;
    };
  }
>();

function setBounded<K, V>(map: Map<K, V>, key: K, val: V): void {
  if (!map.has(key) && map.size >= MAX_CACHE_ENTRIES) {
    const oldest = map.keys().next().value;
    if (oldest !== undefined) map.delete(oldest);
  }
  map.set(key, val);
}

function toBaseUnitsBigInt(uiAmount: number, decimals: number): bigint | null {
  if (
    !Number.isFinite(uiAmount) ||
    uiAmount <= 0 ||
    !Number.isInteger(decimals) ||
    decimals < 0 ||
    decimals > 12
  ) {
    return null;
  }
  const fixed = uiAmount.toLocaleString("en-US", {
    useGrouping: false,
    maximumFractionDigits: decimals,
  });
  if (/[eE]/.test(fixed)) return null;
  const [intRaw, fracRaw = ""] = fixed.split(".");
  const intPart = intRaw.replace(/[^0-9]/g, "") || "0";
  const fracPart = fracRaw.replace(/[^0-9]/g, "");
  const padded = fracPart.slice(0, decimals).padEnd(decimals, "0");
  try {
    const raw = BigInt(`${intPart}${padded}`);
    return raw > 0n && raw <= U64_MAX ? raw : null;
  } catch {
    return null;
  }
}

async function resolveMintDecimals(mint: string): Promise<number> {
  if (KNOWN_DECIMALS[mint] !== undefined) return KNOWN_DECIMALS[mint];
  if (decimalsCache.has(mint)) return decimalsCache.get(mint)!;

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 5000);
  try {
    const rpc =
      process.env.SOLANA_RPC_URL || "https://api.mainnet-beta.solana.com";
    const res = await fetch(rpc, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        jsonrpc: "2.0",
        id: 1,
        method: "getAccountInfo",
        params: [mint, { encoding: "jsonParsed" }],
      }),
      signal: controller.signal,
      cache: "no-store",
    });
    if (res.ok) {
      const json = (await res.json()) as {
        result?: {
          value?: { data?: { parsed?: { info?: { decimals?: number } } } };
        };
      };
      const dec = json?.result?.value?.data?.parsed?.info?.decimals;
      if (typeof dec === "number" && dec >= 0 && dec <= 12) {
        setBounded(decimalsCache, mint, dec);
        return dec;
      }
    }
  } catch {
    // fallback
  } finally {
    clearTimeout(timer);
  }
  return 6;
}

/**
 * Live Solana Jupiter v1 swap quote verifier for RangeLab Risk Sizer.
 * Measures real on-chain stop-loss exit impact (baseMint -> USDC) vs analytical AMM model.
 */
export async function GET(request: NextRequest) {
  const { searchParams } = new URL(request.url);
  const mint = (searchParams.get("mint") || "").trim();
  const usd = Number(searchParams.get("usd") || "0");
  const price = Number(searchParams.get("price") || "0");

  if (
    !BASE58_RE.test(mint) ||
    !Number.isFinite(usd) ||
    usd < 10 ||
    usd > 10_000_000 ||
    !Number.isFinite(price) ||
    price < 1e-12
  ) {
    return NextResponse.json(
      { error: "Invalid mint, usd ($10-$10M), or price parameter" },
      { status: 400 }
    );
  }

  if (mint === USDC_MINT || mint === USDT_MINT) {
    return NextResponse.json({
      outUsdc: Math.round(usd * 0.9997 * 100) / 100,
      priceImpactPct: 0.03,
      routeSteps: 1,
      inUsd: Math.round(usd * 100) / 100,
    });
  }

  const roundedUsd = Math.round(usd);
  const cacheKey = `${mint}:${roundedUsd}:${price.toPrecision(4)}`;
  const cached = quoteCache.get(cacheKey);
  if (cached && Date.now() < cached.expiresAt) {
    return NextResponse.json(cached.data);
  }

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 5500);
  try {
    const decimals = await resolveMintDecimals(mint);
    const tokenQty = roundedUsd / price;
    const rawAmount = toBaseUnitsBigInt(tokenQty, decimals);
    if (!rawAmount) {
      return NextResponse.json(
        { error: "Order size exceeds Solana u64 token amount bounds" },
        { status: 400 }
      );
    }

    const url = `https://lite-api.jup.ag/swap/v1/quote?inputMint=${encodeURIComponent(
      mint
    )}&outputMint=${USDC_MINT}&amount=${rawAmount.toString()}&slippageBps=500`;
    const res = await fetch(url, {
      headers: { Accept: "application/json" },
      signal: controller.signal,
      cache: "no-store",
    });

    if (!res.ok) {
      return NextResponse.json(
        { error: "Jupiter route unavailable for this token" },
        { status: 502 }
      );
    }

    const json = (await res.json()) as {
      outAmount?: string;
      priceImpactPct?: string | number;
      routePlan?: unknown[];
    };

    const outUsdc = json.outAmount ? Number(json.outAmount) / 1e6 : 0;
    if (!Number.isFinite(outUsdc) || outUsdc <= 0) {
      return NextResponse.json(
        { error: "Empty Jupiter quote output" },
        { status: 502 }
      );
    }

    const parsedImpact =
      json.priceImpactPct !== undefined && json.priceImpactPct !== null
        ? Math.abs(Number(json.priceImpactPct)) * 100
        : NaN;
    const fallbackImpact = Math.max(0, ((roundedUsd - outUsdc) / roundedUsd) * 100);
    const safeImpact = Number.isFinite(parsedImpact)
      ? parsedImpact
      : Number.isFinite(fallbackImpact)
        ? fallbackImpact
        : 0;

    const data = {
      outUsdc: Math.round(outUsdc * 100) / 100,
      priceImpactPct: Math.round(safeImpact * 100) / 100,
      routeSteps: Array.isArray(json.routePlan)
        ? Math.max(1, json.routePlan.length)
        : 1,
      inUsd: roundedUsd,
    };

    setBounded(quoteCache, cacheKey, { expiresAt: Date.now() + 25_000, data });
    return NextResponse.json(data);
  } catch {
    return NextResponse.json(
      { error: "Jupiter quote request timed out" },
      { status: 504 }
    );
  } finally {
    clearTimeout(timer);
  }
}
