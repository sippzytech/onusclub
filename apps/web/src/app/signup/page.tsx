import Link from "next/link";
import { googleClientId } from "@/lib/google";
import { AuthShell } from "@/components/auth/auth-shell";
import { SignupForm } from "./signup-form";

// 🚨 Required. This page was STATICALLY PRERENDERED before Google sign-in,
// which means process.env would have been read at BUILD time — the client id
// would have baked in as empty and the button would silently never appear in
// production. See lib/google.ts for the two ways this goes wrong.
export const dynamic = "force-dynamic";

export default function SignupPage(): JSX.Element {
  return (
    <AuthShell
      eyebrow="Create an account"
      title="Start your"
      accent="loyalty card program."
      subtitle="14 days free, no credit card needed. Your first customer can join today."
      footer={
        <>
          Already have an account?{" "}
          <Link className="font-semibold text-brand-green underline-offset-4 hover:underline" href="/login">
            Log in
          </Link>
        </>
      }
    >
      <SignupForm googleClientId={googleClientId()} />
    </AuthShell>
  );
}
