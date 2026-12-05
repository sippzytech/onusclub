import Link from "next/link";

/**
 * First-run checklist.
 *
 * Signup used to drop an owner on a dashboard of four dashed-out stat cards
 * and an empty activity feed, with the one thing they should do ("No programs
 * yet") pushed below all of it. This puts the next action first and removes
 * itself once there is nothing left to do.
 *
 * ⚠️ EVERY STEP IS DERIVED FROM REAL STATE, never from a stored "completed"
 * flag. That is the whole design:
 *
 *  - no migration, and no new column to keep in sync
 *  - it cannot desync — a café that deletes its only program sees step 1
 *    again, which is correct
 *  - "did they share the QR" is unanswerable, so the step asks the question
 *    that actually matters instead: did anyone join? A flag set by clicking a
 *    Share button would say someone clicked a button.
 *
 * There is deliberately no dismiss button. It would need somewhere to store
 * the dismissal, and a four-item list that disappears on its own when complete
 * does not need an escape hatch — whereas a dismissed checklist is gone for
 * good at precisely the moment the café most needs it.
 */
export interface OnboardingState {
  hasProgram: boolean;
  hasBranding: boolean;
  hasCustomer: boolean;
  hasScan: boolean;
  publicSlug: string;
  webBase: string;
}

interface Step {
  done: boolean;
  title: string;
  /** What this gets them. Not a restatement of the title. */
  why: string;
  href: string;
  cta: string;
}

function buildSteps(s: OnboardingState): Step[] {
  return [
    {
      done: s.hasProgram,
      title: "Create your loyalty card",
      why: "How many stamps, and what the reward is. Two minutes.",
      // Into the guided flow, not the full card builder. Anyone still on
      // step one has not set anything up, which is exactly who /setup is
      // for — including someone who pressed "Skip for now" and came back.
      href: "/dashboard/setup",
      cta: "Set up my card",
    },
    {
      done: s.hasBranding,
      title: "Add your logo and colour",
      why: "Until you do, your customers' passes show the OnUsClub badge instead of yours.",
      href: "/dashboard/settings",
      cta: "Settings",
    },
    {
      done: s.hasCustomer,
      title: "Get your first member",
      why: s.publicSlug
        ? "Put your signup QR on the counter, or add someone by hand."
        : "Add someone by hand, or share your signup link.",
      href: "/dashboard/customers",
      cta: "Customers",
    },
    {
      done: s.hasScan,
      title: "Scan a card",
      why: "Stamp your own card once to see the whole loop — the pass on the phone updates instantly.",
      href: "/dashboard/scan",
      cta: "Open scanner",
    },
  ];
}

export function OnboardingChecklist({
  state,
}: {
  state: OnboardingState;
}): JSX.Element | null {
  const steps = buildSteps(state);
  const done = steps.filter((s) => s.done).length;

  // Nothing left to do — and nothing left to show. The component removing
  // itself is why it needs no dismiss control.
  if (done === steps.length) return null;

  // The first unfinished step, which is the only one that gets a button. Four
  // competing calls to action is the same as none.
  const next = steps.find((s) => !s.done);

  // One slim strip, in the style of the Overview below it: progress as four
  // dots, the next step and its one button. The full list used to be a tall
  // card that pushed the numbers down and made the page feel crowded.
  return (
    <section className="rounded-2xl bg-white px-4 py-3.5 ring-1 ring-brand-green/10 sm:px-5">
      <div className="flex flex-wrap items-center gap-x-5 gap-y-3">
        <div className="flex shrink-0 items-center gap-3">
          <ol className="flex gap-1.5" aria-label="Setup progress">
            {steps.map((step) => (
              <li
                key={step.title}
                title={step.title}
                className={`h-2 w-6 rounded-full ${step.done ? "bg-brand-gold" : step === next ? "bg-brand-green" : "bg-brand-green/10"}`}
              >
                <span className="sr-only">
                  {step.title}: {step.done ? "done" : "to do"}
                </span>
              </li>
            ))}
          </ol>
          <p className="text-[13px] font-semibold text-brand-green">
            {done === 0 ? "Let's get you set up" : "Nearly there"}
            <span className="font-normal text-brand-olive tabular-nums"> · {done} of {steps.length} done</span>
          </p>
        </div>

        {next ? (
          // Its own full line on a phone; shares the row from sm up.
          <div className="w-full min-w-0 sm:w-auto sm:flex-1">
            <p className="text-[13.5px] font-semibold text-brand-green">{next.title}</p>
            <p className="text-[12px] text-brand-olive">{next.why}</p>
          </div>
        ) : null}

        {next ? (
          <Link
            href={next.href}
            className="shrink-0 rounded-full bg-brand-green px-4 py-2 text-[13px] font-semibold text-brand-cream transition-colors hover:bg-brand-green-deep"
          >
            {next.cta} →
          </Link>
        ) : null}
      </div>

      {/* The signup link is the single most useful string on this page for a
          café that has a card but no members, so it is given verbatim rather
          than hidden behind another click. */}
      {state.hasProgram && !state.hasCustomer && state.publicSlug && (
        <p className="mt-3 border-t border-brand-green/10 pt-3 text-[12px] text-brand-olive">
          Your signup link:{" "}
          <span className="break-all font-mono text-brand-green">
            {state.webBase}/m/{state.publicSlug}
          </span>
        </p>
      )}
    </section>
  );
}
