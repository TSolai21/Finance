"use client";

import { discard } from "./Feedback";
import { SkeletonText } from "@/components/ui/ContentLoader";
import { ArrowLeft, ArrowRight, Check, X } from "lucide-react";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { useRouter } from "next/navigation";

type Stage = {
  name: string;
  body: ReactNode;
  review: Record<string, string | undefined | null>;
  validate?: () => string | undefined;
};
type Props = {
  title: string;
  reference: string;
  stages: Stage[];
  summary: ReactNode;
  confirm: string;
  submit: () => void;
  busy: boolean;
  error: string | null;
  clear: () => void;
};

export function Steps({
  title,
  reference,
  stages,
  summary,
  confirm,
  submit,
  busy,
  error,
  clear,
}: Props) {
  const [step, setStep] = useState(0);
  const [notice, setNotice] = useState("");
  const router = useRouter();
  const heading = useRef<HTMLHeadingElement>(null);
  const labels = [...stages.map((s) => s.name), "Review", "Submit"];
  const review = stages.length;
  const final = step === review + 1;
  function go(next: number) {
    clear();
    setNotice("");
    setStep(next);
  }
  useEffect(() => {
    heading.current?.closest(".premium-content")?.scrollTo({ top: 0 });
    if (step) heading.current?.focus({ preventScroll: true });
  }, [step]);
  const advance = (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (busy || !reference) return;
    if (final) {
      submit();
      return;
    }
    const message = stages[step]?.validate?.();
    if (message) {
      setNotice(message);
      return;
    }
    go(step + 1);
  };
  return (
    <div className="entry-page wizard">
      <header>
        <h1>{title}</h1>
        <span>
          {reference || <SkeletonText label="Generating reference" />}
        </span>
        <button
          type="button"
          aria-label="Close form"
          disabled={busy}
          onClick={async () => {
            if (await discard()) router.back();
          }}
        >
          <X size={19} />
        </button>
      </header>
      <nav aria-label={title + " progress"}>
        {labels.map((label, i) => (
          <button
            key={label}
            type="button"
            className={i < step ? "complete" : ""}
            aria-current={i === step ? "step" : undefined}
            disabled={busy || i >= step}
            onClick={() => go(i)}
          >
            <span>{i < step ? <Check size={16} /> : i + 1}</span>
            {label}
          </button>
        ))}
      </nav>
      <form onSubmit={advance}>
        <div key={step} className="stage">
          <h2 ref={heading} tabIndex={-1}>
            Step {step + 1} of {labels.length} · {labels[step]}
          </h2>
          {step < review
            ? stages[step].body
            : final
              ? summary
              : stages.map(({ name, review: values }, i) => (
                  <section key={name} className="check-group">
                    <h3>
                      {name}
                      <button type="button" onClick={() => go(i)}>
                        Edit<span className="sr-only"> {name}</span>
                      </button>
                    </h3>
                    <dl>
                      {Object.entries(values).map(([key, value]) => (
                        <div key={key}>
                          <dt>{key}</dt>
                          <dd>{value || "—"}</dd>
                        </div>
                      ))}
                    </dl>
                  </section>
                ))}
        </div>
        {(error || notice) && <p role="alert">{error || notice}</p>}
        <footer>
          <button
            type="button"
            disabled={busy}
            onClick={async () => {
              if (step) go(step - 1);
              else if (await discard()) router.back();
            }}
          >
            <ArrowLeft size={16} />
            {step ? "Back" : "Cancel"}
          </button>
          <button
            key={step}
            type="submit"
            aria-busy={busy}
            disabled={busy || !reference}
          >
            {busy
              ? "Submitting…"
              : final
                ? confirm
                : step === review
                  ? "Continue to submit"
                  : "Continue"}
            <ArrowRight size={17} />
          </button>
        </footer>
      </form>
    </div>
  );
}
