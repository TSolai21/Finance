"use client";

import { AccountDialog } from "./AccountDialog";
import { ContentLoader } from '@/components/ui/ContentLoader'
import { ThemeToggle } from "@/components/ui/ThemeToggle";

import { Portrait } from "@/components/ui/Portrait";
import { useState, useEffect, useRef } from "react";
import { usePathname } from "next/navigation";
import Link from "next/link";
import {
  Activity,
  Users,
  FileText,
  CreditCard,
  LayoutGrid,
  Search,
  ChartNoAxesCombined,
  Wallet,
  ChevronDown,
  X,
  Home,
  Settings,
  CheckCircle2,
  LogOut,
  PlusCircle,
  IndianRupee,
  Building,
} from "lucide-react";
import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/lib/supabase";
import { useAppStore } from "@/store/appStore";
import { BrandLogo } from "@/components/ui/BrandLogo";

export function Layout({ children }: { children: React.ReactNode }) {
  const [tip, setTip] = useState<{ label: string; left: number; top: number } | null>(null);
  const search = useRef<HTMLDialogElement>(null);
  const [term, setTerm] = useState("");
  const scroll = useRef<HTMLDivElement>(null);
  const [isProfileModalOpen, setIsProfileModalOpen] = useState(false);

  const pathname = usePathname();
  const user = useAppStore((state) => state.user);
  const setProfile = useAppStore((state) => state.setProfile);

  const { data: profile, isLoading: loadingProfile } = useQuery({
    queryKey: ["profile", user?.id],
    queryFn: async () => {
      if (!user?.id) return null;
      const { data } = await supabase
        .from("profiles")
        .select("role, full_name, branch_id, center_id")
        .eq("id", user.id)
        .single();
      return data;
    },
    enabled: !!user?.id,
  });

  const account = {
    full_name: profile?.full_name || user?.email || "User",
    photo_url: user?.user_metadata?.avatar_url || user?.user_metadata?.picture,
  };
  const role = profile?.role || "Staff";

  useEffect(() => {
    if (profile) {
      setProfile(profile);
    }
  }, [profile, setProfile]);

  useEffect(() => {
    scroll.current?.scrollTo(0, 0);
    search.current?.close();
    setTerm("");
    setTip(null);
  }, [pathname]);
  const elevated = role === "Admin" || role === "Manager";
  const primary = [
    ["Dashboard", "/"],
    ["Customers", "/customers"],
    ["Loans", "/loans"],
    ["Collections", "/collections"],
    ["Reports", "/reports"],
  ];
  const sections = [
    ...primary,
    ["Record payment", "/collections/new"],
    ["New customer", "/customers/new"],
    ["New loan", "/loans/new"],
    ...(elevated
      ? [
          ["Approvals", "/approvals"],
          ["Cash desk", "/cash-management"],
          ["Centers", "/settings/branches"],
        ]
      : []),
    ...(role === "Admin" ? [["Settings", "/settings"]] : []),
  ];
  const selected = (url: string) =>
    url === "/"
      ? pathname === "/"
      : pathname === url || pathname.startsWith(url + "/");
  function hideTip() {
    setTip(null);
  }
  useEffect(() => {
    if (!tip) return;
    function dismiss(event: KeyboardEvent) {
      if (event.key === "Escape") hideTip();
    }
    window.addEventListener("keydown", dismiss);
    window.addEventListener("resize", hideTip);
    return () => {
      window.removeEventListener("keydown", dismiss);
      window.removeEventListener("resize", hideTip);
    };
  }, [tip]);

  function shortcut(label: string) {
    function show(element: HTMLElement) {
      const rect = element.getBoundingClientRect();
      setTip({
        label,
        left: rect.right + 14,
        top: Math.max(24, Math.min(window.innerHeight - 24, rect.top + rect.height / 2)),
      });
    }
    return {
      "aria-label": label,
      onPointerEnter: (e: React.PointerEvent<HTMLElement>) => {
        if (e.pointerType !== "touch") show(e.currentTarget);
      },
      onPointerLeave: hideTip,
      onFocus: (e: React.FocusEvent<HTMLElement>) => {
        if (e.currentTarget.matches(":focus-visible")) show(e.currentTarget);
      },
      onBlur: hideTip,
      onPointerDown: hideTip,
    };
  }

  const rail = (name: string, url: string, icon: React.ReactNode) => (
    <Link
      {...shortcut(name)}
      aria-current={selected(url) ? "page" : undefined}
      href={url}
    >
      {icon}
    </Link>
  );
  const results = sections.filter(([name]) =>
    name.toLowerCase().includes(term.toLowerCase()),
  );
  return (
    <div className="premium h-screen">
      <header className="topline">
        <Link href="/" aria-label="RAM Finance home">
          <BrandLogo />
        </Link>
        <nav aria-label="Main navigation">
          {primary.map(([name, url]) => (
            <Link
              key={url}
              href={url}
              aria-current={selected(url) ? "page" : undefined}
            >
              {name}
            </Link>
          ))}
        </nav>
        <div className="utilities">
          <ThemeToggle />
          <button
            title="Find a page"
            aria-label="Find a page"
            onClick={() => {
              setTerm("");
              search.current?.showModal();
            }}
          >
            <Search size={18} />
          </button>
          {elevated && (
            <Link aria-label="Approvals" title="Approvals" href="/approvals">
              <CheckCircle2 size={18} />
            </Link>
          )}
          <button
            className="identity"
            aria-label="Open profile"
            onClick={() => setIsProfileModalOpen(true)}
          >
            <Portrait person={account} size={38} />
            <ChevronDown size={14} />
          </button>
        </div>
      </header>
      <dialog className="jump" aria-label="Find a page" ref={search}>
        <div>
          <Search size={18} />
          <input
            type="search"
            aria-label="Page name"
            placeholder="Find a page or action"
            value={term}
            onChange={(e) => setTerm(e.target.value)}
          />
          <button
            aria-label="Close search"
            onClick={() => search.current?.close()}
          >
            <X size={18} />
          </button>
        </div>
        {results.map(([name, url]) => (
          <Link key={url} href={url} onClick={() => search.current?.close()}>
            {name}
          </Link>
        ))}
        {!results.length && <p>No matching pages</p>}
      </dialog>
      <aside className="toolrail" aria-label="Shortcuts" onScroll={hideTip} onClick={hideTip}>
        <div>
          {rail("Overview", "/", <LayoutGrid size={18} />)}
          {rail("Reporting", "/reports", <ChartNoAxesCombined size={18} />)}
          {rail("Payments", "/collections", <Wallet size={18} />)}
          {rail("Loan accounts", "/loans", <FileText size={18} />)}
        </div>
        <div>
          {elevated &&
            rail("Cash desk", "/cash-management", <IndianRupee size={19} />)}
          {rail("Borrowers", "/customers", <Users size={18} />)}
          {elevated &&
            rail("Centers", "/settings/branches", <Building size={18} />)}
        </div>
        <div>
          {role === "Admin" &&
            rail("Settings", "/settings", <Settings size={18} />)}
          <button
            {...shortcut("Account and sign out")}
            onClick={() => setIsProfileModalOpen(true)}
          >
            <LogOut size={18} />
          </button>
        </div>
      </aside>
      {tip && (
        <span key={tip.label} className="rail-tip" role="tooltip"
          style={{ left: tip.left, top: tip.top }}>
          {tip.label}
        </span>
      )}
      <main className="min-w-0 overflow-hidden">
        <div key={pathname} ref={scroll} data-section={pathname.split("/")[1] || "home"} className="touch-scroll premium-content">
          {loadingProfile ? <ContentLoader label="Loading profile" /> : children}
        </div>
        {/* Mobile-First Native Floating Dock Tab Bar */}
        <nav className="phoneDock md:hidden fixed bottom-0 left-0 right-0 h-[calc(62px+env(safe-area-inset-bottom,0px))] pb-[env(safe-area-inset-bottom,0px)] bg-white/92 backdrop-blur-xl border-t border-slate-200/80 flex items-center justify-around px-2 z-40 shadow-[0_-4px_25px_rgba(0,0,0,0.06)]">
          <MobileNavItem
            to="/"
            icon={<Home size={20} />}
            label="Home"
            active={pathname === "/"}
          />
          <MobileNavItem
            to="/customers"
            icon={<Users size={20} />}
            label="Customers"
            active={pathname.startsWith("/customers")}
          />

          {/* Elevated Center Action FAB Button */}
          <Link
            href="/collections/new"
            className="flex flex-col items-center justify-center -mt-6 bg-indigo-600 text-white w-13 h-13 rounded-full shadow-lg shadow-indigo-400/40 border-4 border-slate-50 active-press transition-transform"
            aria-label="Record payment"
            title="Record payment"
          >
            <CreditCard size={21} className="drop-shadow-sm" />
          </Link>

          <MobileNavItem
            to="/loans"
            icon={<FileText size={20} />}
            label="Loans"
            active={pathname.startsWith("/loans")}
          />

          {role === "Manager" || role === "Admin" ? (
            <MobileNavItem
              to="/approvals"
              icon={<CheckCircle2 size={20} />}
              label="Approvals"
              active={pathname.startsWith("/approvals")}
            />
          ) : (
            <MobileNavItem
              to="/reports"
              icon={<Activity size={20} />}
              label="Reports"
              active={pathname.startsWith("/reports")}
            />
          )}
        </nav>

        {isProfileModalOpen && (
          <AccountDialog
            account={account}
            email={user?.email}
            role={profile?.role}
            branchId={profile?.branch_id}
            loading={loadingProfile}
            dismiss={() => setIsProfileModalOpen(false)}
          />
        )}
      </main>
    </div>
  );
}

function MobileNavItem({
  to,
  icon,
  label,
  active,
}: {
  to: string;
  icon: React.ReactNode;
  label: string;
  active: boolean;
}) {
  return (
    <Link
      href={to}
      aria-current={active ? "page" : "false"}
      className={`flex flex-col items-center justify-center py-1 px-3 active-press relative ${active ? "text-indigo-600 font-bold" : "text-slate-500 hover:text-slate-800"}`}
    >
      <span
        className={`${active ? "scale-110 text-indigo-600" : "text-slate-500"}`}
      >
        {icon}
      </span>
      <span
        className={`text-[10px] mt-0.5 tracking-tight ${active ? "font-bold text-indigo-600" : "font-medium text-slate-500"}`}
      >
        {label}
      </span>
      <span aria-hidden="true"
        className={`w-1.5 h-1.5 rounded-full bg-indigo-600 -mb-1 mt-0.5 ${active ? "opacity-100" : "opacity-0"}`} />
    </Link>
  );
}
