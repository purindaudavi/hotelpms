"use client";

import { useEffect, useState } from "react";
import { api, getApiErrorMessage } from "@/app/lib/api";

type WebsiteKey = {
  id: string; name: string; website_origin: string; active: boolean;
  created_at: string; revoked_at: string | null;
};

export function IbeWebsiteKeyPanel({ propertyId, websiteOrigin, onChanged }: {
  propertyId: string; websiteOrigin: string; onChanged: () => void;
}) {
  const [credential, setCredential] = useState<WebsiteKey | null>(null);
  const [name, setName] = useState("Hotel website");
  const [secret, setSecret] = useState("");
  const [loading, setLoading] = useState(true);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const [action, setAction] = useState<"replace" | "revoke" | null>(null);
  const [confirmed, setConfirmed] = useState(false);
  const [refresh, setRefresh] = useState(0);
  const endpoint = "/properties/" + encodeURIComponent(propertyId) + "/ibe-website-key";

  useEffect(() => {
    const controller = new AbortController();
    let current = true;
    setLoading(true);
    void api.get<{ key: WebsiteKey | null }>(endpoint, { signal: controller.signal })
      .then(({ data }) => { if (current) { setCredential(data.key); setError(""); } })
      .catch((err) => { if (current) setError(getApiErrorMessage(err, "Website key could not be loaded.")); })
      .finally(() => { if (current) setLoading(false); });
    return () => { current = false; controller.abort(); };
  }, [endpoint, refresh]);

  async function change(revoke = false) {
    if (pending) return;
    setPending(true); setError(""); setMessage(""); setSecret("");
    try {
      const payload = { name, websiteOrigin: websiteOrigin.trim().replace(/\/$/, ""), expectedKeyId: credential?.id || null };
      const response = revoke
        ? await api.delete<{ key: WebsiteKey }>(endpoint, { data: payload })
        : await api.post<{ key: WebsiteKey; secret: string }>(endpoint, payload);
      setCredential(response.data.key);
      if ("secret" in response.data && typeof response.data.secret === "string") setSecret(response.data.secret);
      setAction(null); setConfirmed(false);
      setMessage(revoke ? "Website key revoked. Requests using it will be rejected." : "Key created. Save it on the website server and restart that server.");
      onChanged();
    } catch (err) {
      setError(getApiErrorMessage(err, "Website key could not be changed. Refresh to check its status before trying again."));
    } finally { setPending(false); }
  }

  async function copy() {
    try { await navigator.clipboard.writeText(secret); setMessage("Key copied. Store it privately on the website server."); }
    catch { setMessage("Select the key below and copy it manually."); }
  }

  return (
    <section className="space-y-4 rounded-lg border border-line p-4" aria-label="Website API key">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h4 className="font-semibold text-ink">Website API key</h4>
          <p className="mt-1 text-sm text-slate-500">Required for hotel details, room searches and website bookings.</p>
        </div>
        <span className="rounded-full px-3 py-1 text-sm font-medium" style={{
          color: credential?.active ? "#047857" : "#92400e", backgroundColor: credential?.active ? "#d1fae5" : "#fef3c7"
        }}>{loading ? "Loading" : credential?.active ? "Active" : credential ? "Revoked" : "Not configured"}</span>
      </div>
      {credential ? <div className="space-y-1 text-sm text-slate-500">
        <p>{credential.name} · {credential.website_origin}</p>
        <p>Created {new Date(credential.created_at).toLocaleString()} · Key ID {credential.id}</p>
      </div> : null}
      {secret ? <div className="space-y-3 rounded-md border p-4" style={{ borderColor: "#fbbf24", backgroundColor: "#fffbeb", color: "#78350f" }}>
        <p className="text-sm font-semibold">Copy this secret now. It cannot be displayed again.</p>
        <textarea readOnly value={secret} rows={2} aria-label="New website API key"
          onFocus={(event) => event.target.select()}
          className="block w-full resize-none rounded-md border border-amber-200 bg-white p-3 font-mono text-sm text-slate-900" />
        <p className="text-sm">Set GUEST_IBE_API_KEY in the guest website server&apos;s private .env file. Keep it out of browser code and GitHub.</p>
        <div className="flex flex-wrap gap-3">
          <button type="button" onClick={() => void copy()} className="rounded-md border border-amber-300 px-3 py-2 text-sm font-semibold">Copy secret key</button>
          <button type="button" onClick={() => setSecret("")} className="rounded-md border border-amber-300 px-3 py-2 text-sm font-semibold">I have saved the key</button>
        </div>
      </div> : null}
      {!action && credential?.active ? <div className="flex flex-wrap gap-3">
        <button type="button" disabled={pending || loading} onClick={() => { setAction("replace"); setConfirmed(false); }}
          className="rounded-md border border-line px-3 py-2 text-sm font-semibold disabled:opacity-50">Replace API key</button>
        <button type="button" disabled={pending || loading} onClick={() => { setAction("revoke"); setConfirmed(false); }}
          className="rounded-md border border-line px-3 py-2 text-sm font-semibold text-red-600 disabled:opacity-50">Revoke API key</button>
      </div> : null}
      {!credential?.active || action === "replace" ? <label className="block max-w-xl space-y-1.5 text-sm">
        <span className="font-medium">Website connection name</span>
        <input value={name} maxLength={100} disabled={pending || loading} onChange={(event) => setName(event.target.value)}
          className="block w-full rounded-md border border-line bg-white px-3 py-2.5" />
      </label> : null}
      {action ? <div className="space-y-3 rounded-md border p-4" style={{ borderColor: "#fbbf24", backgroundColor: "#fffbeb", color: "#78350f" }}>
        <p className="text-sm font-semibold">{action === "replace" ? "Replacing the key immediately stops the old connection. Update the website server with the new key to reconnect." : "Revoking the key stops this website from requesting hotel data or creating bookings through the PMS API."}</p>
        <label className="flex items-start gap-2 text-sm"><input type="checkbox" checked={confirmed} onChange={(event) => setConfirmed(event.target.checked)} className="mt-1" />I understand this will disconnect the current website key.</label>
        <div className="flex flex-wrap gap-3">
          <button type="button" disabled={pending || !confirmed || action === "replace" && !name.trim()} onClick={() => void change(action === "revoke")}
            className="rounded-md bg-blue-600 px-3 py-2 text-sm font-semibold text-white disabled:opacity-50">{pending ? "Saving…" : action === "replace" ? "Replace key now" : "Revoke key now"}</button>
          <button type="button" disabled={pending} onClick={() => setAction(null)} className="rounded-md border border-amber-300 px-3 py-2 text-sm font-semibold">Cancel</button>
        </div>
      </div> : !credential?.active ? <button type="button" disabled={loading || pending || !websiteOrigin.trim() || !name.trim()} onClick={() => void change()}
        className="rounded-md bg-blue-600 px-3 py-2 text-sm font-semibold text-white disabled:opacity-50">{pending ? "Generating…" : "Generate API key"}</button> : null}
      <p className="text-xs text-slate-500">Save the customer website address in IBE settings first. The full key is shown only when generated. Only this property&apos;s Owner/Admin can manage it.</p>
      {error ? <div role="alert" className="space-y-2 text-sm text-red-600"><p>{error}</p><button type="button" disabled={pending} onClick={() => { setAction(null); setRefresh((value) => value + 1); }} className="underline">Refresh key status</button></div> : null}
      {message ? <p role="status" className="text-sm text-slate-500">{message}</p> : null}
    </section>
  );
}
