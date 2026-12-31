"use client";
import { RefreshCw } from "lucide-react";
export default function ErrorView({ retry }: { retry: () => void }) {
  return (
    <section className="saved21" role="alert">
      <RefreshCw size={30} />
      <h2>This page couldn’t load</h2>
      <p>
        Check your connection and try again. If you were saving a payment, check
        Collections before retrying.
      </p>
      <button onClick={retry}>Try again</button>
    </section>
  );
}
