import { useEffect, useState } from "react";
import { api } from "../../api";

const formatTime = (s) =>
  `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;

export default function VerifyStep({ email, retryIn, onBack, onVerified }) {
  const [code, setCode] = useState("");
  const [secondsLeft, setSecondsLeft] = useState(retryIn);
  const [error, setError] = useState("");
  const [info, setInfo] = useState("");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (secondsLeft <= 0) return;
    const id = setTimeout(() => setSecondsLeft((s) => s - 1), 1000);
    return () => clearTimeout(id);
  }, [secondsLeft]);

  const handleChange = (e) =>
    setCode(e.target.value.replace(/\D/g, "").slice(0, 6));

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError("");
    setInfo("");
    setBusy(true);
    try {
      const data = await api("/auth/signup/verify", {
        method: "POST",
        body: { email, code },
      });
      onVerified(data.signupToken);
    } catch (err) {
      const left = err.data?.attemptsLeft;
      setError(
        left !== undefined
          ? `${err.message}. ${left} ${left === 1 ? "try" : "tries"} left.`
          : err.message,
      );
      setCode("");
    } finally {
      setBusy(false);
    }
  };

  const resend = async () => {
    setError("");
    setInfo("");
    try {
      const data = await api("/auth/signup/start", {
        method: "POST",
        body: { email },
      });
      setSecondsLeft(data.retryIn);
      setInfo("A new code is on its way.");
    } catch (err) {
      if (err.data?.retryIn) setSecondsLeft(err.data.retryIn);
      setError(err.message);
    }
  };

  return (
    <form onSubmit={handleSubmit} className="signup-step">
      <button
        type="button"
        className="icon-btn top-left"
        onClick={onBack}
        aria-label="Back"
      >
        ←
      </button>

      <h1>Verify your email</h1>
      <p className="signup-sub">
        Enter the 6-digit code we sent to
        <br />
        {email}
      </p>

      <div className="field">
        <input
          value={code}
          onChange={handleChange}
          placeholder="Verification code"
          inputMode="numeric"
          autoComplete="one-time-code"
          autoFocus
          aria-label="Verification code"
        />
      </div>

      {error && <p className="error">{error}</p>}
      {info && <p className="success">{info}</p>}

      <div className="signup-footer">
        <p className="signup-small">Didn't get an email?</p>
        <p className="signup-small">
          Check your spam folder or{" "}
          {secondsLeft > 0 ? (
            <span className="muted">Resend in {formatTime(secondsLeft)}</span>
          ) : (
            <button type="button" className="link-btn" onClick={resend}>
              Resend
            </button>
          )}
        </p>
      </div>

      <button
        type="submit"
        className="signup-continue"
        disabled={code.length !== 6 || busy}
      >
        {busy ? "Checking..." : "Continue"}
      </button>
    </form>
  );
}
