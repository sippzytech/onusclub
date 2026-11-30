import type { RowDataPacket } from "mysql2";
import { env } from "../config.js";
import { pool } from "../db/pool.js";

/**
 * The café's banner: a photo drawn behind the stamps on the wallet strip
 * (Apple `strip.png`, Google hero). Stored like the logo, as
 * merchant_assets kind 'banner', and versioned by content hash so every
 * derived image and URL changes the moment the photo does.
 *
 * 🚨 Never store a URL built from this. Derive it from the version on every
 * read, exactly as logo.ts does — see migration 017 for why.
 */

export interface BannerArt {
  /** data: URI, ready for the SVG renderer. */
  dataUri: string;
  /** Content hash; part of every cache key and image URL built from it. */
  version: string;
}

export function bannerUrlFromVersion(
  merchantId: string,
  version: string | null | undefined
): string | null {
  if (!version) return null;
  const base = env.BASE_URL_API.replace(/\/$/, "");
  return `${base}/v1/public/m/${merchantId}/banner?v=${version}`;
}

interface VersionRow extends RowDataPacket {
  version: string;
}
interface BytesRow extends RowDataPacket {
  content_type: string;
  bytes: Buffer;
  version: string;
}

export async function loadBannerUrl(merchantId: string): Promise<string | null> {
  const [rows] = await pool.execute<VersionRow[]>(
    "SELECT version FROM merchant_assets WHERE merchant_id = ? AND kind = 'banner' LIMIT 1",
    [merchantId]
  );
  return bannerUrlFromVersion(merchantId, rows[0]?.version);
}

// The base64 of a 2 MB photo is ~2.7 MB, and the strip is rebuilt on every
// pass refresh, so the encoded form is kept per (merchant, version). Checking
// the version first is one indexed row; the bytes are read only on a miss.
const MAX_ENTRIES = 64;
const artCache = new Map<string, BannerArt>();

export async function loadBannerArt(merchantId: string): Promise<BannerArt | null> {
  const [rows] = await pool.execute<VersionRow[]>(
    "SELECT version FROM merchant_assets WHERE merchant_id = ? AND kind = 'banner' LIMIT 1",
    [merchantId]
  );
  const version = rows[0]?.version;
  if (!version) return null;

  const key = `${merchantId}:${version}`;
  const hit = artCache.get(key);
  if (hit) return hit;

  const [bytesRows] = await pool.execute<BytesRow[]>(
    "SELECT content_type, bytes, version FROM merchant_assets WHERE merchant_id = ? AND kind = 'banner' LIMIT 1",
    [merchantId]
  );
  const row = bytesRows[0];
  if (!row) return null;
  const art: BannerArt = {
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

/** The banner for whichever café owns a program (Google's builders get the program, not the café). */
export async function loadBannerArtForProgram(programId: string): Promise<BannerArt | null> {
  const [rows] = await pool.execute<MerchantIdRow[]>(
    "SELECT merchant_id FROM loyalty_programs WHERE id = ? LIMIT 1",
    [programId]
  );
  const merchantId = rows[0]?.merchant_id;
  return merchantId ? loadBannerArt(merchantId) : null;
}
