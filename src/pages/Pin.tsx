import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { api, unwrap } from "../lib/api";

export default function Pin() {
  const [pin, setPin] = useState("");
  const [error, setError] = useState("");
  const [lockedUntil, setLockedUntil] = useState<number | null>(null);
  const [seconds, setSeconds] = useState(0);
  const navigate = useNavigate();

  useEffect(() => {
    if (!lockedUntil) return;
    const timer = window.setInterval(() => {
      const left = Math.max(0, Math.ceil((lockedUntil - Date.now()) / 1000));
      setSeconds(left);
      if (!left) setLockedUntil(null);
    }, 250);
    return () => window.clearInterval(timer);
  }, [lockedUntil]);

  const submit = async () => {
    if (!pin || lockedUntil) return;
    try {
      const data = unwrap<{ role: "kasir" | "dapur" | "admin"; token: string }>(
        await api.post("/internal/auth/pin", { pin }),
      );
      localStorage.setItem("pesduls_staff_token", data.token);
      localStorage.setItem("pesduls_staff_role", data.role);
      navigate(
        data.role === "kasir"
          ? "/kasir"
          : data.role === "dapur"
            ? "/dapur"
            : "/admin",
      );
    } catch (err: any) {
      if (err?.response?.status === 429) {
        const retry = Number(err.response.headers["retry-after"] || 30);
        setLockedUntil(Date.now() + retry * 1000);
        setSeconds(retry);
      } else {
        setError("PIN salah.");
      }
    }
  };

  const locked = lockedUntil !== null;
  return (
    <main className="pin-page">
      <section className="pin-card">
        <div className="brand-mark large">P</div>
        <h1>PESDULS</h1>
        <p>Masukkan PIN staf</p>
        <div className="pin-dots">
          {[0, 1, 2, 3, 4, 5].map((i) => (
            <span className={i < pin.length ? "filled" : ""} key={i} />
          ))}
        </div>
        {error && (
          <div className="error-text" role="alert">
            {error}
          </div>
        )}
        {locked && (
          <div className="error-text">Coba lagi dalam {seconds} detik</div>
        )}
        <div className="keypad">
          {[1, 2, 3, 4, 5, 6, 7, 8, 9].map((n) => (
            <button
              type="button"
              key={n}
              disabled={locked}
              onClick={() => setPin((v) => (v.length < 6 ? v + n : v))}
            >
              {n}
            </button>
          ))}
          <button type="button" disabled={locked} onClick={() => setPin("")}>
            C
          </button>
          <button
            type="button"
            disabled={locked}
            onClick={() => setPin((v) => (v.length < 6 ? v + "0" : v))}
          >
            0
          </button>
          <button
            type="button"
            disabled={locked}
            onClick={() => setPin((v) => v.slice(0, -1))}
          >
            ⌫
          </button>
        </div>
        <button
          className="primary wide"
          type="button"
          disabled={locked || !pin}
          onClick={submit}
        >
          Masuk
        </button>
      </section>
    </main>
  );
}
