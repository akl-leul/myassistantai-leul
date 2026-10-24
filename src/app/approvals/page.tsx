"use client";

import { useEffect, useState, useCallback } from "react";
import { DraftCard } from "@/components/draft-card";
import { CheckCircle2, RefreshCw, Filter } from "lucide-react";

interface PendingDraft {
  id: string;
  conversation_id: string;
  contact_id: string;
  contact_name: string;
  contact_username: string | null;
  body: string;
  detected_language: string | null;
  draft_version: number;
  created_at: string;
  incoming_message_body?: string;
}

export default function PendingApprovalsPage() {
  const [drafts, setDrafts] = useState<PendingDraft[]>([]);
  const [loading, setLoading] = useState(true);
  const [languageFilter, setLanguageFilter] = useState<string>("all");
  const [searchFilter, setSearchFilter] = useState<string>("");

  const loadDrafts = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch("/api/drafts/pending");
      const json = await res.json();
      if (json.ok && json.data) {
        setDrafts(json.data);
      }
    } catch (err) {
      console.error(err);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadDrafts();
    const timer = setInterval(loadDrafts, 10000);
    return () => clearInterval(timer);
  }, [loadDrafts]);

  const filtered = drafts.filter((d) => {
    if (languageFilter !== "all" && d.detected_language !== languageFilter) {
      return false;
    }
    if (searchFilter) {
      const q = searchFilter.toLowerCase();
      const matchName = d.contact_name.toLowerCase().includes(q);
      const matchBody = d.body.toLowerCase().includes(q);
      const matchIncoming = (d.incoming_message_body || "").toLowerCase().includes(q);
      return matchName || matchBody || matchIncoming;
    }
    return true;
  });

  return (
    <div className="space-y-6">
      {/* Page Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2">
            <h1 className="text-xl font-bold text-neutral-900 tracking-tight">
              Pending Approvals
            </h1>
            <span className="px-2.5 py-0.5 rounded-full text-xs font-semibold bg-amber-100 text-amber-800">
              {drafts.length} Awaiting Review
            </span>
          </div>
          <p className="text-xs text-neutral-500 mt-1">
            Review, edit, or reject proposed AI replies. Nothing is delivered to Telegram until you click Approve.
          </p>
        </div>

        <button
          onClick={loadDrafts}
          disabled={loading}
          className="inline-flex items-center gap-2 px-3 py-2 rounded-xl text-xs font-semibold bg-white border border-neutral-300 text-neutral-700 hover:bg-neutral-50 transition shadow-xs disabled:opacity-50"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${loading ? "animate-spin text-amber-600" : ""}`} />
          <span>Refresh Queue</span>
        </button>
      </div>

      {/* Filter Bar */}
      <div className="bg-white p-4 rounded-xl border border-neutral-200 shadow-xs flex flex-col sm:flex-row items-center justify-between gap-3 text-xs">
        <div className="flex items-center gap-2 w-full sm:w-auto">
          <Filter className="w-3.5 h-3.5 text-neutral-400" />
          <span className="font-medium text-neutral-600">Language:</span>
          <select
            value={languageFilter}
            onChange={(e) => setLanguageFilter(e.target.value)}
            className="p-1.5 rounded-lg border border-neutral-300 bg-white text-neutral-800 text-xs focus:ring-1 focus:ring-neutral-400"
          >
            <option value="all">All Languages</option>
            <option value="amharic_ethiopic">🇪🇹 አማርኛ (Ethiopic)</option>
            <option value="amharic_latin">🔤 Amharic (Latin)</option>
            <option value="english">🇬🇧 English</option>
            <option value="mixed">🌐 Mixed</option>
          </select>
        </div>

        <input
          type="text"
          placeholder="Filter by contact or text..."
          value={searchFilter}
          onChange={(e) => setSearchFilter(e.target.value)}
          className="w-full sm:w-64 p-1.5 px-3 rounded-lg border border-neutral-300 text-xs text-neutral-800 focus:outline-none focus:ring-1 focus:ring-neutral-400"
        />
      </div>

      {/* Drafts List */}
      {loading && drafts.length === 0 ? (
        <div className="bg-white p-12 rounded-xl border border-neutral-200 text-center space-y-3">
          <RefreshCw className="w-6 h-6 animate-spin text-neutral-400 mx-auto" />
          <p className="text-xs text-neutral-500 font-medium">Loading pending drafts...</p>
        </div>
      ) : filtered.length === 0 ? (
        <div className="bg-white p-16 rounded-xl border border-neutral-200 text-center space-y-3">
          <div className="w-12 h-12 rounded-full bg-emerald-100 text-emerald-600 flex items-center justify-center mx-auto">
            <CheckCircle2 className="w-6 h-6" />
          </div>
          <h3 className="text-base font-semibold text-neutral-900">All caught up!</h3>
          <p className="text-xs text-neutral-500 max-w-md mx-auto leading-relaxed">
            There are no pending draft replies waiting for approval. When contacts message{" "}
            <strong>@aileulbot</strong> on Telegram, the AI will generate drafts and display them here.
          </p>
        </div>
      ) : (
        <div className="space-y-4">
          {filtered.map((draft) => (
            <DraftCard key={draft.id} draft={draft} onActionComplete={loadDrafts} />
          ))}
        </div>
      )}
    </div>
  );
}
