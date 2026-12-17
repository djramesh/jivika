import { useState } from 'react';
import { useAdmin } from '../AdminStore';
import { EmptyState, Modal, PageHeader } from '../ui';

export default function Sellers() {
  const { sellers, saveSeller } = useAdmin();
  const [editing, setEditing] = useState(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  function edit(seller) {
    setError('');
    setEditing(seller);
  }

  async function submit(event) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const data = editing.id ? { password: form.get('password'), active: form.has('active') } : Object.fromEntries(form);
    setBusy(true);
    setError('');
    try { await saveSeller(editing.id, data); setEditing(null); }
    catch (error) { setError(error.message); }
    finally { setBusy(false); }
  }

  return (
    <>
      <PageHeader title="Producer group accounts" subtitle="Assign products to a group from the Products page. Order access follows product ownership at checkout." actions={
        <button type="button" className="adm-btn adm-btn--primary" onClick={() => edit({})}>Add producer group</button>
      } />
      <section className="adm-card">
        {!sellers.length ? <EmptyState icon="bi-people" title="No producer group accounts yet">The Jeevika team manages the catalog.</EmptyState> : (
          <div className="adm-table-wrap"><table className="adm-table">
            <thead><tr><th>Producer group</th><th>Email</th><th>Status</th><th>Access</th></tr></thead>
            <tbody>{sellers.map((seller) => <tr key={seller.id}><td>{seller.name}</td><td>{seller.email}</td><td>{seller.active ? 'Enabled' : 'Disabled'}</td><td>
              <button type="button" className="adm-linkbtn" onClick={() => edit(seller)}>Manage</button>
            </td></tr>)}</tbody>
          </table></div>
        )}
      </section>
      {editing && (
        <Modal title={editing.id ? `Manage ${editing.name}` : 'Add producer group'} onClose={() => { if (!busy) setEditing(null); }} footer={
          <button type="submit" className="adm-btn adm-btn--primary" form="producer-form" disabled={busy}>{busy ? 'Saving…' : 'Save account'}</button>
        }>
          <form id="producer-form" className="adm-form" onSubmit={submit}>
            {!editing.id && <>
              <label className="adm-label">Producer group name<input name="name" className="adm-input" maxLength={120} required /></label>
              <label className="adm-label">Email<input name="email" type="email" className="adm-input" maxLength={254} required /></label>
            </>}
            <label className="adm-label">{editing.id ? 'New password (optional)' : 'Initial password'}<input name="password" type="password" className="adm-input" autoComplete="new-password" minLength={12} maxLength={128} required={!editing.id} /></label>
            {editing.id && <label className="adm-label"><input type="checkbox" name="active" defaultChecked={editing.active} /> Enable login and storefront listings</label>}
            {error && <p className="adm-error" role="alert">{error}</p>}
          </form>
        </Modal>
      )}
    </>
  );
}
