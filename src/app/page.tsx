"use client";
import { Empty } from "@/components/ui/Feedback";
import { useMoneyDisplay } from "@/store/amountPrivacy";
import { ContentLoader } from "@/components/ui/ContentLoader";
import { FocusCard } from "@/components/ui/FocusCard";
import { Portrait } from "@/components/ui/Portrait";
import { useWorkspace } from "@/store/workspace";
import { useState, useRef } from "react";
import Link from "next/link";
import { useQuery } from "@tanstack/react-query";
import {
  Plus,
  Search,
  RefreshCw,
  ArrowRight,
  ArrowUpRight,
  Wallet,
  CalendarDays,
  ChartColumn,
  Layers,
  X,
  ChevronDown,
  ListChecks,
} from "lucide-react";
import { supabase } from "@/lib/supabase";
import { useAppStore } from "@/store/appStore";
import "./overview.css";
import { Target,useFilter } from "@/components/ui/Experience";
import { Amount } from "@/components/ui/Amount";


const indiaDate = new Intl.DateTimeFormat("en-CA", {
  timeZone: "Asia/Kolkata",
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
});
const dateKey = (date: Date) => indiaDate.format(date);
const short = (key: string) =>
  new Date(key + "T12:00Z").toLocaleDateString("en-GB", {
    timeZone: "UTC",
    day: "numeric",
    month: "short",
  });
const dayBefore = (key: string, n: number) =>
  new Date(Date.parse(key + "T00:00Z") - n * 86400000)
    .toISOString()
    .slice(0, 10);
type Loan = {
  loan_id: string;
  emi_amount: number;
  id: string;
  principal_amount: number;
  status: string;
  center_id: string | null;
  customers: {
    photo_url?: string | null;
    full_name: string;
    center_id: string | null;
  } | null;
};
type Voucher = {
  id: string;
  loan_id: string;
  amount: number;
  cash_amount: number;
  upi_amount: number;
  status: string;
  payment_mode: string;
  created_at: string;
  voucher_number: string;
  customers: { photo_url?: string | null; full_name: string } | null;
};
async function readRows<T>(
  table: string,
  fields: string,
  start?: string,
  end?: string,
) {
  const rows: T[] = [];
  for (;;) {
    let query = supabase
      .from(table)
      .select(fields, { count: "exact" })
      .order("id");
    if (table === "collections" && !start)
      query = query.in("status", ["Pending Approval", "Draft"]);
    if (start && end)
      query = query
        .gte("created_at", start + "T00:00:00+05:30")
        .lt("created_at", end + "T00:00:00+05:30");
    const { data, error, count } = await query.range(
      rows.length,
      rows.length + 499,
    );
    if (error) throw error;
    rows.push(...((data || []) as unknown as T[]));
    if (!data?.length || rows.length >= (count ?? rows.length)) return rows;
  }
}
export default function Dashboard() {
  const { displayMoney, hidden } = useMoneyDisplay();
  const money = (v:number) => displayMoney(v.toLocaleString("en-IN",{maximumFractionDigits:2}));
  const profile = useAppStore((s) => s.profile);
  const detail = useRef<HTMLDialogElement>(null);
  const [metric, setMetric] = useState<"Cash" | "Digital">("Cash");
  const [hover, setHover] = useState("");
  const user = useAppStore((s) => s.user);
  const role = useAppStore((s) => s.profile?.role);
  const manager = role === "Admin" || role === "Manager";
  const [term, setTerm] = useState("");
  const [mode, setMode] = useFilter("dashboard-mode","All");
  const [limit, setLimit] = useState(8);
  const today = dateKey(new Date());
  const [date, setDate] = useState("");
  const end = date || today;
  const daily = useQuery({
    queryKey: ["overview", "today", user?.id, today],
    enabled: !!date && date !== today,
    queryFn: () =>
      readRows<Voucher>(
        "collections",
        "id,amount,loan_id,status",
        today,
        dayBefore(today, -1),
      ),
  });
  const [savedPeriod,savePeriod] = useFilter("dashboard-period","0");const period=Number(savedPeriod);const setDays=(n:number)=>savePeriod(String(n));
  const days = period || (role === "Staff" ? 1 : 7);
  const { center: scope, select } = useWorkspace();
  const center = scope.id;
  const [tabChoice, setTab] = useState("");
  const tab =
    tabChoice || (role === "Manager" ? "Pending Approval" : "Approved");
  const [selected, setSelected] = useState("");
  const [day, setDay] = useState("");
  const [find, setFind] = useState("");
  const [expanded, setExpanded] = useState(false);
  const start = dayBefore(end, days - 1);
  const query = useQuery({
    queryKey: ["overview", user?.id, start, end],
    staleTime: 0,
    refetchInterval: 60000,
    queryFn: async () => {
      const [loans, entries, centers, waiting] = await Promise.all([
        readRows<Loan>(
          "loans",
          "id,loan_id,principal_amount,emi_amount,status,center_id,customers(center_id,full_name,photo_url)",
        ),
        readRows<Voucher>(
          "collections",
          "id,loan_id,amount,cash_amount,upi_amount,status,payment_mode,created_at,voucher_number,customers(full_name,photo_url)",
          start,
          dayBefore(end, -1),
        ),
        readRows<{ id: string; name: string }>("centers", "id,name"),
        readRows<Voucher>(
          "collections",
          "id,loan_id,amount,cash_amount,upi_amount,status,payment_mode,created_at,voucher_number,customers(full_name,photo_url)",
        ),
      ]);
      return { loans, entries, centers, waiting };
    },
  });
  if (query.isError&&!query.data)
    return (
      <div role="alert">
        Couldn’t load the portfolio.{" "}
        <button
          className="text-indigo-700 underline"
          onClick={() => {void query.refetch();if(end!==today)void daily.refetch()}}
        >
          Try again
        </button>
      </div>
    );
  if (!query.data)
    return <ContentLoader view="dashboard" label="Loading portfolio" />;
  const { loans, entries, centers, waiting } = query.data;
  const scoped = loans.filter(
    (l) => !center || (l.center_id || l.customers?.center_id) === center,
  );
  const ids = new Set(scoped.map((l) => l.id));
  const active = scoped.filter((l) => l.status === "Active");
  const pending = waiting.filter((v) => !center || ids.has(v.loan_id));
  const vouchers = pending.filter(
    (v) => v.status === "Pending Approval",
  ).length;
  const drafts = pending.filter((v) => v.status === "Draft").length;
  const requests = scoped.filter((l) => l.status === "Pending Approval").length;
  const approved = entries
    .filter((v) => (!center || ids.has(v.loan_id)) && v.status === "Approved")
    .sort((a, b) => Date.parse(b.created_at) - Date.parse(a.created_at));
  const byId = new Map(loans.map((l) => [l.id, l]));
  const centerOf = (v: Voucher) => {
    const l = byId.get(v.loan_id);
    return l?.center_id || l?.customers?.center_id || "";
  };
  const sum = (vs: Voucher[]) => vs.reduce((n, v) => n + Number(v.amount), 0);
  const cashMap = new Map<string, number>(),
    digitalMap = new Map<string, number>();
  const daysMap = new Map<string, number>();
  const locations = new Map<string, { count: number; total: number }>();
  let cash = 0,
    digital = 0;
  for (const v of approved) {
    const n = Number(v.amount),
      d = dateKey(new Date(v.created_at)),
      c = centerOf(v);
    daysMap.set(d, (daysMap.get(d) || 0) + n);
    const entry = locations.get(c) || { count: 0, total: 0 };
    entry.count++;
    entry.total += n;
    locations.set(c, entry);
    const beforeCash = cash,
      beforeDigital = digital;
    if (v.payment_mode === "Cash") cash += n;
    else if (["UPI", "Bank Transfer"].includes(v.payment_mode)) digital += n;
    else if (
      v.payment_mode === "Split" &&
      +v.cash_amount > 0 &&
      +v.upi_amount > 0 &&
      Math.abs(+v.cash_amount + +v.upi_amount - n) < 0.005
    ) {
      cash += +v.cash_amount;
      digital += +v.upi_amount;
    }
    cashMap.set(d, (cashMap.get(d) || 0) + cash - beforeCash);
    digitalMap.set(d, (digitalMap.get(d) || 0) + digital - beforeDigital);
  }
  const total = sum(approved);
  const todaySum =
    end === today
      ? daysMap.get(today) || 0
      : daily.data
        ? sum(
            daily.data.filter(
              (v) => v.status === "Approved" && (!center || ids.has(v.loan_id)),
            ),
          )
        : null;
  const hour = Number(
    new Date().toLocaleString("en-GB", {
      hour: "2-digit",
      hourCycle: "h23",
      timeZone: "Asia/Kolkata",
    }),
  );
  const series = Array.from({ length: days }, (_, i) => {
    const key = dayBefore(end, days - 1 - i);
    return { key, n: daysMap.get(key) || 0 };
  });
  const peak = Math.max(1, ...series.map((p) => p.n));
  const splitSeries = series.map(
    (p) => (metric === "Cash" ? cashMap : digitalMap).get(p.key) || 0,
  );
  const splitPeak = Math.max(1, ...splitSeries);
  const points = (
    days === 1 ? [splitSeries[0], splitSeries[0]] : splitSeries
  ).map((v, i, arr) => [
    (700 * i) / (arr.length - 1),
    150 - (119 * v) / splitPeak,
  ]);
  const focusKey = hover || day || series.find((p) => p.n === peak)?.key;
  const axisStep = 10 ** Math.floor(Math.log10(peak / 4));
  const top = Math.ceil(peak / 4 / axisStep) * axisStep * 4;
  const principal = active.reduce((a, l) => a + Number(l.principal_amount), 0);
  const shortName = profile?.full_name?.trim().split(/\s+/)[0];
  function jumpToRegister(state: string, key = "") {
    document
      .querySelector<HTMLDialogElement>("dialog.focus-view[open]")
      ?.close();
    status(state);
    setDay(key);
    requestAnimationFrame(() =>
      document
        .getElementById("payments")
        ?.scrollIntoView({
          block: "start",
          behavior: matchMedia("(prefers-reduced-motion: reduce)").matches
            ? "instant"
            : "smooth",
        }),
    );
  }
  const curve = points
    .map(([x, y], i) => {
      if (!i) return "M" + x + " " + y;
      const mid = (points[i - 1][0] + x) / 2;
      return (
        "C" +
        mid +
        " " +
        points[i - 1][1] +
        " " +
        mid +
        " " +
        y +
        " " +
        x +
        " " +
        y
      );
    })
    .join(" ");
  const base =
    tab === "Approved"
      ? approved
      : pending
          .filter((v) => v.status === tab)
          .sort((a, b) => Date.parse(b.created_at) - Date.parse(a.created_at));
  const shown = base.filter(
    (v) =>
      (tab !== "Approved" || !day || dateKey(new Date(v.created_at)) === day) &&
      (mode === "All" || mode === v.payment_mode) &&
      [v.voucher_number, v.customers?.full_name, byId.get(v.loan_id)?.loan_id]
        .join(" ")
        .toLowerCase()
        .includes(term.trim().toLowerCase()),
  );
  const current = shown.find((v) => v.id === selected) || shown[0];
  function status(s: string) {
    setTab(s);
    setLimit(8);
    setSelected("");
    setTerm("");
    setMode("All");
    setDay("");
  }
  function choose(id: string) {
    select({
      id,
      name: centers.find((c) => c.id === id)?.name || "All centers",
    });
    setFind("");
    status(tab);
  }
  const borrowers = active.filter((l) =>
    [l.customers?.full_name, l.loan_id]
      .join(" ")
      .toLowerCase()
      .includes(find.toLowerCase()),
  );
  function rows(items: Voucher[]) {
    return (
      <div className="focus-lines">
        {items.length === 0 && <p>No payments in this view.</p>}
        {items.slice(0, 12).map((v) => (
          <Link key={v.id} href={"/collections/" + v.id}>
            <Portrait person={v.customers} />
            <span>
              {v.customers?.full_name || "Payment"}
              <small>
                {v.voucher_number} · {v.payment_mode}
              </small>
            </span>
            <strong>{money(Number(v.amount))}</strong>
          </Link>
        ))}
        {items.length > 12 && (
          <Link href="/collections">
            View all collections <ArrowRight size={15} />
          </Link>
        )}
      </div>
    );
  }
  const field = (
    <FocusCard title="Borrower search" className="borrowers">
      <div className="between">
        <h2>Find a borrower</h2>
        <small>{active.length} active loans</small>
      </div>
      <input
        type="search"
        aria-label="Find a borrower"
        placeholder="Borrower name or loan ID"
        value={find}
        onChange={(e) => setFind(e.target.value)}
      />
      {borrowers.slice(0, expanded ? undefined : 4).map((l) => (
        <Link
          className="person"
          key={l.id}
          href={"/collections/new?loan=" + encodeURIComponent(l.id)}
        >
          <span className="ram-name">
            <Portrait person={l.customers} />
            <span>
              <b>{l.customers?.full_name || l.loan_id}</b>
              <small>{l.loan_id}</small>
            </span>
          </span>
          <span>
            {l.emi_amount
              ? money(l.emi_amount) + " instalment"
              : "Record payment"}{" "}
            <ArrowRight size={16} />
          </span>
        </Link>
      ))}
      {!borrowers.length && <Empty title="No matching active loans" detail="Try another name or loan ID."/>}
      {borrowers.length > 4 && (
        <button className="more" onClick={() => setExpanded(!expanded)}>
          {expanded ? "Show fewer" : "All " + borrowers.length + " loans"}
        </button>
      )}
    </FocusCard>
  );
  return (
    <div className="ram" data-role={role}>
      <div className="between heading">
        <h1>
          {hour < 12
            ? "Good morning"
            : hour < 17
              ? "Good afternoon"
              : "Good evening"}
          {shortName && (
            <>
              , <span>{shortName}</span>
            </>
          )}
        </h1>
        <div className="actions">
          <select
            value={center}
            aria-label="Filter by center"
            onChange={(e) => choose(e.target.value)}
          >
            <option value="">All centers</option>
            {centers.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </select>
          <details className="datepick">
            <summary>
              <CalendarDays size={16} />
              {days === 1
                ? short(end)
                : short(start) + " – " + short(end)}, {end.slice(0, 4)}{" "}
              <ChevronDown size={13} />
            </summary>
            <div>
              <label>
                Collection period
                <select
                  aria-label="Collection period"
                  value={days}
                  onChange={(e) => {
                    setDays(+e.target.value);
                    setDay("");
                  }}
                >
                  {[1, 7, 14, 30].map((n) => (
                    <option key={n} value={n}>
                      {n} {n === 1 ? "day" : "days"}
                    </option>
                  ))}
                </select>
              </label>
              <label>
                Ending on · IST
                <input
                  type="date"
                  aria-label="End date"
                  value={end}
                  max={today}
                  onChange={(e) => {
                    if (e.target.validity.valid) {
                      setDate(e.target.value);
                      setDay("");
                    }
                  }}
                />
              </label>
              <div className="dates22">{[0,1].map(n=><button key={n} type="button" aria-pressed={end===dayBefore(today,n)} onClick={()=>{setDate(n?dayBefore(today,1):"");setDay("")}}>{n?"Yesterday":"Today"}</button>)}</div>
              <button
                onClick={(e) =>
                  e.currentTarget.closest("details")?.removeAttribute("open")
                }
              >
                Done
              </button>
            </div>
          </details>
          <Link className="primary new-loan" href="/loans/new">
            <Plus size={17} /> New loan
          </Link>
          <Link className="primary" href="/collections/new">
            <Plus size={17} />
            Record payment
          </Link>
        </div>
      </div>
      {todaySum !== null && (
        <Target
          key={center + user?.id}
          total={todaySum}
          updated={end === today ? query.dataUpdatedAt : daily.dataUpdatedAt}
        />
      )}
      <div className="board">
        <div className="portfolio">
          <FocusCard
            className="surface portfolioBox"
            title={manager ? "Active loans" : "Approved payments"}
            extra={
              manager ? (
                <div className="focus-lines">
                  {!active.length && <p>No active loans in this view.</p>}
                  {active.slice(0, 12).map((l) => (
                    <Link key={l.id} href={"/loans/" + l.id}>
                      <Portrait person={l.customers} />
                      <span>
                        {l.customers?.full_name || "Borrower"}
                        <small>{l.loan_id}</small>
                      </span>
                      <strong>{money(Number(l.principal_amount))}</strong>
                    </Link>
                  ))}
                  {active.length > 12 && (
                    <Link href="/loans">
                      View all loans <ArrowRight size={15} />
                    </Link>
                  )}
                </div>
              ) : (
                rows(approved)
              )
            }
          >
            <div className="between">
              <div>
                <h2>{manager ? "Loan portfolio" : "Approved collections"}</h2>
                <small>
                  {manager
                    ? "Original principal · active loans"
                    : "Approved payments · IST"}
                </small>
              </div>
              <Link
                className="corner"
                href={manager ? "/loans" : "/collections"}
                aria-label={manager ? "All loans" : "All collections"}
              >
                <ArrowUpRight />
              </Link>
            </div>
            <div className="emerald">
              <div className="between">
                <b>
                  RAM <em>Finance</em>
                </b>
                <Layers size={21} />
              </div>
              <div className="major">
                <Amount value={manager ? principal : total} />
              </div>
              <div className="between">
                <span>
                  {manager
                    ? active.length + " active loans"
                    : approved.length + " payments"}
                </span>
                <span>{scope.name}</span>
              </div>
            </div>
          </FocusCard>
          <FocusCard
            className="surface quick between"
            title={manager ? "Approved payments" : "Draft payments"}
            extra={rows(
              manager ? approved : pending.filter((v) => v.status === "Draft"),
            )}
          >
            <div>
              <small>{manager ? "Approved payments" : "Draft payments"}</small>
              <strong>{manager ? <Amount value={total} /> : drafts}</strong>
            </div>
            <button
              aria-label="Show payments"
              onClick={() => jumpToRegister(manager ? "Approved" : "Draft")}
            >
              {manager ? approved.length + " paid" : "Review"}{" "}
              <ArrowUpRight size={13} />
            </button>
          </FocusCard>
        </div>
        <FocusCard
          title="Daily collections"
          className="surface activity"
          extra={
            <div className="focus-totals">
              <span>{approved.length} approved payments</span>
              <strong>{money(total)}</strong>
            </div>
          }
        >
          <div className="between">
            <h2>
              <ChartColumn size={18} />
              Collections
            </h2>
            <div className="timeTabs">
              {[7, 30].map((n) => (
                <button
                  key={n}
                  aria-pressed={days === n}
                  onClick={() => {
                    setDays(n);
                    setDay("");
                  }}
                >
                  {n} days
                </button>
              ))}
            </div>
            <button
              className="corner"
              aria-label="Refresh overview" aria-busy={query.isFetching} disabled={query.isFetching}
              onClick={() => {void query.refetch();if(end!==today)void daily.refetch()}}
            >
              <RefreshCw className={query.isFetching ? "animate-spin" : ""} />
            </button>
          </div>
          <div className="plot">
            <div className="scale">
              {[4, 3, 2, 1, 0].map((n) => (
                <span key={n}>
                  {hidden ? "••" : n === 0
                    ? "0"
                    : Intl.NumberFormat("en-IN", {
                        notation: "compact",
                        maximumFractionDigits: 1,
                      }).format((top * n) / 4)}
                </span>
              ))}
            </div>
            <div className="scroller">
              <div className="pillars" style={{ minWidth: days * 42 }}>
                {series.map((p, i) => (
                  <button
                    key={p.key}
                    className={focusKey === p.key && p.n ? "peak" : ""}
                    aria-label={short(p.key) + " approved " + money(p.n)}
                    aria-pressed={day === p.key}
                    onMouseEnter={() => setHover(p.key)}
                    onMouseLeave={() => setHover("")}
                    onFocus={() => setHover(p.key)}
                    onBlur={() => setHover("")}
                    onClick={() =>
                      jumpToRegister("Approved", day === p.key ? "" : p.key)
                    }
                  >
                    <i
                      style={{
                        height: p.n
                          ? Math.max(2, (p.n / top) * 100) + "%"
                          : "2px",
                      }}
                    >
                      {focusKey === p.key && <b>{money(p.n)}</b>}
                    </i>
                    <span>
                      {days <= 7
                        ? new Date(p.key + "T12:00Z").toLocaleDateString(
                            "en-GB",
                            { weekday: "short", timeZone: "UTC" },
                          )
                        : short(p.key)}
                    </span>
                  </button>
                ))}
              </div>
            </div>
          </div>
        </FocusCard>
        <FocusCard
          title="Payment breakdown"
          className="surface splitPanel"
          extra={
            <div className="focus-totals">
              <span>
                Cash <strong>{money(cash)}</strong>
              </span>
              <span>
                Digital <strong>{money(digital)}</strong>
              </span>
            </div>
          }
        >
          <div className="between">
            <div>
              <h2>Payment mix</h2>
              <small>
                Approved · {days === 1 ? "one day" : days + " days"}
              </small>
            </div>
            <button
              className="corner"
              aria-label="Show approved vouchers"
              onClick={() => jumpToRegister("Approved")}
            >
              <ArrowUpRight />
            </button>
          </div>
          <div className="mixAmount">
            <small>{metric} received</small>
            <strong>
              <Amount value={metric === "Cash" ? cash : digital} />
            </strong>
          </div>
          {days > 1 ? (
            <svg
              className="wave"
              key={metric + days}
              viewBox="0 0 700 165"
              preserveAspectRatio="none"
              role="img"
              aria-label={
                metric +
                " by date: " +
                splitSeries
                  .map((n, i) => short(series[i].key) + " " + money(n))
                  .join(", ")
              }
            >
              <defs>
                <linearGradient id="mint" x1="0" x2="0" y1="0" y2="1">
                  <stop stopColor="var(--brand21)" stopOpacity=".29" />
                  <stop
                    offset="1"
                    stopColor="var(--brand21)"
                    stopOpacity=".025"
                  />
                </linearGradient>
              </defs>
              {[40, 95, 150].map((y) => (
                <path
                  key={y}
                  d={"M0 " + y + "H700"}
                  stroke="#e0ebe5"
                  strokeDasharray="6 5"
                  vectorEffect="non-scaling-stroke"
                />
              ))}
              <path d={curve + "V165H0Z"} fill="url(#mint)" />
              <path
                d={curve}
                fill="none"
                stroke="var(--brand21)"
                strokeWidth="1.65"
                vectorEffect="non-scaling-stroke"
              />
            </svg>
          ) : (
            <small>{short(end)}</small>
          )}
          <div className="timeTabs">
            {(["Cash", "Digital"] as const).map((m) => (
              <button
                key={m}
                aria-pressed={metric === m}
                onClick={() => setMetric(m)}
              >
                {m}
              </button>
            ))}
          </div>
          {total - cash - digital > 0.004 && (
            <small>Unallocated {money(total - cash - digital)}</small>
          )}
        </FocusCard>
        {!manager && field}
        <FocusCard
          title="Review queue"
          className="surface queue"
          extra={rows(pending.filter((v) => v.status === "Pending Approval"))}
        >
          <div className="between">
            <h2>
              <ListChecks size={18} />
              Awaiting action
            </h2>
            <Link
              className="corner"
              aria-label="Open queue"
              href={manager ? "/approvals" : "/collections"}
            >
              <ArrowUpRight />
            </Link>
          </div>
          <small>All dates · {scope.name}</small>
          <div className="queueAmount">
            <Amount
              value={sum(
                pending.filter((v) => v.status === "Pending Approval"),
              )}
            />
          </div>
          <small>Payments awaiting approval</small>
          <div className="tasks">
            {manager && (
              <Link href="/approvals">
                Payments to review <b>{vouchers}</b>
                <ArrowUpRight />
              </Link>
            )}
            {manager && (
              <Link href="/approvals#disbursements">
                Loan requests <b>{requests}</b>
                <ArrowUpRight />
              </Link>
            )}
            <button onClick={() => jumpToRegister("Draft")}>
              Draft payments <b>{drafts}</b>
              <ArrowUpRight />
            </button>
          </div>
          {manager && !center && locations.size > 0 && (
            <div className="locations">
              <h3>Collections by center</h3>
              {Array.from(locations)
                .sort((a, b) => b[1].total - a[1].total)
                .map(([id, c]) => (
                  <button
                    key={id}
                    disabled={!id || !centers.some((x) => x.id === id)}
                    onClick={() => choose(id)}
                  >
                    {centers.find((x) => x.id === id)?.name || "Unassigned"}{" "}
                    <b>{money(c.total)}</b>
                  </button>
                ))}
            </div>
          )}
          {manager && (
            <Link className="desk" href="/cash-management">
              <Wallet size={15} />
              Cash desk
              <ArrowRight size={15} />
            </Link>
          )}
        </FocusCard>
        <FocusCard
          title="Payment history"
          className="register surface"
          id="payments"
        >
          <div className="between">
            <div>
              <h2>Payment history</h2>
              <small>Open a voucher to review details</small>
            </div>
            <div className="tabs">
              {["Approved", "Pending Approval", "Draft"].map((s) => (
                <button
                  key={s}
                  aria-pressed={s === tab}
                  onClick={() => status(s)}
                >
                  {s === "Pending Approval"
                    ? "In review"
                    : s === "Draft"
                      ? "Drafts"
                      : s}
                </button>
              ))}
            </div>
          </div>
          <div className="between filters">
            <div className="flexline">
              <label>
                <Search size={16} />
                <input
                  type="search"
                  value={term}
                  onChange={(e) => {
                    setTerm(e.target.value);
                    setLimit(8);
                  }}
                  placeholder="Name, loan or voucher"
                  aria-label="Search payments"
                />
              </label>
              <select
                aria-label="Payment method"
                value={mode}
                onChange={(e) => {
                  setMode(e.target.value);
                  setLimit(8);
                }}
              >
                {["All", "Cash", "UPI", "Bank Transfer", "Split"].map((m) => (
                  <option key={m} value={m}>
                    {m === "All" ? "All methods" : m}
                  </option>
                ))}
              </select>
            </div>
            <small>
              {day ? (
                <button className="reset" onClick={() => setDay("")}>
                  {short(day)} ×
                </button>
              ) : tab !== "Approved" ? (
                "All dates · "
              ) : (
                ""
              )}
              {shown.length} listed · <b>{money(sum(shown))}</b>
            </small>
          </div>
          <div className="book">
            <div>
              <div className="item cols">
                <span>Borrower</span>
                <span>Date</span>
                <span>Method</span>
                <span>Status</span>
                <span>Amount</span>
              </div>
              {shown.slice(0, limit).map((v) => (
                <button
                  key={v.id}
                  className="item"
                  aria-pressed={v.id === current?.id}
                  onClick={() => {
                    setSelected(v.id);
                    detail.current?.showModal();
                  }}
                >
                  <span className="borrower">
                    <Portrait person={v.customers} />
                    <span>
                      <b>{v.customers?.full_name || "Loan payment"}</b>
                      <small>
                        {v.voucher_number ||
                          short(dateKey(new Date(v.created_at)))}
                      </small>
                    </span>
                  </span>
                  <span>{short(dateKey(new Date(v.created_at)))}</span>
                  <span>{v.payment_mode}</span>
                  <span className="state" data-status={tab}>
                    {tab === "Pending Approval" ? "In review" : tab}
                  </span>
                  <b>{money(Number(v.amount))}</b>
                </button>
              ))}
              {!shown.length && (
                <Empty title="No matching payments" detail="Try a different payment method or date range."/>
              )}
              {shown.length > limit && (
                <button className="more" onClick={() => setLimit(limit + 12)}>
                  Show more payments
                </button>
              )}
            </div>
            {current && (
              <dialog
                className="voucher"
                id="voucher"
                ref={detail}
                aria-label="Payment details"
              >
                <button
                  className="corner"
                  aria-label="Close details"
                  onClick={() => detail.current?.close()}
                >
                  <X />
                </button>
                <small>
                  {current.voucher_number} ·{" "}
                  {short(dateKey(new Date(current.created_at)))}
                </small>
                <h2>
                  <Portrait person={current.customers} size={42} />
                  {current.customers?.full_name}
                </h2>
                <small>
                  {byId.get(current.loan_id)?.loan_id} · {tab}
                </small>
                <strong>{money(+current.amount)}</strong>
                <div className="between">
                  Method <b>{current.payment_mode}</b>
                </div>
                {current.payment_mode === "Split" && (
                  <>
                    <div className="between">
                      Cash <b>{money(+current.cash_amount)}</b>
                    </div>
                    <div className="between">
                      UPI <b>{money(+current.upi_amount)}</b>
                    </div>
                  </>
                )}
                <Link href={"/collections/" + current.id}>
                  View voucher <ArrowRight size={15} />
                </Link>
                {manager && tab === "Pending Approval" && (
                  <Link href={"/approvals#voucher-" + current.id}>
                    Review payment <ArrowRight size={15} />
                  </Link>
                )}
                {tab === "Draft" && (
                  <Link href="/collections">
                    Manage drafts <ArrowRight size={15} />
                  </Link>
                )}
              </dialog>
            )}
          </div>
        </FocusCard>
      </div>
      <div className="between foot">
        <span>
          {active.length} active loans ·{" "}
          {money(active.reduce((a, l) => a + Number(l.principal_amount), 0))}{" "}
          original principal
        </span>
      </div>
    </div>
  );
}
