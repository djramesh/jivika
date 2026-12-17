import { useMemo, useState } from "react";
import { useAdmin } from "../AdminStore";
import { BarList, ChartCard, Legend, StackedBarChart, VIZ } from "../charts";
import { PageHeader, StatTile } from "../ui";
import {
  countsAsSale,
  inr,
  inrShort,
  lastMonths,
  monthKey,
  monthLabel,
  monthlyTotals,
} from "../storeData";

const SERIES = [
  { key: "collected", label: "Collected", color: VIZ.series1 },
  { key: "pending", label: "Still to collect", color: VIZ.series2 },
];

const RANGES = [
  { months: 3, label: "3 months" },
  { months: 6, label: "6 months" },
  { months: 12, label: "12 months" },
];

export default function Revenue() {
  const { orders } = useAdmin();
  const [months, setMonths] = useState(6);

  const data = useMemo(() => {
    const keys = lastMonths(months);
    const inRange = new Set(keys);
    const monthly = monthlyTotals(orders, keys);
    const sales = orders.filter((o) => countsAsSale(o) && inRange.has(monthKey(o.date)));

    const gross = monthly.reduce((s, m) => s + m.gross, 0);
    const collected = monthly.reduce((s, m) => s + m.collected, 0);
    const pending = monthly.reduce((s, m) => s + m.pending, 0);

    const byMethod = {};
    const byCategory = {};
    for (const o of sales) {
      byMethod[o.paymentMethod] = (byMethod[o.paymentMethod] || 0) + o.total;
      for (const it of o.items) {
        const cat = it.category || "Other";
        byCategory[cat] = (byCategory[cat] || 0) + it.price * it.qty;
      }
    }
    const toRows = (obj) =>
      Object.entries(obj)
        .map(([label, value]) => ({ label, value, note: `${Math.round((value / gross) * 100)}%` }))
        .sort((a, b) => b.value - a.value);

    return {
      monthly,
      gross,
      collected,
      pending,
      orderCount: sales.length,
      byMethod: toRows(byMethod),
      byCategory: toRows(byCategory),
      chart: monthly.map((m, i) => ({
        label: i === monthly.length - 1 ? `${monthLabel(m.key)}*` : monthLabel(m.key),
        fullLabel: `${monthLabel(m.key, true)}${i === monthly.length - 1 ? " (so far)" : ""}`,
        values: { collected: m.collected, pending: m.pending },
      })),
    };
  }, [orders, months]);

  const rangePicker = (
    <div className="adm-seg" role="group" aria-label="Time range">
      {RANGES.map((r) => (
        <button key={r.months} type="button" className={months === r.months ? "is-on" : ""} onClick={() => setMonths(r.months)}>
          {r.label}
        </button>
      ))}
    </div>
  );

  return (
    <>
      <PageHeader
        title="Sales and collections"
        subtitle="Track order totals, confirmed online payments and cash collected on delivery."
        actions={rangePicker}
      />

      <div className="adm-stats">
        <StatTile icon="bi-graph-up-arrow" label="Total sales" value={inr(data.gross)} hint={`${data.orderCount} orders`} />
        <StatTile icon="bi-wallet2" label="Collected" value={inr(data.collected)} hint="Paid by buyers" />
        <StatTile icon="bi-hourglass-split" label="Still to collect" value={inr(data.pending)} hint="Cash on delivery, not yet delivered" />
      </div>

      <ChartCard
        title="Collections by order month"
        subtitle="Cash-on-delivery is counted as collected when the seller confirms delivery and receipt. * This month so far."
        table={{
          columns: ["Month", "Collected", "Still to collect", "Total"],
          rows: data.monthly.map((m) => [monthLabel(m.key, true), inr(m.collected), inr(m.pending), inr(m.gross)]),
        }}
      >
        <Legend series={[...SERIES]} />
        <StackedBarChart data={data.chart} series={SERIES} format={inr} formatAxis={inrShort} />
      </ChartCard>

      <div className="adm-grid adm-grid--2">
        <ChartCard
          title="How buyers paid"
          table={{ columns: ["Method", "Amount", "Share"], rows: data.byMethod.map((r) => [r.label, inr(r.value), r.note]) }}
        >
          <BarList rows={data.byMethod} format={inr} />
        </ChartCard>
        <ChartCard
          title="Sales by category"
          table={{ columns: ["Category", "Amount", "Share"], rows: data.byCategory.map((r) => [r.label, inr(r.value), r.note]) }}
        >
          <BarList rows={data.byCategory} format={inr} />
        </ChartCard>
      </div>

    </>
  );
}
