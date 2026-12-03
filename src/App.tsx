import { BrowserRouter, Navigate, Route, Routes } from "react-router-dom";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import Pin from "./pages/Pin";
import Scan from "./pages/Scan";
import CashierBoard from "./pages/CashierBoard";
import Kitchen from "./pages/Kitchen";
import Revenue from "./pages/admin/Revenue";
import Stock from "./pages/admin/Stock";
import Menus from "./pages/admin/Menus";
import Logs from "./pages/admin/Logs";
import { StaffAuth } from "./auth/StaffAuth";
import "./App.css";

const queryClient = new QueryClient();

export default function App() {
  return (
    <QueryClientProvider client={queryClient}>
      <BrowserRouter>
        <Routes>
          <Route path="/pin" element={<Pin />} />
          <Route
            path="/kasir"
            element={
              <StaffAuth role="kasir">
                <CashierBoard />
              </StaffAuth>
            }
          />
          <Route
            path="/kasir/scan"
            element={
              <StaffAuth role="kasir">
                <Scan />
              </StaffAuth>
            }
          />
          <Route
            path="/dapur"
            element={
              <StaffAuth role="dapur">
                <Kitchen />
              </StaffAuth>
            }
          />
          <Route
            path="/admin"
            element={
              <StaffAuth role="admin">
                <Revenue />
              </StaffAuth>
            }
          />
          <Route
            path="/admin/stok"
            element={
              <StaffAuth role="admin">
                <Stock />
              </StaffAuth>
            }
          />
          <Route
            path="/admin/menu"
            element={
              <StaffAuth role="admin">
                <Menus />
              </StaffAuth>
            }
          />
          <Route
            path="/admin/log"
            element={
              <StaffAuth role="admin">
                <Logs />
              </StaffAuth>
            }
          />
          <Route path="*" element={<Navigate to="/pin" replace />} />
        </Routes>
      </BrowserRouter>
    </QueryClientProvider>
  );
}
