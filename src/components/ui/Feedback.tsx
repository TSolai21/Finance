"use client";
import { useEffect, useRef, useState } from "react";
import { create } from "zustand";
import {
  CircleAlert,
  CheckCircle2,
  ShieldAlert,
  X,
  RefreshCw,
  SearchX,
} from "lucide-react";
import {
  useQueryClient,
  useMutation,
  type UseMutationOptions,
} from "@tanstack/react-query";
import { usePathname } from "next/navigation";

type Question = {
  text: string;
  action: string;
  reason: boolean;
  done: (reply: string | null) => void;
};
type Message = { text: string; error: boolean };
const feedback = create<{ question: Question | null; message: Message | null }>(
  () => ({ question: null, message: null }),
);
export function notify(
  text: string,
  error = !/successful|moved .*manager|sent for approval|^saved/i.test(text),
) {
  feedback.setState({ message: { text, error } });
}
function ask(text: string, action: string, reason = false) {
  return new Promise<string | null>((done) => {
    if (feedback.getState().question) {
      done(null);
      return;
    }
    feedback.setState({ question: { text, action, reason, done } });
  });
}
export const confirmAction = (
  text: string,
  action = /delete|remove/i.test(text) ? "Delete" : "Send for approval",
) => ask(text, action);
export const requestReason = (text: string) =>
  ask(text, "Reverse payment", true);
const changed = new Set<HTMLElement>();
export function markChanged(node: HTMLElement) {
  changed.add(node);
}
export function clearChanges() {
  changed.clear();
}
export function hasChanges() {
  for (const el of changed) if (!el.isConnected) changed.delete(el);
  return changed.size > 0;
}
export async function discard() {
  if (!hasChanges()) return true;
  if (
    !(await ask(
      "Your edits haven’t been saved. Leaving will discard them.",
      "Discard changes",
    ))
  )
    return false;
  clearChanges();
  return true;
}

// A synchronous lock closes the gap before React renders the pending state.
export function useWrite<T, V = void, E = Error>(
  options: UseMutationOptions<T, E, V>,
) {
  const busy = useRef(false);
  const mutation = useMutation(options);
  return {
    ...mutation,
    mutate: (...args: Parameters<typeof mutation.mutate>) => {
      if (busy.current) {
        notify("A save is already in progress.", false);
        return;
      }
      if (!navigator.onLine) {
        notify("You’re offline. Reconnect before saving.");
        return;
      }
      busy.current = true;
      void mutation
        .mutateAsync(...args)
        .catch(() => {})
        .finally(() => {
          busy.current = false;
        });
    },
  };
}

export function Empty({ title, detail }: { title: string; detail?: string }) {
  return (
    <div role="status" className="empty22">
      <SearchX size={24} />
      <strong>{title}</strong>
      {detail && <span>{detail}</span>}
    </div>
  );
}
export function Feedback() {
  const path = usePathname();
  const client = useQueryClient();
  const { question: q, message } = feedback();
  const dialog = useRef<HTMLDialogElement>(null);
  const [failed, setFailed] = useState(false);
  const [retrying, setRetrying] = useState(false);
  const [reason, setReason] = useState("");
  useEffect(() => {
    const cache = client.getQueryCache();
    const scan = () =>
      setFailed(
        cache
          .getAll()
          .some((query) => query.isActive() && query.state.status === "error"),
      );
    scan();
    return cache.subscribe(scan);
  }, [client, path]);
  useEffect(() => {
    return client.getMutationCache().subscribe((event) => {
      if (event.type !== "updated") return;
      if (event.action.type === "error" && !event.mutation.options.onError)
        notify("Couldn’t save changes. Check the record before trying again.");
    });
  }, [client]);
  useEffect(() => {
    if (!message) return;
    const timer = setTimeout(
      () => feedback.setState({ message: null }),
      message.error ? 6500 : 3600,
    );
    return () => clearTimeout(timer);
  }, [message]);
  useEffect(() => {
    if (q) {
      setReason("");
      dialog.current?.showModal();
      dialog.current?.querySelector<HTMLElement>("textarea,button")?.focus();
    } else dialog.current?.close();
  }, [q]);
  function reply(value: string | null) {
    dialog.current?.close();
    feedback.setState({ question: null });
    q?.done(value);
  }
  return (
    <>
      <dialog
        ref={dialog}
        aria-labelledby="decision-title"
        className="sheet21 decide22"
        onCancel={(e) => {
          e.preventDefault();
          reply(null);
        }}
      >
        {q && (
          <form
            onSubmit={(e) => {
              e.preventDefault();
              if (!q.reason || reason.trim())
                reply(q.reason ? reason.trim() : "yes");
            }}
          >
            <ShieldAlert size={28} />
            <h2 id="decision-title">{q.action}?</h2>
            <p>{q.text}</p>
            {q.reason && (
              <textarea
                placeholder="Reason for reversal"
                aria-label="Reason for reversal"
                value={reason}
                required
                rows={3}
                onChange={(e) => setReason(e.target.value)}
              />
            )}
            <footer>
              <button type="button" onClick={() => reply(null)}>
                Cancel
              </button>
              <button
                type="submit"
                disabled={q.reason && !reason.trim()}
                data-danger={q.action !== "Send for approval"}
              >
                {q.action}
              </button>
            </footer>
          </form>
        )}
      </dialog>
      <div className="feedback22">
        {message && (
          <div key={message.text} role={message.error ? "alert" : "status"}>
            {message.error ? <CircleAlert /> : <CheckCircle2 />}
            <span>{message.text}</span>
            <button
              aria-label="Dismiss message"
              onClick={() => feedback.setState({ message: null })}
            >
              <X size={16} />
            </button>
          </div>
        )}
        {failed && (
          <div role="alert">
            <CircleAlert />
            <span>Some records couldn’t load. Check your connection.</span>
            <button
              disabled={retrying}
              onClick={async () => {
                setRetrying(true);
                try {
                  await client.refetchQueries({
                    type: "active",
                    predicate: (q) => q.state.status === "error",
                  });
                } finally {
                  setRetrying(false);
                }
              }}
            >
              <RefreshCw size={15} className={retrying ? "animate-spin" : ""} />{" "}
              Retry
            </button>
          </div>
        )}
      </div>
    </>
  );
}
