import { NextResponse } from "next/server";
import { getDbClient, initDb } from "@/lib/db/client";
import { getMe } from "@/lib/telegram/client";

export async function GET() {
  const health: Record<string, unknown> = {
    status: "ok",
    timestamp: new Date().toISOString(),
    services: {},
  };

  // Check Database
  try {
    await initDb();
    const db = getDbClient();
    await db.execute("SELECT 1;");
    health.services = {
      ...(health.services as object),
      database: { status: "healthy", engine: "libsql_sqlite" },
    };
  } catch (err: unknown) {
    health.status = "degraded";
    health.services = {
      ...(health.services as object),
      database: { status: "error", error: err instanceof Error ? err.message : String(err) },
    };
  }

  // Check Telegram API
  try {
    const me = await getMe();
    health.services = {
      ...(health.services as object),
      telegram: { status: "connected", bot: `@${me.username}`, id: me.id },
    };
  } catch (err: unknown) {
    health.status = "degraded";
    health.services = {
      ...(health.services as object),
      telegram: { status: "error", error: err instanceof Error ? err.message : String(err) },
    };
  }

  // Check AI Provider
  const hasOpenAiKey = Boolean(process.env.OPENAI_API_KEY && process.env.OPENAI_API_KEY.trim() !== "");
  health.services = {
    ...(health.services as object),
    ai_provider: {
      provider: process.env.AI_PROVIDER || "openai",
      model: process.env.AI_MODEL || "gpt-4o-mini",
      configured: hasOpenAiKey,
    },
  };

  return NextResponse.json(health);
}
