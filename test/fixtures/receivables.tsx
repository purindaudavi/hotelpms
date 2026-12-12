import { createRoot } from "react-dom/client";
import { FinancialsPage } from "@/app/components/modules/financials/financials-page";
import { authSessionStorageKey } from "@/app/lib/current-user";

localStorage.setItem(authSessionStorageKey, JSON.stringify({ user: { mode: "authenticated", name: "Test Clerk" } }));
createRoot(document.getElementById("root")!).render(
  <FinancialsPage
    activePath={window.location.pathname}
    propertyId="hotel"
    reservations={[]}
    setReservations={() => {}}
    transactions={[]}
    setTransactions={() => {}}
    setToast={() => {}}
  />
);
