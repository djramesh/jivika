/* eslint-disable react/prop-types */
import { useMemo, useState } from "react";
import { useSearchParams } from "react-router-dom";
import { useAdmin } from "../AdminStore";
import { EmptyState, Modal, PageHeader, StatusPill } from "../ui";
import { LOW_STOCK_LIMIT, PRODUCT_CATEGORIES, countsAsSale, inr } from "../demoData";

const MAX_PHOTOS = 4;

/** Shrinks a photo to at most 900px wide (JPEG) so it fits in browser storage. */
function compressImage(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = reject;
    reader.onload = () => {
      const img = new Image();
      img.onerror = reject;
      img.onload = () => {
        const scale = Math.min(1, 900 / Math.max(img.width, img.height));
        const canvas = document.createElement("canvas");
        canvas.width = Math.round(img.width * scale);
        canvas.height = Math.round(img.height * scale);
        canvas.getContext("2d").drawImage(img, 0, 0, canvas.width, canvas.height);
        resolve(canvas.toDataURL("image/jpeg", 0.78));
      };
      img.src = reader.result;
    };
    reader.readAsDataURL(file);
  });
}

const EMPTY_FORM = {
  name: "",
  category: "Spices",
  unit: "",
  price: "",
  mrp: "",
  stock: "",
  description: "",
  images: [],
  status: "active",
};

function ProductForm({ initial, onSave, onClose }) {
  const [form, setForm] = useState(() =>
    initial
      ? { ...initial, price: String(initial.price), mrp: initial.mrp ? String(initial.mrp) : "", stock: String(initial.stock) }
      : EMPTY_FORM
  );
  const [errors, setErrors] = useState({});
  const [uploading, setUploading] = useState(false);
  const set = (key) => (e) => setForm((f) => ({ ...f, [key]: e.target.value }));

  const addPhotos = async (e) => {
    const files = [...e.target.files].slice(0, MAX_PHOTOS - form.images.length);
    e.target.value = "";
    if (!files.length) return;
    setUploading(true);
    try {
      const urls = await Promise.all(files.map(compressImage));
      setForm((f) => ({ ...f, images: [...f.images, ...urls].slice(0, MAX_PHOTOS) }));
    } catch {
      setErrors((er) => ({ ...er, images: "One of the photos could not be read. Try a JPG or PNG." }));
    } finally {
      setUploading(false);
    }
  };

  const submit = (e) => {
    e.preventDefault();
    const er = {};
    if (!form.name.trim()) er.name = "Give the product a name.";
    if (!form.unit.trim()) er.unit = "Say what one unit is, for example 500 g pack.";
    if (!(Number(form.price) > 0)) er.price = "Enter a price above ₹0.";
    if (form.mrp && Number(form.mrp) < Number(form.price)) er.mrp = "MRP can't be lower than the selling price.";
    if (form.stock === "" || !(Number(form.stock) >= 0)) er.stock = "Enter how many you have (0 or more).";
    if (!form.images.length) er.images = "Add at least one photo.";
    setErrors(er);
    if (Object.keys(er).length) return;
    onSave({
      ...form,
      name: form.name.trim(),
      unit: form.unit.trim(),
      description: form.description.trim(),
      price: Number(form.price),
      mrp: form.mrp ? Number(form.mrp) : null,
      stock: Math.floor(Number(form.stock)),
    });
  };

  const field = (key, label, input, hint) => (
    <div className="adm-field">
      <label className="adm-label" htmlFor={`pf-${key}`}>{label}</label>
      {input}
      {errors[key] ? <p className="adm-error" role="alert">{errors[key]}</p> : hint && <p className="adm-hint">{hint}</p>}
    </div>
  );

  return (
    <Modal
      title={initial ? "Edit product" : "Add a product"}
      onClose={onClose}
      size="lg"
      footer={
        <>
          <button type="button" className="adm-btn adm-btn--ghost" onClick={onClose}>Cancel</button>
          <button type="submit" form="product-form" className="adm-btn adm-btn--primary" disabled={uploading}>
            {initial ? "Save changes" : "Add product"}
          </button>
        </>
      }
    >
      <form id="product-form" onSubmit={submit} noValidate className="adm-form">
        <div className="adm-field">
          <span className="adm-label">Photos</span>
          <div className="adm-photos">
            {form.images.map((src, i) => (
              <div key={i} className="adm-photos__item">
                <img src={src} alt={`Product photo ${i + 1}`} />
                {i === 0 && <span className="adm-photos__main">Main</span>}
                <button
                  type="button"
                  className="adm-photos__remove"
                  aria-label={`Remove photo ${i + 1}`}
                  onClick={() => setForm((f) => ({ ...f, images: f.images.filter((_, j) => j !== i) }))}
                >
                  <i className="bi bi-x" />
                </button>
              </div>
            ))}
            {form.images.length < MAX_PHOTOS && (
              <label className="adm-photos__add">
                <input type="file" accept="image/*" multiple onChange={addPhotos} className="visually-hidden" />
                <i className={`bi ${uploading ? "bi-hourglass-split" : "bi-camera"}`} aria-hidden="true" />
                <span>{uploading ? "Adding…" : "Add photo"}</span>
              </label>
            )}
          </div>
          {errors.images ? (
            <p className="adm-error" role="alert">{errors.images}</p>
          ) : (
            <p className="adm-hint">Up to {MAX_PHOTOS} photos. The first one is shown on the product card. On a phone you can take a photo directly.</p>
          )}
        </div>

        {field("name", "Product name", <input id="pf-name" className="adm-input" value={form.name} onChange={set("name")} placeholder="e.g. Organic Turmeric Powder" />)}

        <div className="adm-form__row">
          {field(
            "category",
            "Category",
            <select id="pf-category" className="adm-input" value={form.category} onChange={set("category")}>
              {PRODUCT_CATEGORIES.map((c) => <option key={c}>{c}</option>)}
            </select>
          )}
          {field("unit", "Pack size / unit", <input id="pf-unit" className="adm-input" value={form.unit} onChange={set("unit")} placeholder="e.g. 500 g pack" />)}
        </div>

        <div className="adm-form__row adm-form__row--3">
          {field(
            "price",
            "Selling price (₹)",
            <input id="pf-price" className="adm-input" type="number" inputMode="numeric" min="0" value={form.price} onChange={set("price")} placeholder="0" />
          )}
          {field(
            "mrp",
            "MRP (₹)",
            <input id="pf-mrp" className="adm-input" type="number" inputMode="numeric" min="0" value={form.mrp} onChange={set("mrp")} placeholder="Optional" />
          )}
          {field(
            "stock",
            "In stock",
            <input id="pf-stock" className="adm-input" type="number" inputMode="numeric" min="0" value={form.stock} onChange={set("stock")} placeholder="0" />,
            "Packs ready to sell"
          )}
        </div>

        {field(
          "description",
          "Description",
          <textarea id="pf-description" className="adm-input" rows={3} value={form.description} onChange={set("description")} placeholder="How it is grown, taste, uses…" />
        )}

        <label className="adm-switch">
          <input
            type="checkbox"
            checked={form.status === "active"}
            onChange={(e) => setForm((f) => ({ ...f, status: e.target.checked ? "active" : "hidden" }))}
          />
          <span className="adm-switch__track" aria-hidden="true" />
          <span>
            <strong>Show in store</strong>
            <small className="d-block adm-muted">Turn off to hide it from buyers without deleting it.</small>
          </span>
        </label>
      </form>
    </Modal>
  );
}

function StockPill({ stock }) {
  if (stock === 0) return <StatusPill status="Out of stock" />;
  if (stock < LOW_STOCK_LIMIT) return <StatusPill status="Low stock" label={`${stock} left`} />;
  return <span className="adm-stock-ok">{stock} in stock</span>;
}

export default function ProductsAdmin() {
  const { products, orders, addProduct, updateProduct, deleteProduct } = useAdmin();
  const [params, setParams] = useSearchParams();
  const [query, setQuery] = useState("");
  const [category, setCategory] = useState("All");
  const [editing, setEditing] = useState(null);
  const [confirmDelete, setConfirmDelete] = useState(null);
  const [notice, setNotice] = useState("");
  const showForm = params.get("new") === "1" || editing;

  const soldLast30 = useMemo(() => {
    const since = new Date();
    since.setDate(since.getDate() - 30);
    const map = {};
    for (const o of orders) {
      if (!countsAsSale(o) || new Date(o.date) < since) continue;
      for (const it of o.items) map[it.productId] = (map[it.productId] || 0) + it.qty;
    }
    return map;
  }, [orders]);

  const categories = ["All", ...new Set(products.map((p) => p.category))];
  const q = query.trim().toLowerCase();
  const list = products.filter(
    (p) => (category === "All" || p.category === category) && (!q || p.name.toLowerCase().includes(q))
  );

  const flash = (msg) => {
    setNotice(msg);
    setTimeout(() => setNotice(""), 3000);
  };

  const closeForm = () => {
    setEditing(null);
    if (params.get("new")) {
      params.delete("new");
      setParams(params, { replace: true });
    }
  };

  const save = (data) => {
    if (editing) {
      updateProduct(editing.id, data);
      flash(`Saved changes to ${data.name}.`);
    } else {
      addProduct(data);
      flash(`${data.name} is added${data.status === "active" ? " and visible in the store" : ""}.`);
    }
    closeForm();
  };

  const toggleStatus = (p) => {
    const next = p.status === "active" ? "hidden" : "active";
    updateProduct(p.id, { status: next });
    flash(next === "active" ? `${p.name} is now visible in the store.` : `${p.name} is hidden from the store.`);
  };

  const actions = (p) => (
    <div className="adm-rowactions">
      <button type="button" className="adm-iconbtn" onClick={() => setEditing(p)} aria-label={`Edit ${p.name}`} title="Edit">
        <i className="bi bi-pencil" />
      </button>
      <button type="button" className="adm-iconbtn adm-iconbtn--danger" onClick={() => setConfirmDelete(p)} aria-label={`Delete ${p.name}`} title="Delete">
        <i className="bi bi-trash3" />
      </button>
    </div>
  );

  const visibility = (p) => (
    <label className="adm-switch adm-switch--sm" title={p.status === "active" ? "Visible in store" : "Hidden from store"}>
      <input type="checkbox" checked={p.status === "active"} onChange={() => toggleStatus(p)} aria-label={`Show ${p.name} in store`} />
      <span className="adm-switch__track" aria-hidden="true" />
      <span className="adm-switch__text">{p.status === "active" ? "Visible" : "Hidden"}</span>
    </label>
  );

  return (
    <>
      <PageHeader
        title="Products"
        subtitle={`${products.length} products · ${products.filter((p) => p.status === "active").length} visible in the store`}
        actions={
          <button type="button" className="adm-btn adm-btn--primary" onClick={() => setParams({ new: "1" })}>
            <i className="bi bi-plus-lg" /> Add product
          </button>
        }
      />

      {notice && (
        <div className="adm-notice" role="status">
          <i className="bi bi-check-circle-fill" /> {notice}
        </div>
      )}

      <section className="adm-card adm-card--flush">
        <div className="adm-toolbar">
          <div className="adm-search">
            <i className="bi bi-search" aria-hidden="true" />
            <input type="search" placeholder="Search products" value={query} onChange={(e) => setQuery(e.target.value)} aria-label="Search products" />
          </div>
          <select className="adm-input adm-input--auto" value={category} onChange={(e) => setCategory(e.target.value)} aria-label="Filter by category">
            {categories.map((c) => <option key={c}>{c}</option>)}
          </select>
        </div>

        {list.length === 0 ? (
          <EmptyState icon="bi-basket" title="No products found">
            {products.length ? "Try a different search or category." : "Add your first product to start selling."}
          </EmptyState>
        ) : (
          <>
            <div className="adm-table-wrap d-none d-md-block">
              <table className="adm-table">
                <thead>
                  <tr>
                    <th>Product</th>
                    <th>Category</th>
                    <th className="text-end">Price</th>
                    <th className="text-end">Stock</th>
                    <th className="text-end">Sold (30 days)</th>
                    <th>Store</th>
                    <th><span className="visually-hidden">Actions</span></th>
                  </tr>
                </thead>
                <tbody>
                  {list.map((p) => (
                    <tr key={p.id} className={p.status !== "active" ? "is-muted" : ""}>
                      <td>
                        <div className="adm-prodcell">
                          <img src={p.images[0]} alt="" />
                          <div>
                            <strong>{p.name}</strong>
                            <small>{p.unit}</small>
                          </div>
                        </div>
                      </td>
                      <td>{p.category}</td>
                      <td className="text-end">
                        <strong>{inr(p.price)}</strong>
                        {p.mrp > p.price && <small className="d-block adm-strike">{inr(p.mrp)}</small>}
                      </td>
                      <td className="text-end"><StockPill stock={p.stock} /></td>
                      <td className="text-end">{soldLast30[p.id] || 0}</td>
                      <td>{visibility(p)}</td>
                      <td>{actions(p)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            <ul className="adm-prodcards d-md-none">
              {list.map((p) => (
                <li key={p.id} className={p.status !== "active" ? "is-muted" : ""}>
                  <img src={p.images[0]} alt="" />
                  <div className="adm-prodcards__body">
                    <strong>{p.name}</strong>
                    <small>{p.unit} · {p.category}</small>
                    <div className="adm-prodcards__meta">
                      <strong>{inr(p.price)}</strong>
                      <StockPill stock={p.stock} />
                    </div>
                    <div className="adm-prodcards__foot">
                      {visibility(p)}
                      {actions(p)}
                    </div>
                  </div>
                </li>
              ))}
            </ul>
          </>
        )}
      </section>

      {showForm && <ProductForm initial={editing} onSave={save} onClose={closeForm} />}

      {confirmDelete && (
        <Modal
          title="Delete product?"
          size="sm"
          onClose={() => setConfirmDelete(null)}
          footer={
            <>
              <button type="button" className="adm-btn adm-btn--ghost" onClick={() => setConfirmDelete(null)}>Keep it</button>
              <button
                type="button"
                className="adm-btn adm-btn--danger"
                onClick={() => {
                  deleteProduct(confirmDelete.id);
                  flash(`${confirmDelete.name} was deleted.`);
                  setConfirmDelete(null);
                }}
              >
                Delete
              </button>
            </>
          }
        >
          <p className="mb-0">
            <strong>{confirmDelete.name}</strong> will be removed from your products. If you only want to stop selling it
            for a while, turn off <em>Show in store</em> instead.
          </p>
        </Modal>
      )}
    </>
  );
}
