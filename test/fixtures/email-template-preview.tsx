import { useState } from "react";
import { createRoot } from "react-dom/client";
import { SettingsTemplatesPage } from "@/app/components/modules/settings/templates";
import { authSessionStorageKey } from "@/app/lib/current-user";

localStorage.setItem(authSessionStorageKey, JSON.stringify({ user: { mode: "authenticated", name: "Test Owner" } }));
const setToast = () => {};
function PreviewTest() {
  const [propertyId, setPropertyId] = useState("hotel-a");
  return <>
    <button onClick={() => setPropertyId("hotel-a")}>Hotel A</button>
    <button onClick={() => setPropertyId("hotel-b")}>Hotel B</button>
    <SettingsTemplatesPage propertyId={propertyId} setToast={setToast} />
  </>;
}
createRoot(document.getElementById("root")!).render(<PreviewTest />);
