import { NextResponse } from "next/server";
import { getActiveDataSourceTier } from "@/lib/coingecko";

export const dynamic = "force-dynamic";

export async function GET() {
  return NextResponse.json({
    ok: true,
    app: "RangeLab",
    version: "1.0.0",
    dataSourceTier: getActiveDataSourceTier(),
    hasProKey: Boolean(process.env.COINGECKO_PRO_API_KEY?.trim()),
    timestamp: new Date().toISOString(),
  });
}
