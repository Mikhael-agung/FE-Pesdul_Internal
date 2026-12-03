import { useCallback, useEffect, useState } from "react";
import { api, unwrap } from "../lib/api";

export function useStaffOrders<T>(url: string) {
  const [data, setData] = useState<T | null>(null);
  const [loading, setLoading] = useState(true);

  const refresh = useCallback(async () => {
    setLoading(true);
    try {
      setData(unwrap(await api.get(url)));
    } finally {
      setLoading(false);
    }
  }, [url]);

  useEffect(() => {
    void refresh();
  }, [refresh]);
  return { data, loading, refresh };
}
