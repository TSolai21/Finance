import SettingsBackup from "@/app/settings/backup/page";
import SettingsSecurity from "@/app/settings/security/page";
import SettingsUsers from "@/app/settings/users/page";
import SettingsActivity from "@/app/settings/activity/page";
import SettingsBranches from "@/app/settings/branches/page";
import Settings from "@/app/settings/page";
import { notify } from "@/components/ui/Feedback";
import { useState, useEffect } from "react";
import { BrandLogo } from "@/components/ui/BrandLogo";
import { createRoot } from "react-dom/client";
import { AppQueryProvider } from "@/lib/react-query";
import { Layout } from "@/components/layout/Layout";
import { useAppStore } from "@/store/appStore";
import { usePathname, user } from "./mock";
import Dashboard from "@/app/page";
import Entry from "@/app/collections/new/page";
import Collections from "@/app/collections/page";
import Voucher from "@/app/collections/[id]/page";
import Loans from "@/app/loans/page";
import Loan from "@/app/loans/[id]/page";
import Customers from "@/app/customers/page";
import Customer from "@/app/customers/[id]/page";
import Approvals from "@/app/approvals/page";
import Reports from "@/app/reports/page";
import NewLoan from "@/app/loans/new/page";
import NewCustomer from "@/app/customers/new/page";
import Cash from "@/app/cash-management/page";
useAppStore.getState().setUser(user);
useAppStore.getState().setProfile(user);
try {
  for (const [k, v] of Object.entries({
    "": 30000,
    z0: 10000,
    z1: 10000,
    z2: 10000,
  })) {
    const key = "ram21:target:preview:" + k;
    if (!localStorage.getItem(key)) localStorage.setItem(key, v);
  }
} catch {}
const pages = {
  "/settings/backup": SettingsBackup,
  "/settings/security": SettingsSecurity,
  "/settings/users": SettingsUsers,
  "/settings/activity": SettingsActivity,
  "/settings/branches": SettingsBranches,
  "/settings": Settings,
  "/": Dashboard,
  "/customers": Customers,
  "/loans": Loans,
  "/collections": Collections,
  "/collections/new": Entry,
  "/loans/new": NewLoan,
  "/customers/new": NewCustomer,
  "/reports": Reports,
  "/approvals": Approvals,
  "/cash-management": Cash,
};
function App() {
  const path = usePathname();
  const [opening, setOpening] = useState(true);
  useEffect(() => {
    const id = setTimeout(
      () => setOpening(false),
      matchMedia("(prefers-reduced-motion:reduce)").matches ? 0 : 550,
    );
    return () => clearTimeout(id);
  }, []);
  if (opening)
    return (
      <div role="status" className="splash21">
        <BrandLogo size="lg" />
      </div>
    );
  const Page =
    pages[path] ||
    { customers: Customer, loans: Loan, collections: Voucher }[
      path.split("/")[1]
    ];
  return (
    <AppQueryProvider>
      <Layout>
        {Page ? (
          <Page key={path} />
        ) : (
          <div className="saved21">
            <h2>Preview mode</h2>
            <p>Administration is unavailable in this local demo.</p>
            <a href="#/">Return to dashboard</a>
          </div>
        )}
      </Layout>
    </AppQueryProvider>
  );
}
document.addEventListener(
  "click",
  (e) => {
    if (e.target.closest('a[href^="http"],a[href^="tel:"]')) {
      e.preventDefault();
      notify("External actions are disabled in the preview.");
    }
  },
  true,
);
window.open = () => null;
createRoot(document.getElementById("root")).render(<App />);
