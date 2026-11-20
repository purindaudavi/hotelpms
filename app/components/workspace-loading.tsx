import { LoaderCircle } from "lucide-react";

export function WorkspaceLoading() {
  return (
    <main className="app-shell-root grid min-h-screen place-items-center bg-slate-50 px-6 text-center text-ink">
      <div role="status">
        <LoaderCircle aria-hidden="true" className="mx-auto size-7 text-blue-600 motion-safe:animate-spin" />
        <p className="mt-4 text-sm font-semibold">Opening your workspace...</p>
      </div>
    </main>
  );
}
