import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { Auth, Cart } from "./storeContexts";
import { api } from "../lib/api";

export function StoreProvider({ children }) {
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(true);
  const [cart, setCart] = useState(() => {
    try {
      const saved = JSON.parse(localStorage.getItem("lumiq_cart") || "[]");
      return Array.isArray(saved) ? saved : [];
    } catch (error) {
      console.error("Không thể đọc giỏ hàng đã lưu.", error);
      return [];
    }
  });
  const navigate = useNavigate();
  useEffect(() => {
    localStorage.setItem("lumiq_cart", JSON.stringify(cart));
  }, [cart]);
  useEffect(() => {
    api("/me")
      .then(setUser)
      .catch(() => {})
      .finally(() => setLoading(false));
  }, []);
  async function logout() {
    try {
      await api("/logout", { method: "POST" });
      setUser(null);
      navigate("/dang-nhap");
    } catch (e) {
      alert(e.message);
    }
  }
  return (
    <Auth.Provider value={{ user, setUser, loading, logout }}>
      <Cart.Provider value={{ cart, setCart }}>{children}</Cart.Provider>
    </Auth.Provider>
  );
}
