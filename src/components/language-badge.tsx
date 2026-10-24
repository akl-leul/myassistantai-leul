import React from "react";

interface LanguageBadgeProps {
  language?: string | null;
}

export function LanguageBadge({ language }: LanguageBadgeProps) {
  if (!language) return null;

  switch (language) {
    case "amharic_ethiopic":
      return (
        <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-medium bg-emerald-100 text-emerald-800 border border-emerald-200">
          <span>🇪🇹</span> አማርኛ (Ethiopic)
        </span>
      );
    case "amharic_latin":
      return (
        <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-medium bg-amber-100 text-amber-800 border border-amber-200">
          <span>🔤</span> Amharic (Latin)
        </span>
      );
    case "mixed":
      return (
        <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-medium bg-purple-100 text-purple-800 border border-purple-200">
          <span>🌐</span> Mixed (Amharic/English)
        </span>
      );
    case "english":
      return (
        <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-medium bg-blue-100 text-blue-800 border border-blue-200">
          <span>🇬🇧</span> English
        </span>
      );
    default:
      return (
        <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-medium bg-neutral-100 text-neutral-800 border border-neutral-200">
          {language}
        </span>
      );
  }
}
