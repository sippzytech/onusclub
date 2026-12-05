import { Router, type Request, type Response } from "express";
import type { RowDataPacket } from "mysql2";
import type { WalletLink } from "@onusclub/shared";
import { pool } from "../db/pool.js";
import { authContext, requireAuth } from "../auth/middleware.js";
import { env } from "../config.js";
import { ApiError } from "../errors.js";
import { buildSaveJwt, saveUrl } from "../wallet/loyalty.js";
import { objectOnCurrentIssuer } from "../wallet/state.js";
import { walletEnabled } from "../wallet/client.js";
import { syncCardToWallet } from "../cards/operations.js";
import { sendEmail } from "../email/client.js";
import { walletInviteEmail } from "../email/templates.js";

export const walletRouter: Router = Router();

interface CardRow extends RowDataPacket {
  id: string;
  google_wallet_object_id: string | null;
}

interface InviteRow extends RowDataPacket {
  // Must stay in sync with the SELECT below. RowDataPacket carries an index
  // signature, so a column used here but never selected reads as `any` and
  // type-checks cleanly — the same trap that shipped ".../c/undefined/apple-pass"
  // from the sibling invite path in routes/cards.ts.
  id: string;
  qr_token: string;
  customer_id: string;
  google_wallet_object_id: string | null;
  business_name: string;
  customer_name: string | null;
  customer_email: string | null;
  reward_text: string;
  program_config: unknown;
}

walletRouter.get(
  "/cards/:id/wallet-link",
  requireAuth,
  async (req: Request, res: Response<WalletLink>) => {
    const ctx = authContext(req);
    const id = req.params.id;

    const [rows] = await pool.execute<CardRow[]>(
      "SELECT id, google_wallet_object_id FROM loyalty_cards WHERE id = ? AND merchant_id = ? LIMIT 1",
      [id, ctx.merchantId]
    );
    if (rows.length === 0) throw ApiError.notFound("card not found");
    const row = rows[0];

    if (!(await walletEnabled())) {
      return res.json({ available: false, url: null });
    }
    if (!objectOnCurrentIssuer(row.google_wallet_object_id)) {
      // Either the object was never mirrored to Google (Wallet offline at
      // enrolment) or it belongs to a previous issuer and no longer resolves.
      // Both cases would produce a save JWT pointing at a non-existent object,
      // so report unavailable rather than hand out a link that opens to
      // nothing. The object is recreated on the card's next stamp.
      return res.json({ available: false, url: null });
    }

    const token = await buildSaveJwt(id);
    if (!token) return res.json({ available: false, url: null });

    return res.json({ available: true, url: saveUrl(token) });
  }
);

/**
 * Re-send the wallet save link to the customer's email. Same content as the
 * automatic one fired on enrolment — useful when the original lands in spam
 * or the customer asks for a fresh copy.
 */
walletRouter.post(
  "/cards/:id/resend-invite",
  requireAuth,
  async (
    req: Request,
    res: Response<{ ok: boolean; reason?: string; emailedTo?: string }>
  ) => {
    const ctx = authContext(req);
    const id = req.params.id;

    const [rows] = await pool.execute<InviteRow[]>(
      `SELECT c.id, c.qr_token, c.customer_id, c.google_wallet_object_id,
              m.business_name,
              cu.name AS customer_name, cu.email AS customer_email,
              p.reward_text, p.config_json AS program_config
         FROM loyalty_cards c
         JOIN merchants m ON m.id = c.merchant_id
         JOIN customers cu ON cu.id = c.customer_id
         JOIN loyalty_programs p ON p.id = c.program_id
        WHERE c.id = ? AND c.merchant_id = ?
        LIMIT 1`,
      [id, ctx.merchantId]
    );
    if (rows.length === 0) throw ApiError.notFound("card not found");
    const row = rows[0];

    if (!row.customer_email) {
      return res.status(400).json({ ok: false, reason: "no email on file for this customer" });
    }
    if (!objectOnCurrentIssuer(row.google_wallet_object_id)) {
      // Cards created by a CSV import never got a Google Wallet object (the
      // import writes rows only), so "Send card" on them used to fail here
      // forever. Create it now, with no notification: nobody holds this pass
      // yet. Then re-read, because the sync writes the id.
      await syncCardToWallet(id, ctx.merchantId, "signup", false);
      const [again] = await pool.execute<InviteRow[]>(
        "SELECT google_wallet_object_id FROM loyalty_cards WHERE id = ? AND merchant_id = ? LIMIT 1",
        [id, ctx.merchantId]
      );
      if (!objectOnCurrentIssuer(again[0]?.google_wallet_object_id ?? null)) {
        return res
          .status(400)
          .json({ ok: false, reason: "wallet object not yet created; retry shortly" });
      }
    }
    const token = await buildSaveJwt(id);
    if (!token) {
      return res.status(503).json({ ok: false, reason: "wallet not configured" });
    }
    const cfg =
      typeof row.program_config === "string"
        ? (JSON.parse(row.program_config) as { stamps_required?: number })
        : (row.program_config as { stamps_required?: number });

    const { appleWalletEnabled } = await import("../wallet-apple/client.js");
    const applePassUrl = (await appleWalletEnabled())
      ? `${env.BASE_URL_API.replace(/\/$/, "")}/v1/public/c/${row.qr_token}/apple-pass`
      : null;
    const { subject, html, text } = walletInviteEmail({
      businessName: row.business_name,
      customerName: row.customer_name,
      rewardText: row.reward_text,
      stampsRequired: cfg.stamps_required ?? 0,
      walletSaveUrl: saveUrl(token),
      applePassUrl,
    });
    const result = await sendEmail({
      to: row.customer_email,
      subject,
      html,
      text,
      kind: "card_invite",
      merchantId: ctx.merchantId,
      customerId: row.customer_id,
      cardId: row.id,
    });
    if (!result.ok) {
      return res.status(502).json({ ok: false, reason: result.error ?? "email send failed" });
    }
    return res.json({ ok: true, emailedTo: row.customer_email });
  }
);
