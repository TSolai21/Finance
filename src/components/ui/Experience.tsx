"use client";
import { dismissPanel } from "./WorkspaceControls";
import { clearChanges, discard, notify } from "./Feedback";
import { useAmountPrivacy } from "@/store/amountPrivacy";
import { useEffect, useState, useRef } from "react";
import {
  Eye,
  EyeOff,
  Check,
  Copy,
  Pencil,
  WifiOff,
  RefreshCw,
} from "lucide-react";
import { useQueryClient } from "@tanstack/react-query";
import { useAppStore } from "@/store/appStore";
import { useWorkspace } from "@/store/workspace";
import { Amount } from "./Amount";
import { usePathname } from "next/navigation";

export function read(key: string) {
  try {
    return localStorage.getItem("ram21:" + key) || "";
  } catch {
    return "";
  }
}
export function save(key: string, value: string) {
  try {
    localStorage.setItem("ram21:" + key, value);
  } catch {}
}
export function useFilter(name: string, initial = "ALL") {
  const id = useAppStore((s) => s.user?.id);
  const key = id + ":" + name;
  const [value, set] = useState(() => read(key) || initial);
  return [
    value,
    (v: string) => {
      set(v);
      save(key, v);
    },
  ] as const;
}
export function CopyValue({ value }: { value: string }) {
  const [note, set] = useState("");
  return (
    <button
      type="button"
      className="copy21"
      title="Copy"
      aria-label={"Copy " + value}
      onClick={async (e) => {
        e.preventDefault();
        e.stopPropagation();
        try {
          await navigator.clipboard.writeText(value);
          set("Copied");
        } catch {
          set("Copy unavailable");
        }
        setTimeout(() => set(""), 1800);
      }}
    >
      {note || <Copy size={14} />}
    </button>
  );
}
export function Target({ total, updated }: { total: number; updated: number }) {
  const center = useWorkspace((s) => s.center);
  const id = useAppStore((s) => s.user?.id);
  const key = "target:" + id + ":" + center.id;
  const [target, set] = useState(() => Number(read(key)) || 0);
  const modal = useRef<HTMLDialogElement>(null);
  const percent = target
    ? Math.min(100, Math.floor((total * 100) / target))
    : 0;
  return (
    <section className="goal21">
      <div className="ring21">
        <svg viewBox="0 0 44 44">
          <circle cx="22" cy="22" r="19" />
          <circle
            key={percent}
            cx="22"
            cy="22"
            r="19"
            pathLength="100"
            strokeDasharray={percent + " 100"}
          />
        </svg>
        {target ? percent + "%" : "—"}
      </div>
      <div>
        <small>Approved today</small>
        <strong>
          <Amount value={total} />
        </strong>
      </div>
      <button type="button" onClick={() => modal.current?.showModal()}>
        <span>
          <small>Daily target</small>
          <strong>{target ? <Amount value={target} /> : "Set target"}</strong>
        </span>
        <Pencil size={14} />
      </button>
      {target > 0 && (
        <div>
          <small>{total >= target ? "Target reached" : "Remaining"}</small>
          <strong>
            {total >= target ? (
              <Check size={22} />
            ) : (
              <Amount value={target - total} />
            )}
          </strong>
        </div>
      )}
      <small className="sync21">
        <i />
        Updated{" "}
        {new Date(updated).toLocaleTimeString("en-IN", {
          hour: "2-digit",
          minute: "2-digit",
          timeZone: "Asia/Kolkata",
        })}{" "}
        IST
      </small>
      <dialog
        ref={modal}
        className="sheet21"
        aria-label="Daily target"
        onCancel={async (e) => {
          e.preventDefault();
          if (await discard()) modal.current?.close();
        }}
        onClose={() => modal.current?.querySelector("form")?.reset()}
      >
        <form
          onSubmit={(e) => {
            e.preventDefault();
            const n = Number(new FormData(e.currentTarget).get("goal"));
            save(key, String(n));
            clearChanges();
            notify(n ? "Daily target saved" : "Daily target cleared", false);
            set(n);
            modal.current?.close();
          }}
        >
          <h2>Daily target</h2>
          <p>
            {center.name} · Personal goal on this device. Only approved
            collections count. Enter 0 to clear.
          </p>
          <label>
            Amount in rupees
            <input
              name="goal"
              type="number"
              inputMode="numeric"
              required
              min="0"
              max="999999999"
              defaultValue={target || ""}
            />
          </label>
          <footer>
            <button
              type="button"
              onClick={async () => {
                if (await discard()) modal.current?.close();
              }}
            >
              Cancel
            </button>
            <button>Save target</button>
          </footer>
        </form>
      </dialog>
    </section>
  );
}
export function Utilities() {
  const [offline, setOffline] = useState(false);
  const [notice, setNotice] = useState("");
  const [pull, setPull] = useState(0);
  const { hidden, toggle } = useAmountPrivacy();
  const client = useQueryClient();
  const path = usePathname();
  const user = useAppStore((s) => s.user?.id);
  useEffect(() => {
    const key = "center:" + user;
    try {
      const c = JSON.parse(read(key));
      if (c?.id && typeof c.name === "string")
        useWorkspace.getState().select(c);
    } catch {}
    return useWorkspace.subscribe((s) => {
      if (useAppStore.getState().user?.id === user)
        save(key, JSON.stringify(s.center));
    });
  }, [user]);
  useEffect(() => {
    let timer: number;
    const show = (text: string) => {
      setNotice(text);
      window.clearTimeout(timer);
      timer = window.setTimeout(() => setNotice(""), 2500);
    };
    const sync = () => {
      setOffline(!navigator.onLine);
    };
    const online = () => {
      sync();
      show("Back online");
    };
    sync();
    window.addEventListener("online", online);
    window.addEventListener("offline", sync);
    return () => {
      window.clearTimeout(timer);
      window.removeEventListener("online", online);
      window.removeEventListener("offline", sync);
    };
  }, []);
  useEffect(() => {
    let start = 0,
      dist = 0,
      sheet: HTMLElement | null = null;
    const area = document.querySelector(".premium-content");
    function down(e: TouchEvent) {
      const node = e.target as HTMLElement;
      sheet = node.closest<HTMLElement>(
        "dialog[open]:not(.decide22),.modal-overlay>div,.ram-entry>div",
      );
      if (e.touches.length !== 1 || !matchMedia("(max-width: 760px)").matches) {
        sheet = null;
        start = 0;
        return;
      }
      if (node.closest("button,input,a,select,textarea")) sheet = null;
      if (
        sheet &&
        (sheet.scrollTop ||
          e.touches[0].clientY - sheet.getBoundingClientRect().top > 55)
      )
        sheet = null;
      start =
        sheet ||
        ((path === "/" ||
          ["/loans", "/customers", "/collections"].includes(path)) &&
          area?.contains(node) &&
          !area.scrollTop &&
          !node.closest("dialog,input,select,button") &&
          !document.querySelector("dialog[open],.modal-overlay"))
          ? e.touches[0].clientY
          : 0;
    }
    function move(e: TouchEvent) {
      if (!start) return;
      dist = Math.max(0, e.touches[0].clientY - start);
      if (sheet) {
        if (dist > 0 && e.cancelable) e.preventDefault();
        sheet.style.translate = "0 " + dist * 0.65 + "px";
      } else if (!area?.scrollTop) setPull(Math.min(dist, 110));
    }
    function stop(e: TouchEvent) {
      if (sheet) sheet.style.translate = "";
      if (dist > 85 && e.type === "touchend" && (sheet || !area?.scrollTop)) {
        if (sheet) dismissPanel(sheet);
        else if (!area?.scrollTop)
          void client.refetchQueries({ type: "active" });
      }
      dist = start = 0;
      sheet = null;
      setPull(0);
    }
    document.addEventListener("touchstart", down, { passive: true });
    document.addEventListener("touchmove", move, { passive: false });
    document.addEventListener("touchend", stop);
    document.addEventListener("touchcancel", stop);
    return () => {
      document.removeEventListener("touchstart", down);
      document.removeEventListener("touchmove", move);
      document.removeEventListener("touchend", stop);
      document.removeEventListener("touchcancel", stop);
    };
  }, [path, client]);
  return (
    <>
      <button
        type="button"
        title={hidden ? "Show amounts" : "Hide amounts"}
        aria-label={hidden ? "Show amounts" : "Hide amounts"}
        aria-pressed={hidden}
        onClick={toggle}
      >
        {hidden ? <EyeOff size={18} /> : <Eye size={18} />}
      </button>
      {offline ? (
        <span className="toast21" role="status">
          <WifiOff size={16} />
          Offline · Updates paused
        </span>
      ) : notice ? (
        <span className="toast21" role="status">
          <Check size={16} />
          {notice}
        </span>
      ) : pull > 10 ? (
        <span className="toast21">
          <RefreshCw size={16} />
          {pull > 85 ? "Release to refresh" : "Pull to refresh"}
        </span>
      ) : null}
    </>
  );
}
