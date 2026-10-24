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
    return generateMockReply(input, detection.detectedLanguage);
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
      // Fallback if parsing fails
      parsed = { draftText: rawContent.trim() };
    }

    const draftText = String(parsed.draftText || "").trim();
    const finalLanguage = (parsed.detectedLanguage as ReplyDraft["detectedLanguage"]) || detection.detectedLanguage;
    const confidence = typeof parsed.confidence === "number" ? parsed.confidence : detection.confidence;
    const recommendClarification = Boolean(parsed.recommendClarification);
    const reasonForEscalation = parsed.reasonForEscalation ? String(parsed.reasonForEscalation) : null;

    if (!draftText) {
      return generateMockReply(input, detection.detectedLanguage);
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
    console.error("OpenAI generation failed, falling back to rule-based fallback:", errorMessage);
    return generateMockReply(input, detection.detectedLanguage);
  }
}

function generateMockReply(
  input: GenerateReplyInput,
  lang: 'amharic_ethiopic' | 'amharic_latin' | 'english' | 'mixed'
): ReplyDraft {
  const msg = input.incomingMessage.toLowerCase().trim();
  const ownerName = input.personalityConfig?.owner_display_name || "Leul";

  let draftText = "";
  const recommendClarification = false;

  if (lang === "amharic_ethiopic") {
    if (msg.includes("እንዴት") || msg.includes("ሰላም")) {
      draftText = `ሰላም! ደህና ነኝ፣ እንዴት ነህ? የ${ownerName} AI ረዳት ነኝ። ${ownerName} መልዕክትህን አይቶ በቅርቡ ይመልስልሃል!`;
    } else {
      draftText = `ሰላም! መልዕክትህን ተቀብያለሁ። ${ownerName} አይቶ በቅርቡ ያነጋግርሃል።`;
    }
  } else if (lang === "amharic_latin") {
    if (msg.includes("endet") || msg.includes("selam")) {
      draftText = `Selam! Dehna negn bro, endet neh? Yene ${ownerName} AI assistant negn. Messagehin ayto ahununu yagegnahal!`;
    } else if (msg.includes("tchlaleh") || msg.includes("amargna")) {
      draftText = `Awo emokralew! Yene ${ownerName} AI rep negn. Messagehin mastelalef echilalew.`;
    } else if (msg.includes("min new") || msg.includes("tadiya")) {
      draftText = `Dehna new bro! Hulu salam new. ${ownerName} ahun busy new gin melektek derrsohal.`;
    } else {
      draftText = `Eshi bro, melektek derrsohal. ${ownerName} ayto yagegnahal!`;
    }
  } else if (lang === "mixed") {
    draftText = `Selam! Thanks for reaching out. I'm ${ownerName}'s personal assistant. I've noted this and he'll follow up shortly!`;
  } else {
    if (msg.includes("hello") || msg.includes("hey") || msg.includes("hi")) {
      draftText = `Hey there! Doing well, thank you. I'm ${ownerName}'s personal AI assistant. Let me know what you need and I'll notify him!`;
    } else {
      draftText = `Thanks for the message! I've noted this for ${ownerName} and he will get back to you soon.`;
    }
  }

  return {
    draftText,
    detectedLanguage: lang,
    confidence: 0.9,
    recommendClarification,
    reasonForEscalation: null,
    provider: "mock_rule_engine",
  };
}
