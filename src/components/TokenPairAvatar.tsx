"use client";

import { useState } from "react";

const KNOWN_COLORS: Record<string, [string, string]> = {
  SOL: ["#14F195", "#9945FF"],
  WSOL: ["#14F195", "#9945FF"],
  USDC: ["#2775CA", "#1E5AA8"],
  USDT: ["#26A17B", "#1A7F5E"],
  WETH: ["#627EEA", "#3B52B4"],
  ETH: ["#627EEA", "#3B52B4"],
  CBBTC: ["#F7931A", "#C46E09"],
  WBTC: ["#F7931A", "#C46E09"],
  BTC: ["#F7931A", "#C46E09"],
  NVDAX: ["#76B900", "#4A7800"],
  PAXG: ["#E5B842", "#B88A1E"],
  XAUT: ["#E5B842", "#B88A1E"],
  JUP: ["#1AD6A5", "#0E8A6E"],
  RAY: ["#8B5CF6", "#38BDF8"],
  HYPE: ["#18C98F", "#0D8A63"],
};

function hashColors(sym: string): [string, string] {
  const key = sym.toUpperCase();
  if (KNOWN_COLORS[key]) return KNOWN_COLORS[key];
  let h = 0;
  for (let i = 0; i < key.length; i++) {
    h = (h * 31 + key.charCodeAt(i)) & 0xffffffff;
  }
  const hue1 = Math.abs(h) % 360;
  const hue2 = (hue1 + 42) % 360;
  return [`hsl(${hue1} 62% 48%)`, `hsl(${hue2} 58% 34%)`];
}

function TokenCircle({
  symbol,
  imageUrl,
  size,
  className = "",
}: {
  symbol: string;
  imageUrl?: string | null;
  size: number;
  className?: string;
}) {
  const [failedUrl, setFailedUrl] = useState<string | null>(null);
  const [c1, c2] = hashColors(symbol);
  const letters = symbol.replace(/[^A-Za-z0-9]/g, "").slice(0, 2).toUpperCase() || "T";

  const isValidImg =
    Boolean(imageUrl) &&
    /^https?:\/\//i.test(imageUrl || "") &&
    !/missing[_-]?/i.test(imageUrl || "");

  if (isValidImg && imageUrl && failedUrl !== imageUrl) {
    return (
      <img
        src={imageUrl}
        alt={symbol}
        width={size}
        height={size}
        onError={() => setFailedUrl(imageUrl)}
        style={{ width: size, height: size }}
        className={`shrink-0 rounded-full bg-[var(--rl-surface)] object-cover ring-2 ring-[var(--rl-panel)] ${className}`}
      />
    );
  }

  return (
    <span
      style={{
        width: size,
        height: size,
        background: `linear-gradient(135deg, ${c1}, ${c2})`,
        fontSize: Math.max(8, Math.round(size * 0.38)),
      }}
      className={`inline-flex shrink-0 items-center justify-center rounded-full font-mono font-bold text-white ring-2 ring-[var(--rl-panel)] ${className}`}
    >
      {letters}
    </span>
  );
}

export function TokenPairAvatar({
  baseSymbol,
  quoteSymbol,
  baseImageUrl,
  quoteImageUrl,
  size = 24,
}: {
  baseSymbol: string;
  quoteSymbol: string;
  baseImageUrl?: string | null;
  quoteImageUrl?: string | null;
  size?: number;
}) {
  const overlap = Math.round(size * 0.34);
  const secondarySize = Math.round(size * 0.78);
  return (
    <span
      className="relative inline-flex shrink-0 items-center"
      style={{ width: size + secondarySize - overlap, height: size }}
    >
      <TokenCircle symbol={baseSymbol} imageUrl={baseImageUrl} size={size} className="z-10" />
      <TokenCircle
        symbol={quoteSymbol}
        imageUrl={quoteImageUrl}
        size={secondarySize}
        className="z-0"
      />
    </span>
  );
}

export function getVenueStyle(dex: string): {
  short: string;
  name: string;
  dotColor: string;
} {
  const d = dex.toLowerCase();
  if (d.includes("orca")) {
    return { short: "ORCA", name: "Orca", dotColor: "#F5C451" };
  }
  if (d.includes("meteora")) {
    return { short: "MET", name: "Meteora", dotColor: "#F97316" };
  }
  if (d.includes("raydium")) {
    return { short: "RAY", name: "Raydium", dotColor: "#A78BFA" };
  }
  return { short: "DEX", name: dex, dotColor: "#64748B" };
}
