"use client";

import { useEffect, useState } from "react";
import { Save, BookOpen } from "lucide-react";

export default function LanguagePage() {
  const [defaultLanguage, setDefaultLanguage] = useState("auto");
  const [matchIncoming, setMatchIncoming] = useState(true);
  const [preferTransliteration, setPreferTransliteration] = useState(true);
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(false);

  useEffect(() => {
    fetch("/api/assistant/settings")
      .then((r) => r.json())
      .then((data) => {
        if (data.ok && data.data?.settings) {
          setDefaultLanguage(data.data.settings.default_language || "auto");
        }
      });
  }, []);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setSaved(false);
    try {
      const res = await fetch("/api/assistant/settings", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          default_language: defaultLanguage,
        }),
      });
      if (res.ok) {
        setSaved(true);
        setTimeout(() => setSaved(false), 3000);
      }
    } catch (err) {
      console.error(err);
    } finally {
      setSaving(false);
    }
  };

  const samplePatterns = [
    {
      type: "Ethiopic Script",
      example: "እንዴት ነህ? ሰላም ነው?",
      behavior: "Replies in natural Ethiopic Amharic with appropriate greetings.",
    },
    {
      type: "Latin Transliteration",
      example: "Endet neh bro? Eshi min new?",
      behavior: "Understands phonetic spelling and replies in natural Latin-script Amharic without translating unnecessarily.",
    },
    {
      type: "English",
      example: "Hey Leul, are you free for a call?",
      behavior: "Replies in clean conversational English matching the sender's tone.",
    },
    {
      type: "Mixed Code-Switching",
      example: "Yene fikir, how was your day? Tadiya!",
      behavior: "Handles mixed Ethiopian-English expressions smoothly.",
    },
  ];

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-xl font-bold text-neutral-900 tracking-tight">
          Language & Ethiopian Conversational Intelligence
        </h1>
        <p className="text-xs text-neutral-500 mt-1">
          Configure how the assistant processes Amharic, transliterated Amharic, English, and Ethiopian code-switching.
        </p>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Settings Card */}
        <form
          onSubmit={handleSave}
          className="lg:col-span-1 bg-white p-6 rounded-2xl border border-neutral-200 shadow-xs space-y-4 text-xs"
        >
          <div className="flex items-center justify-between pb-3 border-b border-neutral-100">
            <h2 className="font-bold text-sm text-neutral-900">Language Policy</h2>
            {saved && <span className="text-emerald-600 font-semibold">Saved!</span>}
          </div>

          <div>
            <label className="block font-medium text-neutral-700 mb-1">
              Global Default Language
            </label>
            <select
              value={defaultLanguage}
              onChange={(e) => setDefaultLanguage(e.target.value)}
              className="w-full p-2.5 rounded-lg border border-neutral-300 bg-white text-neutral-900 text-xs"
            >
              <option value="auto">Auto (Match incoming message style)</option>
              <option value="amharic_ethiopic">Amharic in Ethiopic Script (አማርኛ)</option>
              <option value="amharic_latin">Amharic Latin Transliteration</option>
              <option value="english">English</option>
              <option value="mixed">Mixed (Amharic & English)</option>
            </select>
            <p className="text-[11px] text-neutral-400 mt-1.5 leading-relaxed">
              When &ldquo;Auto&rdquo; is selected, the assistant dynamically mirrors the script and slang used by the sender.
            </p>
          </div>

          <div className="space-y-3 pt-2 border-t border-neutral-100">
            <label className="flex items-start gap-2.5 cursor-pointer">
              <input
                type="checkbox"
                checked={matchIncoming}
                onChange={(e) => setMatchIncoming(e.target.checked)}
                className="mt-0.5 rounded text-neutral-900 focus:ring-0"
              />
              <span className="text-neutral-700 leading-tight">
                <strong>Automatic Script Matching:</strong> If incoming is Ethiopic, reply in Ethiopic. If Latin transliteration, reply in Latin transliteration.
              </span>
            </label>

            <label className="flex items-start gap-2.5 cursor-pointer">
              <input
                type="checkbox"
                checked={preferTransliteration}
                onChange={(e) => setPreferTransliteration(e.target.checked)}
                className="mt-0.5 rounded text-neutral-900 focus:ring-0"
              />
              <span className="text-neutral-700 leading-tight">
                <strong>Informal Transliteration Robustness:</strong> Tolerate spelling variants (e.g., &ldquo;endet neh&rdquo; vs &ldquo;indet neh&rdquo;, &ldquo;eshi&rdquo; vs &ldquo;ishi&rdquo;).
              </span>
            </label>
          </div>

          <div className="pt-2">
            <button
              type="submit"
              disabled={saving}
              className="w-full py-2 bg-neutral-900 text-white rounded-xl font-semibold hover:bg-neutral-800 transition disabled:opacity-50 flex items-center justify-center gap-1.5"
            >
              <Save className="w-3.5 h-3.5" />
              <span>{saving ? "Saving..." : "Save Language Preferences"}</span>
            </button>
          </div>
        </form>

        {/* Intelligence Reference Patterns */}
        <div className="lg:col-span-2 bg-white p-6 rounded-2xl border border-neutral-200 shadow-xs space-y-4 text-xs">
          <div className="flex items-center gap-2 pb-3 border-b border-neutral-100">
            <BookOpen className="w-4 h-4 text-blue-600" />
            <h2 className="font-bold text-sm text-neutral-900">Supported Communication Modes</h2>
          </div>

          <p className="text-neutral-500 leading-relaxed">
            Unlike simple keyword bots, the AI engine interprets the full cultural context and conversational flow:
          </p>

          <div className="space-y-3">
            {samplePatterns.map((pat, idx) => (
              <div key={idx} className="p-3.5 rounded-xl bg-neutral-50 border border-neutral-200 space-y-1">
                <div className="flex items-center justify-between">
                  <span className="font-semibold text-neutral-900">{pat.type}</span>
                  <span className="font-mono text-neutral-600 bg-white px-2 py-0.5 rounded border border-neutral-200 text-[11px]">
                    &ldquo;{pat.example}&rdquo;
                  </span>
                </div>
                <p className="text-neutral-500 leading-relaxed text-[11px]">{pat.behavior}</p>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
