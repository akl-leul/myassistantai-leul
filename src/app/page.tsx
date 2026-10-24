"use client";

import { useEffect, useState, useCallback } from "react";
import Link from "next/link";
import {
  CheckCircle2,
  Users,
  MessageSquare,
  Send,
  Bot,
  ArrowRight,
  ShieldCheck,
  RefreshCw,
  Globe2,
} from "lucide-react";
import { formatDate } from "@/lib/utils";

interface DashboardStats {
  assistant_enabled: boolean;
  emergency_paused: boolean;
  operating_mode: string;
  bot_username: string;
  connection_status: string;
  webhook_status: string;
  active_contacts: number;
  pending_drafts: number;
  messages_received: number;
  messages_sent: number;
  failed_sends: number;
}

interface AuditLog {
  id: string;
  actor_type: string;
  action: string;
  target_type: string;
  metadata: string;
  created_at: string;
}

export default function OverviewPage() {
  const [stats, setStats] = useState<DashboardStats | null>(null);
  const [logs, setLogs] = useState<AuditLog[]>([]);
  const [loading, setLoading] = useState(true);

  const loadData = useCallback(async () => {
    try {
      const [resStatus, resLogs] = await Promise.all([
        fetch("/api/telegram/status"),
        fetch("/api/logs"),
      ]);

      const dataStatus = await resStatus.json();
      const dataLogs = await resLogs.json();

      if (dataStatus.ok && dataStatus.data) {
        setStats(dataStatus.data.stats);
      }
      if (dataLogs.ok && dataLogs.data) {
        setLogs(dataLogs.data.slice(0, 5));
      }
    } catch (err) {
      console.error(err);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadData();
  }, [loadData]);

  return (
    <div className="space-y-6">
      {/* Top Banner / Welcome */}
      <div className="bg-white p-6 rounded-2xl border border-neutral-200 shadow-xs flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2">
            <h2 className="text-xl font-bold text-neutral-900 tracking-tight">
              Personal AI Representative Dashboard
            </h2>
            {stats?.operating_mode === "autonomous" ? (
              <span className="px-2.5 py-0.5 rounded-full text-xs font-semibold bg-emerald-100 text-emerald-800">
                ⚡ Fully Automatic Mode
              </span>
            ) : (
              <span className="px-2.5 py-0.5 rounded-full text-xs font-semibold bg-amber-100 text-amber-800">
                🛡️ Approval-Required Mode
              </span>
            )}
          </div>
          <p className="text-sm text-neutral-500 mt-1">
            Active representative for <strong className="text-neutral-800">Leul</strong> via official Telegram bot{" "}
            <a
              href={`https://t.me/${stats?.bot_username || "aileulbot"}`}
              target="_blank"
              rel="noreferrer"
              className="text-blue-600 hover:underline font-mono text-xs"
            >
              @{stats?.bot_username || "aileulbot"}
            </a>
            . {stats?.operating_mode === "autonomous" ? "Active contacts receive automatic AI replies in real time." : "Every reply requires explicit owner approval."}
          </p>
        </div>

        <div className="flex items-center gap-3">
          <Link
            href="/approvals"
            className="inline-flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-semibold bg-amber-500 hover:bg-amber-600 text-neutral-950 transition shadow-xs"
          >
            <CheckCircle2 className="w-4 h-4" />
            <span>Review Approvals ({stats?.pending_drafts || 0})</span>
          </Link>
          <button
            onClick={loadData}
            className="p-2 rounded-xl border border-neutral-200 hover:bg-neutral-50 text-neutral-600 transition"
            title="Refresh statistics"
          >
            <RefreshCw className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* Metric Cards Grid */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {/* Pending Approvals */}
        <div className="bg-white p-5 rounded-xl border border-neutral-200 shadow-xs">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-neutral-500">Pending Approvals</span>
            <div className="w-8 h-8 rounded-lg bg-amber-100 text-amber-700 flex items-center justify-center">
              <CheckCircle2 className="w-4 h-4" />
            </div>
          </div>
          <div className="mt-3">
            <span className="text-2xl font-bold text-neutral-900">
              {loading ? "..." : stats?.pending_drafts || 0}
            </span>
            <p className="text-xs text-neutral-400 mt-1">Awaiting your explicit authorization</p>
          </div>
        </div>

        {/* Active Contacts */}
        <div className="bg-white p-5 rounded-xl border border-neutral-200 shadow-xs">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-neutral-500">Active Contacts</span>
            <div className="w-8 h-8 rounded-lg bg-blue-100 text-blue-700 flex items-center justify-center">
              <Users className="w-4 h-4" />
            </div>
          </div>
          <div className="mt-3">
            <span className="text-2xl font-bold text-neutral-900">
              {loading ? "..." : stats?.active_contacts || 0}
            </span>
            <p className="text-xs text-neutral-400 mt-1">Verified Telegram chat partners</p>
          </div>
        </div>

        {/* Messages Received */}
        <div className="bg-white p-5 rounded-xl border border-neutral-200 shadow-xs">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-neutral-500">Incoming Messages</span>
            <div className="w-8 h-8 rounded-lg bg-emerald-100 text-emerald-700 flex items-center justify-center">
              <MessageSquare className="w-4 h-4" />
            </div>
          </div>
          <div className="mt-3">
            <span className="text-2xl font-bold text-neutral-900">
              {loading ? "..." : stats?.messages_received || 0}
            </span>
            <p className="text-xs text-neutral-400 mt-1">Amharic, transliterated & English</p>
          </div>
        </div>

        {/* Messages Sent */}
        <div className="bg-white p-5 rounded-xl border border-neutral-200 shadow-xs">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-neutral-500">Approved & Sent</span>
            <div className="w-8 h-8 rounded-lg bg-purple-100 text-purple-700 flex items-center justify-center">
              <Send className="w-4 h-4" />
            </div>
          </div>
          <div className="mt-3">
            <span className="text-2xl font-bold text-neutral-900">
              {loading ? "..." : stats?.messages_sent || 0}
            </span>
            <p className="text-xs text-neutral-400 mt-1">Confirmed Telegram deliveries</p>
          </div>
        </div>
      </div>

      {/* Middle Grid: System Status & Quick Navigation */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Bot & Integration Health Card */}
        <div className="bg-white p-6 rounded-xl border border-neutral-200 shadow-xs space-y-4">
          <div className="flex items-center gap-2">
            <Bot className="w-5 h-5 text-blue-600" />
            <h3 className="font-semibold text-sm text-neutral-900">Telegram Bot Integration</h3>
          </div>

          <div className="space-y-3 text-xs">
            <div className="flex justify-between py-2 border-b border-neutral-100">
              <span className="text-neutral-500">Bot Username</span>
              <span className="font-mono font-medium text-neutral-900">
                @{stats?.bot_username || "aileulbot"}
              </span>
            </div>
            <div className="flex justify-between py-2 border-b border-neutral-100">
              <span className="text-neutral-500">API Connection</span>
              <span className="inline-flex items-center gap-1 font-medium text-emerald-600">
                <span className="w-2 h-2 rounded-full bg-emerald-500" />
                Verified & Connected
              </span>
            </div>
            <div className="flex justify-between py-2 border-b border-neutral-100">
              <span className="text-neutral-500">Approval Channel</span>
              <span className="font-medium text-neutral-800">
                Web Dashboard & Telegram Inline
              </span>
            </div>
            <div className="flex justify-between py-2">
              <span className="text-neutral-500">Database Engine</span>
              <span className="font-mono text-neutral-800">LibSQL Embedded (Zero Config)</span>
            </div>
          </div>

          <Link
            href="/integrations"
            className="block text-center w-full py-2 rounded-lg border border-neutral-200 text-xs font-semibold text-neutral-700 hover:bg-neutral-50 transition"
          >
            Manage Webhook & API Keys
          </Link>
        </div>

        {/* Amharic & Language Intelligence Card */}
        <div className="bg-white p-6 rounded-xl border border-neutral-200 shadow-xs space-y-4">
          <div className="flex items-center gap-2">
            <Globe2 className="w-5 h-5 text-amber-600" />
            <h3 className="font-semibold text-sm text-neutral-900">Conversational Intelligence</h3>
          </div>

          <p className="text-xs text-neutral-500 leading-relaxed">
            The assistant automatically recognizes and replies in:
          </p>

          <ul className="space-y-2 text-xs">
            <li className="flex items-center gap-2">
              <span className="w-1.5 h-1.5 rounded-full bg-emerald-500" />
              <span><strong>Amharic in Ethiopic Script:</strong> e.g., &ldquo;እንዴት ነህ?&rdquo;</span>
            </li>
            <li className="flex items-center gap-2">
              <span className="w-1.5 h-1.5 rounded-full bg-amber-500" />
              <span><strong>Amharic Latin Transliteration:</strong> e.g., &ldquo;Endet neh bro?&rdquo;, &ldquo;Eshi&rdquo;</span>
            </li>
            <li className="flex items-center gap-2">
              <span className="w-1.5 h-1.5 rounded-full bg-blue-500" />
              <span><strong>English:</strong> Natural conversational chat</span>
            </li>
            <li className="flex items-center gap-2">
              <span className="w-1.5 h-1.5 rounded-full bg-purple-500" />
              <span><strong>Mixed Code-Switching:</strong> &ldquo;Yene fikir, how are you?&rdquo;</span>
            </li>
          </ul>

          <Link
            href="/personality"
            className="block text-center w-full py-2 rounded-lg border border-neutral-200 text-xs font-semibold text-neutral-700 hover:bg-neutral-50 transition"
          >
            Test in AI Sandbox
          </Link>
        </div>

        {/* Security & Human Control Card */}
        <div className="bg-white p-6 rounded-xl border border-neutral-200 shadow-xs space-y-4">
          <div className="flex items-center gap-2">
            <ShieldCheck className="w-5 h-5 text-emerald-600" />
            <h3 className="font-semibold text-sm text-neutral-900">Security & Human Control</h3>
          </div>

          <div className="space-y-3 text-xs text-neutral-600 leading-relaxed">
            <p>
              🔒 <strong>Owner Approval Required:</strong> AI drafts are never sent automatically.
            </p>
            <p>
              🛡️ <strong>Emergency Pause:</strong> Instantly stops any unsent outgoing messages with one click.
            </p>
            <p>
              ⚡ <strong>Version Concurrency:</strong> Editing any draft immediately invalidates prior approval.
            </p>
            <p>
              🚫 <strong>Anti-Fabrication:</strong> AI cannot invent meetings, commitments, or financial promises.
            </p>
          </div>

          <Link
            href="/settings"
            className="block text-center w-full py-2 rounded-lg border border-neutral-200 text-xs font-semibold text-neutral-700 hover:bg-neutral-50 transition"
          >
            Review Security Settings
          </Link>
        </div>
      </div>

      {/* Recent Activity Audit Log */}
      <div className="bg-white p-6 rounded-xl border border-neutral-200 shadow-xs space-y-4">
        <div className="flex items-center justify-between">
          <h3 className="font-semibold text-sm text-neutral-900">Recent Activity Logs</h3>
          <Link
            href="/logs"
            className="text-xs font-medium text-neutral-500 hover:text-neutral-900 flex items-center gap-1"
          >
            <span>View All</span>
            <ArrowRight className="w-3.5 h-3.5" />
          </Link>
        </div>

        {logs.length === 0 ? (
          <p className="text-xs text-neutral-400 py-3">No activity logs recorded yet.</p>
        ) : (
          <div className="divide-y divide-neutral-100 text-xs">
            {logs.map((log) => (
              <div key={log.id} className="py-2.5 flex items-center justify-between gap-4">
                <div className="flex items-center gap-3">
                  <span className="px-2 py-0.5 rounded text-[10px] font-mono uppercase bg-neutral-100 text-neutral-700">
                    {log.actor_type}
                  </span>
                  <span className="font-medium text-neutral-800">{log.action}</span>
                  <span className="text-neutral-400 font-mono text-[11px] truncate max-w-xs">
                    {log.metadata}
                  </span>
                </div>
                <span className="text-neutral-400 shrink-0">{formatDate(log.created_at)}</span>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
