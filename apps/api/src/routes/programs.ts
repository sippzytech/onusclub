import { merchantCardStyle } from "../merchants/card-style.js";
import type { CardDesign } from "@onusclub/shared";
import { randomUUID } from "node:crypto";
import { Router, type Request, type Response } from "express";
import type { ResultSetHeader, RowDataPacket } from "mysql2";
import {
  CardDesignInput,
  ProgramCreateInput,
  type Program,
  type PointsProgramConfig,
  type StampProgramConfig,
} from "@onusclub/shared";
import { pool } from "../db/pool.js";
import { authContext, requireAuth } from "../auth/middleware.js";
import { ApiError } from "../errors.js";

export const programsRouter: Router = Router();

interface ProgramRow extends RowDataPacket {
  id: string;
  merchant_id: string;
  name: string;
  program_type: Program["programType"];
  config_json: unknown;
  reward_text: string;
  active: number;
  created_at: Date;
}

function rowToProgram(row: ProgramRow): Program {
  // mysql2 may return JSON columns as either parsed objects or strings depending
  // on server config. Normalize once here so consumers don't have to.
  const config =
    typeof row.config_json === "string" ? JSON.parse(row.config_json) : row.config_json;
  return {
    id: row.id,
    merchantId: row.merchant_id,
    name: row.name,
    programType: row.program_type,
    configJson: config,
    rewardText: row.reward_text,
    active: row.active === 1,
    createdAt: new Date(row.created_at).toISOString(),
  };
}

programsRouter.post(
  "/",
  requireAuth,
  async (req: Request, res: Response<Program>) => {
    const ctx = authContext(req);
    // Legacy callers (Day 1-13 dashboard, smoke pre-Day 14) didn't send
    // programType. Default to 'stamp' to keep them working.
    const rawBody = (req.body ?? {}) as Record<string, unknown>;
    if (rawBody.programType === undefined) rawBody.programType = "stamp";
    const input = ProgramCreateInput.parse(rawBody);

    // A program is what puts the business name on customers' wallet passes,
    // so it cannot exist before the café is named. Signup no longer asks for
    // the name (setup's first screen does), and the dashboard routes owners
    // there first, but the api enforces it rather than trusting the page.
    const [named] = await pool.execute<(RowDataPacket & { business_name: string })[]>(
      "SELECT business_name FROM merchants WHERE id = ? LIMIT 1",
      [ctx.merchantId]
    );
    if (!named[0] || named[0].business_name === "") {
      throw ApiError.badRequest("name your business before creating a program");
    }

    const id = randomUUID();
    let config: StampProgramConfig | PointsProgramConfig;

    if (input.programType === "points") {
      const cfg: PointsProgramConfig = {
        type: "points",
        points_per_euro: input.pointsPerEuro,
        points_for_reward: input.pointsForReward,
      };
      if (input.batchExpiryDays !== undefined) {
        cfg.batch_expiry_days = input.batchExpiryDays;
      }
      config = cfg;
    } else {
      const cfg: StampProgramConfig = {
        type: "stamp",
        stamps_required: input.stampsRequired,
      };
      if (input.expiryDays !== undefined) {
        cfg.expiry_days = input.expiryDays;
      }
      config = cfg;
    }

    // Start the offer in the colour and icon picked in setup step 1, which is
    // now the only place a new owner styles the card.
    const style = await merchantCardStyle(ctx.merchantId);
    if (style) (config as { design?: Partial<CardDesign> }).design = style;

    await pool.execute<ResultSetHeader>(
      `INSERT INTO loyalty_programs
         (id, merchant_id, name, program_type, config_json, reward_text, active)
       VALUES (?, ?, ?, ?, ?, ?, TRUE)`,
      [
        id,
        ctx.merchantId,
        input.name,
        input.programType,
        JSON.stringify(config),
        input.rewardText,
      ]
    );

    return res.status(201).json({
      id,
      merchantId: ctx.merchantId,
      name: input.name,
      programType: input.programType,
      configJson: config,
      rewardText: input.rewardText,
      active: true,
      createdAt: new Date().toISOString(),
    });
  }
);

/**
 * PATCH /v1/programs/:id/design — save the card's visual design.
 *
 * The design is merged into `config_json.design` rather than replacing the
 * config, so the program's *rules* (stamps_required, expiry) are untouched by
 * a colour change. Merging also means the client can PATCH a single field.
 *
 * Tenant-scoped: the UPDATE is filtered by merchant_id, so one merchant can
 * never restyle another's card even with a guessed program id.
 */
programsRouter.patch(
  "/:id/design",
  requireAuth,
  async (req: Request, res: Response<Program>) => {
    const ctx = authContext(req);
    const patch = CardDesignInput.parse(req.body ?? {});

    const [rows] = await pool.execute<ProgramRow[]>(
      `SELECT id, merchant_id, name, program_type, config_json, reward_text, active, created_at
         FROM loyalty_programs
        WHERE id = ? AND merchant_id = ? LIMIT 1`,
      [req.params.id, ctx.merchantId]
    );
    if (rows.length === 0) throw ApiError.notFound("program not found");

    const current = rowToProgram(rows[0]);
    const config = current.configJson as Record<string, unknown>;
    const existingDesign =
      typeof config.design === "object" && config.design !== null
        ? (config.design as Record<string, unknown>)
        : {};
    const nextConfig = { ...config, design: { ...existingDesign, ...patch } };

    await pool.execute<ResultSetHeader>(
      "UPDATE loyalty_programs SET config_json = ? WHERE id = ? AND merchant_id = ?",
      [JSON.stringify(nextConfig), req.params.id, ctx.merchantId]
    );

    return res.json({ ...current, configJson: nextConfig });
  }
);

programsRouter.get(
  "/",
  requireAuth,
  async (req: Request, res: Response<{ programs: Program[] }>) => {
    const ctx = authContext(req);

    const [rows] = await pool.execute<ProgramRow[]>(
      `SELECT id, merchant_id, name, program_type, config_json, reward_text, active, created_at
         FROM loyalty_programs
        WHERE merchant_id = ?
        ORDER BY created_at DESC`,
      [ctx.merchantId]
    );
    return res.json({ programs: rows.map(rowToProgram) });
  }
);
