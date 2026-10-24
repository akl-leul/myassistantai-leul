"use client";

import { useState } from "react";
import {
  X,
  Edit2,
  RotateCw,
  MessageSquare,
  Clock,
  Sparkles,
  Send,
  AlertCircle,
} from "lucide-react";
import { LanguageBadge } from "./language-badge";
import { formatDate } from "@/lib/utils";
import Link from "next/link";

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

interface DraftCardProps {
  draft: PendingDraft;
  onActionComplete: () => void;
}

export function DraftCard({ draft, onActionComplete }: DraftCardProps) {
  const [isEditing, setIsEditing] = useState(false);
  const [editText, setEditText] = useState(draft.body);
  const [loadingAction, setLoadingAction] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const handleApprove = async () => {
    setLoadingAction("approve");
    setError(null);
    try {
      // If user edited the text before approving, save the edit first
      if (isEditing && editText !== draft.body) {
        const patchRes = await fetch(`/api/drafts/${draft.id}`, {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ body: editText }),
        });
        if (!patchRes.ok) throw new Error("Failed to save edited draft");
      }

      const res = await fetch(`/api/drafts/${draft.id}/approve`, {
        method: "POST",
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Failed to approve draft");

      onActionComplete();
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setLoadingAction(null);
    }
  };

  const handleReject = async () => {
    setLoadingAction("reject");
    setError(null);
    try {
      const res = await fetch(`/api/drafts/${draft.id}/reject`, {
        method: "POST",
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Failed to reject draft");

      onActionComplete();
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setLoadingAction(null);
    }
  };

  const handleRegenerate = async () => {
    setLoadingAction("regenerate");
    setError(null);
    try {
      const res = await fetch(`/api/drafts/${draft.id}/regenerate`, {
        method: "POST",
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Failed to regenerate draft");

      onActionComplete();
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setLoadingAction(null);
    }
  };

  return (
    <div className="bg-white rounded-xl border border-neutral-200 shadow-xs overflow-hidden transition hover:border-neutral-300">
      {/* Card Header */}
      <div className="px-5 py-3.5 bg-neutral-50/80 border-b border-neutral-200 flex items-center justify-between">
        <div className="flex items-center gap-3">
          <div className="w-8 h-8 rounded-full bg-neutral-200 text-neutral-700 flex items-center justify-center font-semibold text-xs">
            {draft.contact_name.slice(0, 2).toUpperCase()}
          </div>
          <div>
            <div className="flex items-center gap-2">
              <span className="font-semibold text-sm text-neutral-900">
                {draft.contact_name}
              </span>
              {draft.contact_username && (
                <span className="text-xs text-neutral-500 font-mono">
                  @{draft.contact_username}
                </span>
              )}
            </div>
            <div className="flex items-center gap-2 text-[11px] text-neutral-400">
              <Clock className="w-3 h-3" />
              <span>Received {formatDate(draft.created_at)}</span>
            </div>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <LanguageBadge language={draft.detected_language} />
          <span className="px-2 py-0.5 rounded text-[11px] font-mono bg-neutral-200 text-neutral-700">
            v{draft.draft_version}
          </span>
        </div>
      </div>

      {/* Card Body */}
      <div className="p-5 space-y-4">
        {error && (
          <div className="p-3 rounded-lg bg-red-50 border border-red-200 text-red-700 text-xs flex items-center gap-2">
            <AlertCircle className="w-4 h-4 shrink-0" />
            <span>{error}</span>
          </div>
        )}

        {/* Incoming Message Bubble */}
        <div className="space-y-1.5">
          <div className="text-[11px] font-semibold text-neutral-400 tracking-wider uppercase">
            Incoming Telegram Message
          </div>
          <div className="p-3.5 rounded-lg bg-neutral-100 text-neutral-800 text-sm border border-neutral-200/60 leading-relaxed font-sans">
            &ldquo;{draft.incoming_message_body || "..."}&rdquo;
          </div>
        </div>

        {/* Proposed AI Reply Bubble */}
        <div className="space-y-1.5">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-1.5 text-[11px] font-semibold text-amber-600 tracking-wider uppercase">
              <Sparkles className="w-3.5 h-3.5 text-amber-500" />
              <span>Proposed AI Response (Draft)</span>
            </div>
            {!isEditing && (
              <button
                onClick={() => setIsEditing(true)}
                className="text-xs text-neutral-500 hover:text-neutral-800 flex items-center gap-1 font-medium"
              >
                <Edit2 className="w-3 h-3" />
                <span>Edit text</span>
              </button>
            )}
          </div>

          {isEditing ? (
            <div className="space-y-2">
              <textarea
                value={editText}
                onChange={(e) => setEditText(e.target.value)}
                rows={3}
                className="w-full p-3 rounded-lg border border-amber-300 focus:border-amber-500 focus:ring-1 focus:ring-amber-500 text-sm text-neutral-900 bg-amber-50/20"
                placeholder="Edit draft response..."
              />
              <div className="flex justify-end gap-2">
                <button
                  onClick={() => {
                    setEditText(draft.body);
                    setIsEditing(false);
                  }}
                  className="px-2.5 py-1 text-xs font-medium text-neutral-600 hover:text-neutral-800"
                >
                  Cancel
                </button>
                <button
                  onClick={() => setIsEditing(false)}
                  className="px-3 py-1 text-xs font-medium bg-neutral-900 text-white rounded-md hover:bg-neutral-800"
                >
                  Keep changes
                </button>
              </div>
            </div>
          ) : (
            <div className="p-3.5 rounded-lg bg-amber-50/60 border border-amber-200 text-neutral-900 text-sm leading-relaxed font-sans">
              {draft.body}
            </div>
          )}
        </div>
      </div>

      {/* Card Actions Footer */}
      <div className="px-5 py-3 bg-neutral-50 border-t border-neutral-200 flex items-center justify-between">
        <Link
          href={`/conversations?id=${draft.conversation_id}`}
          className="inline-flex items-center gap-1.5 text-xs text-neutral-600 hover:text-neutral-900 font-medium"
        >
          <MessageSquare className="w-3.5 h-3.5" />
          <span>Full Chat History</span>
        </Link>

        <div className="flex items-center gap-2">
          {/* Reject */}
          <button
            onClick={handleReject}
            disabled={loadingAction !== null}
            className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg text-xs font-medium text-red-700 bg-white border border-red-200 hover:bg-red-50 transition disabled:opacity-50"
          >
            <X className="w-3.5 h-3.5" />
            <span>Reject</span>
          </button>

          {/* Regenerate */}
          <button
            onClick={handleRegenerate}
            disabled={loadingAction !== null}
            className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg text-xs font-medium text-neutral-700 bg-white border border-neutral-300 hover:bg-neutral-100 transition disabled:opacity-50"
          >
            <RotateCw className={`w-3.5 h-3.5 ${loadingAction === "regenerate" ? "animate-spin" : ""}`} />
            <span>Regenerate</span>
          </button>

          {/* Approve and Send */}
          <button
            onClick={handleApprove}
            disabled={loadingAction !== null}
            className="inline-flex items-center gap-1.5 px-4 py-1.5 rounded-lg text-xs font-semibold text-white bg-emerald-600 hover:bg-emerald-700 transition shadow-xs disabled:opacity-50"
          >
            {loadingAction === "approve" ? (
              <RotateCw className="w-3.5 h-3.5 animate-spin" />
            ) : (
              <Send className="w-3.5 h-3.5" />
            )}
            <span>Approve & Send</span>
          </button>
        </div>
      </div>
    </div>
  );
}
