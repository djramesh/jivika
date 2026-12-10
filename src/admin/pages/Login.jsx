import { useState } from "react";
import { Navigate, useLocation, useNavigate } from "react-router-dom";
import { useAdmin } from "../AdminStore";
import logo from "../../assets/jeevika-logo.png";
import farmerBg from "../../assets/farmer-bg-3.jpeg";

const DEMO_OTP = "1234";

export default function Login() {
  const { session, login } = useAdmin();
  const navigate = useNavigate();
  const location = useLocation();
  const [step, setStep] = useState("phone");
  const [phone, setPhone] = useState("");
  const [otp, setOtp] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  if (session) return <Navigate to={location.state?.from || "/admin"} replace />;

  const digits = phone.replace(/\D/g, "");

  const sendOtp = (e) => {
    e.preventDefault();
    if (!/^[6-9]\d{9}$/.test(digits)) {
      setError("Enter a 10-digit mobile number starting with 6, 7, 8 or 9.");
      return;
    }
    setError("");
    setBusy(true);
    setTimeout(() => {
      setBusy(false);
      setStep("otp");
    }, 600);
  };

  const verify = (e) => {
    e.preventDefault();
    if (otp !== DEMO_OTP) {
      setError(`That code is not right. In this demo the code is ${DEMO_OTP}.`);
      return;
    }
    setBusy(true);
    setTimeout(() => {
      login(`+91 ${digits.slice(0, 5)} ${digits.slice(5)}`);
      navigate(location.state?.from || "/admin", { replace: true });
    }, 500);
  };

  const useDemo = () => {
    setPhone("98765 43210");
    setOtp(DEMO_OTP);
    setError("");
    setStep("otp");
  };

  return (
    <div className="adm-login">
      <div className="adm-login__art" style={{ backgroundImage: `url(${farmerBg})` }}>
        <div className="adm-login__art-text">
          <span className="adm-login__eyebrow">Jeevika Seller Hub</span>
          <h2>Sell your harvest directly to buyers across India.</h2>
          <ul>
            <li><i className="bi bi-check-circle-fill" /> List products from your phone</li>
            <li><i className="bi bi-check-circle-fill" /> Track orders and deliveries</li>
            <li><i className="bi bi-check-circle-fill" /> See every rupee collected and paid out</li>
          </ul>
        </div>
      </div>

      <div className="adm-login__panel">
        <div className="adm-login__card">
          <img src={logo} alt="Jeevika" className="adm-login__logo" />
          <h1 className="adm-login__title">{step === "phone" ? "Seller login" : "Enter the code"}</h1>
          <p className="adm-login__sub">
            {step === "phone"
              ? "Use the mobile number registered with your producer group."
              : `We sent a 4-digit code to +91 ${digits.slice(0, 5)} ${digits.slice(5)}.`}
          </p>

          {step === "phone" ? (
            <form onSubmit={sendOtp} noValidate>
              <label className="adm-label" htmlFor="adm-phone">Mobile number</label>
              <div className="adm-phone">
                <span>+91</span>
                <input
                  id="adm-phone"
                  className="adm-input"
                  type="tel"
                  inputMode="numeric"
                  autoComplete="tel-national"
                  placeholder="98765 43210"
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  maxLength={11}
                  autoFocus
                />
              </div>
              {error && <p className="adm-error" role="alert">{error}</p>}
              <button type="submit" className="adm-btn adm-btn--primary adm-btn--block" disabled={busy}>
                {busy ? "Sending code…" : "Get login code"}
              </button>
            </form>
          ) : (
            <form onSubmit={verify} noValidate>
              <label className="adm-label" htmlFor="adm-otp">4-digit code</label>
              <input
                id="adm-otp"
                className="adm-input adm-input--otp"
                type="text"
                inputMode="numeric"
                autoComplete="one-time-code"
                maxLength={4}
                value={otp}
                onChange={(e) => setOtp(e.target.value.replace(/\D/g, ""))}
                autoFocus
              />
              {error && <p className="adm-error" role="alert">{error}</p>}
              <button type="submit" className="adm-btn adm-btn--primary adm-btn--block" disabled={busy || otp.length !== 4}>
                {busy ? "Logging in…" : "Log in"}
              </button>
              <button
                type="button"
                className="adm-linkbtn mt-3"
                onClick={() => {
                  setStep("phone");
                  setOtp("");
                  setError("");
                }}
              >
                <i className="bi bi-arrow-left" /> Change number
              </button>
            </form>
          )}

          <div className="adm-login__demo">
            <i className="bi bi-info-circle" aria-hidden="true" />
            <div>
              <strong>Demo:</strong> any valid mobile number works, and the code is <strong>{DEMO_OTP}</strong>.
              <button type="button" className="adm-linkbtn d-block mt-1" onClick={useDemo}>
                Fill in demo login
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
