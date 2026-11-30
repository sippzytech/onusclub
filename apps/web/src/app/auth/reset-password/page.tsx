import Link from "next/link";
import { AuthShell } from "@/components/auth/auth-shell";
import { ResetPasswordForm } from "./reset-form";

export default function ResetPasswordPage({
  searchParams,
}: {
  searchParams: { token?: string };
}): JSX.Element {
  if (!searchParams.token) {
    return (
      <AuthShell
        showcase={false}
        eyebrow="Reset link incomplete"
        title="This link is"
        accent="missing a piece."
        subtitle="The reset link is missing its token. Request a new one and use the latest email."
      >
        <Link
          href="/forgot-password"
          className="flex h-12 w-full items-center justify-center rounded-full bg-brand-green px-6 text-[15px] font-semibold text-white hover:bg-brand-green-deep"
        >
          Request a new link
        </Link>
      </AuthShell>
    );
  }

  return (
    <AuthShell
      eyebrow="Choose a new password"
      title="Almost"
      accent="there."
      subtitle="After saving, you’ll be signed in automatically."
    >
      <ResetPasswordForm token={searchParams.token} />
    </AuthShell>
  );
}
