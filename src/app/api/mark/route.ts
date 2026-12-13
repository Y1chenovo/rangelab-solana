import { NextRequest, NextResponse } from "next/server";
import {
  fetchMultiPoolSpotPrices,
  getActiveDataSourceTier,
} from "@/lib/coingecko";

export const dynamic = "force-dynamic";

const BASE58_REGEX = /^[1-9A-HJ-NP-Za-km-z]{32,44}$/;

export async function GET(request: NextRequest) {
  const { searchParams } = new URL(request.url);
  const poolsParam = (searchParams.get("pools") || "").trim();
  const addresses = poolsParam
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean);

  if (addresses.length === 0) {
    return NextResponse.json({
      fetchedAt: new Date().toISOString(),
      dataSourceTier: getActiveDataSourceTier(),
      marks: {},
    });
  }

  if (addresses.length > 30 || addresses.some((a) => !BASE58_REGEX.test(a))) {
    return NextResponse.json(
      { error: "Invalid Solana pool address list (max 30 Base58 addresses)." },
      { status: 400 }
    );
  }

  try {
    const marks = await fetchMultiPoolSpotPrices(addresses);
    return NextResponse.json({
      fetchedAt: new Date().toISOString(),
      dataSourceTier: getActiveDataSourceTier(),
      marks,
    });
  } catch (err) {
    const message =
      err instanceof Error ? err.message : "Failed to mark live pool prices";
    return NextResponse.json({ error: message }, { status: 502 });
  }
}
