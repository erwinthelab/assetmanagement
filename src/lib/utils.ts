import { type ClassValue, clsx } from "clsx";
import { twMerge } from "tailwind-merge";
import { Asset } from "@/types";

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

/**
 * Extracts a normalized asset identifier from raw scanned QR text.
 * Supports raw IDs (e.g. "SPK-BOX-05", "KG/TAB/08/CE") as well as full URLs
 * pointing to `/asset/<id>` or containing `?id=<id>`.
 */
export function extractAssetIdFromScan(rawText: string): string {
  const trimmed = rawText.trim();
  if (!trimmed) return "";

  if (/^https?:\/\//i.test(trimmed) || trimmed.includes("/asset/")) {
    try {
      const url = trimmed.startsWith("http")
        ? new URL(trimmed)
        : new URL(trimmed, "https://amtc.local");
      const queryId = url.searchParams.get("id");
      if (queryId) return decodeURIComponent(queryId).trim();

      const assetPrefix = "/asset/";
      const idx = url.pathname.indexOf(assetPrefix);
      if (idx !== -1) {
        const rest = url.pathname.slice(idx + assetPrefix.length).replace(/\/+$/, "");
        if (rest) {
          return rest
            .split("/")
            .map((seg) => decodeURIComponent(seg))
            .join("/")
            .trim();
        }
      }
    } catch {
      // Fall through to raw trimmed text if URL parsing fails
    }
  }

  return trimmed;
}

/**
 * Matches a scanned QR payload against the list of assets.
 */
export function findAssetByScan(assets: Asset[], rawText: string): Asset | undefined {
  const candidate = extractAssetIdFromScan(rawText);
  if (!candidate) return undefined;

  const exact = assets.find((a) => a.id === candidate);
  if (exact) return exact;

  const normalized = candidate.toLowerCase();
  return (
    assets.find((a) => a.id.trim().toLowerCase() === normalized) ||
    assets.find((a) => a.name.trim().toLowerCase() === normalized)
  );
}

/**
 * Builds a route path to an asset detail page, safely encoding slashes in IDs.
 */
export function getAssetDetailHref(assetId: string, options?: { fromScan?: boolean }): string {
  const base = `/asset/${encodeURIComponent(assetId)}`;
  return options?.fromScan ? `${base}?scan=1` : base;
}
