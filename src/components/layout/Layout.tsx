"use client";

import { useAmountPrivacy } from "@/store/amountPrivacy";
import { Utilities, read, save } from "@/components/ui/Experience";
import { AccountDialog } from "./AccountDialog";
import { ContentLoader } from "@/components/ui/ContentLoader";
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
  const hideAmounts = useAmountPrivacy(s=>s.hidden);
  const [tip, setTip] = useState<{
    label: string;
    left: number;
    top: number;
  } | null>(null);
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
    const area = scroll.current;
    const key = "scroll:" + user?.id + pathname;
    const pos = Number(read(key));
    if (area && pos) {
      const restore = () => {
        area.scrollTop = pos;
        if (area.scrollTop >= pos - 1) observer.disconnect();
      };
      const observer = new ResizeObserver(restore);
      const child = area.firstElementChild;
      if (child) observer.observe(child);
      restore();
      setTimeout(() => observer.disconnect(), 1000);
    }
    search.current?.close();
    setTerm("");
    setTip(null);
    let timer = 0;
    const record = () => {
      clearTimeout(timer);
      timer = window.setTimeout(
        () => save(key, String(area?.scrollTop || 0)),
        100,
      );
    };
    area?.addEventListener("scroll", record);
    const open = (e: KeyboardEvent) => {
      if (
        (e.ctrlKey || e.metaKey) &&
        e.key.toLowerCase() === "k" &&
        !document.querySelector("dialog[open]")
      ) {
        e.preventDefault();
        setTerm("");
        search.current?.showModal();
        search.current?.querySelector("input")?.focus();
      }
    };
    window.addEventListener("keydown", open);
    return () => {
      clearTimeout(timer);
      if (area?.scrollTop) save(key, String(area.scrollTop));
      area?.removeEventListener("scroll", record);
      window.removeEventListener("keydown", open);
    };
  }, [pathname, user?.id]);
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
        top: Math.max(
          24,
          Math.min(window.innerHeight - 24, rect.top + rect.height / 2),
        ),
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
  const [needle, setNeedle] = useState("");
  useEffect(() => {
    const timer = setTimeout(() => setNeedle(term.trim()), 220);
    return () => clearTimeout(timer);
  }, [term]);
  const recentKey = "recent:" + user?.id;
  const recent = read(recentKey).split(",").filter(Boolean);
  useEffect(() => {
    if (
      /^\/customers\/[a-zA-Z0-9-]+$/.test(pathname) &&
      pathname !== "/customers/new"
    ) {
      const id = pathname.split("/")[2];
      save(
        recentKey,
        [id, ...recent.filter((x) => x !== id)].slice(0, 4).join(","),
      );
    }
  }, [pathname, recentKey]);
  const { data: matches = [], isFetching } = useQuery({
    queryKey: ["quick21", user?.id, needle, recent.join(",")],
    enabled: !!user && (needle.length >= 2 || recent.length > 0),
    queryFn: async () => {
      const q = needle.replace(/[^\p{L}\p{M}0-9 -]/gu, "").slice(0, 60);
      if (needle && (!q || needle.length < 2)) return [];
      const customers = supabase
        .from("customers")
        .select("id,full_name,client_id");
      const [people, loans] = await Promise.all([
        q
          ? customers
              .or("full_name.ilike.%" + q + "%,client_id.ilike.%" + q + "%")
              .limit(5)
          : customers.in("id", recent),
        q
          ? supabase
              .from("loans")
              .select("id,loan_id")
              .ilike("loan_id", "%" + q + "%")
              .limit(4)
          : { data: [],error:null },
      ]);
      if(people.error||loans.error)throw people.error||loans.error;return [
        ...(people.data || []).sort((a,b)=>q?0:recent.indexOf(a.id)-recent.indexOf(b.id)).map((c) => [
          c.full_name + " · " + c.client_id,
          "/customers/" + c.id,
        ]),
        ...(loans.data || []).map((l) => [l.loan_id, "/loans/" + l.id]),
      ];
    },
  });
  const results = sections.filter(([name]) =>
    name.toLowerCase().includes(term.toLowerCase()),
  );
  return (
    <div className="premium h-screen" data-hide-amounts={hideAmounts}>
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
          <Utilities />
          <ThemeToggle />
          <button
            title="Search (Ctrl / ⌘ K)"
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
            placeholder="Borrower, loan ID or page"
            onKeyDown={(e) => {
              if (e.key === "Escape") {
                e.preventDefault();
                search.current?.close();
              }
              if (e.key === "Enter")
                search.current?.querySelector("a")?.click();
            }}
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
        {needle === term.trim() && matches.length > 0 && (
          <>
            <small className="px-4">
              {needle ? "Borrowers & loans" : "Recently viewed"}
            </small>
            {matches.map(([name, url]) => (
              <Link
                key={url}
                href={url}
                onClick={() => search.current?.close()}
              >
                {name}
              </Link>
            ))}
          </>
        )}
        {results.map(([name, url]) => (
          <Link key={url} href={url} onClick={() => search.current?.close()}>
            {name}
          </Link>
        ))}
        {!results.length && !matches.length && (
          <p>{isFetching ? "Searching…" : "No matches"}</p>
        )}
      </dialog>
      <aside
        className="toolrail"
        aria-label="Shortcuts"
        onScroll={hideTip}
        onClick={hideTip}
      >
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
        <span
          key={tip.label}
          className="rail-tip"
          role="tooltip"
          style={{ left: tip.left, top: tip.top }}
        >
          {tip.label}
        </span>
      )}
      <main className="min-w-0 overflow-hidden">
        <div
          key={pathname}
          ref={scroll}
          data-section={pathname.split("/")[1] || "home"}
          className="touch-scroll premium-content"
        >
          {loadingProfile ? (
            <ContentLoader label="Loading profile" />
          ) : (
            children
          )}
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
      <span
        aria-hidden="true"
        className={`w-1.5 h-1.5 rounded-full bg-indigo-600 -mb-1 mt-0.5 ${active ? "opacity-100" : "opacity-0"}`}
      />
    </Link>
  );
}
