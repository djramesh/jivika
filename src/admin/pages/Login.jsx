import { useState } from 'react';
import { Navigate, useLocation } from 'react-router-dom';
import { useAdmin } from '../AdminStore';
import logo from '../../assets/jeevika-logo.png';
import farmerBg from '../../assets/farmer-bg-3.jpeg';

export default function Login() {
  const { session, checking, login, error: sessionError } = useAdmin();
  const location = useLocation();
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  if (session) return <Navigate to={location.state?.from || '/admin'} replace />;

  async function submit(event) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    setError('');
    setBusy(true);
    try { await login(form.get('email'), form.get('password')); }
    catch (error) { setError(error.message); }
    finally { setBusy(false); }
  }

  return (
    <div className="adm-login">
      <div className="adm-login__art" style={{ backgroundImage: `url(${farmerBg})` }}>
        <div className="adm-login__art-text"><h2>Jeevika Seller Hub</h2></div>
      </div>
      <div className="adm-login__panel">
        <div className="adm-login__card">
          <img src={logo} alt="Jeevika" className="adm-login__logo" />
          <h1 className="adm-login__title">Seller Hub sign in</h1>
          <form onSubmit={submit}>
            <div className="adm-field mb-3">
              <label className="adm-label" htmlFor="adm-email">Email</label>
              <input id="adm-email" name="email" className="adm-input" type="email" autoComplete="username" maxLength={254} required />
            </div>
            <div className="adm-field mb-3">
              <label className="adm-label" htmlFor="adm-password">Password</label>
              <input id="adm-password" name="password" className="adm-input" type="password" autoComplete="current-password" maxLength={128} required />
            </div>
            {(error || sessionError) && <p className="adm-error" role="alert">{error || sessionError}</p>}
            <button type="submit" className="adm-btn adm-btn--primary adm-btn--block" disabled={checking || busy}>{busy ? 'Signing in…' : 'Sign in'}</button>
          </form>
        </div>
      </div>
    </div>
  );
}
