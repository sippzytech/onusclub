import type { RowDataPacket } from "mysql2";
import { env } from "../config.js";
import { pool } from "../db/pool.js";

/**
 * Two café images drawn INTO the wallet artwork, as opposed to the logo,
 * which the wallets fetch themselves:
 *
 *   - 'banner': a photo behind the stamps on the strip (Apple `strip.png`,
 *     Google hero).
 *   - 'stamp':  the café's own stamp image, drawn inside each badge when the
 *     owner chose "upload" over an icon in setup step 1.
 *
 * Stored like the logo, as merchant_assets rows of that kind, and versioned by
 * content hash so every derived image and URL changes the moment the picture
 * does.
 *
 * 🚨 Never store a URL built from this. Derive it from the version on every
 * read, exactly as logo.ts does — see migration 017 for why.
 */

export type ArtKind = "banner" | "stamp";

export interface AssetArt {
  /** data: URI, ready for the SVG renderer. */
  dataUri: string;
  /** Content hash; part of every cache key and image URL built from it. */
  version: string;
}
/** Kept for existing callers. */
export type BannerArt = AssetArt;

export function artUrlFromVersion(
  kind: ArtKind,
  merchantId: string,
  version: string | null | undefined
): string | null {
  if (!version) return null;
  const base = env.BASE_URL_API.replace(/\/$/, "");
  return `${base}/v1/public/m/${merchantId}/${kind}?v=${version}`;
}

interface VersionRow extends RowDataPacket {
  version: string;
}
interface BytesRow extends RowDataPacket {
  content_type: string;
  bytes: Buffer;
  version: string;
}

export async function loadArtUrl(kind: ArtKind, merchantId: string): Promise<string | null> {
  const [rows] = await pool.execute<VersionRow[]>(
    "SELECT version FROM merchant_assets WHERE merchant_id = ? AND kind = ? LIMIT 1",
    [merchantId, kind]
  );
  return artUrlFromVersion(kind, merchantId, rows[0]?.version);
}

// The base64 of a 2 MB photo is ~2.7 MB, and the strip is rebuilt on every
// pass refresh, so the encoded form is kept per (kind, merchant, version).
// Checking the version first is one indexed row; the bytes are read only on a
// miss.
const MAX_ENTRIES = 64;
const artCache = new Map<string, AssetArt>();

export async function loadArt(kind: ArtKind, merchantId: string): Promise<AssetArt | null> {
  const [rows] = await pool.execute<VersionRow[]>(
    "SELECT version FROM merchant_assets WHERE merchant_id = ? AND kind = ? LIMIT 1",
    [merchantId, kind]
  );
  const version = rows[0]?.version;
  if (!version) return null;

  const key = `${kind}:${merchantId}:${version}`;
  const hit = artCache.get(key);
  if (hit) return hit;

  const [bytesRows] = await pool.execute<BytesRow[]>(
    "SELECT content_type, bytes, version FROM merchant_assets WHERE merchant_id = ? AND kind = ? LIMIT 1",
    [merchantId, kind]
  );
  const row = bytesRows[0];
  if (!row) return null;
  const art: AssetArt = {
    dataUri: `data:${row.content_type};base64,${row.bytes.toString("base64")}`,
    version: row.version,
  };
  artCache.set(key, art);
  if (artCache.size > MAX_ENTRIES) {
    const oldest = artCache.keys().next();
    if (!oldest.done) artCache.delete(oldest.value);
  }
  return art;
}

interface MerchantIdRow extends RowDataPacket {
  merchant_id: string;
}

/** Whichever café owns a program (Google's builders get the program, not the café). */
async function merchantOfProgram(programId: string): Promise<string | null> {
  const [rows] = await pool.execute<MerchantIdRow[]>(
    "SELECT merchant_id FROM loyalty_programs WHERE id = ? LIMIT 1",
    [programId]
  );
  return rows[0]?.merchant_id ?? null;
}

// ---- Banner (unchanged call sites) ----
export const bannerUrlFromVersion = (merchantId: string, version: string | null | undefined): string | null =>
  artUrlFromVersion("banner", merchantId, version);
export const loadBannerUrl = (merchantId: string): Promise<string | null> => loadArtUrl("banner", merchantId);
export const loadBannerArt = (merchantId: string): Promise<AssetArt | null> => loadArt("banner", merchantId);
export async function loadBannerArtForProgram(programId: string): Promise<AssetArt | null> {
  const m = await merchantOfProgram(programId);
  return m ? loadArt("banner", m) : null;
}

// ---- Stamp image ----
export const loadStampImageUrl = (merchantId: string): Promise<string | null> => loadArtUrl("stamp", merchantId);
export const loadStampArt = (merchantId: string): Promise<AssetArt | null> => loadArt("stamp", merchantId);
export async function loadStampArtForProgram(programId: string): Promise<AssetArt | null> {
  const m = await merchantOfProgram(programId);
  return m ? loadArt("stamp", m) : null;
}

// ---- Both, for the renderers ----

/** The café's own pictures drawn into the artwork. Both optional. */
export interface CardArt {
  banner?: AssetArt | null;
  stamp?: AssetArt | null;
}

export async function loadCardArt(merchantId: string): Promise<CardArt> {
  const [banner, stamp] = await Promise.all([loadArt("banner", merchantId), loadArt("stamp", merchantId)]);
  return { banner, stamp };
}

export async function loadCardArtForProgram(programId: string): Promise<CardArt> {
  const m = await merchantOfProgram(programId);
  return m ? loadCardArt(m) : {};
}
