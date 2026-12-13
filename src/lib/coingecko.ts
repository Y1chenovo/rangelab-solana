import type { DataSourceTier, OhlcvCandle, PoolListing } from "./types";

interface CacheEntry<T> {
  value: T;
  expiresAt: number;
}

const cache = new Map<string, CacheEntry<unknown>>();

function getCached<T>(key: string): T | null {
  const e = cache.get(key);
  if (!e) return null;
  if (Date.now() > e.expiresAt) {
    cache.delete(key);
    return null;
  }
  return e.value as T;
}

function setCached<T>(key: string, value: T, ttlMs: number): void {
  if (cache.size > 400) {
    const first = cache.keys().next().value;
    if (first) cache.delete(first);
  }
  cache.set(key, { value, expiresAt: Date.now() + ttlMs });
}

export function getActiveDataSourceTier(): DataSourceTier {
  if (process.env.COINGECKO_PRO_API_KEY?.trim()) return "coingecko-pro";
  if (process.env.COINGECKO_DEMO_API_KEY?.trim()) return "coingecko-demo";
  return "geckoterminal-public";
}

function buildOnchainRequest(pathAfterOnchain: string): {
  url: string;
  headers: Record<string, string>;
  fallbackUrl: string;
} {
  const proKey = process.env.COINGECKO_PRO_API_KEY?.trim();
  const fallbackUrl = `https://api.geckoterminal.com/api/v2${pathAfterOnchain}`;
  if (proKey) {
    return {
      url: `https://pro-api.coingecko.com/api/v3/onchain${pathAfterOnchain}`,
      headers: {
        Accept: "application/json",
        "x-cg-pro-api-key": proKey,
      },
      fallbackUrl,
    };
  }
  return {
    url: fallbackUrl,
    headers: { Accept: "application/json;version=20230302" },
    fallbackUrl,
  };
}

async function fetchJson<T>(pathAfterOnchain: string): Promise<T> {
  const cfg = buildOnchainRequest(pathAfterOnchain);
  const run = async (url: string, headers: Record<string, string>) => {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 12_000);
    try {
      const res = await fetch(url, {
        headers,
        signal: controller.signal,
        cache: "no-store",
      });
      if (res.status === 429) {
        await new Promise((r) => setTimeout(r, 800));
        const retryController = new AbortController();
        const retryTimer = setTimeout(() => retryController.abort(), 10_000);
        try {
          const retry = await fetch(url, {
            headers,
            signal: retryController.signal,
            cache: "no-store",
          });
          if (!retry.ok) throw new Error(`HTTP ${retry.status}`);
          return (await retry.json()) as T;
        } finally {
          clearTimeout(retryTimer);
        }
      }
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      return (await res.json()) as T;
    } finally {
      clearTimeout(timer);
    }
  };

  try {
    return await run(cfg.url, cfg.headers);
  } catch (err) {
    if (cfg.fallbackUrl !== cfg.url) {
      return await run(cfg.fallbackUrl, {
        Accept: "application/json;version=20230302",
      });
    }
    throw err;
  }
}

interface RawPool {
  id: string;
  type: "pool";
  attributes?: {
    address?: string;
    name?: string;
    base_token_price_usd?: string | number | null;
    reserve_in_usd?: string | number | null;
    volume_usd?: { h24?: string | number | null };
    price_change_percentage?: { h24?: string | number | null };
    pool_created_at?: string | null;
    transactions?: { h24?: { buys?: number; sells?: number } };
  };
  relationships?: {
    dex?: { data?: { id?: string } };
    base_token?: { data?: { id?: string } };
    quote_token?: { data?: { id?: string } };
  };
}

interface RawToken {
  id: string;
  type: "token";
  attributes?: {
    address?: string;
    symbol?: string;
    name?: string;
    image_url?: string | null;
  };
}

function inferFeeFromPool(name: string, dex: string): number {
  const feeMatch = name.match(/(\d+(?:\.\d+)?)%/);
  if (feeMatch) {
    const pct = Number(feeMatch[1]);
    if (Number.isFinite(pct) && pct > 0 && pct <= 5) return pct / 100;
  }
  const d = dex.toLowerCase();
  if (d.includes("meteora")) return 0.002;
  if (d.includes("orca")) return 0.0004;
  if (d.includes("raydium-clmm")) return 0.0005;
  if (d.includes("raydium")) return 0.0025;
  return 0.0025;
}

function getDexLaunchUrl(dex: string, poolAddr: string, baseMint: string): string {
  const d = dex.toLowerCase();
  if (d.includes("orca")) return `https://www.orca.so/pools?tokens=${baseMint}`;
  if (d.includes("meteora")) return `https://app.meteora.ag/dlmm/${poolAddr}`;
  if (d.includes("raydium")) return `https://raydium.io/clmm/create-position/`;
  return `https://www.geckoterminal.com/solana/pools/${poolAddr}`;
}

function sanitizeImageUrl(url?: string | null): string | null {
  if (!url) return null;
  const trimmed = url.trim();
  if (!/^https?:\/\//i.test(trimmed)) return null;
  if (/missing[_-]?/i.test(trimmed)) return null;
  return trimmed;
}

function parsePool(
  raw: RawPool,
  tokenMap: Map<string, RawToken>
): PoolListing | null {
  const attr = raw.attributes || {};
  const address = attr.address || raw.id.replace("solana_", "");
  if (!address) return null;

  const name = attr.name || "SOL / USDC";
  const dex = raw.relationships?.dex?.data?.id || "solana-dex";
  const baseId = raw.relationships?.base_token?.data?.id || "";
  const quoteId = raw.relationships?.quote_token?.data?.id || "";
  const baseTok = tokenMap.get(baseId);
  const quoteTok = tokenMap.get(quoteId);

  const parts = name.split("/");
  const baseSymbol =
    baseTok?.attributes?.symbol || (parts[0] ? parts[0].trim() : "BASE");
  const quoteSymbol =
    quoteTok?.attributes?.symbol ||
    (parts[1] ? parts[1].trim().split(" ")[0] : "USDC");

  const baseMint =
    baseTok?.attributes?.address || baseId.replace("solana_", "");
  const quoteMint =
    quoteTok?.attributes?.address || quoteId.replace("solana_", "");

  const priceUsd = Number(attr.base_token_price_usd || 0);
  const reserveUsd = Number(attr.reserve_in_usd || 0);
  const volume24hUsd = Number(attr.volume_usd?.h24 || 0);
  const rawChange = attr.price_change_percentage?.h24;
  const priceChange24hPct =
    rawChange !== undefined && rawChange !== null && rawChange !== ""
      ? Number(rawChange)
      : null;

  const feeRate = inferFeeFromPool(name, dex);
  // Apply 85% LP fee retention after protocol fee; cap raw display cleanly at 350%
  const estimatedBaseAprPct =
    reserveUsd > 0
      ? Math.min(350, ((volume24hUsd * feeRate * 0.85 * 365) / reserveUsd) * 100)
      : 0;
  const buys = attr.transactions?.h24?.buys ?? 0;
  const sells = attr.transactions?.h24?.sells ?? 0;

  return {
    address,
    name,
    baseSymbol,
    quoteSymbol,
    baseMint,
    quoteMint,
    baseImageUrl: sanitizeImageUrl(baseTok?.attributes?.image_url),
    quoteImageUrl: sanitizeImageUrl(quoteTok?.attributes?.image_url),
    dex,
    priceUsd: Number.isFinite(priceUsd) ? priceUsd : 0,
    priceChange24hPct:
      priceChange24hPct !== null && Number.isFinite(priceChange24hPct)
        ? priceChange24hPct
        : null,
    reserveUsd: Number.isFinite(reserveUsd) ? reserveUsd : 0,
    volume24hUsd: Number.isFinite(volume24hUsd) ? volume24hUsd : 0,
    feeRate,
    estimatedBaseAprPct: Math.round(estimatedBaseAprPct * 10) / 10,
    txns24h: buys + sells,
    createdAt: attr.pool_created_at || null,
    geckoTerminalUrl: `https://www.geckoterminal.com/solana/pools/${address}`,
    dexLaunchUrl: getDexLaunchUrl(dex, address, baseMint),
  };
}

export type ScreenerCategory = "all" | "rwa" | "orca" | "raydium" | "meteora";

/**
 * Fetches curated high-liquidity CLMM/DLMM pools across Raydium CLMM, Orca, Meteora,
 * OR live Solana Tokenized Equities & Gold (xStocks / PAXG / XAUT / GLDx) pools.
 */
export async function fetchScreenerPools(
  query?: string,
  category: ScreenerCategory = "all"
): Promise<PoolListing[]> {
  const cleanQ = (query || "").trim();
  const cacheKey = cleanQ
    ? `pools:search:${cleanQ.toLowerCase()}`
    : `pools:screener:${category}`;
  const cached = getCached<PoolListing[]>(cacheKey);
  if (cached) return cached;

  if (cleanQ) {
    const res = await fetchJson<{
      data?: RawPool[];
      included?: RawToken[];
    }>(
      `/search/pools?query=${encodeURIComponent(cleanQ)}&network=solana&include=base_token,quote_token,dex&page=1`
    );
    const tokenMap = new Map<string, RawToken>();
    for (const inc of res.included || []) {
      if (inc.type === "token") tokenMap.set(inc.id, inc);
    }
    const pools = (res.data || [])
      .map((p) => parsePool(p, tokenMap))
      .filter((p): p is PoolListing =>
        Boolean(p && p.priceUsd > 0 && p.reserveUsd >= 5000)
      )
      .sort((a, b) => b.volume24hUsd - a.volume24hUsd)
      .slice(0, 20);
    setCached(cacheKey, pools, 45_000);
    return pools;
  }

  if (category === "rwa") {
    const rwaTerms = ["NVDAx", "TSLAx", "AAPLx", "SPYx", "GLDx", "XAUT", "PAXG"];
    const settled = await Promise.allSettled(
      rwaTerms.map((term) =>
        fetchJson<{ data?: RawPool[]; included?: RawToken[] }>(
          `/search/pools?query=${encodeURIComponent(term)}&network=solana&include=base_token,quote_token,dex&page=1`
        )
      )
    );
    const anyFulfilled = settled.some((r) => r.status === "fulfilled");
    if (!anyFulfilled) {
      throw new Error("Unable to fetch RWA pools from CoinGecko/GeckoTerminal");
    }
    const bySymbol = new Map<string, PoolListing>();
    for (const res of settled) {
      if (res.status !== "fulfilled") continue;
      const tokenMap = new Map<string, RawToken>();
      for (const inc of res.value.included || []) {
        if (inc.type === "token") tokenMap.set(inc.id, inc);
      }
      for (const raw of res.value.data || []) {
        const parsed = parsePool(raw, tokenMap);
        if (parsed && parsed.priceUsd > 0 && parsed.reserveUsd >= 20_000) {
          const symKey = parsed.baseSymbol.toUpperCase();
          const prev = bySymbol.get(symKey);
          if (!prev || parsed.volume24hUsd > prev.volume24hUsd) {
            bySymbol.set(symKey, parsed);
          }
        }
      }
    }
    const rwaPools = Array.from(bySymbol.values())
      .sort((a, b) => b.volume24hUsd - a.volume24hUsd)
      .slice(0, 14);
    if (rwaPools.length > 0) {
      setCached(cacheKey, rwaPools, 90_000);
    }
    return rwaPools;
  }

  // Merge top CLMM DEX pools (Orca, Raydium CLMM, Meteora) or filter by single venue
  const endpoints =
    category === "orca"
      ? ["/networks/solana/dexes/orca/pools?include=base_token,quote_token,dex&page=1"]
      : category === "raydium"
        ? ["/networks/solana/dexes/raydium-clmm/pools?include=base_token,quote_token,dex&page=1"]
        : category === "meteora"
          ? ["/networks/solana/dexes/meteora/pools?include=base_token,quote_token,dex&page=1"]
          : [
              "/networks/solana/dexes/orca/pools?include=base_token,quote_token,dex&page=1",
              "/networks/solana/dexes/raydium-clmm/pools?include=base_token,quote_token,dex&page=1",
              "/networks/solana/dexes/meteora/pools?include=base_token,quote_token,dex&page=1",
            ];

  const settled = await Promise.allSettled(
    endpoints.map((ep) =>
      fetchJson<{ data?: RawPool[]; included?: RawToken[] }>(ep)
    )
  );

  const byAddress = new Map<string, PoolListing>();
  for (const res of settled) {
    if (res.status !== "fulfilled") continue;
    const tokenMap = new Map<string, RawToken>();
    for (const inc of res.value.included || []) {
      if (inc.type === "token") tokenMap.set(inc.id, inc);
    }
    for (const raw of res.value.data || []) {
      const parsed = parsePool(raw, tokenMap);
      if (
        parsed &&
        parsed.priceUsd > 0 &&
        parsed.reserveUsd >= 50_000 &&
        !byAddress.has(parsed.address)
      ) {
        byAddress.set(parsed.address, parsed);
      }
    }
  }

  // Fallback to generic top Solana pools if dex-specific list was sparse
  if (byAddress.size < 6) {
    const generic = await fetchJson<{ data?: RawPool[]; included?: RawToken[] }>(
      "/networks/solana/pools?include=base_token,quote_token,dex&page=1"
    );
    const tokenMap = new Map<string, RawToken>();
    for (const inc of generic.included || []) {
      if (inc.type === "token") tokenMap.set(inc.id, inc);
    }
    for (const raw of generic.data || []) {
      const parsed = parsePool(raw, tokenMap);
      if (parsed && parsed.priceUsd > 0 && !byAddress.has(parsed.address)) {
        byAddress.set(parsed.address, parsed);
      }
    }
  }

  const pools = Array.from(byAddress.values())
    .sort((a, b) => b.volume24hUsd - a.volume24hUsd)
    .slice(0, 24);

  setCached(cacheKey, pools, 60_000);
  return pools;
}

export async function fetchPoolByAddress(
  poolAddress: string
): Promise<PoolListing | null> {
  const cacheKey = `pool:single:${poolAddress}`;
  const cached = getCached<PoolListing>(cacheKey);
  if (cached) return cached;

  const res = await fetchJson<{ data?: RawPool; included?: RawToken[] }>(
    `/networks/solana/pools/${poolAddress}?include=base_token,quote_token,dex`
  );
  if (!res.data) return null;
  const tokenMap = new Map<string, RawToken>();
  for (const inc of res.included || []) {
    if (inc.type === "token") tokenMap.set(inc.id, inc);
  }
  const parsed = parsePool(res.data, tokenMap);
  if (parsed) setCached(cacheKey, parsed, 45_000);
  return parsed;
}

/**
 * Fetches live historical OHLCV candles via CoinGecko Pro Onchain API:
 * GET /onchain/networks/solana/pools/{address}/ohlcv/{timeframe}
 */
export async function fetchPoolOhlcv(
  poolAddress: string,
  windowDays: 7 | 30 = 7
): Promise<OhlcvCandle[]> {
  const cacheKey = `ohlcv:${poolAddress}:${windowDays}`;
  const cached = getCached<OhlcvCandle[]>(cacheKey);
  if (cached) return cached;

  const path =
    windowDays === 30
      ? `/networks/solana/pools/${poolAddress}/ohlcv/hour?aggregate=4&limit=180&currency=usd`
      : `/networks/solana/pools/${poolAddress}/ohlcv/hour?aggregate=1&limit=168&currency=usd`;

  const res = await fetchJson<{
    data?: {
      attributes?: {
        ohlcv_list?: Array<[number, number, number, number, number, number]>;
      };
    };
  }>(path);

  const rawList = res.data?.attributes?.ohlcv_list || [];
  const byTs = new Map<number, OhlcvCandle>();
  for (const [ts, open, high, low, close, volumeUsd] of rawList) {
    const o = Number(open);
    const h = Number(high);
    const l = Number(low);
    const c = Number(close);
    const v = Number(volumeUsd);
    if (
      !Number.isFinite(ts) ||
      !Number.isFinite(o) ||
      !Number.isFinite(h) ||
      !Number.isFinite(l) ||
      !Number.isFinite(c) ||
      o <= 0 ||
      h <= 0 ||
      l <= 0 ||
      c <= 0
    ) {
      continue;
    }
    const d = new Date(ts * 1000);
    const label = `${d.getUTCMonth() + 1}/${d.getUTCDate()} ${String(d.getUTCHours()).padStart(2, "0")}:00`;
    byTs.set(ts, {
      timestamp: ts,
      label,
      open: o,
      high: Math.max(h, o, c),
      low: Math.min(l, o, c),
      close: c,
      volumeUsd: Number.isFinite(v) && v >= 0 ? v : 0,
    });
  }
  const candles: OhlcvCandle[] = Array.from(byTs.values()).sort(
    (a, b) => a.timestamp - b.timestamp
  );

  setCached(cacheKey, candles, 60_000);
  return candles;
}

export async function fetchMultiPoolSpotPrices(
  poolAddresses: string[]
): Promise<Record<string, { priceUsd: number; reserveUsd: number; volume24hUsd: number }>> {
  const unique = Array.from(new Set(poolAddresses.filter(Boolean))).slice(0, 30);
  if (unique.length === 0) return {};

  const res = await fetchJson<{ data?: RawPool[] }>(
    `/networks/solana/pools/multi/${unique.join(",")}`
  );
  const out: Record<
    string,
    { priceUsd: number; reserveUsd: number; volume24hUsd: number }
  > = {};
  for (const p of res.data || []) {
    const addr = p.attributes?.address || p.id.replace("solana_", "");
    const priceUsd = Number(p.attributes?.base_token_price_usd || 0);
    const reserveUsd = Number(p.attributes?.reserve_in_usd || 0);
    const volume24hUsd = Number(p.attributes?.volume_usd?.h24 || 0);
    out[addr] = {
      priceUsd: Number.isFinite(priceUsd) ? priceUsd : 0,
      reserveUsd: Number.isFinite(reserveUsd) ? reserveUsd : 0,
      volume24hUsd: Number.isFinite(volume24hUsd) ? volume24hUsd : 0,
    };
  }
  return out;
}
