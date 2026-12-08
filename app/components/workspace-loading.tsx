import { BrandLoader } from "@/app/components/brand-loader";

export function WorkspaceLoading() {
  return (
    <main className="pms-page app-shell-root grid min-h-screen place-items-center bg-slate-50 text-center text-ink">
      <div role="status" className="flex flex-col items-center gap-5">
        <BrandLoader />
        <p className="text-sm font-medium text-ink/80">Opening your workspace</p>
      </div>
    </main>
  );
}
