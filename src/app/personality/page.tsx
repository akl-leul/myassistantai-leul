"use client";

import { useEffect, useState } from "react";
import { Sparkles, Save, Play } from "lucide-react";
import { LanguageBadge } from "@/components/language-badge";

interface PersonalityConfig {
  assistant_name: string;
  owner_display_name: string;
  communication_style: "casual" | "balanced" | "formal";
  formality: number;
  humor: number;
  emoji_frequency: "none" | "rare" | "moderate" | "frequent";
  typical_response_length: "concise" | "balanced" | "detailed";
  common_expressions: string[];
  preferred_greetings: string[];
  expressions_to_avoid: string[];
  allowed_topics: string[];
  sensitive_topics: string[];
  transparency_wording: string;
  unfamiliar_questions_action: "express_uncertainty" | "ask_clarification" | "defer_to_owner";
}

export default function PersonalityPage() {
  const [config, setConfig] = useState<PersonalityConfig | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [savedSuccess, setSavedSuccess] = useState(false);

  // Sandbox State
  const [sandboxInput, setSandboxInput] = useState("Endet neh bro? Are you free this afternoon?");
  const [sandboxLang, setSandboxLang] = useState("auto");
  const [simulating, setSimulating] = useState(false);
  const [simulationResult, setSimulationResult] = useState<{
    draftText: string;
    detectedLanguage: string;
    confidence: number;
    provider: string;
  } | null>(null);

  useEffect(() => {
    fetch("/api/assistant/settings")
      .then((r) => r.json())
      .then((data) => {
        if (data.ok && data.data?.settings?.personality_config) {
          setConfig(data.data.settings.personality_config);
        }
      })
      .finally(() => setLoading(false));
  }, []);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!config) return;

    setSaving(true);
    setSavedSuccess(false);
    try {
      const res = await fetch("/api/assistant/settings", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          personality_config: JSON.stringify(config),
        }),
      });
      if (res.ok) {
        setSavedSuccess(true);
        setTimeout(() => setSavedSuccess(false), 3000);
      }
    } catch (err) {
      console.error(err);
    } finally {
      setSaving(false);
    }
  };

  const handleSimulate = async () => {
    if (!sandboxInput.trim()) return;
    setSimulating(true);
    try {
      const res = await fetch("/api/ai/test", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          message: sandboxInput,
          language_preference: sandboxLang,
        }),
      });
      const data = await res.json();
      if (data.ok && data.data) {
        setSimulationResult(data.data);
      }
    } catch (err) {
      console.error(err);
    } finally {
      setSimulating(false);
    }
  };

  if (loading || !config) {
    return <div className="p-8 text-xs text-neutral-400">Loading personality configuration...</div>;
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-xl font-bold text-neutral-900 tracking-tight">
          AI Personality & Sandbox
        </h1>
        <p className="text-xs text-neutral-500 mt-1">
          Customize how your personal AI assistant communicates, its tone, Amharic style, and test responses safely.
        </p>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Left Column: Personality Configuration Form */}
        <form onSubmit={handleSave} className="bg-white p-6 rounded-2xl border border-neutral-200 shadow-xs space-y-4 text-xs">
          <div className="flex items-center justify-between pb-3 border-b border-neutral-100">
            <h2 className="font-bold text-sm text-neutral-900">Persona & Tone Settings</h2>
            {savedSuccess && (
              <span className="text-emerald-600 font-semibold text-xs">Saved successfully!</span>
            )}
          </div>

          <div className="grid grid-cols-2 gap-4">
            <div>
              <label className="block font-medium text-neutral-700 mb-1">Owner Display Name</label>
              <input
                type="text"
                value={config.owner_display_name}
                onChange={(e) => setConfig({ ...config, owner_display_name: e.target.value })}
                className="w-full p-2 rounded-lg border border-neutral-300 text-neutral-900"
              />
            </div>
            <div>
              <label className="block font-medium text-neutral-700 mb-1">Assistant Name</label>
              <input
                type="text"
                value={config.assistant_name}
                onChange={(e) => setConfig({ ...config, assistant_name: e.target.value })}
                className="w-full p-2 rounded-lg border border-neutral-300 text-neutral-900"
              />
            </div>
          </div>

          <div className="grid grid-cols-2 gap-4">
            <div>
              <label className="block font-medium text-neutral-700 mb-1">Communication Style</label>
              <select
                value={config.communication_style}
                onChange={(e) =>
                  setConfig({ ...config, communication_style: e.target.value as "casual" | "balanced" | "formal" })
                }
                className="w-full p-2 rounded-lg border border-neutral-300 bg-white text-neutral-900"
              >
                <option value="casual">Casual (Friendly, conversational)</option>
                <option value="balanced">Balanced</option>
                <option value="formal">Formal</option>
              </select>
            </div>
            <div>
              <label className="block font-medium text-neutral-700 mb-1">Emoji Frequency</label>
              <select
                value={config.emoji_frequency}
                onChange={(e) =>
                  setConfig({ ...config, emoji_frequency: e.target.value as "none" | "rare" | "moderate" | "frequent" })
                }
                className="w-full p-2 rounded-lg border border-neutral-300 bg-white text-neutral-900"
              >
                <option value="moderate">Moderate (Natural chat)</option>
                <option value="rare">Rare</option>
                <option value="frequent">Frequent</option>
                <option value="none">None</option>
              </select>
            </div>
          </div>

          <div>
            <label className="block font-medium text-neutral-700 mb-1">
              Preferred Greetings (comma-separated)
            </label>
            <input
              type="text"
              value={config.preferred_greetings.join(", ")}
              onChange={(e) =>
                setConfig({
                  ...config,
                  preferred_greetings: e.target.value.split(",").map((s) => s.trim()).filter(Boolean),
                })
              }
              className="w-full p-2 rounded-lg border border-neutral-300 text-neutral-900"
              placeholder="Selam, Endet neh?, Hey!"
            />
          </div>

          <div>
            <label className="block font-medium text-neutral-700 mb-1">
              Common Expressions & Ethiopian Slang (comma-separated)
            </label>
            <input
              type="text"
              value={config.common_expressions.join(", ")}
              onChange={(e) =>
                setConfig({
                  ...config,
                  common_expressions: e.target.value.split(",").map((s) => s.trim()).filter(Boolean),
                })
              }
              className="w-full p-2 rounded-lg border border-neutral-300 text-neutral-900"
              placeholder="Eshi, Betam tiru, Ayzohe, Thanks bro"
            />
          </div>

          <div>
            <label className="block font-medium text-neutral-700 mb-1">
              Forbidden Expressions to Avoid
            </label>
            <input
              type="text"
              value={config.expressions_to_avoid.join(", ")}
              onChange={(e) =>
                setConfig({
                  ...config,
                  expressions_to_avoid: e.target.value.split(",").map((s) => s.trim()).filter(Boolean),
                })
              }
              className="w-full p-2 rounded-lg border border-neutral-300 text-neutral-900"
              placeholder="As an AI language model, Certainly, I hope this finds you well"
            />
          </div>

          <div>
            <label className="block font-medium text-neutral-700 mb-1">
              Transparency Wording (When asked if AI)
            </label>
            <textarea
              rows={2}
              value={config.transparency_wording}
              onChange={(e) => setConfig({ ...config, transparency_wording: e.target.value })}
              className="w-full p-2 rounded-lg border border-neutral-300 text-neutral-900"
            />
          </div>

          <div className="pt-2">
            <button
              type="submit"
              disabled={saving}
              className="px-4 py-2 bg-neutral-900 text-white rounded-xl font-semibold hover:bg-neutral-800 transition disabled:opacity-50 flex items-center gap-1.5"
            >
              <Save className="w-3.5 h-3.5" />
              <span>{saving ? "Saving..." : "Save Personality"}</span>
            </button>
          </div>
        </form>

        {/* Right Column: Interactive Test Sandbox */}
        <div className="bg-white p-6 rounded-2xl border border-neutral-200 shadow-xs space-y-4 text-xs flex flex-col">
          <div className="flex items-center gap-2 pb-3 border-b border-neutral-100">
            <Sparkles className="w-4 h-4 text-amber-500" />
            <h2 className="font-bold text-sm text-neutral-900">Interactive Test Sandbox</h2>
          </div>

          <p className="text-neutral-500 leading-relaxed">
            Test how the AI assistant interprets Amharic (Ethiopic script or Latin transliteration), English, or mixed slang before anything touches Telegram.
          </p>

          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <label className="font-medium text-neutral-700">Sample Incoming Message</label>
              <div className="flex gap-1.5">
                <button
                  type="button"
                  onClick={() => setSandboxInput("Endet neh? Ahun temechehal?")}
                  className="px-2 py-0.5 rounded bg-neutral-100 text-neutral-600 hover:bg-neutral-200 text-[10px]"
                >
                  Latin Amharic
                </button>
                <button
                  type="button"
                  onClick={() => setSandboxInput("እንዴት ነህ? ዛሬ እንገናኝ?")}
                  className="px-2 py-0.5 rounded bg-neutral-100 text-neutral-600 hover:bg-neutral-200 text-[10px]"
                >
                  Ethiopic
                </button>
                <button
                  type="button"
                  onClick={() => setSandboxInput("Hey man, are you free today?")}
                  className="px-2 py-0.5 rounded bg-neutral-100 text-neutral-600 hover:bg-neutral-200 text-[10px]"
                >
                  English
                </button>
              </div>
            </div>

            <textarea
              rows={3}
              value={sandboxInput}
              onChange={(e) => setSandboxInput(e.target.value)}
              className="w-full p-2.5 rounded-lg border border-neutral-300 text-neutral-900 focus:outline-none focus:ring-1 focus:ring-neutral-400"
              placeholder="Enter sample message in Amharic or English..."
            />
          </div>

          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <span className="text-neutral-500">Language preference:</span>
              <select
                value={sandboxLang}
                onChange={(e) => setSandboxLang(e.target.value)}
                className="p-1 rounded-md border border-neutral-300 bg-white text-neutral-800 text-xs"
              >
                <option value="auto">Auto-detect</option>
                <option value="amharic_latin">Amharic Latin</option>
                <option value="amharic_ethiopic">Amharic Ethiopic</option>
                <option value="english">English</option>
                <option value="mixed">Mixed</option>
              </select>
            </div>

            <button
              onClick={handleSimulate}
              disabled={simulating || !sandboxInput.trim()}
              className="px-4 py-2 bg-amber-500 hover:bg-amber-600 text-neutral-950 font-semibold rounded-xl transition flex items-center gap-1.5 disabled:opacity-50"
            >
              <Play className="w-3.5 h-3.5 fill-current" />
              <span>{simulating ? "Generating..." : "Simulate Draft"}</span>
            </button>
          </div>

          {/* Simulation Output Area */}
          <div className="flex-1 mt-3 p-4 rounded-xl bg-neutral-50 border border-neutral-200 space-y-3">
            <div className="flex items-center justify-between">
              <span className="font-semibold text-neutral-500 uppercase tracking-wider text-[10px]">
                Simulation Result (Safe Preview)
              </span>
              {simulationResult && (
                <LanguageBadge language={simulationResult.detectedLanguage} />
              )}
            </div>

            {simulationResult ? (
              <div className="space-y-2">
                <div className="p-3 bg-white rounded-lg border border-neutral-200 text-neutral-900 leading-relaxed font-sans text-xs">
                  {simulationResult.draftText}
                </div>
                <div className="flex items-center justify-between text-[11px] text-neutral-400">
                  <span>Confidence: {(simulationResult.confidence * 100).toFixed(0)}%</span>
                  <span className="font-mono text-[10px]">{simulationResult.provider}</span>
                </div>
              </div>
            ) : (
              <p className="text-neutral-400 text-center py-6">
                Click &ldquo;Simulate Draft&rdquo; to preview how the AI will respond without sending any message.
              </p>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
