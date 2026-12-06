import type { PoolConnection, ResultSetHeader, RowDataPacket } from "mysql2/promise";
import { STAMP_CHOICES, cardStyleDesign, type CardDesign, type StampChoice } from "@onusclub/shared";
import { pool } from "../db/pool.js";

/**
 * The card colour and stamp icon a café picks in setup step 1.
 *
 * They live on the café (merchants.brand_color, merchants.stamp_icon) because
 * step 1 comes before any offer exists, and are copied into each offer's own
 * design (loyalty_programs.config_json.design), which is what the renderers
 * and both wallets read. stamp_icon NULL means "never picked": brand_color is
 * then the old '#000000' column default, not a choice, and must not be copied.
 */

/** An icon id or "custom" (the uploaded stamp image), or null if never picked. */
export function asStampIcon(value: string | null | undefined): StampChoice | null {
  return value && (STAMP_CHOICES as readonly string[]).includes(value) ? (value as StampChoice) : null;
}

interface StyleRow extends RowDataPacket {
  brand_color: string | null;
  stamp_icon: string | null;
}

/** The design a new offer should start with, or null if step 1 never set one. */
export async function merchantCardStyle(merchantId: string): Promise<Partial<CardDesign> | null> {
  const [rows] = await pool.execute<StyleRow[]>(
    "SELECT brand_color, stamp_icon FROM merchants WHERE id = ? LIMIT 1",
    [merchantId]
  );
  const icon = asStampIcon(rows[0]?.stamp_icon);
  const color = rows[0]?.brand_color;
  return icon && color ? cardStyleDesign(color, icon) : null;
}

interface ConfigRow extends RowDataPacket {
  id: string;
  config_json: unknown;
}

/**
 * Merge the step-1 style into every offer's design. Merged, not replaced, so
 * anything else an owner set in the Card builder (titles, stamp colour,
 * pattern flag) survives. Tenant-scoped by merchant_id on both queries.
 */
export async function restyleAllPrograms(
  conn: PoolConnection,
  merchantId: string,
  style: Partial<CardDesign>
): Promise<void> {
  const [rows] = await conn.execute<ConfigRow[]>(
    "SELECT id, config_json FROM loyalty_programs WHERE merchant_id = ?",
    [merchantId]
  );
  for (const row of rows) {
    const config = (
      typeof row.config_json === "string" ? JSON.parse(row.config_json) : row.config_json ?? {}
    ) as Record<string, unknown>;
    const existing =
      typeof config.design === "object" && config.design !== null
        ? (config.design as Record<string, unknown>)
        : {};
    const next = { ...config, design: { ...existing, ...style } };
    await conn.execute<ResultSetHeader>(
      "UPDATE loyalty_programs SET config_json = ? WHERE id = ? AND merchant_id = ?",
      [JSON.stringify(next), row.id, merchantId]
    );
  }
}
