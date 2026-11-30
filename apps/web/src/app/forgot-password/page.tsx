import Link from "next/link";
import { AuthShell } from "@/components/auth/auth-shell";
import { ForgotPasswordForm } from "./forgot-form";

export default function ForgotPasswordPage(): JSX.Element {
  return (
    <AuthShell
      eyebrow="Forgot your password?"
      title="Let’s get you"
      accent="back in."
      subtitle="Enter your email and we’ll send you a link to set a new one."
      footer={
        <>
          Remembered it?{" "}
          <Link className="font-semibold text-brand-green underline-offset-4 hover:underline" href="/login">
            Back to sign in
          </Link>
        </>
      }
    >
      <ForgotPasswordForm />
    </AuthShell>
  );
}
