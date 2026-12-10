import { useMemo } from "react";
import { Link } from "react-router-dom";
import { useAdmin } from "../AdminStore";
import { AreaChart, BarList, ChartCard } from "../charts";
import { PageHeader, StatTile, StatusPill } from "../ui";
import {
  LOW_STOCK_LIMIT,
  countsAsSale,
  formatDate,
  inr,
  inrShort,
  lastMonths,
  monthLabel,
  monthlyTotals,
} from "../demoData";

const pctChange = (now, before) => (before > 0 ? ((now - before) / before) * 100 : null);

export default function Dashboard() {
  const { session, orders, products } = useAdmin();

  const stats = useMemo(() => {
    const today = new Date();
    const thirtyDaysAgo = new Date(today);
    thirtyDaysAgo.setDate(today.getDate() - 30);
    const sixtyDaysAgo = new Date(today);
    sixtyDaysAgo.setDate(today.getDate() - 60);

    const sales = orders.filter(countsAsSale);
    const last30 = sales.filter((o) => new Date(o.date) >= thirtyDaysAgo);
    const prev30 = sales.filter((o) => {
      const d = new Date(o.date);
      return d >= sixtyDaysAgo && d < thirtyDaysAgo;
    });
    const sum = (list) => list.reduce((s, o) => s + o.total, 0);

    const byProduct = {};
    for (const o of sales) {
      if (new Date(o.date) < thirtyDaysAgo) continue;
      for (const it of o.items) {
        byProduct[it.name] = byProduct[it.name] || { value: 0, qty: 0 };
        byProduct[it.name].value += it.price * it.qty;
        byProduct[it.name].qty += it.qty;
      }
    }

    const keys = lastMonths(12, today);
    const monthly = monthlyTotals(orders, keys);

    return {
      revenue: sum(last30),
      revenueDelta: pctChange(sum(last30), sum(prev30)),
      orderCount: last30.length,
      orderDelta: pctChange(last30.length, prev30.length),
      toCollect: sales.filter((o) => o.paymentStatus === "Pending").reduce((s, o) => s + o.total, 0),
      toCollectCount: sales.filter((o) => o.paymentStatus === "Pending").length,
      yearTotal: monthly.reduce((s, m) => s + m.gross, 0),
      trend: monthly.map((m, i) => ({
        label: monthLabel(m.key),
        fullLabel: `${monthLabel(m.key, true)}${i === monthly.length - 1 ? " (so far)" : ""}`,
        value: m.gross,
      })),
      topProducts: Object.entries(byProduct)
        .map(([label, v]) => ({ label, value: v.value, note: `${v.qty} sold` }))
        .sort((a, b) => b.value - a.value)
        .slice(0, 6),
    };
  }, [orders]);

  const activeProducts = products.filter((p) => p.status === "active");
  const lowStock = products
    .filter((p) => p.stock < LOW_STOCK_LIMIT)
    .sort((a, b) => a.stock - b.stock);
  const recent = orders.slice(0, 6);
  const pending = orders.filter((o) => o.status === "Pending").length;
  const firstName = session.name.split(" ")[0];
  const hour = new Date().getHours();
  const greeting = hour < 12 ? "Good morning" : hour < 17 ? "Good afternoon" : "Good evening";

  return (
    <>
      <PageHeader
        title={`${greeting}, ${firstName}`}
        subtitle={
          pending > 0
            ? `You have ${pending} new order${pending > 1 ? "s" : ""} waiting to be packed.`
            : "All orders are on their way. Nice work."
        }
        actions={
          <>
            <Link to="/admin/orders?status=Pending" className="adm-btn adm-btn--ghost">
              <i className="bi bi-receipt" /> View new orders
            </Link>
            <Link to="/admin/products?new=1" className="adm-btn adm-btn--primary">
              <i className="bi bi-plus-lg" /> Add product
            </Link>
          </>
        }
      />

      <div className="adm-stats">
        <StatTile
          icon="bi-currency-rupee"
          label="Sales, last 30 days"
          value={inr(stats.revenue)}
          delta={stats.revenueDelta}
          hint="vs the 30 days before"
        />
        <StatTile
          icon="bi-bag-check"
          label="Orders, last 30 days"
          value={stats.orderCount}
          delta={stats.orderDelta}
          hint="vs the 30 days before"
        />
        <StatTile
          icon="bi-cash-coin"
          label="Still to collect"
          value={inr(stats.toCollect)}
          hint={`${stats.toCollectCount} cash-on-delivery orders not yet delivered`}
        />
        <StatTile
          icon="bi-basket"
          label="Products on sale"
          value={activeProducts.length}
          hint={lowStock.length ? `${lowStock.length} running low on stock` : "Stock levels look good"}
        />
      </div>

      <div className="adm-grid adm-grid--2-1">
        <ChartCard
          title="Sales, last 12 months"
          subtitle={`${inr(stats.yearTotal)} in total, excluding cancelled orders. Dashed line: this month so far.`}
          table={{
            columns: ["Month", "Sales"],
            rows: stats.trend.map((t) => [t.fullLabel, inr(t.value)]),
          }}
        >
          <AreaChart data={stats.trend} format={inr} formatAxis={inrShort} seriesName="Sales" partialLast />
        </ChartCard>

        <ChartCard
          title="Best sellers"
          subtitle="Sales in the last 30 days"
          table={{
            columns: ["Product", "Sales", "Units"],
            rows: stats.topProducts.map((p) => [p.label, inr(p.value), p.note.replace(" sold", "")]),
          }}
        >
          <BarList rows={stats.topProducts} format={inr} />
        </ChartCard>
      </div>

      <div className="adm-grid adm-grid--2-1">
        <section className="adm-card">
          <header className="adm-card__head">
            <div>
              <h2 className="adm-card__title">Latest orders</h2>
            </div>
            <Link to="/admin/orders" className="adm-linkbtn">
              All orders <i className="bi bi-arrow-right" />
            </Link>
          </header>
          <ul className="adm-orderlist">
            {recent.map((o) => (
              <li key={o.id}>
                <Link to={`/admin/orders?open=${o.id}`} className="adm-orderlist__row">
                  <div className="adm-orderlist__main">
                    <strong>{o.customer}</strong>
                    <small>
                      {o.id} · {formatDate(o.date)} · {o.items.length} item{o.items.length > 1 ? "s" : ""}
                    </small>
                  </div>
                  <div className="adm-orderlist__side">
                    <strong>{inr(o.total)}</strong>
                    <StatusPill status={o.status} />
                  </div>
                </Link>
              </li>
            ))}
          </ul>
        </section>

        <section className="adm-card">
          <header className="adm-card__head">
            <div>
              <h2 className="adm-card__title">Stock alerts</h2>
              <p className="adm-card__sub">Products with fewer than {LOW_STOCK_LIMIT} left</p>
            </div>
          </header>
          {lowStock.length === 0 ? (
            <p className="adm-muted mb-0">
              <i className="bi bi-check-circle-fill text-success me-1" /> Everything is well stocked.
            </p>
          ) : (
            <ul className="adm-stocklist">
              {lowStock.map((p) => (
                <li key={p.id}>
                  <img src={p.images[0]} alt="" />
                  <div className="adm-stocklist__main">
                    <strong>{p.name}</strong>
                    <small>{p.unit}</small>
                  </div>
                  <StatusPill
                    status={p.stock === 0 ? "Out of stock" : "Low stock"}
                    label={p.stock === 0 ? "Out of stock" : `${p.stock} left`}
                  />
                </li>
              ))}
            </ul>
          )}
          <Link to="/admin/products" className="adm-btn adm-btn--ghost adm-btn--block mt-3">
            Update stock
          </Link>
        </section>
      </div>
    </>
  );
}
