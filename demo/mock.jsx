import { useSyncExternalStore } from "react";
export const user = {
  id: "preview",
  email: "demo@example.test",
  full_name: "Solai Kumar",
  role: "Admin",
};
const centers = ["Anna Nagar", "Velachery", "T. Nagar"].map((name, i) => ({
  name,
  id: "z" + i,
  branch_id: "b1",
  meeting_day: "Monday",
  branches: { name: "Chennai" },
}));
const when = (d) => new Date(Date.now() - 86400000 * d).toISOString();
const customers = [
  "Priya Raman",
  "Arun Kumar",
  "Meena Devi",
  "Vijay Raj",
  "Divya Sri",
  "Ravi Shankar",
  "Kavitha Mani",
  "Ajay Prasad",
  "Anitha Ravi",
  "Rahul Dev",
  "Nila Ramesh",
  "Bala Murugan",
].map((full_name, i) => ({
  full_name,
  id: "c" + i,
  client_id: "C-" + (100 + i),
  mobile_number: "00000000" + String(i).padStart(2, "0"),
  centers: centers[i % 3],
  center_id: centers[i % 3].id,
  created_at: when(65 + i),
  status: "Active",
  address: "Chennai",
}));
const loan_products = [
  { id: "prod", name: "Weekly", type: "Micro Finance", interest_rate: 12 },
];
const loans = customers.map((c, i) => ({
  id: "l" + i,
  loan_id: "LN-" + (2401 + i),
  customers: c,
  customer_id: c.id,
  center_id: c.center_id,
  centers: c.centers,
  loan_products: loan_products[0],
  product_id: "prod",
  status: "Active",
  principal_amount: 50000 + i * 2500,
  emi_amount: 2500,
  first_emi_date: when(18).slice(0, 10),
  created_at: when(28),
  tenure_weeks: 30,
  cycle_number: 1,
}));
const collections = [];
function add(v) {
  const l = loans.find((x) => x.id === v.loan_id);
  return {
    id: "v" + collections.length,
    loans: l,
    customer_id: l?.customer_id,
    customers: l?.customers,
    profiles: user,
    created_at: when(0),
    voucher_number: "RF-" + (8200 + collections.length),
    ...v,
  };
}
for (let d = 0; d < 30; d++)
  for (let i = 0; i < 6; i++) {
    const n = [22500, 16000, 28500, 11500, 21750, 14500, 18250, 25500][d % 8],
      cash = [12500, 6300, 16750, 4600, 12350, 7400, 10500, 15250][d % 8];
    const sum = i < 3 ? cash : n - cash,
      amount =
        i % 3 === 2
          ? sum - 2 * Math.floor(sum / 300) * 100
          : Math.floor(sum / 300) * 100;
    collections.push(
      add({
        amount,
        loan_id: loans[(d * 3 + i) % 12].id,
        created_at: when(d),
        status: "Approved",
        payment_mode: i < 3 ? "Cash" : "UPI",
        cash_amount: i < 3 ? amount : 0,
        upi_amount: i < 3 ? 0 : amount,
      }),
    );
  }
for (let i = 6; i < 11; i++)
  collections.push(
    add({
      amount: 2500,
      loan_id: "l" + i,
      status: i < 9 ? "Pending Approval" : "Draft",
      payment_mode: "Cash",
      cash_amount: 2500,
      upi_amount: 0,
    }),
  );
const db = {
  branches: [{ id: "b1", name: "Chennai", code: "CHN" }],
  branch_cash_daily: [],
  loans,
  customers,
  collections,
  centers,
  profiles: [user],
  loan_products,
};
export const supabase = {
  auth: {
    signUp: async () => ({
      error: new Error("Account creation is disabled in preview."),
    }),
    updateUser: async () => ({
      error: new Error("Password changes are disabled in preview."),
    }),
    signOut: () => location.reload(),
  },
  from(table) {
    let rows = [...(db[table] || [])],
      one = false,
      change = null;
    const filter = (fn) => {
      rows = rows.filter(fn);
      return api;
    };
    const api = {
      select() {
        return api;
      },
      single() {
        one = true;
        return api;
      },
      maybeSingle() {
        return api.single();
      },
      eq: (k, v) => filter((x) => x[k] === v),
      neq: (k, v) => filter((x) => x[k] !== v),
      in: (k, v) => filter((x) => v.includes(x[k])),
      or: (q) =>
        filter((x) =>
          q
            .split(",")
            .some((pair) =>
              String(x[pair.split(".")[0]])
                .toLowerCase()
                .includes(pair.split("%")[1]?.toLowerCase()),
            ),
        ),
      ilike: (k, v) =>
        filter((x) =>
          x[k]?.toLowerCase().includes(v.replaceAll("%", "").toLowerCase()),
        ),
      order(k, o) {
        if (k === "created_at")
          rows.sort((a, b) => Date.parse(b[k]) - Date.parse(a[k]));
        return api;
      },
      gte: (k, v) => filter((x) => Date.parse(x[k]) >= Date.parse(v)),
      lt: (k, v) => filter((x) => Date.parse(x[k]) < Date.parse(v)),
      lte: (k, v) => filter((x) => Date.parse(x[k]) <= Date.parse(v)),
      range(a, b) {
        rows = rows.slice(a, b + 1);
        return api;
      },
      limit(n) {
        rows = rows.slice(0, n);
        return api;
      },
      insert(v) {
        change = () => {
          if (["branches", "centers"].includes(table)) {
            rows = [{ ...v, id: "new" + Date.now() }];
            db[table].push(...rows);
            return true;
          }
          if (table !== "collections") return false;
          rows = [v].flat().map((r) => {
            const item = add(r);
            collections.unshift(item);
            return item;
          });
          return true;
        };
        return api;
      },
      update(v) {
        change = () => {
          if (
            ![
              "collections",
              "customers",
              "loans",
              "branches",
              "centers",
            ].includes(table)
          )
            return false;
          rows.forEach((r) => Object.assign(r, v));
          return true;
        };
        return api;
      },
      delete() {
        change = () => {
          if (!["collections", "branches", "centers"].includes(table))
            return false;
          for (const r of rows) db[table].splice(db[table].indexOf(r), 1);
          return true;
        };
        return api;
      },
      upsert(v) {
        if (table === "branch_cash_daily")
          change = () => {
            db[table].push(v);
            return true;
          };
        return api;
      },
      then(resolve) {
        const error =
          change && !change()
            ? new Error("This action is unavailable in the local preview.")
            : null;
        setTimeout(
          () =>
            resolve({ data: one ? rows[0] : rows, error, count: rows.length }),
          100,
        );
      },
    };
    return api;
  },
};
const sub = (fn) => {
  window.addEventListener("hashchange", fn);
  return () => window.removeEventListener("hashchange", fn);
};
export function usePathname() {
  return useSyncExternalStore(
    sub,
    () => location.hash.slice(1).split("?")[0] || "/",
  );
}
export const useParams = () => ({ id: usePathname().split("/").at(-1) });
export const useSearchParams = () =>
  new URLSearchParams(location.hash.split("?")[1]);
const router = {
  push: (p) => (location.hash = p),
  back: () => history.back(),
  replace: (p) => location.replace("#" + p),
  refresh: () => location.reload(),
};
export const useRouter = () => router;
export default function Link({ href, prefetch, replace, scroll, ...props }) {
  return <a href={"#" + href} {...props} />;
}
