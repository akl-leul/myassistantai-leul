import crypto from "crypto";

export function verifyTelegramWebhookSecret(headerSecret: string | null): boolean {
  const expectedSecret = process.env.TELEGRAM_WEBHOOK_SECRET;

  // In development if no secret is set, permit or log warning
  if (!expectedSecret) {
    return true;
  }

  if (!headerSecret) {
    return false;
  }

  try {
    const a = Buffer.from(headerSecret);
    const b = Buffer.from(expectedSecret);

    if (a.length !== b.length) {
      return false;
    }

    return crypto.timingSafeEqual(a, b);
  } catch {
    return false;
  }
}
