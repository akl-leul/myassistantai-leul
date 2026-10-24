import OpenAI from "openai";
import { GenerateReplyInput, ReplyDraft } from "./types";
import { buildSystemPrompt } from "./system-prompt";
import { detectLanguage } from "./detect-language";

export async function generateReply(input: GenerateReplyInput): Promise<ReplyDraft> {
  const provider = process.env.AI_PROVIDER || "openai";
  const model = process.env.AI_MODEL || (provider === "codexsale" ? "gpt-6-astra" : "gpt-4o-mini");

  let apiKey = process.env.OPENAI_API_KEY;
  let baseURL: string | undefined = undefined;

  if (provider === "codexsale") {
    apiKey = process.env.CODEX_LB_API_KEY || process.env.OPENAI_API_KEY;
    baseURL = process.env.AI_BASE_URL || "https://codex.sale/v1";
  } else if (process.env.AI_BASE_URL) {
    baseURL = process.env.AI_BASE_URL;
  }

  const detection = detectLanguage(input.incomingMessage);

  if (!apiKey || apiKey.trim() === "") {
    throw new Error("No AI API key provided. Please configure OPENAI_API_KEY or CODEX_LB_API_KEY.");
  }

  try {
    const openai = new OpenAI({
      apiKey,
      baseURL,
    });
    const systemPrompt = buildSystemPrompt(input);

    const messages: OpenAI.Chat.Completions.ChatCompletionMessageParam[] = [
      { role: "system", content: systemPrompt },
    ];

    // Add recent history for context
    if (input.conversationHistory && input.conversationHistory.length > 0) {
      for (const msg of input.conversationHistory.slice(-5)) {
        messages.push({
          role: msg.direction === "incoming" ? "user" : "assistant",
          content: msg.body,
        });
      }
    }

    messages.push({
      role: "user",
      content: input.incomingMessage,
    });

    const response = await openai.chat.completions.create({
      model,
      messages,
      temperature: 0.7,
      max_tokens: 300,
      response_format: { type: "json_object" },
    });

    const rawContent = response.choices[0]?.message?.content || "{}";
    let parsed: Record<string, unknown> = {};

    try {
      parsed = JSON.parse(rawContent);
    } catch {
      parsed = { draftText: rawContent.trim() };
    }

    const draftText = String(parsed.draftText || "").trim();
    const finalLanguage = (parsed.detectedLanguage as ReplyDraft["detectedLanguage"]) || detection.detectedLanguage;
    const confidence = typeof parsed.confidence === "number" ? parsed.confidence : detection.confidence;
    const recommendClarification = Boolean(parsed.recommendClarification);
    const reasonForEscalation = parsed.reasonForEscalation ? String(parsed.reasonForEscalation) : null;

    if (!draftText) {
      throw new Error("AI provider returned empty response.");
    }

    return {
      draftText,
      detectedLanguage: finalLanguage,
      confidence,
      reasonForEscalation,
      recommendClarification,
      provider: `${provider} (${model})`,
    };
  } catch (err: unknown) {
    const errorMessage = err instanceof Error ? err.message : String(err);
    console.error("AI generation failed:", errorMessage);
    throw err;
  }
}
