import { useContext, useEffect } from "react";
import {
  Link,
  Routes,
  Route,
  Navigate,
  Outlet,
  useLocation,
} from "react-router-dom";
import { Auth } from "./contexts/storeContexts";
import { StoreProvider } from "./contexts/StoreProvider";
import { Header, Footer } from "./components/StoreUI";
import { DemoPayment } from "./pages/DemoPayment";
import { Home } from "./pages/Home";
import { Catalog } from "./pages/Catalog";
import { AuthPage } from "./pages/AuthPage";
import { Profile, ProfileDetails } from "./pages/Profile";
import { Detail } from "./pages/Detail";
import { CartPage } from "./pages/CartPage";
import { Checkout } from "./pages/Checkout";
import { Promotions } from "./pages/Promotions";
import { CustomerOrders } from "./pages/CustomerOrders";
import { CustomerInvoice } from "./pages/CustomerInvoice";
import { About, Contact, PrivacyPolicy } from "./pages/StoreInfo";
import Admin from "./pages/admin/AdminLayout";
function ProtectedRoute({ children, admin = false }) {
  const { user, loading } = useContext(Auth);
  const location = useLocation();
  if (loading) return <p className="empty">Đang tải…</p>;
  if (!user)
    return (
      <Navigate
        to="/dang-nhap"
        replace
        state={
          location.pathname === "/thanh-toan"
            ? { checkout: true, buyNowItem: location.state?.buyNowItem }
            : null
        }
      />
    );
  if (admin && user.role !== "admin")
    return <Navigate to="/tai-khoan" replace />;
  return children;
}
export default function App() {
  const { pathname, hash } = useLocation();
  useEffect(() => {
    if (!hash) window.scrollTo(0, 0);
  }, [pathname, hash]);
  return (
    <StoreProvider>
      <Routes>
        <Route
          path="/admin/*"
          element={
            <ProtectedRoute admin>
              <Admin />
            </ProtectedRoute>
          }
        />
        <Route
          element={
            <>
              <Header />
              <Outlet />
              <Footer />
            </>
          }
        >
          <Route
            path="/thanh-toan-mo-phong/:id"
            element={
              <ProtectedRoute>
                <DemoPayment />
              </ProtectedRoute>
            }
          />
          <Route
            path="/chuyen-khoan-mo-phong/:token"
            element={<DemoPayment />}
          />
          <Route path="/" element={<Home />} />
          <Route path="/san-pham" element={<Catalog />} />
          <Route path="/san-pham/:id" element={<Detail />} />
          <Route path="/gioi-thieu" element={<About />} />
          <Route path="/lien-he" element={<Contact />} />
          <Route path="/chinh-sach-bao-mat" element={<PrivacyPolicy />} />
          <Route path="/khuyen-mai" element={<Promotions />} />
          <Route path="/gio-hang" element={<CartPage />} />
          <Route
            path="/thanh-toan"
            element={
              <ProtectedRoute>
                <Checkout />
              </ProtectedRoute>
            }
          />
          <Route
            path="/xac-minh-email"
            element={<AuthPage key="verify" mode="verify" />}
          />
          <Route
            path="/quen-mat-khau"
            element={<AuthPage key="forgot" mode="forgot" />}
          />
          <Route path="/dang-nhap" element={<AuthPage key="login" />} />
          <Route
            path="/dang-ky"
            element={<AuthPage key="register" mode="register" />}
          />
          <Route
            path="/tai-khoan"
            element={
              <ProtectedRoute>
                <Profile />
              </ProtectedRoute>
            }
          >
            <Route index element={<ProfileDetails />} />
            <Route path="don-hang" element={<CustomerOrders />} />
            <Route path="don-hang/:id" element={<CustomerOrders />} />
            <Route path="phieu/:id" element={<CustomerInvoice />} />
          </Route>
          <Route
            path="*"
            element={
              <div className="empty">
                <h1>Không tìm thấy trang</h1>
                <Link to="/">Về trang chủ</Link>
              </div>
            }
          />
        </Route>
      </Routes>
    </StoreProvider>
  );
}
