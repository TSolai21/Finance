"use client";

import {discard} from "@/components/ui/Feedback"
import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useQuery } from "@tanstack/react-query";
import { Activity, Building, CheckCircle2, CreditCard, IndianRupee, LogOut, Settings, ShieldCheck, X } from "lucide-react";
import { supabase } from "@/lib/supabase";
import { useAppStore } from "@/store/appStore";
import { Portrait } from "../ui/Portrait";
import { SkeletonText } from "../ui/ContentLoader";

type Props = {
  account: { full_name: string; photo_url?: string };
  email?: string;
  role?: string;
  branchId?: string | null;
  loading: boolean;
  dismiss: () => void;
};

export function AccountDialog({ account, email, role, branchId, loading, dismiss }: Props) {
  const dialog = useRef<HTMLDialogElement>(null);
  const action = useRef<HTMLButtonElement>(null);
  const [confirm, setConfirm] = useState(false);
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);
  const signOut = useAppStore(state => state.signOut);
  const branch = useQuery({
    queryKey: ["account-branch", branchId],
    enabled: !!branchId,
    queryFn: async () => {
      const { data, error } = await supabase.from("branches").select("name").eq("id", branchId).maybeSingle();
      if (error) throw error;
      return data?.name ?? null;
    },
  });

  useEffect(() => {
    const panel = dialog.current!;
    panel.showModal();
    return () => panel.close();
  }, []);

  const elevated = role === "Admin" || role === "Manager";
  const links = [
    { label: "Collections", href: "/collections", icon: CreditCard },
    { label: "Reports", href: "/reports", icon: Activity },
    ...(elevated ? [
      { label: "Cash desk", href: "/cash-management", icon: IndianRupee },
      { label: "Approvals", href: "/approvals", icon: CheckCircle2 },
      { label: "Centers", href: "/settings/branches", icon: Building },
    ] : []),
    ...(role === "Admin" ? [{ label: "Settings", href: "/settings", icon: Settings }] : []),
  ];
  const access = role === "Admin" ? "Admin · Control" : role === "Manager" ? "Manager · Checker" :
    role === "Staff" ? "Staff · Maker" : role || "Unavailable";

  function close() {
    if (busy) return;
    dialog.current?.close();
    dismiss();
  }

  async function logout() {
    if (busy) return;
    if (!confirm) {
      setConfirm(true);
      action.current?.focus();
      return;
    }
    setFailed(false);
    if(!await discard())return;
    setBusy(true);
    try {
      await signOut();
      dismiss();
    } catch {
      setFailed(true);
      setBusy(false);
    }
  }

  return (
    <dialog className="account-panel" ref={dialog} aria-labelledby="account-title"
      onCancel={e => { e.preventDefault(); close(); }}
      onClick={e => { if (e.target === e.currentTarget) close(); }}>
      <div>
        <header>
          <h2 id="account-title">Account profile</h2>
          <button type="button" onClick={close} disabled={busy} aria-label="Close profile"><X size={19}/></button>
        </header>
        <div className="account-body">
          <div className="account-identity">
            <Portrait person={account} size={68} />
            <div>
              <h3>{loading ? <SkeletonText label="Loading name"/> : account.full_name}</h3>
              {email && email !== account.full_name && <p>{email}</p>}
            </div>
          </div>
          <dl>
            <div><dt><ShieldCheck size={18}/>Role</dt><dd>{loading ? <SkeletonText label="Loading role"/> : access}</dd></div>
            <div><dt><Building size={18}/>Branch</dt>
              <dd>{loading || branch.isLoading ? <SkeletonText label="Loading branch"/> :
                branchId ? branch.data || "Unavailable" : role ? "Not assigned" : "Unavailable"}</dd>
            </div>
          </dl>
          {!confirm && <nav aria-label="Account shortcuts">
            {links.map(({label,href,icon:Icon}) => (
              <Link key={href} href={href} onClick={close}><Icon size={18}/>{label}</Link>
            ))}
          </nav>}
          {confirm && <p role="status" className="account-confirm">Sign out of RAM Finance?</p>}
          {failed && <p role="alert">Couldn’t sign out. Check your connection and try again.</p>}
          <footer>
            <button type="button" ref={action} disabled={busy}
              onClick={() => { if (confirm) { setFailed(false); setConfirm(false); } else close(); }}>
              {confirm ? "Stay signed in" : "Done"}
            </button>
            <button type="button" disabled={busy} aria-busy={busy} onClick={logout}>
              <LogOut size={17}/>{busy ? "Signing out…" : "Sign out"}
            </button>
          </footer>
        </div>
      </div>
    </dialog>
  );
}
