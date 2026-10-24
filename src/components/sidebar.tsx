"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  LayoutDashboard,
  CheckCircle2,
  MessageSquare,
  Users,
  Sparkles,
  Globe2,
  Radio,
  ScrollText,
  Sliders,
} from "lucide-react";
import { cn } from "@/lib/utils";

interface SidebarProps {
  pendingCount?: number;
}

export function Sidebar({ pendingCount = 0 }: SidebarProps) {
  const pathname = usePathname();

  const navigation = [
    { name: "Overview", href: "/", icon: LayoutDashboard },
    {
      name: "Pending Approvals",
      href: "/approvals",
      icon: CheckCircle2,
      badge: pendingCount > 0 ? pendingCount : undefined,
    },
    { name: "Conversations", href: "/conversations", icon: MessageSquare },
    { name: "Contacts", href: "/contacts", icon: Users },
    { name: "AI Personality", href: "/personality", icon: Sparkles },
    { name: "Language Settings", href: "/language", icon: Globe2 },
    { name: "Integrations", href: "/integrations", icon: Radio },
    { name: "Activity Logs", href: "/logs", icon: ScrollText },
    { name: "Settings & Privacy", href: "/settings", icon: Sliders },
  ];

  return (
    <aside className="w-64 bg-neutral-900 text-neutral-100 flex flex-col min-h-screen border-r border-neutral-800">
      <div className="p-5 border-b border-neutral-800 flex items-center gap-3">
        <div className="w-9 h-9 rounded-xl bg-gradient-to-tr from-amber-500 to-indigo-500 flex items-center justify-center text-white font-bold text-lg shadow-sm">
          L
        </div>
        <div>
          <h1 className="font-semibold text-sm leading-tight text-white tracking-tight">
            Personal AI Rep
          </h1>
          <p className="text-xs text-neutral-400">Telegram Edition</p>
        </div>
      </div>

      <nav className="flex-1 p-3 space-y-1">
        {navigation.map((item) => {
          const isActive = pathname === item.href;
          const Icon = item.icon;

          return (
            <Link
              key={item.href}
              href={item.href}
              className={cn(
                "flex items-center justify-between px-3 py-2.5 rounded-lg text-sm font-medium transition-colors",
                isActive
                  ? "bg-neutral-800 text-white font-semibold shadow-sm"
                  : "text-neutral-400 hover:text-white hover:bg-neutral-800/60"
              )}
            >
              <div className="flex items-center gap-3">
                <Icon className={cn("w-4 h-4", isActive ? "text-amber-400" : "text-neutral-400")} />
                <span>{item.name}</span>
              </div>
              {item.badge !== undefined && (
                <span className="px-2 py-0.5 text-xs font-semibold rounded-full bg-amber-500 text-neutral-950">
                  {item.badge}
                </span>
              )}
            </Link>
          );
        })}
      </nav>

      <div className="p-4 border-t border-neutral-800 text-xs text-neutral-500 space-y-2">
        <div className="flex items-center gap-2 text-neutral-400 font-mono text-[11px]">
          <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse" />
          <span>@aileulbot active</span>
        </div>
        <p className="leading-relaxed">
          Owner: <span className="text-neutral-300 font-medium">Leul</span>
        </p>
      </div>
    </aside>
  );
}
