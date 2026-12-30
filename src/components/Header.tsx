"use client";

import Image from "next/image";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";
import {
  ArrowUpRight,
  CalendarDays,
  ChevronRight,
  Ellipsis,
  History,
  House,
  LayoutDashboard,
  MapPinned,
  Radio,
  ShoppingBag,
  Sticker,
  Trophy,
} from "lucide-react";
import { NotificationBell } from "@/components/NotificationBell";
import { WorkspaceSheet } from "@/components/alpha8/WorkspaceSheet";

const home = { href: "/", title: "Home", Icon: House };
const tour = { href: "/deployments/future", title: "Tour", Icon: CalendarDays };
const history = { href: "/deployments/past", title: "Case studies", Icon: History };
const donk = { href: "/donk-toss", title: "Donk Toss", Icon: Trophy };
const factory = { href: "/sticker-factory", title: "Sticker Factory", Icon: Sticker };
const shop = { href: "/shop", title: "Shop", Icon: ShoppingBag };
const dashboard = { href: "/dashboard", title: "Dashboard", Icon: LayoutDashboard };
const desktop = [home, tour, history, donk, factory, shop];
const tabs = [home, tour, donk, shop];
const more = [
  history,
  factory,
  { href: "/#travel-map", title: "Pawprint map", Icon: MapPinned },
  { href: "/#socials", title: "Find Dusk online", Icon: Radio },
  dashboard,
];

export function Header() {
  const path = usePathname();
  const [open, setOpen] = useState(false);
  useEffect(() => setOpen(false), [path]);
  useEffect(() => {
    if (!open) return;
    const wide = matchMedia("(min-width: 900px)");
    const dismiss = () => setOpen(false);
    wide.addEventListener("change", dismiss);
    return () => wide.removeEventListener("change", dismiss);
  }, [open]);

  if (
    path.startsWith("/dashboard") ||
    /^\/donk-toss\/(arena|referee|live|preview)(\/|$)/.test(path)
  )
    return null;
  const active =
    desktop.find(({ href }) => path === href || path.startsWith(href + "/")) ??
    (path.startsWith("/deployments/") ? tour : undefined);

  return (
    <header className="site-header">
      <a className="site-skip" href="#site-content">
        Skip to content
      </a>
      <div className="site-bar">
        <Link href="/" aria-label="Dusk Induskries home">
          <Image
            src="/assets/logo-graffiti.png"
            alt=""
            width={1448}
            height={1086}
            priority
            sizes="100px"
            className="site-logo"
          />
        </Link>
        <nav className="site-links" aria-label="Main">
          {desktop.map((link) => (
            <Link
              key={link.href}
              href={link.href}
              aria-current={
                active === link ? (path === link.href ? "page" : "location") : undefined
              }
            >
              {link.title}
            </Link>
          ))}
        </nav>
        <div className="flex items-center gap-2">
          <NotificationBell />
          <Link className="site-account" href={dashboard.href} prefetch={false}>
            <LayoutDashboard size={17} aria-hidden /> {dashboard.title}
            <ArrowUpRight size={16} aria-hidden />
          </Link>
        </div>
      </div>
      <nav className="site-tabs" aria-label="Main">
        {tabs.map((link) => (
          <Link
            key={link.href}
            href={link.href}
            aria-current={active === link ? (path === link.href ? "page" : "location") : undefined}
          >
            <link.Icon aria-hidden />
            {link.title}
          </Link>
        ))}
        <button
          type="button"
          aria-haspopup="dialog"
          aria-expanded={open}
          data-current={active && more.includes(active)}
          onClick={() => setOpen(true)}
        >
          <Ellipsis aria-hidden />
          More
        </button>
      </nav>
      {open && (
        <WorkspaceSheet title="More" onClose={() => setOpen(false)}>
          <nav className="site-more" aria-label="More destinations">
            {more.map(({ href, title, Icon }) => (
              <Link
                key={href}
                href={href}
                aria-current={path === href ? "page" : undefined}
                onClick={() => setOpen(false)}
              >
                <Icon aria-hidden />
                {title}
                <ChevronRight aria-hidden />
              </Link>
            ))}
          </nav>
        </WorkspaceSheet>
      )}
    </header>
  );
}
