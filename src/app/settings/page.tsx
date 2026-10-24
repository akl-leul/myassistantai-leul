"use client";

import { useEffect, useState } from "react";
import {
  ShieldAlert,
  Save,
  Download,
} from "lucide-react";

export default function SettingsPage() {
  const [isEnabled, setIsEnabled] = useState(true);
  const [isPaused, setIsPaused] = useState(false);
  const [operatingMode, setOperatingMode] = useState("approval_required");
  const [loading, setLoading] = useState(true);
  const [savedSuccess, setSavedSuccess] = useState(false);

  useEffect(() => {
    fetch("/api/assistant/settings")
      .then((r) => r.json())
      .then((data) => {
        if (data.ok && data.data?.settings) {
          setIsEnabled(data.data.settings.is_enabled === 1);
          setIsPaused(data.data.settings.emergency_paused === 1);
          setOperatingMode(data.data.settings.operating_mode || "approval_required");
        }
      })
      .finally(() => setLoading(false));
  }, []);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavedSuccess(false);
    try {
      const res = await fetch("/api/assistant/settings", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          is_enabled: isEnabled ? 1 : 0,
          emergency_paused: isPaused ? 1 : 0,
          operating_mode: operatingMode,
        }),
      });
      if (res.ok) {
        setSavedSuccess(true);
        setTimeout(() => setSavedSuccess(false), 3000);
      }
    } catch (err) {
      console.error(err);
    }
  };

  const handleExportData = async () => {
    try {
      const [convRes, contactsRes, logsRes] = await Promise.all([
        fetch("/api/conversations"),
        fetch("/api/contacts"),
        fetch("/api/logs"),
      ]);

      const [convData, contactsData, logsData] = await Promise.all([
        convRes.json(),
        contactsRes.json(),
        logsRes.json(),
      ]);

      const exportObj = {
        exported_at: new Date().toISOString(),
        owner: "Leul",
        contacts: contactsData.data,
        conversations: convData.data,
        audit_logs: logsData.data,
      };

      const blob = new Blob([JSON.stringify(exportObj, null, 2)], {
        type: "application/json",
      });
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `personal-ai-backup-${new Date().toISOString().slice(0, 10)}.json`;
      a.click();
    } catch (err) {
      console.error(err);
    }
  };

  if (loading) {
    return <div className="p-8 text-xs text-neutral-400">Loading settings...</div>;
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-xl font-bold text-neutral-900 tracking-tight">
          Settings & Security Controls
        </h1>
        <p className="text-xs text-neutral-500 mt-1">
          Global assistant controls, emergency safety switches, data retention, and export.
        </p>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Global Controls Form */}
        <form
          onSubmit={handleSave}
          className="bg-white p-6 rounded-2xl border border-neutral-200 shadow-xs space-y-4 text-xs"
        >
          <div className="flex items-center justify-between pb-3 border-b border-neutral-100">
            <h2 className="font-bold text-sm text-neutral-900">Master Operational Controls</h2>
            {savedSuccess && (
              <span className="text-emerald-600 font-semibold">Settings saved!</span>
            )}
          </div>

          <div className="space-y-4">
            {/* Master ON/OFF */}
            <div className="p-4 rounded-xl bg-neutral-50 border border-neutral-200 flex items-center justify-between">
              <div>
                <span className="font-semibold text-neutral-900">Assistant Master State</span>
                <p className="text-neutral-500 text-[11px] mt-0.5">
                  When OFF, the assistant acknowledges webhooks but generates no new drafts and sends no replies.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setIsEnabled(!isEnabled)}
                className={`px-3 py-1.5 rounded-lg font-semibold transition ${
                  isEnabled
                    ? "bg-neutral-900 text-white"
                    : "bg-neutral-200 text-neutral-600"
                }`}
              >
                {isEnabled ? "ACTIVE (ON)" : "DISABLED (OFF)"}
              </button>
            </div>

            {/* Emergency Pause */}
            <div className="p-4 rounded-xl bg-red-50/60 border border-red-200 flex items-center justify-between">
              <div>
                <span className="font-semibold text-red-900 flex items-center gap-1.5">
                  <ShieldAlert className="w-4 h-4 text-red-600" />
                  Emergency Pause Switch
                </span>
                <p className="text-red-700 text-[11px] mt-0.5">
                  Strictly intercepts and blocks all outgoing Telegram messages immediately, including approved drafts.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setIsPaused(!isPaused)}
                className={`px-3 py-1.5 rounded-lg font-semibold transition border ${
                  isPaused
                    ? "bg-red-600 text-white border-red-700"
                    : "bg-white text-red-600 border-red-300"
                }`}
              >
                {isPaused ? "PAUSE ENGAGED" : "NORMAL"}
              </button>
            </div>

            {/* Operating Mode */}
            <div>
              <label className="block font-medium text-neutral-700 mb-1">
                Operating Policy Mode
              </label>
              <select
                value={operatingMode}
                onChange={(e) => setOperatingMode(e.target.value)}
                className="w-full p-2.5 rounded-lg border border-neutral-300 bg-white text-neutral-900 text-xs"
              >
                <option value="autonomous">
                  ⚡ Autonomous (Fully Automatic — AI replies immediately to active contacts without manual approval)
                </option>
                <option value="approval_required">
                  🛡️ Approval-Required (Manual review and approval required for every draft)
                </option>
              </select>
              <p className="text-[11px] text-neutral-400 mt-1">
                When Autonomous is selected, the AI immediately delivers replies to Telegram for contacts marked as active.
              </p>
            </div>
          </div>

          <div className="pt-2">
            <button
              type="submit"
              className="px-4 py-2 bg-neutral-900 text-white rounded-xl font-semibold hover:bg-neutral-800 transition flex items-center gap-1.5"
            >
              <Save className="w-3.5 h-3.5" />
              <span>Save System Settings</span>
            </button>
          </div>
        </form>

        {/* Privacy & Data Management */}
        <div className="bg-white p-6 rounded-2xl border border-neutral-200 shadow-xs space-y-4 text-xs">
          <div className="flex items-center gap-2 pb-3 border-b border-neutral-100">
            <h2 className="font-bold text-sm text-neutral-900">Privacy, Retention & Export</h2>
          </div>

          <p className="text-neutral-500 leading-relaxed">
            All contact conversations, messages, and audit trails belong strictly to you.
          </p>

          <div className="space-y-3">
            <div className="p-4 rounded-xl bg-neutral-50 border border-neutral-200 flex items-center justify-between">
              <div>
                <span className="font-semibold text-neutral-900">Export All Data</span>
                <p className="text-neutral-500 text-[11px] mt-0.5">
                  Download a JSON file containing all contacts, conversation history, and audit logs.
                </p>
              </div>
              <button
                onClick={handleExportData}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-white border border-neutral-300 hover:bg-neutral-100 font-semibold text-neutral-800"
              >
                <Download className="w-3.5 h-3.5" />
                <span>Export JSON</span>
              </button>
            </div>

            <div className="p-4 rounded-xl bg-neutral-50 border border-neutral-200 space-y-2">
              <span className="font-semibold text-neutral-900">Database Storage Mode</span>
              <p className="text-neutral-500 text-[11px] leading-relaxed">
                Running in zero-external-dependency embedded mode (LibSQL/SQLite at <code>data/app.db</code>).
                No external Supabase cloud setup or third-party database account is required.
              </p>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
