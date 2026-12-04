import type { ReactNode } from "react";
import { monthLabel } from "@/lib/admin";

export function StatCard({ label, value, hint }: { label: string; value: ReactNode; hint?: string }) {
  return (
    <div className="rounded-2xl border bg-card p-5">
      <p className="text-sm text-muted-foreground">{label}</p>
      <p className="mt-2 text-2xl font-bold">{value}</p>
      {hint && <p className="mt-1 text-xs text-muted-foreground">{hint}</p>}
    </div>
  );
}

export function MonthBars({ title, months, values, format = String }: { title: string; months: string[]; values: number[]; format?: (n: number) => string }) {
  const max = Math.max(1, ...values);
  return (
    <div className="rounded-2xl border bg-card p-5">
      <h2 className="font-semibold">{title}</h2>
      <div className="mt-4 flex h-40 items-end gap-2">
        {months.map((m, i) => (
          <div key={m} className="flex flex-1 flex-col items-center gap-1">
            <span className="text-xs font-medium">{format(values[i] ?? 0)}</span>
            <div className="w-full rounded-t-md bg-primary" style={{ height: `${((values[i] ?? 0) / max) * 100}%`, minHeight: 2 }} />
            <span className="text-[11px] text-muted-foreground">{monthLabel(m)}</span>
          </div>
        ))}
      </div>
    </div>
  );
}

export function Pager({ page, total, size, onPage }: { page: number; total: number; size: number; onPage: (p: number) => void }) {
  const pages = Math.max(1, Math.ceil(total / size));
  if (pages <= 1) return null;
  return (
    <div className="mt-4 flex items-center justify-end gap-2 text-sm">
      <button className="rounded border px-3 py-1 disabled:opacity-40" disabled={page <= 1} onClick={() => onPage(page - 1)}>Précédent</button>
      <span>{page} / {pages}</span>
      <button className="rounded border px-3 py-1 disabled:opacity-40" disabled={page >= pages} onClick={() => onPage(page + 1)}>Suivant</button>
    </div>
  );
}
