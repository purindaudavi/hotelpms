import { Banknote, CreditCard, ReceiptText, RotateCcw, ShoppingBag, Wallet } from "lucide-react";
import { DashboardMetricCard } from "../../dashboard/components/dashboard-controls";
import { MetricMoney } from "../../dashboard/components/dashboard-metric-details";

export type FinanceOverviewRow = {
  currency: string;
  collected: number;
  outstanding: number;
  expenses: number;
  payables: number;
  pending_refunds: number;
  pending_withdrawals: number;
};

const metrics = [
  { key: "collected", title: "Guest payments posted", icon: CreditCard, detail: "Across all dates · before refunds" },
  { key: "outstanding", title: "Unpaid invoice balance", icon: ReceiptText, detail: "After payments and credits" },
  { key: "expenses", title: "Posted expenses", icon: Wallet, detail: "Across all dates" },
  { key: "payables", title: "Unpaid supplier purchases", icon: ShoppingBag, detail: "Awaiting supplier payment" },
  { key: "pending_refunds", title: "Pending refunds", icon: RotateCcw, detail: "Awaiting completion" },
  { key: "pending_withdrawals", title: "Pending withdrawals", icon: Banknote, detail: "Awaiting approval" }
] as const;

export function FinanceOverviewCards({ row }: { row: FinanceOverviewRow }) {
  return <dl aria-label={`${row.currency} finance overview`} className="grid grid-cols-1 gap-3 sm:grid-cols-2 sm:gap-4 xl:grid-cols-3">
    {metrics.map(({ key, title, icon: Icon, detail }) => <DashboardMetricCard
      key={key}
      title={title}
      icon={<Icon />}
      value={<MetricMoney currency={row.currency} amount={row[key].toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })} />}
    >{detail}</DashboardMetricCard>)}
  </dl>;
}
