import { useMemo, useState } from "react";
import { useAdmin } from "../AdminStore";
import { BarList, ChartCard, Legend, StackedBarChart, VIZ } from "../charts";
import { PageHeader, StatTile, StatusPill } from "../ui";
import {
  PLATFORM_FEE_RATE,
  countsAsSale,
  inr,
  inrShort,
  lastMonths,
  monthKey,
  monthLabel,
  monthlyTotals,
} from "../demoData";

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

    const currentKey = keys[keys.length - 1];
    const payouts = [...monthly].reverse().map((m) => {
      const fee = m.collected * PLATFORM_FEE_RATE;
      const [y, mo] = m.key.split("-").map(Number);
      return {
        ...m,
        fee,
        net: m.collected - fee,
        status: m.key === currentKey ? "Scheduled" : "Settled",
        payDate: new Date(y, mo, 5),
      };
    });

    return {
      monthly,
      gross,
      collected,
      pending,
      fee: collected * PLATFORM_FEE_RATE,
      orderCount: sales.length,
      byMethod: toRows(byMethod),
      byCategory: toRows(byCategory),
      payouts,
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
        title="Revenue & payouts"
        subtitle="Money from your sales: what buyers have paid, what is still to come, and what Jeevika has paid out to you."
        actions={rangePicker}
      />

      <div className="adm-stats adm-stats--5">
        <StatTile icon="bi-graph-up-arrow" label="Total sales" value={inr(data.gross)} hint={`${data.orderCount} orders`} />
        <StatTile icon="bi-wallet2" label="Collected" value={inr(data.collected)} hint="Paid by buyers" />
        <StatTile icon="bi-hourglass-split" label="Still to collect" value={inr(data.pending)} hint="Cash on delivery, not yet delivered" />
        <StatTile icon="bi-percent" label="Platform fee" value={inr(data.fee)} hint={`${PLATFORM_FEE_RATE * 100}% of collected sales`} />
        <StatTile icon="bi-bank" label="Your earnings" value={inr(data.collected - data.fee)} hint="Collected minus fee" />
      </div>

      <ChartCard
        title="Money collected each month"
        subtitle="Online payments are collected right away; cash-on-delivery is collected when the order is delivered. * This month so far."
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

      <section className="adm-card adm-card--flush">
        <header className="adm-card__head adm-card__head--pad">
          <div>
            <h2 className="adm-card__title">Payouts to your bank account</h2>
            <p className="adm-card__sub">Each month&apos;s collected money, minus the platform fee, is paid on the 5th of the next month.</p>
          </div>
        </header>
        <div className="adm-table-wrap">
          <table className="adm-table">
            <thead>
              <tr>
                <th>Month</th>
                <th className="text-end d-none d-md-table-cell">Collected</th>
                <th className="text-end d-none d-md-table-cell">Fee</th>
                <th className="text-end">Payout</th>
                <th>Status</th>
              </tr>
            </thead>
            <tbody>
              {data.payouts.map((p) => (
                <tr key={p.key}>
                  <td>
                    <strong>{monthLabel(p.key, true)}</strong>
                    <small className="d-block adm-muted">{p.orders} orders</small>
                  </td>
                  <td className="text-end d-none d-md-table-cell">{inr(p.collected)}</td>
                  <td className="text-end d-none d-md-table-cell">− {inr(p.fee)}</td>
                  <td className="text-end"><strong>{inr(p.net)}</strong></td>
                  <td>
                    <StatusPill
                      status={p.status}
                      label={
                        p.status === "Settled"
                          ? `Paid ${p.payDate.toLocaleDateString("en-IN", { day: "numeric", month: "short" })}`
                          : `Due ${p.payDate.toLocaleDateString("en-IN", { day: "numeric", month: "short" })}`
                      }
                    />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </>
  );
}
