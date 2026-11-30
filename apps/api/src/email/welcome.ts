import { env } from "../config.js";
import { logger } from "../logger.js";
import { sendEmail } from "./client.js";

/**
 * The welcome email. Its point is the café's public signup link (the QR on
 * the counter), so it is sent when that link first exists: at signup for a
 * café that arrives with its name, otherwise when setup names the business
 * (PUT /v1/me/business). Best-effort — a failure never blocks either.
 */
export function sendWelcomeEmail(args: {
  merchantId: string;
  to: string;
  name: string | null;
  businessName: string;
  publicSlug: string;
  /** Google accounts are told to sign in with Google, not a password. */
  google: boolean;
}): void {
  const link = `${env.BASE_URL_WEB}/m/${args.publicSlug}`;
  const signIn = args.google ? "Sign in with Google" : "Sign in";
  void sendEmail({
    kind: "welcome",
    merchantId: args.merchantId,
    to: args.to,
    subject: `Welcome to OnUsClub, ${args.businessName}`,
    text:
      `Hi ${args.name ?? "there"},\n\n` +
      `Your OnUsClub account for ${args.businessName} is ready.\n\n` +
      `${signIn}: ${env.BASE_URL_WEB}/login\n\n` +
      `Your public signup link for customers (use it as a QR code on your counter):\n` +
      `${link}\n\n` +
      `— OnUsClub`,
    html:
      `<p>Hi ${args.name ?? "there"},</p>` +
      `<p>Your OnUsClub account for <strong>${args.businessName}</strong> is ready.</p>` +
      `<p><a href="${env.BASE_URL_WEB}/login">${signIn}</a></p>` +
      `<p>Your public signup link for customers:<br>` +
      `<a href="${link}">${link}</a></p>` +
      `<p>— OnUsClub</p>`,
  }).catch((err: unknown) => logger.warn({ err, ownerEmail: args.to }, "welcome email failed"));
}
