"use client";

import { confirmAction, requestReason, notify, clearChanges, useWrite } from "@/components/ui/Feedback";
import { useMoneyDisplay } from "@/store/amountPrivacy";
import { ContentLoader } from '@/components/ui/ContentLoader'
import { Register } from "@/components/ui/Register";
import { PersonName } from "@/components/ui/Portrait";
import { Scope } from "@/components/ui/Scope";
import { useWorkspace } from "@/store/workspace";
import {useFilter} from "@/components/ui/Experience"
import { useState, useMemo } from "react";
import {
  CreditCard,
  Plus,
  Search,
  Trash2,
  Printer,
  ChevronRight,
  X,
  Check,
  Edit2,
  Eye,
  Send,
} from "lucide-react";
import Link from "next/link";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import Select from "react-select";
import { customSelectStyles } from "@/components/ui/SelectStyles";

const PAYMENT_MODE_OPTIONS = [
  { value: "Cash", label: "Cash" },
  { value: "UPI", label: "UPI" },
  { value: "Split", label: "Split (Cash + UPI)" },
  { value: "Bank Transfer", label: "Bank Transfer" },
];

const COLLECTION_STATUS_OPTIONS = [
  { value: "Draft", label: "Draft (Saved by Agent)" },
  { value: "Approved", label: "Approved" },
  { value: "Pending Approval", label: "Pending Approval" },
  { value: "Rejected", label: "Rejected" },
];
import { supabase } from "@/lib/supabase";
import { useTable } from "@/hooks/useTable";
import { Pagination } from "@/components/ui/Pagination";
import { SortHeader } from "@/components/ui/SortHeader";

function formatCardDate(dateStr: string) {
  try {
    const d = new Date(dateStr);
    const month = d.toLocaleDateString("en-US", { month: "short" });
    const day = d.getDate();
    let hours = d.getHours();
    const minutes = d.getMinutes().toString().padStart(2, "0");
    const ampm = hours >= 12 ? "PM" : "AM";
    hours = hours % 12;
    hours = hours ? hours : 12;
    const hoursStr = hours.toString().padStart(2, "0");
    return `${month} ${day}, ${hoursStr}:${minutes} ${ampm}`;
  } catch {
    return dateStr;
  }
}

export default function Collections() {
  const { displayMoney } = useMoneyDisplay();
  const center = useWorkspace((s) => s.center.id);
  const queryClient = useQueryClient();
  const [searchTerm, setSearchTerm] = useState("");
  const [filterMode, setFilterMode] = useFilter("collections");
  const [editingCollection, setEditingCollection] = useState<any>(null);
  const [editFormData, setEditFormData] = useState({
    amount: "",
    payment_mode: "Cash",
    status: "Approved",
  });

  const {
    data: dbCollections,
    isLoading,
    isError,
    refetch,
  } = useQuery({
    queryKey: ["collections"],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("collections")
        .select(
          `*, loans(loan_id,center_id), customers(full_name, photo_url, client_id,center_id)`,
        )
        .order("created_at", { ascending: false });
      if (error) throw error;
      return data || [];
    },
  });

  const collections = useMemo(
    () =>
      (dbCollections || []).filter(
        (r: any) =>
          !center || (r.loans?.center_id || r.customers?.center_id) === center,
      ),
    [dbCollections, center],
  );

  // Delete or Reverse Voucher Mutation
  const deleteOrReverseMutation = useWrite({
    mutationFn: async (col: any) => {
      if (col.status === "Approved") {
        const reason = await requestReason(
          `Enter reason for reversing approved voucher of ${displayMoney(col.amount)}:`,
        );
        if (!reason || !reason.trim()) return false;
        const { error } = await supabase
          .from("collections")
          .update({
            status: "Reversed",
            rejection_reason: `Reversed: ${reason.trim()}`,
          })
          .eq("id", col.id);
        if (error) throw error;
      } else {
        const confirmed = await confirmAction(
          `Are you sure you want to remove this pending voucher of ${displayMoney(col.amount)}?`,
        );
        if (!confirmed) return false;
        const { error } = await supabase
          .from("collections")
          .delete()
          .eq("id", col.id);
        if (error) throw error;
      }
      return true;
    },
    onSuccess: (changed) => {
      if(!changed)return;notify("Collection updated",false);
      clearChanges();
      queryClient.invalidateQueries({ queryKey: ["collections"] });
      queryClient.invalidateQueries({ queryKey: ["pending-collections"] });
    },
    onError: (err: any) => notify(err.message || "Action failed"),
  });

  // Update Collection Mutation
  const updateCollectionMutation = useWrite({
    mutationFn: async (updated: any) => {
      const { error } = await supabase
        .from("collections")
        .update({
          amount: parseFloat(updated.amount),
          payment_mode: updated.payment_mode,
          status: updated.status,
        })
        .eq("id", updated.id);
      if (error) throw error;
    },
    onSuccess: () => {
      clearChanges();notify("Payment updated",false);
      queryClient.invalidateQueries({ queryKey: ["collections"] });
      queryClient.invalidateQueries({ queryKey: ["pending-collections"] });
      setEditingCollection(null);
    },
    onError: (err: any) => notify(`Failed to update collection: ${err.message}`),
  });

  // Move Draft Collection(s) to Manager (Pending Approval)
  const moveToManagerMutation = useWrite({
    mutationFn: async (ids: string[]) => {
      if (!ids || ids.length === 0) return;
      const { error } = await supabase
        .from("collections")
        .update({ status: "Pending Approval" })
        .in("id", ids);
      if (error) throw error;
      return ids.length;
    },
    onSuccess: (count) => {
      queryClient.invalidateQueries({ queryKey: ["collections"] });
      queryClient.invalidateQueries({ queryKey: ["pending-collections"] });
      notify(
        `Moved ${count} collection${count === 1 ? "" : "s"} to Manager for approval!`,
      );
    },
    onError: (err: any) => notify(`Failed to move to Manager: ${err.message}`),
  });

  const draftCollections = useMemo(
    () => (collections || []).filter((c: any) => c.status === "Draft"),
    [collections],
  );

  const handleOpenEdit = (col: any) => {
    setEditingCollection(col);
    setEditFormData({
      amount: col.amount?.toString() || "",
      payment_mode: col.payment_mode || "Cash",
      status: col.status || "Approved",
    });
  };

  // Search & Filter items
  const filteredCollections = useMemo(() => {
    if (!collections) return [];
    return collections.filter((c) => {
      const matchSearch =
        !searchTerm.trim() ||
        c.customers?.full_name
          ?.toLowerCase()
          .includes(searchTerm.toLowerCase()) ||
        c.loans?.loan_id?.toLowerCase().includes(searchTerm.toLowerCase()) ||
        c.customers?.client_id
          ?.toLowerCase()
          .includes(searchTerm.toLowerCase()) ||
        c.amount?.toString().includes(searchTerm) ||
        c.payment_mode?.toLowerCase().includes(searchTerm.toLowerCase());

      const matchMode =
        filterMode === "ALL" ||
        (filterMode === "CASH" && c.payment_mode === "Cash") ||
        (filterMode === "CREDIT" &&
          (c.payment_mode === "Credit" ||
            c.payment_mode === "Bank Transfer")) ||
        (filterMode === "UPI" && c.payment_mode === "UPI") ||
        (filterMode === "SPLIT" && c.payment_mode === "Split");

      return matchSearch && matchMode;
    });
  }, [collections, searchTerm, filterMode]);

  const {
    paginatedData,
    currentPage,
    totalPages,
    setCurrentPage,
    requestSort,
    getSortDirection,
    totalItems,
  } = useTable(filteredCollections, {
    itemsPerPage: 10,
    initialSort: { key: "created_at", direction: "desc" },
  });

  return (
    <div className="max-w-7xl mx-auto space-y-4 md:space-y-6 pb-20 md:pb-6">
      <Scope />
      {isError && (
        <p role="alert">
          Couldn’t load payments.{" "}
          <button onClick={() => refetch()}>Retry</button>
        </p>
      )}
      {/* Page Heading & Action */}
      <div className="flex items-center justify-between">
        <h1 className="text-2xl md:text-3xl font-black text-slate-800">
          Collections
        </h1>
        <Link
          href="/collections/new"
          className="flex items-center bg-indigo-600 hover:bg-indigo-700 text-white px-4 md:px-5 py-2 md:py-2.5 rounded-xl text-sm font-bold shadow-md shadow-indigo-200 transition-all active:scale-95"
        >
          <Plus size={18} className="mr-1.5 md:mr-2 stroke-[2.5]" />{" "}
          <span className="hidden sm:inline">Record payment</span>
          <span className="sm:hidden">New</span>
        </Link>
      </div>

      {/* Drafts Pending Send for approval Banner */}
      {draftCollections.length > 0 && (
        <div className="bg-sky-50 border border-sky-200 rounded-2xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <p className="text-sm font-bold text-sky-900">
              {draftCollections.length} draft payment
              {draftCollections.length > 1 ? "s" : ""} awaiting submission
            </p>
            <p className="text-xs text-sky-700 mt-0.5">
              Check the amounts before sending these payments for approval.
            </p>
          </div>
          <button
            onClick={async () => {
              if (
                await confirmAction(
                  `Move all ${draftCollections.length} draft collection(s) to Manager for approval?`,
                )
              ) {
                moveToManagerMutation.mutate(
                  draftCollections.map((d: any) => d.id),
                );
              }
            }}
            aria-busy={moveToManagerMutation.isPending} disabled={moveToManagerMutation.isPending}
            className="inline-flex items-center justify-center bg-sky-600 hover:bg-sky-700 text-white px-4 py-2 rounded-xl text-xs font-bold shadow-xs transition-all shrink-0 disabled:opacity-50"
          >
            <Send size={14} className="mr-1.5" />
            Send all for approval
          </button>
        </div>
      )}

      <Register loading={isLoading} kind="Collections" search={searchTerm} filter={filterMode}
        onSearch={value=>{setSearchTerm(value); setCurrentPage(1)}}
        onFilter={value=>{setFilterMode(value); setCurrentPage(1)}}
        count={totalItems} total={filteredCollections.reduce((n,row)=> row.status === "Approved" ? n + Number(row.amount || 0) : n,0)} />
      {/* Content Container */}
      <div className="record-list bg-white rounded-2xl border border-slate-200/80 shadow-xs overflow-hidden min-h-[360px]">
        {isLoading ? (
          <ContentLoader view="rows" label="Loading collections" />
        ) : filteredCollections && filteredCollections.length > 0 ? (
          <div>
            {/* Native Mobile Cards View (Exact match to screenshot) */}
            <div className="divide-y divide-slate-100 md:hidden bg-white">
              {paginatedData.map((col) => (
                <div
                  key={col.id}
                  className="p-4 bg-white hover:bg-slate-50/60 transition-colors"
                >
                  {/* Top row: Title + Amount */}
                  <div className="flex items-start justify-between">
                    <div className="min-w-0 pr-3">
                      <h3 className="text-base font-bold text-slate-900 leading-tight truncate">
                        <PersonName person={col.customers} />
                      </h3>
                      <p className="text-[11px] font-bold text-slate-400 uppercase tracking-wider mt-0.5 font-mono">
                        {col.loans?.loan_id || "JNV"}
                      </p>
                    </div>

                    <div className="text-right shrink-0">
                      <div className="text-lg font-black text-slate-900 tracking-tight">
                        {displayMoney(col.amount?.toLocaleString())}
                      </div>
                      <div className="text-[10px] font-bold text-slate-700 uppercase tracking-wider mt-0.5">
                        {col.payment_mode === "Split"
                          ? `SPLIT (${displayMoney(col.cash_amount || 0)} Cash + ${displayMoney(col.upi_amount || 0)} UPI)`
                          : col.payment_mode === "Cash"
                            ? "CASH"
                            : col.payment_mode}
                      </div>
                    </div>
                  </div>

                  {/* Bottom row: Timestamp + Action Buttons */}
                  <div className="payment-actions flex items-center justify-between mt-3.5 pt-0.5">
                    <div className="flex items-center space-x-2">
                      <span className="text-xs text-slate-400 font-medium">
                        {formatCardDate(col.created_at)}
                      </span>
                      <span className="mobile-status" data-state={col.status}>{col.status}</span>
                    </div>

                    <div className="flex items-center space-x-2">
                      {col.status === "Draft" && (
                        <button
                          onClick={() => moveToManagerMutation.mutate([col.id])}
                          aria-busy={moveToManagerMutation.isPending} disabled={moveToManagerMutation.isPending}
                          className="px-2.5 py-1 rounded-lg bg-sky-600 text-white text-[10px] font-bold hover:bg-sky-700 transition-colors inline-flex items-center"
                          title="Send for approval"
                        >
                          <Send size={11} className="mr-1" /> Send for approval
                        </button>
                      )}
                      {/* Edit Icon */}
                      <button
                        onClick={() => handleOpenEdit(col)}
                        className="text-slate-400 hover:text-indigo-600 active:scale-90 transition-transform p-1"
                        title="Edit Collection"
                      >
                        <Edit2 size={18} className="stroke-[1.75]" />
                      </button>

                      {/* Red Trash Icon */}
                      <button
                        disabled={deleteOrReverseMutation.isPending} onClick={() => deleteOrReverseMutation.mutate(col)}
                        className="text-rose-400 hover:text-rose-600 active:scale-90 transition-transform p-1"
                        title="Delete / Reverse"
                      >
                        <Trash2 size={18} className="stroke-[1.75]" />
                      </button>

                      <Link
                        href={`/collections/${col.id}`}
                        className="text-slate-600 hover:text-indigo-600 active:scale-90 transition-transform p-1"
                        title="View Voucher"
                      >
                        <Eye size={18} className="stroke-[1.75]" />
                      </Link>
                    </div>
                  </div>
                </div>
              ))}
            </div>

            {/* Desktop Full Table View (>= md) */}
            <div className="hidden md:block overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead className="bg-slate-50 text-slate-500 uppercase text-xs font-semibold">
                  <tr>
                    <SortHeader
                      label="Loan ID"
                      sortKey="loan_id"
                      currentSortKey={
                        getSortDirection("loan_id") ? "loan_id" : null
                      }
                      sortDirection={getSortDirection("loan_id")}
                      onSort={requestSort as any}
                    />
                    <SortHeader
                      label="Customer"
                      sortKey="customer_id"
                      currentSortKey={
                        getSortDirection("customer_id") ? "customer_id" : null
                      }
                      sortDirection={getSortDirection("customer_id")}
                      onSort={requestSort as any}
                    />
                    <SortHeader
                      label="Amount"
                      sortKey="amount"
                      currentSortKey={
                        getSortDirection("amount") ? "amount" : null
                      }
                      sortDirection={getSortDirection("amount")}
                      onSort={requestSort as any}
                    />
                    <SortHeader
                      label="Mode"
                      sortKey="payment_mode"
                      currentSortKey={
                        getSortDirection("payment_mode") ? "payment_mode" : null
                      }
                      sortDirection={getSortDirection("payment_mode")}
                      onSort={requestSort as any}
                    />
                    <SortHeader
                      label="Status"
                      sortKey="status"
                      currentSortKey={
                        getSortDirection("status") ? "status" : null
                      }
                      sortDirection={getSortDirection("status")}
                      onSort={requestSort as any}
                    />
                    <th className="px-6 py-4 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {paginatedData.map((col) => (
                    <tr
                      key={col.id}
                      className="hover:bg-slate-50 transition-colors"
                    >
                      <td className="px-6 py-4 font-mono font-bold text-indigo-700">
                        {col.loans?.loan_id}
                      </td>
                      <td className="px-6 py-4 text-slate-700 font-medium">
                        <PersonName person={col.customers} />
                      </td>
                      <td className="px-6 py-4 font-bold text-slate-800">
                        {displayMoney(col.amount?.toLocaleString())}
                      </td>
                      <td className="px-6 py-4 text-slate-600 font-semibold">
                        <span>{col.payment_mode}</span>
                        {col.payment_mode === "Split" && (
                          <span className="block text-[10px] font-mono text-emerald-800">
                            Cash: {displayMoney(col.cash_amount || 0)} + UPI: {displayMoney(col.upi_amount || 0)}
                          </span>
                        )}
                      </td>
                      <td className="px-6 py-4">
                        <span
                          className={`px-2.5 py-1 rounded-md text-xs font-medium border ${
                            col.status === "Approved"
                              ? "bg-emerald-100 text-emerald-800 border-emerald-200"
                              : col.status === "Draft"
                                ? "bg-sky-100 text-sky-800 border-sky-200"
                                : col.status === "Rejected"
                                  ? "bg-rose-100 text-rose-800 border-rose-200"
                                  : "bg-amber-100 text-amber-800 border-amber-200"
                          }`}
                        >
                          {col.status}
                        </span>
                      </td>
                      <td className="px-6 py-4 text-right space-x-1">
                        {col.status === "Draft" && (
                          <button
                            onClick={() =>
                              moveToManagerMutation.mutate([col.id])
                            }
                            aria-busy={moveToManagerMutation.isPending} disabled={moveToManagerMutation.isPending}
                            className="px-2.5 py-1 rounded-lg bg-sky-600 hover:bg-sky-700 text-white text-xs font-bold transition-colors inline-flex items-center mr-1"
                            title="Send for approval"
                          >
                            <Send size={12} className="mr-1" /> Send for
                            approval
                          </button>
                        )}
                        <Link
                          href={`/collections/${col.id}`}
                          className="p-1.5 text-slate-400 hover:text-indigo-600 hover:bg-indigo-50 rounded-lg transition-colors inline-flex items-center justify-center"
                          title="View Voucher"
                        >
                          <Eye size={16} />
                        </Link>
                        <button
                          onClick={() => handleOpenEdit(col)}
                          className="p-1.5 text-slate-400 hover:text-indigo-600 hover:bg-indigo-50 rounded-lg transition-colors inline-flex items-center justify-center"
                          title="Edit Collection"
                        >
                          <Edit2 size={16} />
                        </button>
                        <button
                          disabled={deleteOrReverseMutation.isPending} onClick={() => deleteOrReverseMutation.mutate(col)}
                          className="p-1.5 text-slate-400 hover:text-rose-600 hover:bg-rose-50 rounded-lg transition-colors inline-flex items-center justify-center"
                          title="Reverse / Cancel"
                        >
                          <Trash2 size={16} />
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            <Pagination
              currentPage={currentPage}
              totalPages={totalPages}
              onPageChange={setCurrentPage}
              totalItems={totalItems}
              itemsPerPage={10}
            />
          </div>
        ) : (
          <div className="flex flex-col items-center justify-center h-[360px] text-center text-slate-500 p-4">
            <CreditCard size={44} className="mx-auto mb-3 text-slate-300" />
            <p className="text-base font-semibold text-slate-700 mb-0.5">
              No transactions found
            </p>
            <p className="text-xs text-slate-400">
              Search for another term or record a new collection.
            </p>
          </div>
        )}
      </div>



      {/* Edit Collection Modal */}
      {editingCollection && (
        <div className="fixed inset-0 z-50 flex items-center justify-center modal-overlay p-4 animate-in fade-in duration-200">
          <div className="bg-white rounded-3xl max-w-md w-full p-6 shadow-2xl space-y-5 animate-in zoom-in-95 duration-200">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <div>
                <h3 className="text-lg font-bold text-slate-800">
                  Edit Collection
                </h3>
                <p className="text-xs text-slate-500 font-mono">
                  Loan ID: {editingCollection.loans?.loan_id}
                </p>
              </div>
              <button
                onClick={() => setEditingCollection(null)}
                className="p-1.5 rounded-full hover:bg-slate-100 text-slate-400"
              >
                <X size={18} />
              </button>
            </div>

            <div className="space-y-4">
              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">
                  Collection Amount (₹)
                </label>
                <input
                  type="number"
                  data-money="" value={editFormData.amount}
                  onChange={(e) =>
                    setEditFormData({ ...editFormData, amount: e.target.value })
                  }
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 text-sm font-bold text-slate-800 outline-none focus:border-indigo-600 focus:ring-2 focus:ring-indigo-100"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">
                  Payment Mode
                </label>
                <Select
                  value={PAYMENT_MODE_OPTIONS.find(
                    (o) => o.value === editFormData.payment_mode,
                  )}
                  onChange={(opt: any) =>
                    setEditFormData({
                      ...editFormData,
                      payment_mode: opt?.value || "Cash",
                    })
                  }
                  options={PAYMENT_MODE_OPTIONS}
                  styles={customSelectStyles}
                  isSearchable={false}
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">
                  Status
                </label>
                <Select
                  value={COLLECTION_STATUS_OPTIONS.find(
                    (o) => o.value === editFormData.status,
                  )}
                  onChange={(opt: any) =>
                    setEditFormData({
                      ...editFormData,
                      status: opt?.value || "Approved",
                    })
                  }
                  options={COLLECTION_STATUS_OPTIONS}
                  styles={customSelectStyles}
                  isSearchable={false}
                />
              </div>
            </div>

            <div className="flex items-center justify-end space-x-2 pt-2">
              <button
                type="button"
                onClick={() => setEditingCollection(null)}
                className="px-4 py-2 rounded-xl text-xs font-semibold text-slate-500 hover:bg-slate-100 transition-colors"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={() =>
                  updateCollectionMutation.mutate({
                    ...editingCollection,
                    ...editFormData,
                  })
                }
                disabled={
                  updateCollectionMutation.isPending || !editFormData.amount
                }
                className="px-5 py-2 rounded-xl text-xs font-bold bg-indigo-600 text-white hover:bg-indigo-700 transition-all shadow-sm active:scale-95 disabled:opacity-50"
              >
                {updateCollectionMutation.isPending
                  ? "Saving..."
                  : "Save Changes"}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
