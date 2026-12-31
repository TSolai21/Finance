"use client";

import { useLayoutEffect, useRef, useState, type ReactNode } from "react";
import { Maximize2, X } from "lucide-react";

type CardProps = {
  title: string;
  children: ReactNode;
  className: string;
  id?: string;
  extra?: ReactNode;
};

export function FocusCard({ title, children, className, id, extra }: CardProps) {
  const card = useRef<HTMLElement>(null);
  const dialog = useRef<HTMLDialogElement>(null);
  const opener = useRef<HTMLButtonElement>(null);
  const [height, setHeight] = useState(0);
  const animation = useRef<Animation | null>(null);

  function move(back: boolean) {
    const panel = dialog.current;
    if (!panel || !card.current) return;
    animation.current?.cancel();
    function finish() {
      if (back) {
        panel?.close();
        setHeight(0);
        opener.current?.focus({ preventScroll: true });
      }
    }
    if (document.documentElement.dataset.reduce==="yes" || matchMedia("(prefers-reduced-motion: reduce)").matches || !panel.animate) {
      finish();
      return;
    }
    const from = card.current.getBoundingClientRect();
    const to = panel.getBoundingClientRect();
    const x = from.left + from.width / 2 - to.left - to.width / 2;
    const y = from.top + from.height / 2 - to.top - to.height / 2;
    const frames = [
      { transform: `translate(${x}px, ${y}px) scale(${from.width/to.width}, ${from.height/to.height})`, opacity: .38 },
      { transform: "translate(0,0) scale(1)", opacity: 1 },
    ];
    animation.current = panel.animate(back ? frames.reverse() : frames, {
      duration: back ? 190 : 330, easing: "cubic-bezier(.2,.78,.2,1)"
    });
    animation.current.onfinish = finish;
  }

  useLayoutEffect(() => {
    if (!height) return;
    const panel = dialog.current!;
    const closed = () => setHeight(0);
    panel.addEventListener("close", closed);
    panel.showModal();
    move(false);
    return () => {
      panel.removeEventListener("close", closed);
      animation.current?.cancel();
      panel.close();
    };
  }, [height]);

  function expand() {
    if (card.current) setHeight(card.current.getBoundingClientRect().height);
  }

  return (
    <>
      <section className={className + " focus-card"} ref={card} id={id}
        style={height ? { height, minHeight:height } : undefined}
        onClick={e=>{
          const target = e.target as Element;
          if (!target.closest("a,button,input,select,textarea,label,summary,dialog,[role=button]") &&
            !window.getSelection()?.toString()) expand();
        }}>
        {!height && children}
        <button type="button" className="enlarge" ref={opener} aria-label={"Expand "+title}
          aria-haspopup="dialog" title={"Expand "+title} onClick={expand}><Maximize2 size={14}/></button>
      </section>
      {!!height && (
        <dialog className="focus-view" data-card={className} ref={dialog} aria-label={title}
          onCancel={e=>{ e.preventDefault(); move(true); }}
          onClick={e=>{
            if (e.target !== e.currentTarget) return;
            const box=e.currentTarget.getBoundingClientRect();
            if(e.clientX<box.left || e.clientX>box.right || e.clientY<box.top || e.clientY>box.bottom) move(true);
          }}>
          <header><span>{title}</span><button type="button" aria-label="Close expanded card" onClick={()=>move(true)}><X size={19}/></button></header>
          <div className={className}>{children}</div>
          {extra}
        </dialog>
      )}
    </>
  );
}
