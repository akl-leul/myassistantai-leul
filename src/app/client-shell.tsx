"use client";

import { useEffect, useState, useCallback } from "react";
import { Sidebar } from "@/components/sidebar";
import { Header } from "@/components/header";

export function ClientShell({ children }: { children: React.ReactNode }) {
  const [stats, setStats] = useState({
    assistant_enabled: true,
    emergency_paused: false,
    operating_mode: "autonomous",
    bot_username: "aileulbot",
    pending_drafts: 0,
  });

  const fetchStatus = useCallback(async () => {
    try {
      const res = await fetch("/api/telegram/status");
      const json = await res.json();
      if (json.ok && json.data) {
        const s = json.data.stats;
        setStats({
          assistant_enabled: s.assistant_enabled,
          emergency_paused: s.emergency_paused,
          operating_mode: s.operating_mode || "autonomous",
          bot_username: s.bot_username || "aileulbot",
          pending_drafts: s.pending_drafts || 0,
        });
      }
    } catch (err) {
      console.warn("Failed to fetch status:", err);
    }
  }, []);

  useEffect(() => {
    fetchStatus();
    const interval = setInterval(fetchStatus, 10000);
    return () => clearInterval(interval);
  }, [fetchStatus]);

  return (
    <div className="flex min-h-screen bg-neutral-100">
      <Sidebar pendingCount={stats.pending_drafts} />
      <div className="flex-1 flex flex-col min-w-0">
        <Header
          isEnabled={stats.assistant_enabled}
          isPaused={stats.emergency_paused}
          operatingMode={stats.operating_mode}
          botUsername={stats.bot_username}
          onRefresh={fetchStatus}
          onSettingsChange={fetchStatus}
        />
        <main className="flex-1 p-6 max-w-7xl w-full mx-auto">{children}</main>
      </div>
    </div>
  );
}
