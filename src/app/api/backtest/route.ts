import { NextRequest, NextResponse } from "next/server";
import { runClmmBacktest } from "@/lib/clmm-math";
import {
  fetchPoolByAddress,
  fetchPoolOhlcv,
  getActiveDataSourceTier,
} from "@/lib/coingecko";

export const dynamic = "force-dynamic";

const BASE58_REGEX = /^[1-9A-HJ-NP-Za-km-z]{32,44}$/;

export async function GET(request: NextRequest) {
  const { searchParams } = new URL(request.url);
  const poolAddress = (searchParams.get("pool") || "").trim();
  const windowParam = Number(searchParams.get("window") || "7");
  const windowDays: 7 | 30 = windowParam === 30 ? 30 : 7;
  const depositRaw = Number(searchParams.get("deposit") || "10000");
  const depositUsd =
    Number.isFinite(depositRaw) && depositRaw >= 100
      ? Math.min(depositRaw, 10_000_000)
      : 10_000;
  const lowerPctRaw = Number(searchParams.get("lowerPct") || "15");
  const upperPctRaw = Number(searchParams.get("upperPct") || "15");
  const lowerPct = Math.min(90, Math.max(2, Number.isFinite(lowerPctRaw) ? lowerPctRaw : 15));
  const upperPct = Math.min(200, Math.max(2, Number.isFinite(upperPctRaw) ? upperPctRaw : 15));

  if (!poolAddress || !BASE58_REGEX.test(poolAddress)) {
    return NextResponse.json(
      { error: "Provide a valid Solana pool address." },
      { status: 400 }
    );
  }

  try {
    const [pool, candles] = await Promise.all([
      fetchPoolByAddress(poolAddress),
      fetchPoolOhlcv(poolAddress, windowDays),
    ]);

    if (!pool) {
      return NextResponse.json(
        { error: "Pool not found on Solana DEX index." },
        { status: 404 }
      );
    }

    const spot =
      candles.length > 0 && candles[candles.length - 1].close > 0
        ? candles[candles.length - 1].close
        : pool.priceUsd;
    const lowerPrice = spot * (1 - lowerPct / 100);
    const upperPrice = spot * (1 + upperPct / 100);

    const backtest = runClmmBacktest(
      pool,
      candles,
      depositUsd,
      lowerPrice,
      upperPrice
    );

    return NextResponse.json({
      fetchedAt: new Date().toISOString(),
      dataSourceTier: getActiveDataSourceTier(),
      windowDays,
      candles,
      backtest,
    });
  } catch (err) {
    const message =
      err instanceof Error ? err.message : "Failed to run CLMM backtest";
    return NextResponse.json({ error: message }, { status: 502 });
  }
}
