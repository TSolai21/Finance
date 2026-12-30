"use client";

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
  User,
  Building,
} from "lucide-react";
import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/lib/supabase";
import { useAppStore } from "@/store/appStore";
import { BrandLogo } from "@/components/ui/BrandLogo";

export function Layout({ children }: { children: React.ReactNode }) {
  const search = useRef<HTMLDialogElement>(null);
  const [term, setTerm] = useState("");
  const scroll = useRef<HTMLDivElement>(null);
  const [isProfileModalOpen, setIsProfileModalOpen] = useState(false);

  const pathname = usePathname();
  const signOut = useAppStore((state) => state.signOut);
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
  const rail = (name: string, url: string, icon: React.ReactNode) => (
    <Link
      aria-label={name}
      title={name}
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
      <aside className="toolrail" aria-label="Shortcuts">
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
            title="Account and sign out"
            aria-label="Account and sign out"
            onClick={() => setIsProfileModalOpen(true)}
          >
            <LogOut size={18} />
          </button>
        </div>
      </aside>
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

        {/* Profile Modal (Bottom Sheet style on Mobile) */}
        {isProfileModalOpen && (
          <div
            className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-slate-900/40 backdrop-blur-sm animate-in fade-in duration-200"
            onClick={() => setIsProfileModalOpen(false)}
          >
            <div
              className="w-full sm:w-[400px] bg-white rounded-t-[32px] sm:rounded-[32px] p-6 pb-8 max-h-[90vh] overflow-y-auto animate-in slide-in-from-bottom-10 sm:slide-in-from-bottom-0 sm:zoom-in-95 duration-200 shadow-2xl"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="w-10 h-1.5 bg-slate-200 rounded-full mx-auto mb-8 sm:hidden" />

              <div className="flex flex-col items-center">
                <Portrait person={account} size={96} />

                <p className="text-[10px] font-bold text-slate-400 tracking-widest mt-3 uppercase">
                  Account Profile
                </p>
                <h2 className="text-2xl font-black text-slate-900 mt-1">
                  {profile?.full_name || "User"}
                </h2>
                <p className="text-sm text-slate-500 mt-0.5 font-medium">
                  {user?.email}
                </p>

                {/* Role Badges */}
                <div className="flex items-center justify-center space-x-2 mt-4">
                  <span className="px-3 py-1.5 bg-slate-100 text-slate-700 text-[10px] font-bold uppercase rounded-lg border border-slate-200 tracking-wider">
                    {role === "Staff"
                      ? "Staff – Maker"
                      : role === "Manager"
                        ? "Manager – Checker"
                        : role === "Admin"
                          ? "Admin – Control"
                          : role}
                  </span>
                  <span className="px-3 py-1.5 bg-slate-100 text-slate-700 text-[10px] font-bold uppercase rounded-lg border border-slate-200 tracking-wider">
                    {profile?.branch_id || "MAIN BRANCH"}
                  </span>
                </div>

                {/* Mobile Quick Navigation Grid */}
                <div className="w-full mt-6 md:hidden">
                  <p className="text-[10px] font-bold text-slate-400 tracking-widest uppercase mb-2.5 text-center">
                    Quick Menu
                  </p>
                  <div className="grid grid-cols-3 gap-2 text-xs">
                    <Link
                      href="/collections"
                      onClick={() => setIsProfileModalOpen(false)}
                      className="flex flex-col items-center justify-center p-2.5 rounded-2xl bg-slate-50 border border-slate-200/70 text-slate-700 font-semibold active-press"
                    >
                      <CreditCard size={18} className="text-indigo-600 mb-1" />
                      <span>Collections</span>
                    </Link>
                    <Link
                      href="/reports"
                      onClick={() => setIsProfileModalOpen(false)}
                      className="flex flex-col items-center justify-center p-2.5 rounded-2xl bg-slate-50 border border-slate-200/70 text-slate-700 font-semibold active-press"
                    >
                      <Activity size={18} className="text-indigo-600 mb-1" />
                      <span>Reports</span>
                    </Link>
                    {(role === "Manager" || role === "Admin") && (
                      <>
                        <Link
                          href="/cash-management"
                          onClick={() => setIsProfileModalOpen(false)}
                          className="flex flex-col items-center justify-center p-2.5 rounded-2xl bg-slate-50 border border-slate-200/70 text-slate-700 font-semibold active-press"
                        >
                          <IndianRupee
                            size={18}
                            className="text-emerald-600 mb-1"
                          />
                          <span>Cash Desk</span>
                        </Link>
                        <Link
                          href="/approvals"
                          onClick={() => setIsProfileModalOpen(false)}
                          className="flex flex-col items-center justify-center p-2.5 rounded-2xl bg-slate-50 border border-slate-200/70 text-slate-700 font-semibold active-press"
                        >
                          <CheckCircle2
                            size={18}
                            className="text-amber-600 mb-1"
                          />
                          <span>Approvals</span>
                        </Link>
                        <Link
                          href="/settings/branches"
                          onClick={() => setIsProfileModalOpen(false)}
                          className="flex flex-col items-center justify-center p-2.5 rounded-2xl bg-slate-50 border border-slate-200/70 text-slate-700 font-semibold active-press"
                        >
                          <Building size={18} className="text-blue-600 mb-1" />
                          <span>Centers</span>
                        </Link>
                      </>
                    )}
                    {role === "Admin" && (
                      <Link
                        href="/settings"
                        onClick={() => setIsProfileModalOpen(false)}
                        className="flex flex-col items-center justify-center p-2.5 rounded-2xl bg-slate-50 border border-slate-200/70 text-slate-700 font-semibold active-press"
                      >
                        <Settings size={18} className="text-slate-700 mb-1" />
                        <span>Settings</span>
                      </Link>
                    )}
                  </div>
                </div>

                {/* Action Button */}
                <div className="w-full mt-6">
                  <button
                    onClick={signOut}
                    className="w-full bg-rose-50 text-rose-600 hover:bg-rose-100 py-4 rounded-2xl flex items-center justify-center font-bold text-sm transition-colors active-press tracking-wide border border-rose-100"
                  >
                    <LogOut size={18} className="mr-2 stroke-[2.5]" /> SIGN OUT
                  </button>
                </div>

                <button
                  onClick={() => setIsProfileModalOpen(false)}
                  className="w-full mt-5 text-center text-slate-400 hover:text-slate-600 font-bold text-[11px] tracking-wider uppercase py-2 active-press transition-colors"
                >
                  Cancel
                </button>
              </div>
            </div>
          </div>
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
      className={`flex flex-col items-center justify-center py-1 px-3 active-press transition-all relative ${active ? "text-indigo-600 font-bold" : "text-slate-500 hover:text-slate-800"}`}
    >
      <span
        className={`${active ? "scale-110 text-indigo-600 transition-transform" : "text-slate-500"}`}
      >
        {icon}
      </span>
      <span
        className={`text-[10px] mt-0.5 tracking-tight ${active ? "font-bold text-indigo-600" : "font-medium text-slate-500"}`}
      >
        {label}
      </span>
      {active && (
        <span className="w-1.5 h-1.5 rounded-full bg-indigo-600 -mb-1 mt-0.5" />
      )}
    </Link>
  );
}
