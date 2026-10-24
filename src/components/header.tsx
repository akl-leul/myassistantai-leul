"use client";

import { useState } from "react";
import {
  Power,
  ShieldAlert,
  RefreshCw,
  ExternalLink,
  Bot,
} from "lucide-react";
import { cn } from "@/lib/utils";

interface HeaderProps {
  isEnabled: boolean;
  isPaused: boolean;
  operatingMode?: string;
  botUsername?: string;
  onRefresh?: () => void;
  onSettingsChange?: () => void;
}

export function Header({
  isEnabled,
  isPaused,
  operatingMode = "autonomous",
  botUsername = "aileulbot",
  onRefresh,
  onSettingsChange,
}: HeaderProps) {
  const [syncing, setSyncing] = useState(false);
  const [togglingPause, setTogglingPause] = useState(false);
  const [togglingEnable, setTogglingEnable] = useState(false);

  const handleToggleEmergencyPause = async () => {
    setTogglingPause(true);
    try {
      const endpoint = isPaused ? "/api/assistant/resume" : "/api/assistant/pause";
      await fetch(endpoint, { method: "POST" });
      onSettingsChange?.();
    } catch (err) {
      console.error(err);
    } finally {
      setTogglingPause(false);
    }
  };

  const handleToggleEnable = async () => {
    setTogglingEnable(true);
    try {
      await fetch("/api/assistant/settings", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ is_enabled: isEnabled ? 0 : 1 }),
      });
      onSettingsChange?.();
    } catch (err) {
      console.error(err);
    } finally {
      setTogglingEnable(false);
    }
  };

  const handleSyncTelegram = async () => {
    setSyncing(true);
    try {
      await fetch("/api/telegram/poll", { method: "POST" });
      onRefresh?.();
    } catch (err) {
      console.error(err);
    } finally {
      setSyncing(false);
    }
  };

  return (
    <header className="bg-white border-b border-neutral-200 px-6 py-3 flex items-center justify-between sticky top-0 z-30 shadow-xs">
      {/* Bot & Environment Indicator */}
      <div className="flex items-center gap-3">
        <a
          href={`https://t.me/${botUsername}`}
          target="_blank"
          rel="noopener noreferrer"
          className="inline-flex items-center gap-2 px-3 py-1.5 rounded-lg text-xs font-medium bg-neutral-100 hover:bg-neutral-200 text-neutral-800 transition"
        >
          <Bot className="w-3.5 h-3.5 text-blue-600" />
          <span className="font-semibold">@{botUsername}</span>
          <ExternalLink className="w-3 h-3 text-neutral-400" />
        </a>

        {isPaused ? (
          <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-semibold bg-red-100 text-red-700 border border-red-200">
            <span className="w-2 h-2 rounded-full bg-red-500 animate-ping" />
            EMERGENCY PAUSE ACTIVE
          </span>
        ) : isEnabled ? (
          operatingMode === "autonomous" ? (
            <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-medium bg-emerald-50 text-emerald-700 border border-emerald-200">
              <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse" />
              ⚡ Auto-Reply Active
            </span>
          ) : (
            <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-medium bg-amber-50 text-amber-700 border border-amber-200">
              <span className="w-2 h-2 rounded-full bg-amber-500" />
              Approval Required
            </span>
          )
        ) : (
          <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-medium bg-neutral-100 text-neutral-600 border border-neutral-200">
            <span className="w-2 h-2 rounded-full bg-neutral-400" />
            Assistant Disabled
          </span>
        )}
      </div>

      {/* Global Controls */}
      <div className="flex items-center gap-3">
        {/* Sync / Poll Telegram Button */}
        <button
          onClick={handleSyncTelegram}
          disabled={syncing}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium text-neutral-700 bg-neutral-100 hover:bg-neutral-200 transition disabled:opacity-50"
          title="Fetch latest updates directly from Telegram bot"
        >
          <RefreshCw className={cn("w-3.5 h-3.5", syncing && "animate-spin text-amber-600")} />
          <span>{syncing ? "Syncing..." : "Sync Bot"}</span>
        </button>

        {/* Global ON / OFF Toggle */}
        <button
          onClick={handleToggleEnable}
          disabled={togglingEnable}
          className={cn(
            "inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium transition",
            isEnabled
              ? "bg-neutral-900 text-white hover:bg-neutral-800"
              : "bg-neutral-200 text-neutral-700 hover:bg-neutral-300"
          )}
        >
          <Power className="w-3.5 h-3.5" />
          <span>{isEnabled ? "Assistant ON" : "Assistant OFF"}</span>
        </button>

        {/* Emergency Pause Button */}
        <button
          onClick={handleToggleEmergencyPause}
          disabled={togglingPause}
          className={cn(
            "inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold transition border",
            isPaused
              ? "bg-red-600 text-white border-red-700 hover:bg-red-700 shadow-xs"
              : "bg-white text-red-600 border-red-200 hover:bg-red-50"
          )}
          title="Strictly blocks all outgoing Telegram messages immediately"
        >
          <ShieldAlert className="w-3.5 h-3.5" />
          <span>{isPaused ? "Lift Pause" : "Emergency Pause"}</span>
        </button>
      </div>
    </header>
  );
}
