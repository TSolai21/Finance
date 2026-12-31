"use client";
import { useEffect, useRef } from "react";
import { usePathname, useRouter } from "next/navigation";
import { Capacitor } from "@capacitor/core";
import { App } from "@capacitor/app";
import { Keyboard } from "@capacitor/keyboard";
import { clearChanges, discard, hasChanges, markChanged } from "./Feedback";

const interactive =
  "button:not(:disabled),a[href],textarea,input,select,[tabindex='0']";
const dismissLabel =
  /^(cancel|close|dismiss|back|skip & close|done|stay signed in)$/i;
function closeButton(panel: Element) {
  return [...panel.querySelectorAll<HTMLButtonElement>("button")].find(
    (el) =>
      !el.disabled &&
      (dismissLabel.test(el.innerText.trim()) ||
        /^close/i.test(el.ariaLabel || "") ||
        el.querySelector(".lucide-x")),
  );
}
export function dismissPanel(panel: HTMLElement) {
  if (panel instanceof HTMLDialogElement) {
    if (panel.dispatchEvent(new Event("cancel", { cancelable: true })))
      panel.close();
  } else if (panel.parentElement?.matches(".ram-entry"))
    panel
      .querySelector<HTMLButtonElement>('[aria-label="Close payment entry"]')
      ?.click();
  else closeButton(panel)?.click();
}
function activePanel() {
  return (
    document.querySelector<HTMLElement>("dialog.decide22[open]") ||
    [
      ...document.querySelectorAll<HTMLElement>("dialog[open],.modal-overlay"),
    ].at(-1)
  );
}

export function WorkspaceControls() {
  const route = usePathname();
  const router = useRouter();
  const lastItem = useRef<{ rect: DOMRect; url: string; at: number } | null>(
    null,
  );
  useEffect(() => {
    clearChanges();
    const origin = lastItem.current;
    if (
      origin &&
      origin.url === route &&
      performance.now() - origin.at < 2200
    ) {
      const area = document.querySelector(".premium-content");
      const animate = () => {
        const title = area?.querySelector<HTMLElement>("h1");
        if (!title) return false;
        if (
          !matchMedia("(prefers-reduced-motion: reduce)").matches &&
          document.documentElement.dataset.reduce !== "yes"
        ) {
          const r = title.getBoundingClientRect();
          title.animate(
            [
              {
                transform:
                  "translate(" +
                  (origin.rect.x - r.x) +
                  "px," +
                  (origin.rect.y - r.y) +
                  "px) scale(.65)",
                opacity: 0.24,
              },
              { transform: "none", opacity: 1 },
            ],
            { duration: 320, easing: "cubic-bezier(.2,.78,.2,1)" },
          );
        }
        return true;
      };
      lastItem.current = null;
      if (area && !animate()) {
        const observer = new MutationObserver(() => {
          if (animate()) observer.disconnect();
        });
        observer.observe(area, { childList: true, subtree: true });
        const timer = setTimeout(() => observer.disconnect(), 1800);
        return () => {
          clearTimeout(timer);
          observer.disconnect();
        };
      }
    }
  }, [route]);
  useEffect(() => {
    const controller = new AbortController();
    const options = { capture: true, signal: controller.signal };
    let hint: HTMLElement | undefined,
      source: HTMLElement | undefined,
      timer = 0;
    function hide() {
      clearTimeout(timer);
      hint?.remove();
      hint = undefined;
      if (source?.dataset.ramTitle) {
        if (!source.title) source.title = source.dataset.ramTitle;
        delete source.dataset.ramTitle;
      }
      source = undefined;
    }
    function tooltip(event: Event) {
      const node = (event.target as Element).closest<HTMLElement>(
        "button,a,summary,[title]",
      );
      if (node === source) return;
      hide();
      if (
        !node ||
        node.closest(".toolrail") ||
        (!node.title && (!node.ariaLabel || node.innerText.trim())) ||
        (event instanceof PointerEvent && event.pointerType === "touch")
      )
        return;
      if (event.type === "focusin" && !node.matches(":focus-visible")) return;
      source = node;
      const text = node.title || node.ariaLabel || "";
      if (node.title) {
        node.dataset.ramTitle = node.title;
        node.title = "";
      }
      timer = window.setTimeout(() => {
        if (!node.isConnected) return;
        const r = node.getBoundingClientRect();
        hint = document.createElement("span");
        hint.className = "tip22";
        hint.role = "tooltip";
        hint.textContent = text;
        const host = node.closest("dialog") || document.body;
        host.appendChild(hint);
        hint.style.left =
          Math.max(
            8,
            Math.min(
              innerWidth - hint.offsetWidth - 8,
              r.left + (r.width - hint.offsetWidth) / 2,
            ),
          ) + "px";
        hint.style.top =
          (r.top > hint.offsetHeight + 16
            ? r.top - hint.offsetHeight - 8
            : r.bottom + 8) + "px";
      }, 360);
    }
    document.addEventListener("pointerover", tooltip, options);
    document.addEventListener("focusin", tooltip, options);
    for (const event of ["scroll", "pointerdown", "focusout", "keydown"])
      document.addEventListener(event, hide, options);
    document.addEventListener(
      "pointerout",
      (e) => {
        if (source && !source.contains(e.relatedTarget as Node)) hide();
      },
      options,
    );

    function dirty(e: Event) {
      const node = e.target as HTMLElement;
      const form =
        node.closest<HTMLElement>(
          ".entry-page,.modal-overlay,[data-section=settings] form,[data-section=cash-management] form,dialog:has(input[name=goal])",
        ) ||
        (node.hasAttribute("data-money")
          ? node.closest<HTMLElement>(".premium-content")
          : null);
      if (form && !node.matches("[type=search],.ram-entry [role=combobox]"))
        markChanged(form);
    }
    document.addEventListener("input", dirty, options);
    document.addEventListener("change", dirty, options);
    document.addEventListener(
      "click",
      (e) => {
        if (
          e.defaultPrevented ||
          e.ctrlKey ||
          e.metaKey ||
          e.shiftKey ||
          e.altKey
        )
          return;
        const button = (e.target as Element).closest<HTMLElement>("a,button");
        if (!button) {
          const choice = (e.target as Element).closest("[role=option]");
          const owner = choice?.closest<HTMLElement>(".wizard,.modal-overlay");
          if (owner) markChanged(owner);
          return;
        }
        const link =
          button instanceof HTMLAnchorElement &&
          button.target !== "_blank" &&
          button.getAttribute("href")?.match(/^#?\//);
        const panel = button.closest(".modal-overlay");
        const closing =
          panel &&
          (dismissLabel.test(button.innerText.trim()) ||
            button.querySelector(".lucide-x") ||
            /^close/i.test(button.ariaLabel || ""));
        if (
          hasChanges() &&
          (link || closing || button.matches("[data-discard]"))
        ) {
          e.preventDefault();
          e.stopImmediatePropagation();
          void discard().then((ok) => {
            if (ok && button.isConnected) button.click();
          });
          return;
        }
        if (link) {
          const url = button
            .getAttribute("href")!
            .replace(/^#/, "")
            .split("?")[0];
          if (/^\/(loans|collections)\/(?!new$)[^/]+$/.test(url))
            lastItem.current = {
              url,
              rect: button.getBoundingClientRect(),
              at: performance.now(),
            };
        }
      },
      options,
    );
    window.addEventListener(
      "beforeunload",
      (e) => {
        if (hasChanges()) {
          e.preventDefault();
          e.returnValue = true;
        }
      },
      options,
    );
    const navigation = (window as Window & { navigation?: EventTarget })
      .navigation;
    navigation?.addEventListener(
      "navigate",
      (event) => {
        const ev = event as Event & {
          navigationType: string;
          destination: { url: string };
        };
        if (ev.navigationType !== "traverse" || !ev.cancelable || !hasChanges())
          return;
        const url = new URL(ev.destination.url);
        if (url.origin !== location.origin) return;
        ev.preventDefault();
        void discard().then((ok) => {
          if (ok)
            router.replace(
              url.hash.startsWith("#/")
                ? url.hash.slice(1)
                : url.pathname + url.search + url.hash,
            );
        });
      },
      options,
    );
    document.addEventListener(
      "keydown",
      (e) => {
        const node = e.target as HTMLElement;
        const panel = activePanel();
        if (e.key === "Escape" && !panel) {
          document
            .querySelectorAll("details[open]")
            .forEach((d) => d.removeAttribute("open"));
        }
        if (
          e.key === "Escape" &&
          panel?.matches(".modal-overlay") &&
          !node.closest("[role=combobox]")
        ) {
          e.preventDefault();
          dismissPanel(panel);
        }
        if (panel?.matches(".modal-overlay") && e.key === "Tab") {
          const controls = [
            ...panel.querySelectorAll<HTMLElement>(interactive),
          ].filter((el) => el.offsetHeight > 0);
          if (
            !panel.contains(node) ||
            node === controls[e.shiftKey ? 0 : controls.length - 1]
          ) {
            e.preventDefault();
            controls[e.shiftKey ? controls.length - 1 : 0]?.focus();
          }
        }
        if (
          ![
            "ArrowDown",
            "ArrowUp",
            "ArrowLeft",
            "ArrowRight",
            "Home",
            "End",
          ].includes(e.key)
        )
          return;
        const group = node.closest(
          ".jump,.record-tabs,.approval-tabs,.report-nav,.timeTabs,.tabs,.topline nav,.phoneDock,.sheet21",
        );
        if (!group || node.matches("input:not([type=search]),textarea,select"))
          return;
        if (node.matches("input") && !["ArrowDown", "ArrowUp"].includes(e.key))
          return;
        const items = [
          ...group.querySelectorAll<HTMLElement>(
            group.matches(".jump") ? "input,a" : "button:not(:disabled),a",
          ),
        ].filter((el) => el.offsetHeight);
        if (!items.length) return;
        const index = items.indexOf(node);
        const next =
          e.key === "Home"
            ? 0
            : e.key === "End"
              ? items.length - 1
              : (index +
                  items.length +
                  (["ArrowDown", "ArrowRight"].includes(e.key) ? 1 : -1)) %
                items.length;
        e.preventDefault();
        items[next].focus();
      },
      options,
    );
    document.addEventListener(
      "pointerdown",
      (e) => {
        document.querySelectorAll("details.datepick[open]").forEach((d) => {
          if (!d.contains(e.target as Node)) d.removeAttribute("open");
        });
      },
      options,
    );
    const viewport = window.visualViewport;
    function resize() {
      const short = !!viewport && innerHeight - viewport.height > 120;
      document.documentElement.toggleAttribute("data-keyboard", short);
      if (short && document.activeElement?.matches("input,textarea"))
        document.activeElement.scrollIntoView({ block: "nearest" });
    }
    viewport?.addEventListener("resize", resize, options);
    const listeners: Promise<{ remove: () => Promise<void> }>[] = [];
    if (Capacitor.getPlatform() === "android") {
      listeners.push(
        App.addListener("backButton", async ({ canGoBack }) => {
          if (document.activeElement?.matches("input,textarea")) {
            (document.activeElement as HTMLElement).blur();
            await Keyboard.hide().catch(() => {});
            return;
          }
          const panel = activePanel();
          if (panel) {
            dismissPanel(panel);
            return;
          }
          if (!(await discard())) return;
          if (canGoBack) router.back();
          else await App.minimizeApp();
        }),
      );
      listeners.push(
        Keyboard.addListener("keyboardDidShow", () => {
          document.documentElement.setAttribute("data-keyboard", "");
          document.activeElement?.scrollIntoView({ block: "center" });
        }),
      );
      listeners.push(
        Keyboard.addListener("keyboardDidHide", () =>
          document.documentElement.removeAttribute("data-keyboard"),
        ),
      );
    }
    return () => {
      controller.abort();
      hide();
      listeners.forEach(
        (p) => void p.then((handle) => handle.remove()).catch(() => {}),
      );
    };
  }, [router]);
  return null;
}
