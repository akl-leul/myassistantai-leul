"use client";

import { useEffect, useState, useCallback, Suspense } from "react";
import { useSearchParams } from "next/navigation";
import {
  Send,
  CheckCheck,
  Sparkles,
  RefreshCw,
  AlertCircle,
} from "lucide-react";
import { LanguageBadge } from "@/components/language-badge";
import { formatDate } from "@/lib/utils";

interface ConversationItem {
  id: string;
  contact_id: string;
  contact_name: string;
  contact_username: string | null;
  status: string;
  summary: string | null;
  last_message_at: string;
  unread_count: number;
  pending_draft_count: number;
}

interface MessageItem {
  id: string;
  direction: "incoming" | "outgoing";
  sender_type: "contact" | "owner" | "ai";
  body: string;
  detected_language: string | null;
  status: string;
  approval_status: string;
  draft_version: number;
  created_at: string;
  sent_at: string | null;
}

function ConversationsContent() {
  const searchParams = useSearchParams();
  const initialConvId = searchParams.get("id");

  const [conversations, setConversations] = useState<ConversationItem[]>([]);
  const [selectedConvId, setSelectedConvId] = useState<string | null>(initialConvId);
  const [messages, setMessages] = useState<MessageItem[]>([]);
  const [loadingConv, setLoadingConv] = useState(true);
  const [loadingMessages, setLoadingMessages] = useState(false);
  const [replyText, setReplyText] = useState("");
  const [sending, setSending] = useState(false);
  const [sendError, setSendError] = useState<string | null>(null);

  const loadConversations = useCallback(async () => {
    try {
      const res = await fetch("/api/conversations");
      const json = await res.json();
      if (json.ok && json.data) {
        setConversations(json.data);
        if (!selectedConvId && json.data.length > 0) {
          setSelectedConvId(json.data[0].id);
        }
      }
    } catch (err) {
      console.error(err);
    } finally {
      setLoadingConv(false);
    }
  }, [selectedConvId]);

  const loadMessages = useCallback(async (convId: string) => {
    setLoadingMessages(true);
    try {
      const res = await fetch(`/api/conversations/${convId}/messages`);
      const json = await res.json();
      if (json.ok && json.data) {
        setMessages(json.data.messages);
      }
    } catch (err) {
      console.error(err);
    } finally {
      setLoadingMessages(false);
    }
  }, []);

  useEffect(() => {
    loadConversations();
  }, [loadConversations]);

  useEffect(() => {
    if (selectedConvId) {
      loadMessages(selectedConvId);
    }
  }, [selectedConvId, loadMessages]);

  const handleSendMessage = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!replyText.trim() || !selectedConvId) return;

    setSending(true);
    setSendError(null);
    try {
      const res = await fetch(`/api/conversations/${selectedConvId}/messages`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ body: replyText.trim() }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Failed to send message");

      setReplyText("");
      loadMessages(selectedConvId);
      loadConversations();
    } catch (err: unknown) {
      setSendError(err instanceof Error ? err.message : String(err));
    } finally {
      setSending(false);
    }
  };

  const handleApproveDraft = async (draftId: string) => {
    try {
      const res = await fetch(`/api/drafts/${draftId}/approve`, {
        method: "POST",
      });
      if (res.ok && selectedConvId) {
        loadMessages(selectedConvId);
        loadConversations();
      }
    } catch (err) {
      console.error(err);
    }
  };

  const currentConv = conversations.find((c) => c.id === selectedConvId);

  return (
    <div className="bg-white rounded-2xl border border-neutral-200 shadow-xs overflow-hidden flex h-[calc(100vh-140px)]">
      {/* Conversations List (Left Pane) */}
      <div className="w-80 border-r border-neutral-200 flex flex-col bg-neutral-50/50">
        <div className="p-4 border-b border-neutral-200 flex items-center justify-between">
          <h2 className="font-semibold text-sm text-neutral-900">Conversations</h2>
          <button
            onClick={loadConversations}
            className="p-1 rounded hover:bg-neutral-200 text-neutral-500"
            title="Refresh"
          >
            <RefreshCw className="w-3.5 h-3.5" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto divide-y divide-neutral-100">
          {loadingConv ? (
            <p className="text-xs text-neutral-400 p-4">Loading chats...</p>
          ) : conversations.length === 0 ? (
            <div className="p-6 text-center text-xs text-neutral-400">
              No conversations yet. Contacts who message @aileulbot will appear here.
            </div>
          ) : (
            conversations.map((c) => {
              const isSelected = c.id === selectedConvId;
              return (
                <button
                  key={c.id}
                  onClick={() => setSelectedConvId(c.id)}
                  className={`w-full text-left p-3.5 transition flex items-start gap-3 ${
                    isSelected ? "bg-white shadow-xs border-l-4 border-l-amber-500" : "hover:bg-neutral-100/60"
                  }`}
                >
                  <div className="w-8 h-8 rounded-full bg-neutral-200 text-neutral-700 flex items-center justify-center font-semibold text-xs shrink-0">
                    {c.contact_name.slice(0, 2).toUpperCase()}
                  </div>
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center justify-between">
                      <span className="font-medium text-xs text-neutral-900 truncate">
                        {c.contact_name}
                      </span>
                      <span className="text-[10px] text-neutral-400 shrink-0">
                        {formatDate(c.last_message_at)}
                      </span>
                    </div>
                    {c.contact_username && (
                      <p className="text-[11px] text-neutral-400 font-mono truncate">
                        @{c.contact_username}
                      </p>
                    )}
                    {c.pending_draft_count > 0 && (
                      <span className="inline-block mt-1 px-2 py-0.5 rounded text-[10px] font-semibold bg-amber-100 text-amber-800">
                        Draft pending approval
                      </span>
                    )}
                  </div>
                </button>
              );
            })
          )}
        </div>
      </div>

      {/* Chat Stream (Right Pane) */}
      <div className="flex-1 flex flex-col min-w-0 bg-neutral-50/20">
        {currentConv ? (
          <>
            {/* Chat Header */}
            <div className="px-6 py-3.5 border-b border-neutral-200 bg-white flex items-center justify-between">
              <div className="flex items-center gap-3">
                <div className="w-8 h-8 rounded-full bg-neutral-200 text-neutral-800 flex items-center justify-center font-bold text-xs">
                  {currentConv.contact_name.slice(0, 2).toUpperCase()}
                </div>
                <div>
                  <h3 className="font-semibold text-sm text-neutral-900">
                    {currentConv.contact_name}
                  </h3>
                  {currentConv.contact_username && (
                    <span className="text-xs text-neutral-500 font-mono">
                      @{currentConv.contact_username}
                    </span>
                  )}
                </div>
              </div>
            </div>

            {/* Message Stream */}
            <div className="flex-1 overflow-y-auto p-6 space-y-4">
              {loadingMessages ? (
                <p className="text-xs text-neutral-400 text-center py-6">Loading messages...</p>
              ) : messages.length === 0 ? (
                <p className="text-xs text-neutral-400 text-center py-6">No messages in this chat yet.</p>
              ) : (
                messages.map((m) => {
                  const isIncoming = m.direction === "incoming";
                  const isDraft = m.status === "pending_approval";

                  return (
                    <div
                      key={m.id}
                      className={`flex flex-col ${
                        isIncoming ? "items-start" : "items-end"
                      }`}
                    >
                      <div
                        className={`max-w-md p-3.5 rounded-2xl text-xs leading-relaxed ${
                          isIncoming
                            ? "bg-white border border-neutral-200 text-neutral-900 rounded-bl-xs shadow-xs"
                            : isDraft
                            ? "bg-amber-50 border border-amber-300 text-amber-950 rounded-br-xs shadow-xs"
                            : "bg-neutral-900 text-white rounded-br-xs shadow-xs"
                        }`}
                      >
                        {/* Draft indicator */}
                        {isDraft && (
                          <div className="flex items-center justify-between gap-2 pb-2 mb-2 border-b border-amber-200/60 text-[11px] font-semibold text-amber-700">
                            <span className="flex items-center gap-1">
                              <Sparkles className="w-3 h-3" />
                              AI Draft Proposal
                            </span>
                            <button
                              onClick={() => handleApproveDraft(m.id)}
                              className="px-2 py-0.5 rounded bg-emerald-600 text-white hover:bg-emerald-700 font-medium"
                            >
                              Approve & Send
                            </button>
                          </div>
                        )}

                        <p className="font-sans whitespace-pre-wrap">{m.body}</p>

                        <div className="mt-2 pt-1 flex items-center justify-between gap-3 text-[10px] text-neutral-400 border-t border-neutral-100/30">
                          <LanguageBadge language={m.detected_language} />
                          <div className="flex items-center gap-1">
                            <span>{formatDate(m.created_at)}</span>
                            {m.status === "sent" && (
                              <CheckCheck className="w-3 h-3 text-emerald-500" />
                            )}
                          </div>
                        </div>
                      </div>
                    </div>
                  );
                })
              )}
            </div>

            {/* Compose & Send Box */}
            <form
              onSubmit={handleSendMessage}
              className="p-4 bg-white border-t border-neutral-200"
            >
              {sendError && (
                <div className="mb-3 p-2 bg-red-50 text-red-700 text-xs rounded-lg flex items-center gap-2">
                  <AlertCircle className="w-3.5 h-3.5" />
                  <span>{sendError}</span>
                </div>
              )}
              <div className="flex items-center gap-2">
                <input
                  type="text"
                  placeholder="Type an official message directly to contact (Amharic or English)..."
                  value={replyText}
                  onChange={(e) => setReplyText(e.target.value)}
                  className="flex-1 p-2.5 px-3 rounded-xl border border-neutral-300 text-xs text-neutral-900 focus:outline-none focus:ring-1 focus:ring-neutral-400"
                />
                <button
                  type="submit"
                  disabled={sending || !replyText.trim()}
                  className="px-4 py-2.5 bg-neutral-900 text-white rounded-xl text-xs font-semibold hover:bg-neutral-800 transition disabled:opacity-50 flex items-center gap-1.5"
                >
                  <Send className="w-3.5 h-3.5" />
                  <span>{sending ? "Sending..." : "Send"}</span>
                </button>
              </div>
            </form>
          </>
        ) : (
          <div className="flex-1 flex items-center justify-center text-xs text-neutral-400">
            Select a conversation on the left to view messages
          </div>
        )}
      </div>
    </div>
  );
}

export default function ConversationsPage() {
  return (
    <Suspense fallback={<div className="p-6 text-xs text-neutral-500">Loading conversation...</div>}>
      <ConversationsContent />
    </Suspense>
  );
}
