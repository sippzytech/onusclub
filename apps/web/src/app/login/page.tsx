import Link from "next/link";
import { googleClientId } from "@/lib/google";
import { AuthShell } from "@/components/auth/auth-shell";
import { ErrorNote } from "@/components/auth/auth-ui";
import { LoginForm } from "./login-form";

// Required by googleClientId() — a prerendered page would read the BUILD
// environment, not the container's. See lib/google.ts.
export const dynamic = "force-dynamic";

export default function LoginPage({
  searchParams,
}: {
  searchParams: { error?: string };
}): JSX.Element {
  return (
    <AuthShell
      eyebrow="Welcome back"
      title="Your regulars are"
      accent="waiting."
      subtitle="Sign in to your loyalty dashboard."
      footer={
        <>
          New here?{" "}
          <Link className="font-semibold text-brand-green underline-offset-4 hover:underline" href="/signup">
            Create an account
          </Link>
        </>
      }
    >
      {searchParams.error ? (
        <div className="mb-5">
          <ErrorNote>Sign-in failed: {searchParams.error}. Please request a fresh link.</ErrorNote>
        </div>
      ) : null}
      <LoginForm googleClientId={googleClientId()} />
    </AuthShell>
  );
}
