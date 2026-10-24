"use client";

import { useEffect, useState, useCallback } from "react";
import {
  Users,
  Plus,
  Link as LinkIcon,
  CheckCircle,
  Clock,
  Trash2,
  Copy,
  ShieldCheck,
  AlertCircle,
} from "lucide-react";
import { LanguageBadge } from "@/components/language-badge";

interface ContactItem {
  id: string;
  display_name: string;
  telegram_username: string | null;
  telegram_user_id: string | null;
  registration_status: "pending" | "verified" | "rejected";
  identity_verified: number;
  contact_status: "active" | "muted" | "disabled" | "blocked";
  auto_reply_enabled?: number;
  language_preference: string;
  relationship_description: string | null;
  notes: string | null;
  created_at: string;
}

export default function ContactsPage() {
  const [contacts, setContacts] = useState<ContactItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [showAddModal, setShowAddModal] = useState(false);
  const [inviteModalData, setInviteModalData] = useState<{ link: string; name: string } | null>(null);
  const [copied, setCopied] = useState(false);

  // New Contact Form State
  const [displayName, setDisplayName] = useState("");
  const [telegramUsername, setTelegramUsername] = useState("");
  const [relationship, setRelationship] = useState("");
  const [languagePref, setLanguagePref] = useState("auto");
  const [autoReplyEnabled, setAutoReplyEnabled] = useState(true);
  const [formError, setFormError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const loadContacts = useCallback(async () => {
    try {
      const res = await fetch("/api/contacts");
      const json = await res.json();
      if (json.ok && json.data) {
        setContacts(json.data);
      }
    } catch (err) {
      console.error(err);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadContacts();
  }, [loadContacts]);

  const handleCreateContact = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!displayName.trim()) {
      setFormError("Display name is required");
      return;
    }

    setSubmitting(true);
    setFormError(null);
    try {
      const res = await fetch("/api/contacts", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          display_name: displayName.trim(),
          telegram_username: telegramUsername.trim() || undefined,
          relationship_description: relationship.trim() || undefined,
          language_preference: languagePref,
          contact_status: "active",
          auto_reply_enabled: autoReplyEnabled ? 1 : 0,
        }),
      });

      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Failed to create contact");

      setShowAddModal(false);
      setDisplayName("");
      setTelegramUsername("");
      setRelationship("");
      setAutoReplyEnabled(true);
      loadContacts();
    } catch (err: unknown) {
      setFormError(err instanceof Error ? err.message : String(err));
    } finally {
      setSubmitting(false);
    }
  };

  const handleToggleAutoReply = async (contact: ContactItem) => {
    const nextState = contact.auto_reply_enabled === 1 ? 0 : 1;
    try {
      await fetch(`/api/contacts/${contact.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ auto_reply_enabled: nextState }),
      });
      loadContacts();
    } catch (err) {
      console.error(err);
    }
  };

  const handleGenerateInvite = async (contact: ContactItem) => {
    try {
      const res = await fetch("/api/contacts/register-token", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ contact_id: contact.id }),
      });
      const data = await res.json();
      if (data.ok && data.data) {
        setInviteModalData({
          link: data.data.link,
          name: contact.display_name,
        });
      }
    } catch (err) {
      console.error(err);
    }
  };

  const handleDeleteContact = async (id: string) => {
    if (!confirm("Are you sure you want to delete this contact? Any pending drafts will be cancelled.")) {
      return;
    }
    try {
      await fetch(`/api/contacts/${id}`, { method: "DELETE" });
      loadContacts();
    } catch (err) {
      console.error(err);
    }
  };

  const copyToClipboard = (text: string) => {
    navigator.clipboard.writeText(text);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-xl font-bold text-neutral-900 tracking-tight">
            Contact Management
          </h1>
          <p className="text-xs text-neutral-500 mt-1">
            Control who can message @aileulbot and receive AI-generated drafts for your approval.
          </p>
        </div>

        <button
          onClick={() => setShowAddModal(true)}
          className="inline-flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-semibold bg-neutral-900 text-white hover:bg-neutral-800 transition shadow-xs"
        >
          <Plus className="w-4 h-4" />
          <span>Add Authorized Contact</span>
        </button>
      </div>

      {/* Contacts Table */}
      <div className="bg-white rounded-xl border border-neutral-200 shadow-xs overflow-hidden">
        {loading ? (
          <div className="p-12 text-center text-xs text-neutral-400">Loading contacts...</div>
        ) : contacts.length === 0 ? (
          <div className="p-16 text-center space-y-3">
            <Users className="w-8 h-8 text-neutral-300 mx-auto" />
            <h3 className="text-sm font-semibold text-neutral-900">No contacts registered yet</h3>
            <p className="text-xs text-neutral-500 max-w-sm mx-auto">
              Add your first contact and send them a secure Telegram registration link to start messaging.
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-neutral-50 border-b border-neutral-200 text-neutral-500 font-medium">
                <tr>
                  <th className="px-5 py-3">Contact</th>
                  <th className="px-4 py-3">Telegram Username / ID</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-4 py-3">Auto-Reply</th>
                  <th className="px-4 py-3">Language Preference</th>
                  <th className="px-4 py-3">Relationship</th>
                  <th className="px-4 py-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-neutral-100">
                {contacts.map((contact) => (
                  <tr key={contact.id} className="hover:bg-neutral-50/60 transition">
                    <td className="px-5 py-4">
                      <div className="flex items-center gap-3">
                        <div className="w-8 h-8 rounded-full bg-neutral-200 text-neutral-800 flex items-center justify-center font-bold text-xs shrink-0">
                          {contact.display_name.slice(0, 2).toUpperCase()}
                        </div>
                        <div>
                          <div className="font-semibold text-neutral-900">
                            {contact.display_name}
                          </div>
                          {contact.notes && (
                            <div className="text-[11px] text-neutral-400 truncate max-w-xs">
                              {contact.notes}
                            </div>
                          )}
                        </div>
                      </div>
                    </td>

                    <td className="px-4 py-4 font-mono text-[11px] text-neutral-600">
                      {contact.telegram_username ? `@${contact.telegram_username}` : "—"}
                      {contact.telegram_user_id && (
                        <span className="block text-[10px] text-neutral-400">
                          ID: {contact.telegram_user_id}
                        </span>
                      )}
                    </td>

                    <td className="px-4 py-4">
                      {contact.identity_verified === 1 ? (
                        <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-medium bg-emerald-100 text-emerald-800">
                          <CheckCircle className="w-3 h-3" />
                          Verified
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-medium bg-amber-100 text-amber-800">
                          <Clock className="w-3 h-3" />
                          Pending Registration
                        </span>
                      )}
                    </td>

                    <td className="px-4 py-4">
                      <button
                        type="button"
                        onClick={() => handleToggleAutoReply(contact)}
                        className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-semibold transition border cursor-pointer ${
                          contact.auto_reply_enabled === 1
                            ? "bg-emerald-50 text-emerald-800 border-emerald-200 hover:bg-emerald-100"
                            : "bg-neutral-100 text-neutral-600 border-neutral-200 hover:bg-neutral-200"
                        }`}
                        title="Click to toggle automatic AI replies for this contact"
                      >
                        <span
                          className={`w-2 h-2 rounded-full ${
                            contact.auto_reply_enabled === 1 ? "bg-emerald-500 animate-pulse" : "bg-neutral-400"
                          }`}
                        />
                        <span>{contact.auto_reply_enabled === 1 ? "⚡ Auto ON" : "⏸️ Manual"}</span>
                      </button>
                    </td>

                    <td className="px-4 py-4">
                      <LanguageBadge language={contact.language_preference} />
                    </td>

                    <td className="px-4 py-4 text-neutral-600">
                      {contact.relationship_description || "—"}
                    </td>

                    <td className="px-4 py-4 text-right space-x-2">
                      <button
                        onClick={() => handleGenerateInvite(contact)}
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-neutral-300 hover:bg-neutral-100 text-neutral-700 text-xs font-medium"
                        title="Generate expiring Telegram start link"
                      >
                        <LinkIcon className="w-3 h-3" />
                        <span>Invite Link</span>
                      </button>

                      <button
                        onClick={() => handleDeleteContact(contact.id)}
                        className="p-1.5 rounded-lg text-neutral-400 hover:text-red-600 hover:bg-red-50"
                        title="Delete contact"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Add Contact Modal */}
      {showAddModal && (
        <div className="fixed inset-0 bg-neutral-900/40 backdrop-blur-xs flex items-center justify-center z-50 p-4">
          <div className="bg-white rounded-2xl max-w-md w-full p-6 shadow-xl border border-neutral-200 space-y-4">
            <h3 className="font-bold text-base text-neutral-900">Add Authorized Contact</h3>
            <p className="text-xs text-neutral-500">
              Register a contact so the AI assistant can recognize their incoming messages and draft replies.
            </p>

            {formError && (
              <div className="p-3 bg-red-50 text-red-700 text-xs rounded-lg flex items-center gap-2">
                <AlertCircle className="w-3.5 h-3.5" />
                <span>{formError}</span>
              </div>
            )}

            <form onSubmit={handleCreateContact} className="space-y-3 text-xs">
              <div>
                <label className="block font-medium text-neutral-700 mb-1">Display Name *</label>
                <input
                  type="text"
                  required
                  placeholder="e.g. Abebe Kebede"
                  value={displayName}
                  onChange={(e) => setDisplayName(e.target.value)}
                  className="w-full p-2 rounded-lg border border-neutral-300 text-neutral-900 focus:outline-none focus:ring-1 focus:ring-neutral-400"
                />
              </div>

              <div>
                <label className="block font-medium text-neutral-700 mb-1">Telegram Username (optional)</label>
                <input
                  type="text"
                  placeholder="e.g. abebe_k (without @)"
                  value={telegramUsername}
                  onChange={(e) => setTelegramUsername(e.target.value)}
                  className="w-full p-2 rounded-lg border border-neutral-300 text-neutral-900 focus:outline-none focus:ring-1 focus:ring-neutral-400"
                />
              </div>

              <div>
                <label className="block font-medium text-neutral-700 mb-1">Relationship</label>
                <input
                  type="text"
                  placeholder="e.g. Close Friend, Client, Colleague"
                  value={relationship}
                  onChange={(e) => setRelationship(e.target.value)}
                  className="w-full p-2 rounded-lg border border-neutral-300 text-neutral-900 focus:outline-none focus:ring-1 focus:ring-neutral-400"
                />
              </div>

              <div>
                <label className="block font-medium text-neutral-700 mb-1">Language Preference</label>
                <select
                  value={languagePref}
                  onChange={(e) => setLanguagePref(e.target.value)}
                  className="w-full p-2 rounded-lg border border-neutral-300 bg-white text-neutral-900"
                >
                  <option value="auto">Auto (Match incoming language)</option>
                  <option value="amharic_ethiopic">🇪🇹 አማርኛ (Ethiopic Script)</option>
                  <option value="amharic_latin">🔤 Amharic Transliteration (Latin)</option>
                  <option value="english">🇬🇧 English</option>
                  <option value="mixed">🌐 Mixed (Amharic & English)</option>
                </select>
              </div>

              <div className="p-3 bg-emerald-50 rounded-lg border border-emerald-200">
                <label className="flex items-start gap-2.5 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={autoReplyEnabled}
                    onChange={(e) => setAutoReplyEnabled(e.target.checked)}
                    className="mt-0.5 rounded text-neutral-900 focus:ring-0"
                  />
                  <span className="text-neutral-800 leading-tight">
                    <strong>Enable Automatic AI Replies:</strong> Replies to this user will be sent automatically to Telegram without waiting for approval.
                  </span>
                </label>
              </div>

              <div className="flex justify-end gap-2 pt-3 border-t border-neutral-100">
                <button
                  type="button"
                  onClick={() => setShowAddModal(false)}
                  className="px-3 py-1.5 rounded-lg border border-neutral-300 text-neutral-700 font-medium hover:bg-neutral-50"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={submitting}
                  className="px-4 py-1.5 rounded-lg bg-neutral-900 text-white font-semibold hover:bg-neutral-800 disabled:opacity-50"
                >
                  {submitting ? "Saving..." : "Save Contact"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Invite Link Modal */}
      {inviteModalData && (
        <div className="fixed inset-0 bg-neutral-900/40 backdrop-blur-xs flex items-center justify-center z-50 p-4">
          <div className="bg-white rounded-2xl max-w-md w-full p-6 shadow-xl border border-neutral-200 space-y-4 text-xs">
            <div className="flex items-center gap-2">
              <ShieldCheck className="w-5 h-5 text-emerald-600" />
              <h3 className="font-bold text-sm text-neutral-900">
                Secure Registration Link for {inviteModalData.name}
              </h3>
            </div>
            <p className="text-neutral-500 leading-relaxed">
              Send this single-use link to your contact. When they click it, their Telegram account will be securely bound to this contact record:
            </p>

            <div className="p-3 bg-neutral-100 rounded-xl border border-neutral-200 flex items-center justify-between gap-2">
              <span className="font-mono text-neutral-800 truncate text-[11px]">
                {inviteModalData.link}
              </span>
              <button
                onClick={() => copyToClipboard(inviteModalData.link)}
                className="p-1.5 rounded bg-white border border-neutral-300 hover:bg-neutral-50 shrink-0 font-medium text-neutral-700 flex items-center gap-1"
              >
                <Copy className="w-3.5 h-3.5" />
                <span>{copied ? "Copied!" : "Copy"}</span>
              </button>
            </div>

            <div className="flex justify-end pt-2">
              <button
                onClick={() => setInviteModalData(null)}
                className="px-4 py-1.5 bg-neutral-900 text-white font-semibold rounded-lg hover:bg-neutral-800"
              >
                Done
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
