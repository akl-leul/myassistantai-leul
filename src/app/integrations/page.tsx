"use client";

import { useEffect, useState, useCallback } from "react";
import {
  Radio,
  Bot,
  CheckCircle2,
  RefreshCw,
  ExternalLink,
} from "lucide-react";

interface StatusData {
  integration: {
    bot_username: string;
    telegram_bot_user_id: string;
    connection_status: string;
    webhook_status: string;
    last_verified_at: string | null;
  };
  live: {
    status: string;
    error: string | null;
    botUser: {
      id: number;
      first_name: string;
      username: string;
    } | null;
    webhookInfo: {
      url: string;
      pending_update_count: number;
      last_error_message?: string;
    } | null;
  };
}

export default function IntegrationsPage() {
  const [data, setData] = useState<StatusData | null>(null);
  const [loading, setLoading] = useState(true);
  const [webhookUrl, setWebhookUrl] = useState("");
  const [registering, setRegistering] = useState(false);
  const [registerMsg, setRegisterMsg] = useState<{ type: "success" | "error"; text: string } | null>(null);

  const loadStatus = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch("/api/telegram/status");
      const json = await res.json();
      if (json.ok && json.data) {
        setData(json.data);
        if (json.data.live?.webhookInfo?.url) {
          setWebhookUrl(json.data.live.webhookInfo.url);
        }
      }
    } catch (err) {
      console.error(err);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadStatus();
  }, [loadStatus]);

  const handleRegisterWebhook = async (e: React.FormEvent) => {
    e.preventDefault();
    setRegistering(true);
    setRegisterMsg(null);
    try {
      const res = await fetch("/api/telegram/register-webhook", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ url: webhookUrl.trim() }),
      });
      const resData = await res.json();
      if (!res.ok) throw new Error(resData.error || "Failed to register webhook");

      setRegisterMsg({ type: "success", text: resData.message || "Webhook successfully registered!" });
      loadStatus();
    } catch (err: unknown) {
      setRegisterMsg({ type: "error", text: err instanceof Error ? err.message : String(err) });
    } finally {
      setRegistering(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-xl font-bold text-neutral-900 tracking-tight">
            Integrations & Diagnostics
          </h1>
          <p className="text-xs text-neutral-500 mt-1">
            Real-time status of your official Telegram bot, Webhook configuration, and AI provider.
          </p>
        </div>

        <button
          onClick={loadStatus}
          disabled={loading}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-neutral-300 text-xs font-semibold text-neutral-700 hover:bg-neutral-50 disabled:opacity-50"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${loading ? "animate-spin" : ""}`} />
          <span>Ping API</span>
        </button>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Telegram Live Connection Card */}
        <div className="bg-white p-6 rounded-2xl border border-neutral-200 shadow-xs space-y-4 text-xs">
          <div className="flex items-center gap-2 pb-3 border-b border-neutral-100">
            <Bot className="w-5 h-5 text-blue-600" />
            <h2 className="font-bold text-sm text-neutral-900">Telegram Bot API</h2>
          </div>

          {loading ? (
            <p className="text-neutral-400 py-4">Checking connection to Telegram servers...</p>
          ) : data?.live?.status === "ok" ? (
            <div className="space-y-3">
              <div className="p-3 bg-emerald-50 rounded-xl border border-emerald-200 flex items-center gap-2.5 text-emerald-800">
                <CheckCircle2 className="w-4 h-4 shrink-0 text-emerald-600" />
                <span>
                  <strong>Connected & Verified:</strong> Telegram confirms bot credentials are valid.
                </span>
              </div>

              <div className="divide-y divide-neutral-100">
                <div className="py-2 flex justify-between">
                  <span className="text-neutral-500">Bot Name</span>
                  <span className="font-semibold text-neutral-900">
                    {data.live.botUser?.first_name}
                  </span>
                </div>
                <div className="py-2 flex justify-between">
                  <span className="text-neutral-500">Username</span>
                  <a
                    href={`https://t.me/${data.live.botUser?.username}`}
                    target="_blank"
                    rel="noreferrer"
                    className="font-mono text-blue-600 hover:underline flex items-center gap-1"
                  >
                    <span>@{data.live.botUser?.username}</span>
                    <ExternalLink className="w-3 h-3" />
                  </a>
                </div>
                <div className="py-2 flex justify-between">
                  <span className="text-neutral-500">Numeric Bot ID</span>
                  <span className="font-mono text-neutral-800">{data.live.botUser?.id}</span>
                </div>
                <div className="py-2 flex justify-between">
                  <span className="text-neutral-500">Active Webhook URL</span>
                  <span className="font-mono text-neutral-800 truncate max-w-xs">
                    {data.live.webhookInfo?.url || "(None - Polling Mode)"}
                  </span>
                </div>
                <div className="py-2 flex justify-between">
                  <span className="text-neutral-500">Pending Updates</span>
                  <span className="font-mono text-neutral-800">
                    {data.live.webhookInfo?.pending_update_count || 0}
                  </span>
                </div>
              </div>
            </div>
          ) : (
            <div className="p-3 bg-red-50 text-red-700 rounded-xl border border-red-200">
              <p className="font-semibold">Connection Error:</p>
              <p className="font-mono text-[11px] mt-1">{data?.live?.error || "Unknown error"}</p>
            </div>
          )}
        </div>

        {/* Webhook Registration Tool */}
        <div className="bg-white p-6 rounded-2xl border border-neutral-200 shadow-xs space-y-4 text-xs">
          <div className="flex items-center gap-2 pb-3 border-b border-neutral-100">
            <Radio className="w-5 h-5 text-amber-500" />
            <h2 className="font-bold text-sm text-neutral-900">Production Webhook Setup</h2>
          </div>

          <p className="text-neutral-500 leading-relaxed">
            When deployed to Vercel, register your live HTTPS webhook endpoint so Telegram instantly forwards updates:
          </p>

          {registerMsg && (
            <div
              className={`p-3 rounded-xl border text-xs ${
                registerMsg.type === "success"
                  ? "bg-emerald-50 border-emerald-200 text-emerald-800"
                  : "bg-red-50 border-red-200 text-red-700"
              }`}
            >
              {registerMsg.text}
            </div>
          )}

          <form onSubmit={handleRegisterWebhook} className="space-y-3">
            <div>
              <label className="block font-medium text-neutral-700 mb-1">
                HTTPS Webhook Endpoint URL
              </label>
              <input
                type="url"
                required
                placeholder="https://your-app.vercel.app/api/webhooks/telegram"
                value={webhookUrl}
                onChange={(e) => setWebhookUrl(e.target.value)}
                className="w-full p-2.5 rounded-lg border border-neutral-300 font-mono text-neutral-900 focus:outline-none focus:ring-1 focus:ring-neutral-400 text-xs"
              />
            </div>

            <button
              type="submit"
              disabled={registering}
              className="px-4 py-2 bg-neutral-900 text-white rounded-xl font-semibold hover:bg-neutral-800 transition disabled:opacity-50"
            >
              {registering ? "Registering with Telegram..." : "Register Webhook"}
            </button>
          </form>

          <div className="p-3.5 bg-neutral-50 rounded-xl border border-neutral-200 text-neutral-600 space-y-1.5 leading-relaxed text-[11px]">
            <p className="font-semibold text-neutral-800">💡 Local Development Tip:</p>
            <p>
              For local testing on localhost, you do not need an HTTPS webhook! Simply use the <strong>Sync Bot</strong> button in the top navigation bar to fetch incoming messages directly via safe long polling.
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}
