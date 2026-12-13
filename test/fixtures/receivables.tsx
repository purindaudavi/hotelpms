import { createRoot } from "react-dom/client";
import { SearchParamsContext } from "next/dist/shared/lib/hooks-client-context.shared-runtime";
import { FinancialsPage } from "@/app/components/modules/financials/financials-page";
import { ReservationFinancialsPanel } from "@/app/components/modules/financials/financial-documents-page";
import type { Reservation } from "@/app/data/pms-data";
import { authSessionStorageKey } from "@/app/lib/current-user";

localStorage.setItem(authSessionStorageKey, JSON.stringify({ user: { mode: "authenticated", name: "Test Clerk" } }));
const setToast = (message: string) => { document.getElementById("toast")!.textContent = message; };
createRoot(document.getElementById("root")!).render(
  <SearchParamsContext.Provider value={new URLSearchParams(window.location.search)}>
    <div id="toast" />
    {window.location.pathname === "/reservation" ? (
      <ReservationFinancialsPanel propertyId="hotel" booking={{ id: "booking" } as Reservation} setToast={setToast} />
    ) : (
      <FinancialsPage
        activePath={window.location.pathname}
        propertyId="hotel"
        reservations={[]}
        setReservations={() => {}}
        transactions={[]}
        setTransactions={() => {}}
        setToast={setToast}
      />
    )}
  </SearchParamsContext.Provider>
);
