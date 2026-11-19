import { useEffect, useRef, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import QRCode from "qrcode";
import { api } from "../lib/api";
import { money } from "../lib/money";

export function DemoPayment() {
  const { id, token } = useParams();
  const navigate = useNavigate();
  const [data, setData] = useState(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [now, setNow] = useState(Date.now());
  const [image, setImage] = useState("");
  const offset = useRef(0);
  const path = token
    ? "/demo-transfer/" + token
    : "/my/orders/" + id + "/demo-payment";

  function receive(result) {
    if (result.server_time)
      offset.current = Date.parse(result.server_time) - Date.now();
    setNow(Date.now() + offset.current);
    setData(result);
  }
  useEffect(() => {
    let alive = true;
    async function load() {
      try {
        let result = await api(path);
        if (!token && result.can_generate && !result.expires_at) {
          result = await api(path, { method: "POST" });
        }
        if (alive) {
          setError("");
          receive(result);
        }
      } catch (e) {
        if (alive) {
          setError(e.message);
        }
      }
    }
    load();
    const polling = setInterval(load, 5000);
    const timer = setInterval(() => setNow(Date.now() + offset.current), 1000);
    return () => {
      alive = false;
      clearInterval(polling);
      clearInterval(timer);
    };
  }, [path]);

  const qrToken = token || data?.token;
  const qrOrigin = new URL(location.origin);
  if (__DEV_LAN_HOST__ && ["localhost", "127.0.0.1"].includes(qrOrigin.hostname)) {
    qrOrigin.hostname = __DEV_LAN_HOST__;
  }
  const link = qrToken
    ? qrOrigin.origin + "/chuyen-khoan-mo-phong/" + qrToken
    : "";
  const seconds =
    Math.max(0, Math.ceil((Date.parse(data?.expires_at) - now) / 1000)) || 0;
  const active =
    seconds > 0 && (token ? data && !data.submitted : !!data?.token);
  useEffect(() => {
    let alive = true;
    setImage("");
    if (link)
      QRCode.toDataURL(link, { width: 280, margin: 4 })
        .then((value) => alive && setImage(value))
        .catch((e) => alive && setError(e.message));
    return () => {
      alive = false;
    };
  }, [link]);

  async function act() {
    setBusy(true);
    setError("");
    try {
      receive(await api(path, { method: "POST" }));
    } catch (e) {
      setError(e.message);
    } finally {
      setBusy(false);
    }
  }
  async function regenerate() {
    setBusy(true);
    setError("");
    try {
      const result = await api(
        "/my/orders/" + (id || data.order_id) + "/demo-payment",
        { method: "POST" },
      );
      if (token)
        navigate("/chuyen-khoan-mo-phong/" + result.token, { replace: true });
      else receive(result);
    } catch (e) {
      setError(e.message);
    } finally {
      setBusy(false);
    }
  }
  const order = data?.order;
  return (
    <main className="section commerce-page demo-payment-page">
      <p className="commerce-message">Bản demo đồ án – giao dịch mô phỏng</p>
      <h1>{token ? "Chuyển khoản mô phỏng" : "Thông tin đơn hàng"}</h1>
      {error && (
        <p role="alert" className="commerce-message error">
          {error}
        </p>
      )}
      {!data && !error && <p>Đang tải…</p>}
      {order && (
        <section className="commerce-summary">
          <h2>{order.order_code}</h2>
          <p>Ngày đặt · {new Date(order.created_at).toLocaleString("vi-VN")}</p>
          <p>
            {order.customer_name} · {order.customer_phone}
          </p>
          <p>{order.customer_email}</p>
          <p>{order.shipping_address}</p>
          {order.customer_note && <p>Ghi chú · {order.customer_note}</p>}
          {order.items.map((item) => (
            <p key={item.id}>
              <span>
                {item.product_name} · {item.size} · {item.color}
                <br />
                {item.quantity} × {money(item.unit_price)}
              </span>
              <b>{money(item.line_total)}</b>
            </p>
          ))}
          <p>
            Tạm tính <b>{money(order.subtotal)}</b>
          </p>
          <p>
            Giảm giá <b>−{money(order.discount_amount)}</b>
          </p>
          <p>
            Phí giao <b>{money(order.shipping_fee)}</b>
          </p>
          <p>
            Tổng thanh toán <b>{money(order.total)}</b>
          </p>
          <p>Phương thức · Chuyển khoản mô phỏng</p>
          <p>
            Hạn thanh toán · {new Date(data.deadline).toLocaleString("vi-VN")}
          </p>
        </section>
      )}
      {data && (
        <section className="commerce-summary demo-qr-panel">
          {(data.submitted && data.status !== "paid") ||
          order?.payment.status === "pending_verification" ? (
            <p role="status">
              Đã ghi nhận chuyển khoản thử. Chờ shop đối soát.
            </p>
          ) : data.status === "paid" || order?.payment.status === "paid" ? (
            <p role="status">Shop đã xác nhận thanh toán.</p>
          ) : order?.status === "cancelled" ? (
            <p>Đơn đã hủy.</p>
          ) : (
            <>
              <h2>{money(order?.total ?? data.amount)}</h2>
              <p>
                Nội dung · <b>{data.reference}</b>
              </p>
              {active && (
                <>
                  <p role="timer">
                    Mã còn hiệu lực{" "}
                    {String(Math.floor(seconds / 60)).padStart(2, "0")}:
                    {String(seconds % 60).padStart(2, "0")}
                  </p>
                  {image && (
                    <>
                      <img
                        src={image}
                        alt="QR mở trang chuyển khoản mô phỏng"
                        width="180"
                        height="180"
                      />
                      {!token && (
                        <p>
                          <Link
                            className="text-link"
                            to={"/chuyen-khoan-mo-phong/" + qrToken}
                          >
                            Mở trang chuyển khoản mô phỏng trên thiết bị này
                          </Link>
                        </p>
                      )}
                    </>
                  )}
                </>
              )}
              {token ? (
                <button
                  className="button"
                  disabled={busy || !active}
                  onClick={act}
                >
                  {active ? "Xác nhận chuyển khoản thử" : "Mã đã hết hạn"}
                </button>
              ) : null}
              <button
                className="button secondary"
                disabled={busy || active || !data.can_generate}
                onClick={regenerate}
              >
                Tạo lại QR
              </button>
            </>
          )}
        </section>
      )}
      {!token && (
        <Link className="text-link" to={"/tai-khoan/don-hang/" + id}>
          Xem đơn trong lịch sử
        </Link>
      )}
    </main>
  );
}
