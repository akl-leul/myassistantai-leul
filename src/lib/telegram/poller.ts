import { getUpdates } from "./client";
import { processIncomingTelegramUpdate } from "../pipeline/message-pipeline";

let lastOffset = 0;

export async function pollTelegramUpdates(limit = 10): Promise<{ processed: number; updates: number }> {
  try {
    const updates = await getUpdates(lastOffset, limit, 2);
    if (!updates || updates.length === 0) {
      return { processed: 0, updates: 0 };
    }

    let processedCount = 0;
    for (const update of updates) {
      await processIncomingTelegramUpdate(update);
      lastOffset = update.update_id + 1;
      processedCount++;
    }

    return { processed: processedCount, updates: updates.length };
  } catch (err) {
    console.warn("Polling error:", err);
    throw err;
  }
}
