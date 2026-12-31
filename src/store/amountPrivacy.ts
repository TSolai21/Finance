"use client";
import { create } from "zustand";
import { persist } from "zustand/middleware";

export const mask = "₹••••";
export const useAmountPrivacy = create<{
  hidden: boolean;
  toggle: () => void;
}>()(
  persist(
    (set) => ({
      hidden: false,
      toggle: () => set((state) => ({ hidden: !state.hidden })),
    }),
    { name: "ram21:amount-privacy" },
  ),
);
export function useMoneyDisplay() {
  const hidden = useAmountPrivacy((state) => state.hidden);
  return {
    hidden,
    displayMoney: (value: string | number | undefined | null) =>
      hidden ? mask : "₹" + (value ?? ""),
    displayText: (text: string) =>
      hidden ? text.replace(/₹\s*[-+]?[\d,]+(?:\.\d+)?/g, mask) : text,
  };
}
