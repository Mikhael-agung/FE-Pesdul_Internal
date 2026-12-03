import { useEffect, useState } from "react";
import { useSearchParams } from "react-router-dom";
import { api, unwrap } from "../lib/api";
import type { StaffOrder } from "../lib/types";
import StaffShell from "../components/StaffShell";
import { Card } from "../components/ui";

export default function Scan() {
  const [params] = useSearchParams();
  const codeParam = params.get("code");
  const [message, setMessage] = useState(codeParam ? "" : "");

  useEffect(() => {
    if (!codeParam) return;
    api.post("/internal/orders/scan", { code: codeParam }).catch((err) => {
      setMessage(
        err?.response?.data?.code === "QR_ALREADY_SCANNED"
          ? "Pesanan ini sudah pernah discan."
          : "Pesanan tidak dapat diproses.",
      );
    });
  }, [codeParam]);

  return (
    <StaffShell title="Pindai Pesanan" role="Kasir">
      <Card>
        {message ? (
          <div role="alert" className="error-text">
            {message}
          </div>
        ) : (
          <p>QR berhasil diproses.</p>
        )}
      </Card>
    </StaffShell>
  );
}
