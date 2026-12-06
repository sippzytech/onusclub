"use client";

import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import { MAX_STAMPS_REQUIRED, type CardDesign } from "@onusclub/shared";
import { ErrorNote, inputClass, primaryButtonClass } from "@/components/auth/auth-ui";
import { LivePreview } from "./setup/live-preview";

type ProgramType = "stamp" | "points";

const labelClass = "mb-1.5 block text-sm font-semibold text-brand-green";
const hintClass = "mt-1.5 text-xs text-brand-olive";

export function CreateProgramForm({
  previewBusinessName,
  previewLogoUrl,
  previewBannerUrl,
  previewDesign,
  previewStampImageUrl,
  editing,
}: {
  /** When given (setup), the live wallet card is shown beside the form. */
  previewBusinessName?: string;
  previewLogoUrl?: string | null;
  previewBannerUrl?: string | null;
  /** The card colour and icon from setup step 1. */
  previewDesign?: Partial<CardDesign> | null;
  previewStampImageUrl?: string | null;
  /**
   * Edit an existing offer instead of creating one (the Card page). The same
   * form as setup, pre-filled; the type cannot change and expiry is left as
   * it was, so those fields are hidden.
   */
  editing?: {
    id: string;
    programType: "stamp" | "points";
    name: string;
    rewardText: string;
    stampsRequired: number;
    pointsForReward: number;
    pointsPerEuro: number;
    /** Customers holding this card, for the warning about changing the target. */
    holders: number;
  };
} = {}): JSX.Element {
  const router = useRouter();
  const [programType, setProgramType] = useState<ProgramType>(editing?.programType ?? "stamp");
  const [name, setName] = useState(editing?.name ?? "");
  const [stampsRequired, setStampsRequired] = useState(editing?.stampsRequired ?? 6);
  const [rewardText, setRewardText] = useState(editing?.rewardText ?? "");
  const [saved, setSaved] = useState(false);
  const [expiryDays, setExpiryDays] = useState<string>("");
  // Points-only fields.
  const [pointsPerEuro, setPointsPerEuro] = useState<string>(String(editing?.pointsPerEuro ?? 1));
  const [pointsForReward, setPointsForReward] = useState<string>(String(editing?.pointsForReward ?? 100));
  const [batchExpiryDays, setBatchExpiryDays] = useState<string>("");
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function saveEdit(): Promise<void> {
    if (!editing) return;
    const target = programType === "stamp" ? stampsRequired : Number(pointsForReward);
    const before = programType === "stamp" ? editing.stampsRequired : editing.pointsForReward;
    // The target is the deal: changing it changes every card already out
    // there, so the owner sees that before it happens.
    if (target !== before && editing.holders > 0) {
      const unit = programType === "stamp" ? "stamps" : "points";
      const ok = window.confirm(
        `Change the reward to ${target} ${unit} (now ${before})?\n\n` +
          `This applies to all ${editing.holders} customer${editing.holders === 1 ? "" : "s"} who already have this card. ` +
          `Their ${unit} stay as they are.`
      );
      if (!ok) return;
    }
    setPending(true);
    setError(null);
    setSaved(false);
    const body =
      programType === "stamp"
        ? { name: name.trim(), rewardText: rewardText.trim(), stampsRequired }
        : {
            name: name.trim(),
            rewardText: rewardText.trim(),
            pointsForReward: Number(pointsForReward),
            pointsPerEuro: Number(pointsPerEuro),
          };
    const res = await fetch(`/api/programs/${editing.id}`, {
      method: "PATCH",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(body),
    });
    setPending(false);
    if (!res.ok) {
      const errBody = (await res.json().catch(() => ({}))) as { error?: string };
      setError(errBody.error ?? "We couldn’t save the offer. Please try again.");
      return;
    }
    setSaved(true);
    router.refresh();
  }

  async function onSubmit(e: FormEvent<HTMLFormElement>): Promise<void> {
    e.preventDefault();
    if (editing) {
      await saveEdit();
      return;
    }
    setPending(true);
    setError(null);
    let body: Record<string, unknown>;
    if (programType === "points") {
      const pointsPerEuroNum = Number(pointsPerEuro);
      const pointsForRewardNum = Number(pointsForReward);
      const batchExpiryNum =
        batchExpiryDays.trim() === "" ? undefined : Number(batchExpiryDays);
      body = {
        programType: "points",
        name,
        rewardText,
        pointsPerEuro: pointsPerEuroNum,
        pointsForReward: pointsForRewardNum,
        ...(batchExpiryNum !== undefined && !Number.isNaN(batchExpiryNum)
          ? { batchExpiryDays: batchExpiryNum }
          : {}),
      };
    } else {
      const parsedExpiry = expiryDays.trim() === "" ? undefined : Number(expiryDays);
      body = {
        programType: "stamp",
        name,
        stampsRequired,
        rewardText,
        ...(parsedExpiry !== undefined && !Number.isNaN(parsedExpiry)
          ? { expiryDays: parsedExpiry }
          : {}),
      };
    }
    const res = await fetch("/api/programs", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(body),
    });
    setPending(false);
    if (!res.ok) {
      const errBody = (await res.json().catch(() => ({}))) as { error?: string };
      setError(errBody.error ?? "We couldn’t create the offer. Please try again.");
      return;
    }
    // Reset to a sensible default for the next entry.
    setName("");
    setStampsRequired(6);
    setRewardText("");
    setExpiryDays("");
    setPointsPerEuro("1");
    setPointsForReward("100");
    setBatchExpiryDays("");
    router.refresh();
  }

  const form = (
    <form onSubmit={onSubmit} className="space-y-5">
      {/* Offer type: a segmented switch (fixed once the offer exists) */}
      <div className={editing ? "hidden" : ""}>
        <span className={labelClass}>Offer type</span>
        <div className="grid grid-cols-2 gap-1 rounded-full bg-brand-cream p-1">
          {(["stamp", "points"] as const).map((t) => (
            <button
              type="button"
              key={t}
              onClick={() => setProgramType(t)}
              aria-pressed={programType === t}
              className={
                "h-10 rounded-full text-sm font-semibold transition-colors " +
                (programType === t ? "bg-brand-green text-white shadow-sm" : "text-brand-olive hover:text-brand-green")
              }
            >
              {t === "stamp" ? "Stamps" : "Points"}
            </button>
          ))}
        </div>
        <p className={hintClass}>
          {programType === "stamp"
            ? "Customer earns 1 stamp per visit. Reward at the stamp threshold."
            : "Customer earns points per €1 spent. Reward at the points threshold."}
        </p>
      </div>

      <div>
        <label htmlFor="offer-name" className={labelClass}>Offer name</label>
        <input
          id="offer-name"
          required
          value={name}
          onChange={(e) => setName(e.target.value)}
          className={inputClass}
          placeholder={programType === "stamp" ? "e.g. Coffee stamp card" : "e.g. Brunch points"}
        />
      </div>

      {programType === "stamp" ? (
        <div className="grid gap-5 sm:grid-cols-2">
          <div>
            <label htmlFor="offer-stamps" className={labelClass}>Stamps required</label>
            {/* A stepper rather than a bare number box: the range is small and
                fixed, and tapping is easier than typing on a phone. */}
            <div className="flex h-12 items-center rounded-xl border border-brand-green/15 bg-white">
              <button
                type="button"
                aria-label="Fewer stamps"
                onClick={() => setStampsRequired((n) => Math.max(1, (Number.isNaN(n) ? 1 : n) - 1))}
                className="grid h-full w-12 place-items-center text-xl text-brand-green hover:bg-brand-cream/60 rounded-l-xl"
              >
                −
              </button>
              <input
                id="offer-stamps"
                required
                type="number"
                min={1}
                max={MAX_STAMPS_REQUIRED}
                value={stampsRequired}
                onChange={(e) => setStampsRequired(parseInt(e.target.value, 10))}
                className="h-full min-w-0 flex-1 border-x border-brand-green/10 bg-transparent text-center text-[17px] font-bold tabular-nums text-brand-green focus:outline-none"
              />
              <button
                type="button"
                aria-label="More stamps"
                onClick={() => setStampsRequired((n) => Math.min(MAX_STAMPS_REQUIRED, (Number.isNaN(n) ? 0 : n) + 1))}
                className="grid h-full w-12 place-items-center text-xl text-brand-green hover:bg-brand-cream/60 rounded-r-xl"
              >
                +
              </button>
            </div>
            {/* Said up front rather than as a validation error after the fact —
                the number is a design constraint the owner cannot guess. */}
            <p className={hintClass}>
              Between 1 and {MAX_STAMPS_REQUIRED}, so the stamps stay big enough to read on the card.
            </p>
          </div>
          <div className={editing ? "hidden" : ""}>
            <label htmlFor="offer-expiry" className={labelClass}>Expiry (optional)</label>
            <input
              id="offer-expiry"
              type="number"
              min={1}
              max={3650}
              value={expiryDays}
              onChange={(e) => setExpiryDays(e.target.value)}
              className={inputClass}
              placeholder="Days of inactivity"
            />
            <p className={hintClass}>Leave blank for cards that never expire.</p>
          </div>
        </div>
      ) : (
        <>
          <div className="grid gap-5 sm:grid-cols-2">
            <div>
              <label htmlFor="offer-ppe" className={labelClass}>Points per €1</label>
              <input
                id="offer-ppe"
                required
                type="number"
                step="0.01"
                min={0.01}
                max={1000}
                value={pointsPerEuro}
                onChange={(e) => setPointsPerEuro(e.target.value)}
                className={inputClass}
              />
              <p className={hintClass}>e.g. 1 = each €1 earns 1 point. 10 = each €1 earns 10 points.</p>
            </div>
            <div>
              <label htmlFor="offer-target" className={labelClass}>Points for reward</label>
              <input
                id="offer-target"
                required
                type="number"
                min={1}
                max={1_000_000}
                value={pointsForReward}
                onChange={(e) => setPointsForReward(e.target.value)}
                className={inputClass}
                placeholder="100"
              />
            </div>
          </div>
          <div className={editing ? "hidden" : ""}>
            <label htmlFor="offer-batch-expiry" className={labelClass}>Points expire after (optional)</label>
            <input
              id="offer-batch-expiry"
              type="number"
              min={1}
              max={3650}
              value={batchExpiryDays}
              onChange={(e) => setBatchExpiryDays(e.target.value)}
              className={inputClass}
              placeholder="Days from when each batch was earned"
            />
            <p className={hintClass}>
              Each batch of points expires this many days after the transaction. Leave blank for points that never
              expire.
            </p>
          </div>
        </>
      )}

      <div>
        <label htmlFor="offer-reward" className={labelClass}>Reward</label>
        <input
          id="offer-reward"
          required
          value={rewardText}
          onChange={(e) => setRewardText(e.target.value)}
          className={inputClass}
          placeholder="e.g. A free coffee"
        />
      </div>
      {error ? <ErrorNote>{error}</ErrorNote> : null}
      <div className="flex flex-wrap items-center gap-4">
        <button type="submit" disabled={pending} className={`${primaryButtonClass} sm:w-auto sm:px-8`}>
          {editing ? (pending ? "Saving…" : "Save changes") : pending ? "Creating…" : "Create offer"}
        </button>
        {saved ? <span className="text-sm font-semibold text-[#2f6b4c]">✓ Saved</span> : null}
      </div>
    </form>
  );

  if (previewBusinessName === undefined) return form;

  const target = programType === "stamp" ? (Number.isNaN(stampsRequired) ? 1 : stampsRequired) : Number(pointsForReward) || 100;
  return (
    <div className="grid grid-cols-1 gap-8 lg:grid-cols-[1fr_340px] lg:items-start [&>*]:min-w-0">
      {form}
      <div className="lg:sticky lg:top-6">
        <LivePreview
          businessName={previewBusinessName}
          programName={name}
          rewardText={rewardText}
          target={Math.min(Math.max(target, 1), programType === "stamp" ? MAX_STAMPS_REQUIRED : target)}
          programType={programType}
          logoUrl={previewLogoUrl}
          bannerUrl={previewBannerUrl}
          design={previewDesign}
          stampImageUrl={previewStampImageUrl}
        />
      </div>
    </div>
  );
}
