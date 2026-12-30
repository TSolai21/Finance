import { SkeletonText } from '@/components/ui/ContentLoader'
import { Search, X } from "lucide-react";
import { Amount } from "./Amount";

const options = {
  Customers: ["ALL", "ACTIVE", "INACTIVE"],
  Loans: ["ALL", "ACTIVE", "PENDING"],
  Collections: ["ALL", "CASH", "UPI", "SPLIT", "CREDIT"]
};
const labels: Record<string,string> = {
  ALL: "All", ACTIVE: "Active", INACTIVE: "Inactive", PENDING: "Pending",
  UPI: "UPI", CASH: "Cash", SPLIT: "Split", CREDIT: "Credit / bank"
};

export function Register({ kind, search, filter, onSearch, onFilter, count, total, loading }: {
  kind: keyof typeof options; search: string; filter: string;
  onSearch: (value:string)=>void; onFilter: (value:string)=>void;
  loading: boolean; count: number; total?: number;
}) {
  const placeholder = {
    Customers: "Name, mobile, ID or center",
    Loans: "Loan ID, customer or amount",
    Collections: "Customer, loan, amount or method"
  }[kind];
  return (
    <div className="register-tools">
      <div className="register-count" aria-live="polite">
        {loading ? <SkeletonText label="Loading totals" /> : <>
        <span>{count.toLocaleString("en-IN")} {count === 1 ? "record" : "records"}</span>
        {total !== undefined && <span>{kind === "Loans" ? "Original principal" : "Approved payments"} <Amount value={total} /></span>}
        </>}
      </div>
      <div className="register-controls">
        <div className="register-search">
          <Search size={17}/>
          <input aria-label={"Search " + kind} placeholder={placeholder} value={search}
            onChange={e=>onSearch(e.target.value)} />
          {search && <button aria-label="Clear search" onClick={()=>onSearch("")}><X size={16}/></button>}
        </div>
        <div className="record-tabs" role="group" aria-label={kind === "Collections" ? "Payment method" : "Status"}>
          {options[kind].map(key=><button key={key} aria-pressed={filter===key}
            onClick={()=>onFilter(key)}>{labels[key]}</button>)}
        </div>
      </div>
    </div>
  );
}
