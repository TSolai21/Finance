"use client";

import { clearChanges, discard, useWrite } from "@/components/ui/Feedback";
import { useMoneyDisplay } from "@/store/amountPrivacy";
import {Haptics,NotificationType} from "@capacitor/haptics";
import { Capacitor } from "@capacitor/core";
import { read } from "@/components/ui/Experience";
import { ContentLoader } from "@/components/ui/ContentLoader";
import { Portrait } from "@/components/ui/Portrait";
import { useWorkspace } from "@/store/workspace";
import { useRef, useState, useMemo, useEffect } from "react";
import { useRouter } from "next/navigation";
import {
  Save,
  Banknote,
  AlertCircle,
  X,
  Users,
  CheckCircle2,
} from "lucide-react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import Select from "react-select";
import { supabase } from "@/lib/supabase";
import { useAppStore } from "@/store/appStore";
import { customSelectStyles } from "@/components/ui/SelectStyles";
import {
  CashDenominations,
  calculateDenominationTotal,
} from "@/lib/cashManagement";
import { calculateLoanDemand } from "@/lib/installments";

const SINGLE_PRODUCT_FILTERS = [
  { value: "ALL", label: "All Loan Products (LAP, Monthly, MF)" },
  { value: "LAP", label: "LAP (Mortgage Loan)" },
  { value: "Monthly Interest", label: "Monthly Interest / Bullet" },
  { value: "Micro Finance", label: "Micro Finance" },
];

interface CenterClientRow {
  loanId: string;
  loanNumber: string;
  customerId: string;
  clientNumber: string;
  customerName: string;
  mobileNumber: string;
  dueAmount: number;
  collectedAmount: number;
  paymentMode: "Cash" | "UPI" | "Split";
  cashAmount: number;
  upiAmount: number;
  utrNumber: string;
  status: "Collected" | "Not Collected";
  attendance: "Present" | "Absent";
}

export default function CollectionForm() {
  const { displayMoney, displayText } = useMoneyDisplay();
  const router = useRouter();
  const queryClient = useQueryClient();
  const user = useAppStore((state) => state.user);

  // Entry Mode: Center Bulk Collection Sheet vs Single Loan (LAP / Monthly / Individual)
  const [entryMode, setEntryMode] = useState<"center-bulk" | "single">(
    "single",
  );
  const scope = useWorkspace((s) => s.center);
  const review = useRef<HTMLDialogElement>(null);
  const initialized = useRef(false);
  const [picking, setPicking] = useState(true);

  // Hierarchy & Product selections
  const [selectedCenterId, setSelectedCenterId] = useState(scope.id);
  const [selectedLoanId, setSelectedLoanId] = useState("");
  const [singleProductFilter, setSingleProductFilter] = useState<
    "ALL" | "LAP" | "Monthly Interest" | "Micro Finance"
  >("ALL");
  const [singlePaymentType, setSinglePaymentType] = useState<
    "EMI / Interest" | "Part-Payment"
  >("EMI / Interest");

  // Single Entry details
  const [amount, setAmount] = useState("");
  const [paymentMode, setPaymentMode] = useState<
    "Cash" | "UPI" | "Bank Transfer" | "Split"
  >("Cash");
  const [splitCashAmount, setSplitCashAmount] = useState("");
  const splitUpiAmount =
    Number(splitCashAmount) > 0 && Number(amount) > Number(splitCashAmount)
      ? String(
          Math.round((Number(amount) - Number(splitCashAmount)) * 100) / 100,
        )
      : "";
  const [utrNumber, setUtrNumber] = useState("");
  const [formError, setFormError] = useState<string | null>(null);

  // Bulk Center Clients State
  const [clientRows, setClientRows] = useState<CenterClientRow[]>([]);

  // Denominations State (for Cash collections)
  const [denominations, setDenominations] = useState<CashDenominations>({
    2000: 0,
    500: 0,
    200: 0,
    100: 0,
    50: 0,
    20: 0,
    10: 0,
    5: 0,
    2: 0,
    1: 0,
  });

  const saving = useRef(false);
  const audio = useRef<AudioContext | null>(null);
  const [saved, setSaved] = useState<{
    url: string;
    amount: number;
    label: string;
  } | null>(null);
  function complete(url: string, amount: number, label: string) {
    setSaved({ url, amount, label });
    clearChanges();
    try {
      if (
        Capacitor.isNativePlatform() &&
        Capacitor.isPluginAvailable("Haptics")
      ) {
        void Haptics
          .notification({ type: NotificationType.Success })
          .catch(() => navigator.vibrate?.(26));
      } else navigator.vibrate?.(26);
      const ctx = audio.current;
      if (ctx) {
        const osc = ctx.createOscillator(),
          gain = ctx.createGain();
        osc.frequency.value = 880;
        gain.gain.value = 0.06;
        gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.18);
        osc.connect(gain).connect(ctx.destination);
        osc.onended = () => void ctx.close();
        osc.start();
        osc.stop(ctx.currentTime + 0.2);
        audio.current = null;
      }
    } catch {}
  }
  // Centers query
  const { data: centers, isLoading: loadingCenters } = useQuery({
    queryKey: ["centers-collections"],
    queryFn: async () => {
      const { data,error } = await supabase
        .from("centers")
        .select("id, name, meeting_day, branches(name)");
      if(error)throw error;return data || [];
    },
  });

  // Active Loans query with customers and centers
  const { data: activeLoans, isLoading: loadingActiveLoans } = useQuery({
    queryKey: ["active-loans-full"],
    queryFn: async () => {
      const { data,error } = await supabase
        .from("loans")
        .select(
          `
          id,
          loan_id,
          cycle_number,
          principal_amount,
          tenure_weeks,
          emi_amount,
          first_emi_date,
          status,
          customer_id,
          center_id,
          loan_products (name, type, interest_rate),
          customers (
            id,
            client_id,
            full_name,
            photo_url,
            mobile_number,
            center_id,
            centers (id, name)
          )
        `,
        )
        .eq("status", "Active");
      if(error)throw error;return data || [];
    },
  });

  // Filtered Loans based on entry mode, center, and product type
  const filteredLoans = useMemo(() => {
    if (!activeLoans) return [];
    return activeLoans.filter((l: any) => {
      const cust = l.customers as any;
      const loanCenterId = l.center_id || cust?.center_id;
      const prodType = l.loan_products?.type || "Micro Finance";

      if (entryMode === "center-bulk") {
        if (selectedCenterId && loanCenterId !== selectedCenterId) return false;
        return true;
      }

      // Single Loan mode: supports LAP, Monthly Interest, and MF without requiring a Center
      if (selectedCenterId && loanCenterId !== selectedCenterId) return false;
      if (singleProductFilter !== "ALL" && prodType !== singleProductFilter)
        return false;
      return true;
    });
  }, [activeLoans, selectedCenterId, entryMode, singleProductFilter]);

  useEffect(() => {
    if (initialized.current || !activeLoans) return;
    initialized.current = true;
    const id = new URLSearchParams(
      location.search || location.hash.split("?")[1] || "",
    ).get("loan");
    const loan = filteredLoans.find((l) => l.id === id);
    if (loan) {
      setSelectedLoanId(loan.id);
      setAmount(String(loan.emi_amount || ""));
      setPicking(false);
    }
  }, [activeLoans, filteredLoans]);
  function clearPayment() {
    setAmount("");
    setSplitCashAmount("");
    setUtrNumber("");
    setPaymentMode("Cash");
    setFormError(null);
    setSinglePaymentType("EMI / Interest");
    setDenominations({
      2000: 0,
      500: 0,
      200: 0,
      100: 0,
      50: 0,
      20: 0,
      10: 0,
      5: 0,
      2: 0,
      1: 0,
    });
  }
  // Sync client rows when selected center changes
  useEffect(() => {
    if (!selectedCenterId) {
      setClientRows([]);
      return;
    }

    const rows: CenterClientRow[] = filteredLoans.map((l) => {
      const cust = l.customers as any;
      const due =
        l.emi_amount || Math.round((l.principal_amount || 15000) / 25);
      return {
        loanId: l.id,
        loanNumber: l.loan_id,
        customerId: l.customer_id,
        clientNumber: cust?.client_id || "RF0000",
        customerName: cust?.full_name || "Borrower",
        mobileNumber: cust?.mobile_number || "",
        dueAmount: due,
        collectedAmount: due, // Default to due amount for fast entry
        paymentMode: "Cash",
        cashAmount: due,
        upiAmount: 0,
        utrNumber: "",
        status: "Collected",
        attendance: "Present",
      };
    });
    setClientRows(rows);
  }, [selectedCenterId, filteredLoans]);

  // Selected Loan Object for Single Mode
  const currentLoan = useMemo(() => {
    return activeLoans?.find((l) => l.id === selectedLoanId);
  }, [activeLoans, selectedLoanId]);

  // Collections for this loan to calculate demand in Single Mode
  const { data: pastCollections, isLoading: loadingPastCollections, isError: paymentHistoryError } = useQuery(
    {
      queryKey: ["loan-collections-count", selectedLoanId],
      queryFn: async () => {
        if (!selectedLoanId) return [];
        const { data,error } = await supabase
          .from("collections")
          .select("amount, status")
          .eq("loan_id", selectedLoanId);
        if(error)throw error;return data || [];
      },
      enabled: !!selectedLoanId,
    },
  );

  // Demand Metrics Calculation in Single Mode
  const demandInfo = useMemo(() => {
    if (!currentLoan) return null;
    const approvedTotal =
      pastCollections
        ?.filter((c) => c.status === "Approved")
        .reduce((s, c) => s + c.amount, 0) || 0;
    return calculateLoanDemand(
      currentLoan.principal_amount,
      currentLoan.emi_amount || currentLoan.principal_amount / 25,
      approvedTotal,
      currentLoan.first_emi_date || undefined,
      currentLoan.tenure_weeks || undefined,
    );
  }, [currentLoan, pastCollections]);

  // Totals for Center Bulk Mode
  const bulkTotals = useMemo(() => {
    let totalDue = 0;
    let totalCollected = 0;
    let totalCash = 0;
    let totalUpi = 0;
    let collectedCount = 0;
    let pendingCount = 0;

    clientRows.forEach((row) => {
      totalDue += row.dueAmount;
      if (row.status === "Collected" && row.collectedAmount > 0) {
        totalCollected += row.collectedAmount;
        collectedCount++;
        if (row.paymentMode === "Cash") {
          totalCash += row.collectedAmount;
        } else if (row.paymentMode === "UPI") {
          totalUpi += row.collectedAmount;
        } else {
          totalCash += row.cashAmount || 0;
          totalUpi += row.upiAmount || 0;
        }
      } else {
        pendingCount++;
      }
    });

    return {
      totalDue,
      totalCollected,
      totalCash,
      totalUpi,
      collectedCount,
      pendingCount,
    };
  }, [clientRows]);

  // Calculate Cash Denomination Total
  const cashDenominationTotal = useMemo(() => {
    return calculateDenominationTotal(denominations);
  }, [denominations]);

  // Expected Cash Total based on mode
  const targetCashAmount =
    entryMode === "center-bulk"
      ? bulkTotals.totalCash
      : paymentMode === "Cash"
        ? parseFloat(amount || "0")
        : paymentMode === "Split"
          ? parseFloat(splitCashAmount || "0")
          : 0;

  // Update Denomination Count
  const handleDenomChange = (val: number, countStr: string) => {
    const count = parseInt(countStr) || 0;
    setDenominations((prev) => ({
      ...prev,
      [val]: Math.max(0, count),
    }));
  };

  // Auto-fill standard denominations for quick field entry
  const handleAutoFillDenominations = () => {
    let rem = targetCashAmount;
    const newDenom: CashDenominations = {
      2000: 0,
      500: 0,
      200: 0,
      100: 0,
      50: 0,
      20: 0,
      10: 0,
      5: 0,
      2: 0,
      1: 0,
    };
    for (const val of [500, 200, 100, 50, 20, 10]) {
      if (rem >= val) {
        const count = Math.floor(rem / val);
        newDenom[val] = count;
        rem %= val;
      }
    }
    setDenominations(newDenom);
  };

  // Row update handlers for Center Bulk Sheet
  const updateRow = (index: number, updates: Partial<CenterClientRow>) => {
    setClientRows((prev) => {
      const next = [...prev];
      const row = { ...next[index], ...updates };
      if (
        row.paymentMode === "Split" &&
        (updates.collectedAmount !== undefined ||
          updates.cashAmount !== undefined)
      ) {
        row.upiAmount =
          row.cashAmount > 0
            ? Math.max(
                0,
                Math.round((row.collectedAmount - row.cashAmount) * 100) / 100,
              )
            : 0;
      }
      next[index] = row;
      return next;
    });
  };

  // Bulk Center Collection Submission Mutation
  const submitCenterBulkCollections = useWrite({
    mutationFn: async () => {
      setFormError(null);
      if (clientRows.length === 0) {
        throw new Error("No active loans found for this center.");
      }

      const activeCollectedRows = clientRows.filter(
        (r) => r.status === "Collected" && r.collectedAmount > 0,
      );
      if (activeCollectedRows.length === 0) {
        throw new Error(
          "Please enter collection amounts for at least one client.",
        );
      }

      // Check UPI UTR numbers & Split breakdown
      for (const row of activeCollectedRows) {
        if (
          (row.paymentMode === "UPI" || row.paymentMode === "Split") &&
          !row.utrNumber.trim()
        ) {
          throw new Error(
            `Please enter the UPI UTR / Transaction number for client ${row.customerName} (${row.clientNumber}).`,
          );
        }
        if (row.paymentMode === "Split") {
          if (row.cashAmount <= 0 || row.upiAmount <= 0) {
            throw new Error(
              `For Split payment on ${row.customerName}, both Cash and UPI amounts must be greater than ₹0.`,
            );
          }
          if (
            Math.round((row.cashAmount + row.upiAmount) * 100) !==
            Math.round(row.collectedAmount * 100)
          ) {
            throw new Error(
              `Split mismatch for ${row.customerName}: Cash (${displayMoney(row.cashAmount)}) + UPI (${displayMoney(row.upiAmount)}) must equal Collected (${displayMoney(row.collectedAmount)}).`,
            );
          }
        }
      }

      // Check Cash Denominations
      if (
        bulkTotals.totalCash > 0 &&
        cashDenominationTotal !== bulkTotals.totalCash
      ) {
        throw new Error(
          `Center Cash Denomination total (${displayMoney(cashDenominationTotal)}) does not match Total Cash Collections (${displayMoney(bulkTotals.totalCash)}). Please reconcile physical cash notes.`,
        );
      }

      const todayDate = new Date().toISOString().slice(0, 10);
      const voucherTimestamp = todayDate.replace(/-/g, "");
      const insertPayloads = activeCollectedRows.map((row, idx) => {
        const rowCash =
          row.paymentMode === "Cash"
            ? row.collectedAmount
            : row.paymentMode === "Split"
              ? row.cashAmount
              : 0;
        const rowUpi =
          row.paymentMode === "UPI"
            ? row.collectedAmount
            : row.paymentMode === "Split"
              ? row.upiAmount
              : 0;
        return {
          loan_id: row.loanId,
          customer_id: row.customerId,
          amount: row.collectedAmount,
          payment_mode: row.paymentMode,
          cash_amount: rowCash,
          upi_amount: rowUpi,
          utr_number:
            row.paymentMode === "UPI" || row.paymentMode === "Split"
              ? row.utrNumber.trim()
              : null,
          voucher_number: `VCH-${voucherTimestamp}-${Math.floor(1000 + idx * 10 + Math.random() * 9)}`,
          denominations: rowCash > 0 ? denominations : null,
          collected_by: user?.id || null,
          status: "Draft", // Saved as Draft first; Agent explicitly clicks "Move to Manager" when ready
        };
      });

      const { data, error } = await supabase
        .from("collections")
        .insert(insertPayloads)
        .select();
      if (error) throw error;

      // Save MF Client Attendance for all clients in the center meeting
      try {
        const attendancePayloads = clientRows.map((row) => ({
          loan_id: row.loanId,
          customer_id: row.customerId,
          center_id: selectedCenterId || null,
          meeting_date: todayDate,
          status: row.attendance,
          marked_by: user?.id || null,
        }));
        await supabase
          .from("mf_attendance")
          .upsert(attendancePayloads, { onConflict: "loan_id,meeting_date" });
      } catch (attErr) {
        console.warn("Attendance save skipped:", attErr);
      }

      return data;
    },
    onSuccess: (data) => {
      queryClient.invalidateQueries({ queryKey: ["overview"] });
      queryClient.invalidateQueries({ queryKey: ["collections"] });
      queryClient.invalidateQueries({ queryKey: ["pending-collections"] });
      complete(
        "/collections",
        data.reduce((n, v) => n + Number(v.amount), 0),
        data.length + " payments",
      );
    },
    onError: (err: any) => {
      saving.current = false;
      void audio.current?.close();
      audio.current = null;
      setFormError(err.message || "Failed to submit center collections.");
    },
  });

  // Single Collection Submission Mutation
  const createSingleCollection = useWrite({
    mutationFn: async () => {
      setFormError(null);
      if (!selectedLoanId) throw new Error("Please select an active loan.");
      const numAmount = parseFloat(amount);
      if (!numAmount || numAmount <= 0)
        throw new Error("Please enter a valid collection amount.");

      const cAmt =
        paymentMode === "Cash"
          ? numAmount
          : paymentMode === "Split"
            ? parseFloat(splitCashAmount) || 0
            : 0;
      const uAmt =
        paymentMode === "UPI" || paymentMode === "Bank Transfer"
          ? numAmount
          : paymentMode === "Split"
            ? parseFloat(splitUpiAmount) || 0
            : 0;

      if (paymentMode === "Split") {
        if (cAmt <= 0 || uAmt <= 0) {
          throw new Error(
            "For Split payment, both Cash and UPI amounts must be greater than ₹0.",
          );
        }
        if (Math.round((cAmt + uAmt) * 100) !== Math.round(numAmount * 100)) {
          throw new Error(
            `Split mismatch: Cash (${displayMoney(cAmt)}) + UPI (${displayMoney(uAmt)}) must equal Total Collection (${displayMoney(numAmount)}).`,
          );
        }
      }

      if (cAmt > 0 && cashDenominationTotal !== cAmt) {
        throw new Error(
          `Denomination tally (${displayMoney(cashDenominationTotal)}) must match Cash Amount (${displayMoney(cAmt)}).`,
        );
      }

      if (paymentMode !== "Cash" && !utrNumber.trim()) {
        throw new Error("Please enter the UTR / Transaction Reference Number.");
      }

      const voucherCode = `VCH-${new Date().toISOString().slice(0, 10).replace(/-/g, "")}-${Math.floor(1000 + Math.random() * 9000)}`;

      const { data, error } = await supabase
        .from("collections")
        .insert({
          loan_id: selectedLoanId,
          customer_id: currentLoan?.customer_id,
          amount: numAmount,
          payment_mode: paymentMode,
          cash_amount: cAmt,
          upi_amount: uAmt,
          utr_number: utrNumber || null,
          voucher_number: voucherCode,
          denominations: cAmt > 0 ? denominations : null,
          principal_component:
            singlePaymentType === "Part-Payment" ? numAmount : 0,
          interest_component:
            singlePaymentType === "EMI / Interest" &&
            (currentLoan as any)?.loan_products?.type === "Monthly Interest"
              ? numAmount
              : 0,
          collected_by: user?.id || null,
          status: "Draft", // Saved as Draft first; Agent clicks "Move to Manager" when ready
        })
        .select()
        .single();

      if (error) throw error;
      return data;
    },
    onSuccess: (data) => {
      queryClient.invalidateQueries({ queryKey: ["overview"] });
      queryClient.invalidateQueries({ queryKey: ["collections"] });
      queryClient.invalidateQueries({ queryKey: ["pending-collections"] });
      complete(
        `/collections/${data.id}`,
        Number(data.amount),
        data.voucher_number + " · " + data.payment_mode,
      );
    },
    onError: (err: any) => {
      saving.current = false;
      void audio.current?.close();
      audio.current = null;
      setFormError(err.message || "Failed to submit collection.");
    },
  });

  useEffect(() => {
    if (formError)
      document.querySelector(".ram-entry .touch-scroll")?.scrollTo({ top: 0 });
  }, [formError]);
  const total =
    entryMode === "center-bulk" ? bulkTotals.totalCollected : Number(amount);
  const digital =
    entryMode === "center-bulk"
      ? bulkTotals.totalUpi
      : total - targetCashAmount;
  const invalidSplit =
    entryMode === "single"
      ? paymentMode === "Split" && !splitUpiAmount
      : clientRows.some(
          (r) =>
            r.paymentMode === "Split" &&
            r.status === "Collected" &&
            r.collectedAmount > 0 &&
            (!r.cashAmount || !r.upiAmount),
        );
  const issue = invalidSplit
    ? "Enter a cash portion smaller than the total to calculate UPI."
    : targetCashAmount > 0 && cashDenominationTotal !== targetCashAmount
      ? "Count the cash to match ₹" +
        targetCashAmount.toLocaleString("en-IN") +
        "."
      : "";
  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();if(entryMode==="single"&&paymentHistoryError)return;
    if (
      (entryMode === "single" && loadingPastCollections) ||
      issue ||
      !(total > 0) ||
      createSingleCollection.isPending ||
      submitCenterBulkCollections.isPending
    )
      return;
    if (!navigator.onLine) {
      setFormError("You’re offline. Reconnect to save your draft.");
      return;
    }
    if (entryMode === "single" && paymentMode !== "Cash" && !utrNumber.trim()) {
      setFormError("Enter a transaction reference.");
      return;
    }
    setFormError(null);
    review.current?.showModal();
  };

  if (saved)
    return (
      <section className="saved21" role="status">
        <svg viewBox="0 0 56 56" width="56" height="56" className="tick22" fill="none" stroke="currentColor" strokeWidth="3.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><circle cx="28" cy="28" r="24" pathLength="1"/><path pathLength="1" d="M16 28l8 8 16-17"/></svg>
        <h2>Draft saved</h2>
        <strong>{displayMoney(saved.amount.toLocaleString("en-IN"))}</strong>
        <p>{saved.label}</p>
        <p>Open the draft to submit it for approval.</p>
        <button onClick={() => router.push(saved.url)}>
          View {saved.url === "/collections" ? "collections" : "draft"}
        </button>
        <button
          onClick={() => {
            clearPayment();
            setSelectedLoanId("");
            setSelectedCenterId("");
            setPicking(true);
            setEntryMode("single");
            setSaved(null);
            saving.current = false;
            router.replace("/collections/new");
          }}
        >
          Next borrower
        </button>
      </section>
    );
  if (loadingCenters || loadingActiveLoans)
    return <ContentLoader view="form" label="Loading payment options" />;

  return (
    <div
      className="entry-page ram-entry"
      
    >
      <div
        className="w-full sm:w-[95%] max-w-[1160px] max-h-[95dvh] sm:max-h-[90dvh] bg-slate-50 rounded-t-[32px] sm:rounded-2xl overflow-hidden flex flex-col shadow-2xl animate-in slide-in-from-bottom-full sm:zoom-in-95 duration-300 relative"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="w-10 h-1.5 bg-slate-200 rounded-full mx-auto my-3 sm:hidden shrink-0" />

        <div className="min-h-0 overflow-y-auto touch-scroll px-4 sm:px-6 pb-5">
          {/* Header */}
          <div className="flex flex-col sm:flex-row sm:items-center justify-between sticky top-0 bg-slate-50/95 backdrop-blur-sm pt-3 pb-3 z-20 border-b border-slate-200/60 mb-4 gap-2.5">
            <div>
              <div className="flex items-center space-x-2.5">
                <h1 className="text-lg sm:text-xl font-black text-slate-800">
                  Record payment
                </h1>
              </div>
              <p className="text-slate-500 text-[11px] sm:text-xs mt-0.5">
                Save drafts here, then send them for approval from Collections.
              </p>
            </div>

            {/* Entry Mode Switcher */}
            <div className="flex items-center justify-between sm:justify-end space-x-2">
              <div className="bg-slate-200/80 p-1 rounded-xl flex items-center text-[11px] sm:text-xs font-bold">
                <button
                  type="button"
                  onClick={async () => {
                    if (entryMode !== "center-bulk") {
                      if(!await discard())return;clearPayment();
                      setSelectedLoanId("");
                      setPicking(true);
                      setEntryMode("center-bulk");
                    }
                  }}
                  className={`px-3 py-1.5 rounded-lg transition-all ${
                    entryMode === "center-bulk"
                      ? "bg-white text-indigo-700 shadow-xs"
                      : "text-slate-600 hover:text-slate-900"
                  }`}
                >
                  Group collection
                </button>
                <button
                  type="button"
                  onClick={async () => {
                    if (entryMode !== "single") {
                      if(!await discard())return;clearPayment();
                      setEntryMode("single");
                    }
                  }}
                  className={`px-3 py-1.5 rounded-lg transition-all ${
                    entryMode === "single"
                      ? "bg-white text-indigo-700 shadow-xs"
                      : "text-slate-600 hover:text-slate-900"
                  }`}
                >
                  Single loan
                </button>
              </div>

              <button
                aria-label="Close payment entry"
                onClick={async () =>
                  (await discard()) &&
                  router.back()
                }
                className="p-2 rounded-full hover:bg-slate-200 text-slate-500 transition-colors active-press bg-white shadow-xs border border-slate-100"
              >
                <X size={20} />
              </button>
            </div>
          </div>

          {/* Form Error Banner */}
          {formError && (
            <div className="mb-6 bg-rose-50 border-2 border-rose-300 text-rose-800 p-4 rounded-xl flex items-start space-x-3 text-xs font-semibold animate-in fade-in duration-200">
              <AlertCircle
                size={18}
                className="text-rose-600 shrink-0 mt-0.5"
              />
              <div>
                <p className="font-bold text-sm text-rose-900 mb-0.5">
                  Validation Error
                </p>
                <p>{displayText(formError)}</p>
              </div>
            </div>
          )}

          <form onSubmit={handleSubmit} className="space-y-4">
            {/* Step 1: Center Selection */}
            <section
              hidden={!picking && entryMode === "single" && !!currentLoan}
              className="bg-white p-4 sm:p-6 rounded-xl border border-slate-200 shadow-xs"
            >
              <div className="flex items-center justify-between mb-4 border-b border-slate-100 pb-2">
                <h2 className="text-base font-bold text-slate-800">
                  {entryMode === "center-bulk"
                    ? "Choose a center"
                    : "Find a loan"}
                </h2>
                {selectedCenterId && (
                  <span className="text-xs font-semibold text-indigo-600 bg-indigo-50 px-2 py-0.5 rounded">
                    {filteredLoans.length} Active Borrowers in Center
                  </span>
                )}
              </div>

              <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                {entryMode === "single" && (
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      Loan Product Type
                    </label>
                    <Select
                      value={SINGLE_PRODUCT_FILTERS.find(
                        (o) => o.value === singleProductFilter,
                      )}
                      options={SINGLE_PRODUCT_FILTERS}
                      onChange={async (opt: any) => {
                        if(!await discard())return;setSingleProductFilter((opt?.value || "ALL") as any);
                        clearPayment();
                        setSelectedLoanId("");
                      }}
                      isSearchable={false}
                      styles={customSelectStyles}
                    />
                  </div>
                )}

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    {entryMode === "center-bulk"
                      ? "Select Center *"
                      : "Center (optional)"}
                  </label>
                  <Select
                    options={
                      centers?.map((c) => ({
                        value: c.id,
                        label: `${c.name} (${(c.branches as any)?.name || "Branch"} • Meeting: ${c.meeting_day || "N/A"})`,
                      })) || []
                    }
                    value={selectedCenterId?{value:selectedCenterId,label:centers?.find(c=>c.id===selectedCenterId)?.name||"Selected center"}:null}
                    onChange={async (opt) => {
                      if(!await discard())return
                      setSelectedCenterId(opt?.value || "");
                      clearPayment();
                      setSelectedLoanId("");
                    }}
                    isClearable
                    placeholder={
                      entryMode === "center-bulk"
                        ? "Select a center"
                        : "All loans"
                    }
                    styles={customSelectStyles}
                  />
                </div>

                {entryMode === "single" && (
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      Borrower and loan *
                    </label>
                    <Select
                      value={
                        currentLoan
                          ? {
                              value: currentLoan.id,
                              label: `${currentLoan.loan_id} (${(currentLoan as any).loan_products?.type || "Loan"}) • ${(currentLoan.customers as any)?.full_name}`,
                            }
                          : null
                      }
                      options={filteredLoans.map((l: any) => ({
                        value: l.id,
                        label: `${l.loan_id} [${l.loan_products?.type || "MF"}] • ${l.customers?.full_name} (${l.customers?.client_id}) • Due: ${displayMoney(l.emi_amount || "Part-Pay")}`,
                      }))}
                      onChange={async (opt) => {
                        if(!await discard())return;clearPayment();
                        setSelectedLoanId(opt?.value || "");
                        setPicking(!opt);
                        if (opt) {
                          const l = activeLoans?.find(
                            (item) => item.id === opt.value,
                          );
                          if (l?.emi_amount) setAmount(l.emi_amount.toString());
                          else setAmount("");
                        }
                      }}
                      placeholder="Search loans"
                      isSearchable
                      styles={customSelectStyles}
                    />
                  </div>
                )}
              </div>
            </section>

            {/* CENTER BULK SHEET: ALL CLIENTS IN SINGLE PAGE */}
            {entryMode === "center-bulk" && (
              <>
                <section className="bg-white rounded-xl border border-slate-200 shadow-xs overflow-hidden">
                  <div className="px-6 py-4 border-b border-slate-100 flex flex-col sm:flex-row sm:items-center justify-between gap-2 bg-slate-50/70">
                    <div>
                      <h2 className="text-base font-bold text-slate-800">
                        2. Center Collection Sheet ({clientRows.length} Clients)
                      </h2>
                      <p className="text-xs text-slate-500">
                        Enter collection amounts, toggle Cash/UPI, and capture
                        UTR numbers
                      </p>
                    </div>

                    <div className="flex items-center space-x-2 text-xs">
                      <span className="bg-emerald-50 text-emerald-700 px-2.5 py-1 rounded-md font-bold border border-emerald-200">
                        Collecting: {bulkTotals.collectedCount}
                      </span>
                      <span className="bg-slate-100 text-slate-600 px-2.5 py-1 rounded-md font-medium">
                        Pending/Skip: {bulkTotals.pendingCount}
                      </span>
                    </div>
                  </div>

                  {clientRows.length === 0 ? (
                    <div className="p-12 text-center text-slate-400 text-xs">
                      {selectedCenterId
                        ? "No active loan accounts found for this center."
                        : "Please select a Center above to display all assigned borrowers."}
                    </div>
                  ) : (
                    <>
                      {/* Mobile & Tablet Card View (< lg) */}
                      <div className="divide-y divide-slate-100 lg:hidden">
                        {clientRows.map((row, idx) => (
                          <div
                            key={row.loanId}
                            className={`p-4 space-y-3 ${row.status === "Not Collected" ? "bg-slate-50/70 opacity-70" : "bg-white"}`}
                          >
                            <div className="flex items-start justify-between gap-2">
                              <div className="min-w-0">
                                <div className="flex items-center space-x-2">
                                  <span className="font-mono text-[10px] text-slate-400 font-bold">
                                    #{idx + 1}
                                  </span>
                                  <p className="font-bold text-slate-900 text-sm truncate">
                                    {row.customerName}
                                  </p>
                                </div>
                                <div className="flex items-center space-x-1.5 mt-0.5 text-[11px] font-mono">
                                  <span className="text-indigo-700 bg-indigo-50 px-1.5 py-0.2 rounded border border-indigo-100">
                                    {row.clientNumber}
                                  </span>
                                  <span className="text-slate-600 font-bold">
                                    {row.loanNumber}
                                  </span>
                                  <span className="text-slate-400">
                                    • Due: {displayMoney(row.dueAmount.toLocaleString())}
                                  </span>
                                </div>
                              </div>

                              <button
                                type="button"
                                onClick={() =>
                                  updateRow(idx, {
                                    status:
                                      row.status === "Collected"
                                        ? "Not Collected"
                                        : "Collected",
                                    collectedAmount:
                                      row.status === "Collected"
                                        ? 0
                                        : row.dueAmount,
                                  })
                                }
                                className={`px-2.5 py-1 rounded-lg text-[11px] font-bold shrink-0 ${
                                  row.status === "Collected"
                                    ? "bg-emerald-100 text-emerald-800"
                                    : "bg-slate-200 text-slate-700"
                                }`}
                              >
                                {row.status === "Collected"
                                  ? "✓ Collected"
                                  : "✕ Skip"}
                              </button>
                            </div>

                            <div className="grid grid-cols-2 gap-2.5 items-end">
                              <div>
                                <label className="block text-[10px] font-bold text-slate-500 uppercase mb-1">
                                  Collected (₹)
                                </label>
                                <input
                                  type="number"
                                  min="0"
                                  data-money="" value={row.collectedAmount || ""}
                                  onChange={(e) =>
                                    updateRow(idx, {
                                      collectedAmount:
                                        parseFloat(e.target.value) || 0,
                                    })
                                  }
                                  disabled={row.status === "Not Collected"}
                                  className="w-full font-mono font-black text-sm px-3 py-2 rounded-lg border border-slate-300 focus:border-indigo-600 outline-none bg-white text-slate-800"
                                />
                              </div>
                              <div>
                                <label className="block text-[10px] font-bold text-slate-500 uppercase mb-1">
                                  Attendance
                                </label>
                                <button
                                  type="button"
                                  onClick={() =>
                                    updateRow(idx, {
                                      attendance:
                                        row.attendance === "Present"
                                          ? "Absent"
                                          : "Present",
                                    })
                                  }
                                  className={`w-full py-2 rounded-lg text-xs font-bold border ${
                                    row.attendance === "Present"
                                      ? "bg-indigo-50 text-indigo-800 border-indigo-200"
                                      : "bg-amber-50 text-amber-800 border-amber-200"
                                  }`}
                                >
                                  {row.attendance === "Present"
                                    ? "✓ Present"
                                    : "✕ Absent"}
                                </button>
                              </div>
                            </div>

                            <div className="space-y-2">
                              <div className="grid grid-cols-3 gap-1.5 bg-slate-100 p-1 rounded-xl">
                                <button
                                  type="button"
                                  onClick={() =>
                                    updateRow(idx, {
                                      paymentMode: "Cash",
                                      cashAmount: row.collectedAmount,
                                      upiAmount: 0,
                                    })
                                  }
                                  className={`py-1.5 text-xs font-bold rounded-lg ${row.paymentMode === "Cash" ? "bg-white text-emerald-700 shadow-xs" : "text-slate-500"}`}
                                >
                                  Cash
                                </button>
                                <button
                                  type="button"
                                  onClick={() =>
                                    updateRow(idx, {
                                      paymentMode: "UPI",
                                      cashAmount: 0,
                                      upiAmount: row.collectedAmount,
                                    })
                                  }
                                  className={`py-1.5 text-xs font-bold rounded-lg ${row.paymentMode === "UPI" ? "bg-white text-indigo-700 shadow-xs" : "text-slate-500"}`}
                                >
                                  UPI
                                </button>
                                <button
                                  type="button"
                                  onClick={() => {
                                    updateRow(idx, {
                                      paymentMode: "Split",
                                      cashAmount: 0,
                                      upiAmount: 0,
                                    });
                                  }}
                                  className={`py-1.5 text-xs font-bold rounded-lg ${row.paymentMode === "Split" ? "bg-white text-purple-700 shadow-xs" : "text-slate-500"}`}
                                >
                                  Split
                                </button>
                              </div>

                              {row.paymentMode === "Split" && (
                                <div className="grid grid-cols-2 gap-2">
                                  <div>
                                    <span className="text-[10px] text-emerald-700 font-bold block mb-0.5">
                                      Cash ₹
                                    </span>
                                    <input
                                      type="number"
                                      min="0"
                                      data-money="" value={row.cashAmount || ""}
                                      onChange={(e) => {
                                        const c =
                                          parseFloat(e.target.value) || 0;
                                        updateRow(idx, { cashAmount: c });
                                      }}
                                      className="w-full text-xs font-mono font-bold px-2.5 py-1.5 rounded-lg border border-emerald-300 bg-emerald-50/40 outline-none"
                                    />
                                  </div>
                                  <div>
                                    <span className="text-[10px] text-indigo-700 font-bold block mb-0.5">
                                      UPI ₹
                                    </span>
                                    <input
                                      type="number"
                                      min="0"
                                      data-money="" value={row.upiAmount || ""}
                                      readOnly
                                      aria-label="Calculated UPI"
                                      className="w-full text-xs font-mono font-bold px-2.5 py-1.5 rounded-lg border border-indigo-300 bg-indigo-50/40 outline-none"
                                    />
                                  </div>
                                </div>
                              )}

                              {(row.paymentMode === "UPI" ||
                                row.paymentMode === "Split") && (
                                <input
                                  type="text"
                                  value={row.utrNumber}
                                  onChange={(e) =>
                                    updateRow(idx, {
                                      utrNumber: e.target.value,
                                    })
                                  }
                                  placeholder="Enter UPI UTR / Transaction #"
                                  className="w-full text-xs font-mono px-3 py-2 rounded-lg border border-indigo-300 focus:border-indigo-600 outline-none bg-indigo-50/30"
                                />
                              )}
                            </div>
                          </div>
                        ))}
                      </div>

                      {/* Desktop Table View (>= lg) */}
                      <div className="hidden lg:block overflow-x-auto">
                        <table className="w-full text-left text-xs">
                          <thead className="bg-slate-50 text-slate-500 uppercase text-[10px] font-bold border-b border-slate-200">
                            <tr>
                              <th className="px-4 py-3">#</th>
                              <th className="px-4 py-3">Client & ID</th>
                              <th className="px-4 py-3">Loan ID</th>
                              <th className="px-4 py-3">Due Demand</th>
                              <th className="px-4 py-3 w-36">
                                Collected Amount (₹)
                              </th>
                              <th className="px-4 py-3">Mode</th>
                              <th className="px-4 py-3">UPI / UTR Number</th>
                              <th className="px-4 py-3 text-center">
                                Attendance
                              </th>
                              <th className="px-4 py-3 text-right">Status</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-slate-100 font-sans">
                            {clientRows.map((row, idx) => (
                              <tr
                                key={row.loanId}
                                className={
                                  row.status === "Not Collected"
                                    ? "bg-slate-50/70 opacity-60"
                                    : "hover:bg-slate-50/50"
                                }
                              >
                                <td className="px-4 py-3 font-mono text-slate-400 font-medium">
                                  {idx + 1}
                                </td>
                                <td className="px-4 py-3">
                                  <p className="font-bold text-slate-800 text-sm">
                                    {row.customerName}
                                  </p>
                                  <span className="font-mono text-[10px] text-indigo-700 bg-indigo-50 px-1.5 py-0.2 rounded border border-indigo-100">
                                    {row.clientNumber}
                                  </span>
                                </td>
                                <td className="px-4 py-3 font-mono font-bold text-slate-700">
                                  {row.loanNumber}
                                </td>
                                <td className="px-4 py-3 font-mono font-bold text-slate-600">
                                  {displayMoney(row.dueAmount.toLocaleString())}
                                </td>
                                <td className="px-4 py-3">
                                  <input
                                    type="number"
                                    min="0"
                                    data-money="" value={row.collectedAmount || ""}
                                    onChange={(e) =>
                                      updateRow(idx, {
                                        collectedAmount:
                                          parseFloat(e.target.value) || 0,
                                      })
                                    }
                                    disabled={row.status === "Not Collected"}
                                    className="w-full font-mono font-black text-sm px-3 py-1.5 rounded-lg border border-slate-300 focus:border-indigo-600 outline-none bg-white text-slate-800"
                                  />
                                </td>
                                <td className="px-4 py-3">
                                  <div className="space-y-1.5">
                                    <div className="inline-flex rounded-lg border border-slate-200 bg-slate-100 p-0.5">
                                      <button
                                        type="button"
                                        onClick={() =>
                                          updateRow(idx, {
                                            paymentMode: "Cash",
                                            cashAmount: row.collectedAmount,
                                            upiAmount: 0,
                                          })
                                        }
                                        className={`px-2 py-1 text-[11px] font-bold rounded-md transition-all ${
                                          row.paymentMode === "Cash"
                                            ? "bg-white text-emerald-700 shadow-xs"
                                            : "text-slate-500"
                                        }`}
                                      >
                                        Cash
                                      </button>
                                      <button
                                        type="button"
                                        onClick={() =>
                                          updateRow(idx, {
                                            paymentMode: "UPI",
                                            cashAmount: 0,
                                            upiAmount: row.collectedAmount,
                                          })
                                        }
                                        className={`px-2 py-1 text-[11px] font-bold rounded-md transition-all ${
                                          row.paymentMode === "UPI"
                                            ? "bg-white text-indigo-700 shadow-xs"
                                            : "text-slate-500"
                                        }`}
                                      >
                                        UPI
                                      </button>
                                      <button
                                        type="button"
                                        onClick={() => {
                                          updateRow(idx, {
                                            paymentMode: "Split",
                                            cashAmount: 0,
                                            upiAmount: 0,
                                          });
                                        }}
                                        className={`px-2 py-1 text-[11px] font-bold rounded-md transition-all ${
                                          row.paymentMode === "Split"
                                            ? "bg-white text-purple-700 shadow-xs"
                                            : "text-slate-500"
                                        }`}
                                      >
                                        Split
                                      </button>
                                    </div>
                                    {row.paymentMode === "Split" && (
                                      <div className="flex items-center space-x-1.5">
                                        <div className="w-20">
                                          <span className="text-[9px] text-emerald-700 font-bold block">
                                            Cash ₹
                                          </span>
                                          <input
                                            type="number"
                                            min="0"
                                            data-money="" value={row.cashAmount || ""}
                                            onChange={(e) => {
                                              const c =
                                                parseFloat(e.target.value) || 0;
                                              updateRow(idx, { cashAmount: c });
                                            }}
                                            className="w-full text-[11px] font-mono font-bold px-1.5 py-1 rounded border border-emerald-300 bg-emerald-50/40 outline-none"
                                          />
                                        </div>
                                        <div className="w-20">
                                          <span className="text-[9px] text-indigo-700 font-bold block">
                                            UPI ₹
                                          </span>
                                          <input
                                            type="number"
                                            min="0"
                                            data-money="" value={row.upiAmount || ""}
                                            readOnly
                                            aria-label="Calculated UPI"
                                            className="w-full text-[11px] font-mono font-bold px-1.5 py-1 rounded border border-indigo-300 bg-indigo-50/40 outline-none"
                                          />
                                        </div>
                                      </div>
                                    )}
                                  </div>
                                </td>
                                <td className="px-4 py-3">
                                  {row.paymentMode === "UPI" ||
                                  row.paymentMode === "Split" ? (
                                    <input
                                      type="text"
                                      value={row.utrNumber}
                                      onChange={(e) =>
                                        updateRow(idx, {
                                          utrNumber: e.target.value,
                                        })
                                      }
                                      placeholder="Enter UPI UTR #"
                                      className="w-full text-xs font-mono px-2.5 py-1.5 rounded-lg border border-indigo-300 focus:border-indigo-600 outline-none bg-indigo-50/30"
                                    />
                                  ) : (
                                    <span className="text-slate-400 font-mono text-[11px]">
                                      —
                                    </span>
                                  )}
                                </td>
                                <td className="px-4 py-3 text-center">
                                  <button
                                    type="button"
                                    onClick={() =>
                                      updateRow(idx, {
                                        attendance:
                                          row.attendance === "Present"
                                            ? "Absent"
                                            : "Present",
                                      })
                                    }
                                    className={`px-2.5 py-1 rounded-md text-[11px] font-bold transition-all ${
                                      row.attendance === "Present"
                                        ? "bg-indigo-100 text-indigo-800 border border-indigo-200"
                                        : "bg-amber-100 text-amber-800 border border-amber-200"
                                    }`}
                                  >
                                    {row.attendance === "Present"
                                      ? "✓ Present"
                                      : "✕ Absent"}
                                  </button>
                                </td>
                                <td className="px-4 py-3 text-right">
                                  <button
                                    type="button"
                                    onClick={() =>
                                      updateRow(idx, {
                                        status:
                                          row.status === "Collected"
                                            ? "Not Collected"
                                            : "Collected",
                                        collectedAmount:
                                          row.status === "Collected"
                                            ? 0
                                            : row.dueAmount,
                                      })
                                    }
                                    className={`px-2.5 py-1 rounded-md text-[11px] font-bold transition-all ${
                                      row.status === "Collected"
                                        ? "bg-emerald-100 text-emerald-800 hover:bg-rose-50 hover:text-rose-700"
                                        : "bg-slate-200 text-slate-700 hover:bg-emerald-100 hover:text-emerald-800"
                                    }`}
                                  >
                                    {row.status === "Collected"
                                      ? "✓ Collected"
                                      : "✕ Not Collected"}
                                  </button>
                                </td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    </>
                  )}

                  {/* Center Financial Summary Footer */}
                  {clientRows.length > 0 && (
                    <div className="bg-slate-50 border-t border-slate-200 p-5 grid grid-cols-2 sm:grid-cols-4 gap-4 text-center">
                      <div className="bg-white p-3 rounded-xl border border-slate-200">
                        <span className="text-[10px] text-slate-500 uppercase font-bold block">
                          Total Center Demand
                        </span>
                        <p className="text-lg font-black text-slate-800 font-mono mt-0.5">
                          {displayMoney(bulkTotals.totalDue.toLocaleString())}
                        </p>
                      </div>

                      <div className="bg-white p-3 rounded-xl border border-slate-200">
                        <span className="text-[10px] text-emerald-600 uppercase font-bold block">
                          Total Cash Collected
                        </span>
                        <p className="text-lg font-black text-emerald-700 font-mono mt-0.5">
                          {displayMoney(bulkTotals.totalCash.toLocaleString())}
                        </p>
                      </div>

                      <div className="bg-white p-3 rounded-xl border border-slate-200">
                        <span className="text-[10px] text-indigo-600 uppercase font-bold block">
                          Total UPI Collected
                        </span>
                        <p className="text-lg font-black text-indigo-700 font-mono mt-0.5">
                          {displayMoney(bulkTotals.totalUpi.toLocaleString())}
                        </p>
                      </div>

                      <div className="bg-white p-3 rounded-xl border border-indigo-200 bg-indigo-50/50">
                        <span className="text-[10px] text-indigo-900 uppercase font-bold block">
                          Net Center Collection
                        </span>
                        <p className="text-xl font-black text-indigo-950 font-mono mt-0.5">
                          {displayMoney(bulkTotals.totalCollected.toLocaleString())}
                        </p>
                      </div>
                    </div>
                  )}
                </section>

                {/* TOTAL CENTER CASH DENOMINATION CALCULATOR */}
                {bulkTotals.totalCash > 0 && (
                  <section className="paymentPanel22 bg-white p-4 sm:p-6 rounded-xl border border-slate-200 shadow-xs">
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between mb-4 border-b border-slate-100 pb-3 gap-2">
                      <div className="flex items-center space-x-2">
                        <Banknote size={20} className="text-emerald-600" />
                        <div>
                          <h2 className="text-base font-bold text-slate-800">
                            3. Total Center Cash Denomination Breakdown
                          </h2>
                          <p className="text-xs text-slate-500">
                            Reconcile physical cash notes collected across all
                            center clients
                          </p>
                        </div>
                      </div>

                      <div className="flex items-center space-x-3">
                        <button
                          type="button"
                          onClick={handleAutoFillDenominations}
                          className="text-xs font-bold text-indigo-600 bg-indigo-50 px-2.5 py-1 rounded-md border border-indigo-200 hover:bg-indigo-100 transition-colors"
                        >
                          Auto-Tally Notes
                        </button>

                        <div className="text-xs font-mono">
                          Tally:{" "}
                          <strong
                            className={
                              cashDenominationTotal === bulkTotals.totalCash
                                ? "text-emerald-600 font-bold text-sm"
                                : "text-rose-600 font-bold text-sm"
                            }
                          >
                            {displayMoney(cashDenominationTotal.toLocaleString())}
                          </strong>{" "}
                          / {displayMoney(bulkTotals.totalCash.toLocaleString())}
                        </div>
                      </div>
                    </div>

                    <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-6 gap-3 bg-slate-50 p-4 rounded-xl border border-slate-200">
                      {[500, 200, 100, 50, 20, 10].map((val) => (
                        <div
                          key={val}
                          className="flex items-center space-x-2 bg-white px-3 py-2 rounded-lg border border-slate-200 shadow-xs"
                        >
                          <span className="text-xs font-bold text-slate-700 w-12 text-right">
                            ₹{val}:
                          </span>
                          <input
                            type="number"
                            min="0"
                            aria-label={val + " rupee notes"}
                            value={denominations[val] || ""}
                            onChange={(e) =>
                              handleDenomChange(val, e.target.value)
                            }
                            placeholder="0"
                            className="w-full text-center text-xs font-semibold py-1 border border-slate-200 rounded outline-none focus:border-indigo-500 font-mono"
                          />
                        </div>
                      ))}
                    </div>

                    {cashDenominationTotal !== bulkTotals.totalCash && (
                      <p className="text-xs text-rose-600 mt-3 flex items-center font-semibold">
                        <AlertCircle size={15} className="mr-1.5 shrink-0" />
                        Denomination total ({displayMoney(cashDenominationTotal.toLocaleString())}) does not match
                        Total Cash Collections ({displayMoney(bulkTotals.totalCash.toLocaleString())}). Please balance
                        cash count before submitting.
                      </p>
                    )}
                  </section>
                )}
              </>
            )}

            {/* SINGLE CLIENT ENTRY MODE */}
            {entryMode === "single" && (
              <>
                {currentLoan && loadingPastCollections && (
                  <ContentLoader
                    view="summary"
                    label="Loading payment history"
                  />
                )}
                {currentLoan && !paymentHistoryError && !loadingPastCollections && demandInfo && (
                  <div className="bg-indigo-50/70 p-4 rounded-xl border border-indigo-100">
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between border-b border-indigo-100 pb-2 mb-3">
                      <span className="text-xs font-bold text-indigo-900">
                        <Portrait
                          person={currentLoan.customers as any}
                          size={32}
                        />{" "}
                        {(currentLoan.customers as any)?.full_name} (
                        {(currentLoan.customers as any)?.client_id})
                      </span>
                      <button
                        type="button"
                        className="underline text-sm text-indigo-700"
                        onClick={() => setPicking(!picking)}
                      >
                        {currentLoan.loan_id} ·{" "}
                        {picking ? "Done" : "Change loan"}
                      </button>
                    </div>

                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-center">
                      <div className="bg-white p-2.5 rounded-lg border border-indigo-100">
                        <span className="text-[10px] text-slate-500 font-semibold block uppercase">
                          Current EWI
                        </span>
                        <span className="text-base font-bold text-slate-800">
                          {displayMoney(demandInfo.currentDemand.toLocaleString())}
                        </span>
                      </div>
                      <div className="bg-white p-2.5 rounded-lg border border-indigo-100">
                        <span className="text-[10px] text-slate-500 font-semibold block uppercase">
                          Arrears
                        </span>
                        <span
                          className={`text-base font-bold ${demandInfo.arrears > 0 ? "text-rose-600" : "text-slate-800"}`}
                        >
                          {displayMoney(demandInfo.arrears.toLocaleString())}
                        </span>
                      </div>
                      <div className="bg-white p-2.5 rounded-lg border border-indigo-100">
                        <span className="text-[10px] text-slate-500 font-semibold block uppercase">
                          Total Demand
                        </span>
                        <span className="text-base font-extrabold text-indigo-700">
                          {displayMoney(demandInfo.totalDemand.toLocaleString())}
                        </span>
                      </div>
                      <div className="bg-white p-2.5 rounded-lg border border-indigo-100">
                        <span className="text-[10px] text-slate-500 font-semibold block uppercase">
                          Outstanding
                        </span>
                        <span className="text-base font-bold text-slate-800">
                          {displayMoney(demandInfo.outstandingBalance.toLocaleString())}
                        </span>
                      </div>
                    </div>
                  </div>
                )}

                <section className="paymentPanel22 bg-white p-4 sm:p-6 rounded-xl border border-slate-200 shadow-xs">
                  <h2 className="text-base font-bold text-slate-800 mb-4 border-b border-slate-100 pb-2">
                    Payment details
                  </h2>

                  {(currentLoan as any)?.loan_products?.type ===
                    "Monthly Interest" && (
                    <div className="mb-4 p-3 bg-purple-50 border border-purple-200 rounded-xl flex flex-wrap items-center justify-between gap-2">
                      <span className="text-xs font-bold text-purple-900">
                        Monthly Interest / Bullet Collection Type:
                      </span>
                      <div className="flex space-x-2">
                        {(["EMI / Interest", "Part-Payment"] as const).map(
                          (pt) => (
                            <button
                              key={pt}
                              type="button"
                              onClick={() => setSinglePaymentType(pt)}
                              className={`px-3 py-1 rounded-lg text-xs font-bold border transition-all ${
                                singlePaymentType === pt
                                  ? "bg-purple-700 text-white border-purple-700"
                                  : "bg-white text-purple-800 border-purple-300"
                              }`}
                            >
                              {pt === "EMI / Interest"
                                ? "Monthly Interest"
                                : "Principal Part-Payment"}
                            </button>
                          ),
                        )}
                      </div>
                    </div>
                  )}

                  <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                    <div>
                      <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                        Collection Amount (₹) *
                      </label>
                      <input
                        type="number"
                        required
                        data-money="" value={amount}
                        onChange={(e) => setAmount(e.target.value)}
                        placeholder="e.g. 750"
                        aria-label="Collection amount in rupees"
                        inputMode="decimal"
                        className="w-full rounded-lg border border-slate-300 px-4 py-2.5 text-lg font-black text-slate-800 outline-none focus:border-indigo-600 font-mono"
                      />
                    </div>

                    <div>
                      <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                        Payment Mode
                      </label>
                      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                        {(
                          ["Cash", "UPI", "Bank Transfer", "Split"] as const
                        ).map((mode) => (
                          <button
                            key={mode}
                            aria-pressed={paymentMode === mode}
                            type="button"
                            onClick={() => {
                              if (mode === paymentMode) return;
                              setPaymentMode(mode);
                              setSplitCashAmount("");
                              setUtrNumber("");
                            }}
                            className={`min-h-11 py-2 px-2.5 rounded-lg text-xs font-bold border-2 transition-all ${
                              paymentMode === mode
                                ? "border-indigo-600 bg-indigo-50 text-indigo-700 shadow-xs"
                                : "border-slate-200 bg-white text-slate-600 hover:border-slate-300"
                            }`}
                          >
                            {mode === "Split" ? "Split (Cash+UPI)" : mode}
                          </button>
                        ))}
                      </div>
                    </div>
                  </div>

                  {paymentMode === "Split" && (
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 mt-5 p-4 bg-purple-50/70 border border-purple-200 rounded-xl">
                      <div>
                        <label className="block text-xs font-bold text-emerald-900 mb-1">
                          Cash Portion (₹) *
                        </label>
                        <input
                          type="number"
                          min="1"
                          required
                          aria-label="Cash portion"
                          inputMode="decimal"
                          data-money="" value={splitCashAmount}
                          onChange={(e) => setSplitCashAmount(e.target.value)}
                          placeholder="e.g. 400"
                          className="w-full rounded-lg border border-emerald-300 bg-white px-3.5 py-2 text-sm font-black text-emerald-800 outline-none focus:border-emerald-600 font-mono"
                        />
                      </div>
                      <div>
                        <label className="block text-xs font-bold text-indigo-900 mb-1">
                          UPI remainder (₹)
                        </label>
                        <input
                          type="number"
                          min="1"
                          required
                          aria-label="UPI portion"
                          data-money="" value={splitUpiAmount}
                          readOnly
                          placeholder="Calculated"
                          className="w-full rounded-lg border border-indigo-300 bg-white px-3.5 py-2 text-sm font-black text-indigo-800 outline-none focus:border-indigo-600 font-mono"
                        />
                      </div>
                    </div>
                  )}

                  {(paymentMode === "Cash" || paymentMode === "Split") && (
                    <div className="mt-6 pt-5 border-t border-slate-100">
                      <div className="flex items-center justify-between mb-3">
                        <div className="flex items-center space-x-2">
                          <Banknote size={18} className="text-emerald-600" />
                          <span className="text-xs font-bold text-slate-800">
                            Cash Denomination Breakdown{" "}
                            {paymentMode === "Split"
                              ? "(Cash Portion Only)"
                              : ""}
                          </span>
                        </div>
                        <div className="text-xs font-mono">
                          Tally:{" "}
                          <strong
                            className={
                              cashDenominationTotal === targetCashAmount
                                ? "text-emerald-600 font-bold"
                                : "text-rose-600 font-bold"
                            }
                          >
                            {displayMoney(cashDenominationTotal.toLocaleString())}
                          </strong>{" "}
                          / {displayMoney(targetCashAmount.toLocaleString())}
                        </div>
                      </div>

                      <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-6 gap-3 bg-slate-50 p-4 rounded-xl border border-slate-200">
                        {[500, 200, 100, 50, 20, 10].map((val) => (
                          <div
                            key={val}
                            className="flex items-center space-x-2 bg-white px-2.5 py-1.5 rounded-lg border border-slate-200"
                          >
                            <span className="text-xs font-bold text-slate-700 w-12 text-right">
                              ₹{val}:
                            </span>
                            <input
                              type="number"
                              min="0"
                              aria-label={val + " rupee notes"}
                              value={denominations[val] || ""}
                              onChange={(e) =>
                                handleDenomChange(val, e.target.value)
                              }
                              placeholder="0"
                              className="w-full text-center text-xs font-semibold py-1 border border-slate-200 rounded outline-none focus:border-indigo-500 font-mono"
                            />
                          </div>
                        ))}
                      </div>
                    </div>
                  )}

                  {paymentMode !== "Cash" && (
                    <div className="paymentPanel22 grid grid-cols-1 sm:grid-cols-2 gap-4 mt-6 pt-5 border-t border-slate-100">
                      <div>
                        <label className="block text-xs font-semibold text-slate-700 mb-1">
                          UTR / Transaction Number *
                        </label>
                        <input
                          type="text"
                          required
                          aria-label="Transaction reference"
                          value={utrNumber}
                          onChange={(e) => setUtrNumber(e.target.value)}
                          placeholder="e.g. 324109823482"
                          className="w-full rounded-lg border border-slate-300 px-3.5 py-2 text-sm outline-none focus:border-indigo-600 font-mono"
                        />
                      </div>
                    </div>
                  )}
                </section>
              </>
            )}

            {/* Actions */}
            {issue && (
              <p role="status" className="text-sm text-amber-900">
                {displayText(issue)}
              </p>
            )}
            <div className="flex flex-col-reverse sm:flex-row items-stretch sm:items-center justify-end gap-2.5 sm:space-x-3 sticky bottom-0 bg-slate-50 py-3 z-10">
              <button
                type="button"
                onClick={async () =>
                  (await discard()) &&
                  router.push("/collections")
                }
                className="px-5 py-2.5 text-sm font-medium text-slate-600 hover:bg-slate-100 rounded-lg transition-colors text-center"
              >
                Cancel
              </button>
              <button
                type="submit" aria-busy={createSingleCollection.isPending || submitCenterBulkCollections.isPending}
                disabled={
                  !!issue ||
                  submitCenterBulkCollections.isPending ||
                  createSingleCollection.isPending ||
                  (entryMode === "center-bulk"
                    ? !selectedCenterId || !bulkTotals.collectedCount
                    : paymentHistoryError || loadingPastCollections ||
                      !currentLoan ||
                      !(Number(amount) > 0))
                }
                className="bg-indigo-600 hover:bg-indigo-700 text-white px-6 sm:px-8 py-3 rounded-xl text-xs sm:text-sm font-bold shadow-md shadow-indigo-200 transition-all active:scale-95 flex items-center justify-center disabled:opacity-70"
              >
                <Save size={16} className="mr-2" />
                {createSingleCollection.isPending ||
                submitCenterBulkCollections.isPending
                  ? "Saving…"
                  : "Review draft"}
              </button>
            </div>
          </form>
          <dialog
            ref={review}
            aria-labelledby="review-title"
            className="pay-review"
          >
            <h2 id="review-title">Payment review</h2>
            <small className="draftLabel22">Draft · {entryMode==="single"?paymentMode:"Group collection"}</small>
            <p>
              {entryMode === "single"
                ? (currentLoan?.customers as any)?.full_name +
                  " · " +
                  currentLoan?.loan_id
                : bulkTotals.collectedCount +
                  " payments · " +
                  centers?.find((c) => c.id === selectedCenterId)?.name}
            </p>
            <strong>{displayMoney(total.toLocaleString("en-IN"))}</strong>
            <div>
              Cash <b>{displayMoney(targetCashAmount.toLocaleString("en-IN"))}</b>
            </div>
            <div>
              Digital <b>{displayMoney(digital.toLocaleString("en-IN"))}</b>
            </div>
            {entryMode === "single" && paymentMode !== "Cash" && (
              <div>
                Reference <b>{utrNumber}</b>
              </div>
            )}
            {entryMode === "center-bulk" &&
              clientRows
                .filter(
                  (r) => r.status === "Collected" && r.collectedAmount > 0,
                )
                .map((r) => (
                  <div key={r.loanId}>
                    {r.customerName} · {r.paymentMode}{" "}
                    <b>{displayMoney(r.collectedAmount.toLocaleString("en-IN"))}</b>
                  </div>
                ))}
            <p>Saving a draft does not submit it for approval.</p>
            <footer>
              <button type="button" onClick={() => review.current?.close()}>
                Edit
              </button>
              <button
                type="button"
                onClick={() => {
                  if (saving.current) return;
                  if (!navigator.onLine) {
                    review.current?.close();
                    setFormError("Reconnect to save this draft.");
                    return;
                  }
                  saving.current = true;
                  try {
                    if (read("sound") === "yes")
                      audio.current = new AudioContext();
                  } catch {}
                  review.current?.close();
                  if (entryMode === "single") createSingleCollection.mutate();
                  else submitCenterBulkCollections.mutate();
                }}
              >
                Save draft
              </button>
            </footer>
          </dialog>
        </div>
      </div>
    </div>
  );
}
