import { LanguagePreference, Message, PersonalityConfig } from "../db/types";

export interface LanguageDetectionResult {
  detectedLanguage: 'amharic_ethiopic' | 'amharic_latin' | 'english' | 'mixed';
  confidence: number;
  hasEthiopicScript: boolean;
  hasAmharicTransliteration: boolean;
  hasEnglish: boolean;
}

export interface GenerateReplyInput {
  incomingMessage: string;
  conversationHistory: Message[];
  contactName: string;
  contactRelationship?: string | null;
  languagePreference?: LanguagePreference;
  personalityConfig?: PersonalityConfig;
  replyRules?: Record<string, unknown>;
}

export interface ReplyDraft {
  draftText: string;
  detectedLanguage: 'amharic_ethiopic' | 'amharic_latin' | 'english' | 'mixed';
  confidence: number;
  reasonForEscalation?: string | null;
  recommendClarification: boolean;
  provider: string;
}
