"use client";

import { useEffect, useState, useCallback } from "react";
import { RefreshCw, Filter, Download } from "lucide-react";
import { formatDate } from "@/lib/utils";

interface AuditLog {
  id: string;
  actor_type: string;
  action: string;
  target_type: string;
  target_id: string;
  metadata: string;
  created_at: string;
}

export default function ActivityLogsPage() {
  const [logs, setLogs] = useState<AuditLog[]>([]);
  const [loading, setLoading] = useState(true);
  const [actorFilter, setActorFilter] = useState("all");

  const loadLogs = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch("/api/logs");
      const json = await res.json();
      if (json.ok && json.data) {
        setLogs(json.data);
      }
    } catch (err) {
      console.error(err);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadLogs();
  }, [loadLogs]);

  const filtered = logs.filter((l) => {
    if (actorFilter !== "all" && l.actor_type !== actorFilter) return false;
    return true;
  });

  const exportLogs = () => {
    const blob = new Blob([JSON.stringify(logs, null, 2)], {
      type: "application/json",
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `audit-logs-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-xl font-bold text-neutral-900 tracking-tight">
            Activity & Audit Logs
          </h1>
          <p className="text-xs text-neutral-500 mt-1">
            Tamper-evident record of all AI generations, owner approvals, Telegram sends, and security events.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <button
            onClick={exportLogs}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-neutral-300 text-xs font-semibold text-neutral-700 hover:bg-neutral-50"
          >
            <Download className="w-3.5 h-3.5" />
            <span>Export JSON</span>
          </button>
          <button
            onClick={loadLogs}
            disabled={loading}
            className="p-2 rounded-lg border border-neutral-300 hover:bg-neutral-50 text-neutral-600 disabled:opacity-50"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? "animate-spin" : ""}`} />
          </button>
        </div>
      </div>

      {/* Filter */}
      <div className="bg-white p-4 rounded-xl border border-neutral-200 shadow-xs flex items-center gap-2 text-xs">
        <Filter className="w-3.5 h-3.5 text-neutral-400" />
        <span className="font-medium text-neutral-600">Filter by Actor:</span>
        <select
          value={actorFilter}
          onChange={(e) => setActorFilter(e.target.value)}
          className="p-1.5 rounded-lg border border-neutral-300 bg-white text-neutral-800 text-xs"
        >
          <option value="all">All Actors</option>
          <option value="owner">Owner (Human Actions)</option>
          <option value="ai">AI Engine</option>
          <option value="telegram">Telegram Bot</option>
          <option value="system">System & Security</option>
        </select>
      </div>

      {/* Logs Table */}
      <div className="bg-white rounded-xl border border-neutral-200 shadow-xs overflow-hidden">
        {loading ? (
          <div className="p-12 text-center text-xs text-neutral-400">Loading audit logs...</div>
        ) : filtered.length === 0 ? (
          <div className="p-16 text-center text-xs text-neutral-400">No logs found matching filter.</div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-neutral-50 border-b border-neutral-200 text-neutral-500 font-medium">
                <tr>
                  <th className="px-5 py-3">Timestamp</th>
                  <th className="px-4 py-3">Actor</th>
                  <th className="px-4 py-3">Action</th>
                  <th className="px-4 py-3">Target</th>
                  <th className="px-4 py-3">Event Metadata</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-neutral-100">
                {filtered.map((log) => (
                  <tr key={log.id} className="hover:bg-neutral-50/60 transition">
                    <td className="px-5 py-3.5 text-neutral-500 font-mono text-[11px] whitespace-nowrap">
                      {formatDate(log.created_at)}
                    </td>
                    <td className="px-4 py-3.5">
                      <span
                        className={`inline-block px-2 py-0.5 rounded text-[10px] font-mono font-semibold uppercase ${
                          log.actor_type === "owner"
                            ? "bg-purple-100 text-purple-800"
                            : log.actor_type === "ai"
                            ? "bg-amber-100 text-amber-800"
                            : log.actor_type === "telegram"
                            ? "bg-blue-100 text-blue-800"
                            : "bg-neutral-100 text-neutral-700"
                        }`}
                      >
                        {log.actor_type}
                      </span>
                    </td>
                    <td className="px-4 py-3.5 font-semibold text-neutral-900 font-mono text-[11px]">
                      {log.action}
                    </td>
                    <td className="px-4 py-3.5 text-neutral-600 font-mono text-[11px]">
                      {log.target_type} ({log.target_id.slice(0, 12)}...)
                    </td>
                    <td className="px-4 py-3.5 text-neutral-500 font-mono text-[11px] max-w-sm truncate">
                      {log.metadata}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
