"use client";

import { NotificationBell } from "./NotificationBell";
import Image from "next/image";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";
import {
  Bell,
  CalendarDays,
  ChevronRight,
  CircleUserRound,
  Compass,
  Ellipsis,
  House,
  ImageIcon,
  Library,
  LogOut,
  MapPinned,
  Palette,
  Radio,
  Trophy,
  BookOpen,
} from "lucide-react";
import { WorkspaceSheet } from "./alpha8/WorkspaceSheet";

const primary = [
  ["", "Home", "Overview", House],
  ["/con-prep", "Ops", "Deployment Ops", Compass],
  ["/donk-toss", "Donk Toss", "Donk Toss", Trophy],
  ["/posts", "Social", "Social Ops", Radio],
] as const;
const secondary = [
  ["/events", "Events", CalendarDays],
  ["/convention-directory", "Convention Directory", MapPinned],
  ["/media", "Media", ImageIcon],
  ["/case-studies", "Case Studies", Library],
  ["/settings/brand", "Brand assets", Palette],
  ["/settings/brand/media", "Import brand media", BookOpen],
  ["/notifications", "Notifications", Bell],
  ["/account", "Account", CircleUserRound],
] as const;

export function DashboardNav({
  admin,
  email,
}: {
  admin: boolean;
  email: string;
}) {
  const path = usePathname();
  const [more, setMore] = useState(false);
  useEffect(() => setMore(false), [path]);
  const active = (suffix: string) =>
    path === "/dashboard" + suffix ||
    (!!suffix && path.startsWith("/dashboard" + suffix + "/"));
  return (
    <div className="ops-bar">
      <Link href="/" aria-label="Dusk Induskries website" className="ops-logo">
        <Image
          src="/assets/logo-graffiti.png"
          alt="Dusk Induskries"
          width={1448}
          sizes="70px"
          height={1086}
          priority
        />
      </Link>
      <nav className="ops-tabs" aria-label="Dashboard">
        {primary.map(([url, short, title, Icon]) => (
          <Link
            key={url}
            href={"/dashboard" + url}
            aria-current={active(url) ? "page" : undefined}
            aria-label={title}
          >
            <Icon aria-hidden="true" />
            <span className="md:hidden">{short}</span>
            <span className="hidden md:inline">{title}</span>
          </Link>
        ))}
        <button
          type="button"
          aria-haspopup="dialog"
          aria-expanded={more}
          data-current={!primary.some(([url]) => active(url))}
          onClick={() => setMore(true)}
        >
          <Ellipsis aria-hidden="true" />
          More
        </button>
      </nav>
      <div className="flex items-center">
        <NotificationBell dashboard />
        <Link
          className="ops-icon"
          href="/dashboard/account"
          aria-label="Manage account"
        >
          <CircleUserRound size={23} />
        </Link>
      </div>
      {more && (
        <WorkspaceSheet title="More" onClose={() => setMore(false)}>
          <div className="ops-rows">
            {secondary
              .filter(([url]) => admin || url !== "/convention-directory")
              .map(([url, title, Icon]) => (
                <Link
                  key={url}
                  className="ops-row"
                  href={"/dashboard" + url}
                  onClick={() => setMore(false)}
                >
                  <Icon />
                  <strong>{title}</strong>
                  <ChevronRight />
                </Link>
              ))}
          </div>
          <form
            className="mt-4 flex flex-wrap items-center justify-between gap-2"
            action="/auth/logout"
            method="post"
          >
            <span className="break-all text-sm text-slate-300">{email}</span>
            <button className="ops-quiet" type="submit">
              <LogOut size={18} />
              Sign out
            </button>
          </form>
        </WorkspaceSheet>
      )}
    </div>
  );
}
