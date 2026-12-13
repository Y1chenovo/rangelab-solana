import { NextRequest, NextResponse } from "next/server";
import {
  fetchPoolByAddress,
  fetchScreenerPools,
  getActiveDataSourceTier,
  type ScreenerCategory,
} from "@/lib/coingecko";

export const dynamic = "force-dynamic";

const BASE58_REGEX = /^[1-9A-HJ-NP-Za-km-z]{32,44}$/;
const ALLOWED_CATEGORIES = new Set<ScreenerCategory>([
  "all",
  "rwa",
  "orca",
  "raydium",
  "meteora",
]);

export async function GET(request: NextRequest) {
  const { searchParams } = new URL(request.url);
  const address = (searchParams.get("address") || "").trim();
  const query = (searchParams.get("q") || "").trim().slice(0, 80);
  const rawCat = (searchParams.get("category") || "all").trim() as ScreenerCategory;
  const category: ScreenerCategory = ALLOWED_CATEGORIES.has(rawCat)
    ? rawCat
    : "all";

  try {
    if (address) {
      if (!BASE58_REGEX.test(address)) {
        return NextResponse.json(
          { error: "Invalid Solana pool address" },
          { status: 400 }
        );
      }
      const pool = await fetchPoolByAddress(address);
      return NextResponse.json({
        fetchedAt: new Date().toISOString(),
        dataSourceTier: getActiveDataSourceTier(),
        pool,
      });
    }

    const pools = await fetchScreenerPools(query || undefined, category);
    return NextResponse.json({
      fetchedAt: new Date().toISOString(),
      dataSourceTier: getActiveDataSourceTier(),
      query: query || null,
      category,
      pools,
    });
  } catch (err) {
    const message =
      err instanceof Error ? err.message : "Failed to fetch Solana CLMM pools";
    return NextResponse.json({ error: message }, { status: 502 });
  }
}
