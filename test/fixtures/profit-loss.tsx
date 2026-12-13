import { createRoot } from "react-dom/client";
import { Financials2Page } from "@/app/components/modules/financials2/financials2-page";
import { authSessionStorageKey } from "@/app/lib/current-user";

localStorage.setItem(authSessionStorageKey, JSON.stringify({ user: { mode: "authenticated", name: "Test Owner" } }));
createRoot(document.getElementById("root")!).render(<Financials2Page propertyId="hotel" setToast={() => {}} />);
