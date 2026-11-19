import { useEffect, useState } from "react";
import { Link, useParams } from "react-router-dom";
import { ArrowLeft, ArrowRight, PackageCheck } from "lucide-react";
import { api } from "../lib/api";
import { money } from "../lib/money";
import { PaymentSummary, ReturnForm } from "../components/AfterSales";

import { orderStatusLabel } from "../lib/orderStatus";

function documentName(type) {
  return type === "final" ? "Phiếu mua hàng hoàn tất" : "Biên nhận đặt hàng";
}

export function CustomerOrders() {
  const { id } = useParams();
  return <OrderPage key={id ?? "history"} id={id} />;
}

function OrderPage({ id }) {
  const [data, setData] = useState(null);
  const [error, setError] = useState("");
  const [transferError, setTransferError] = useState("");
  const [reporting, setReporting] = useState(false);
  async function refresh() {
    setData(await api(`/my/orders/${id}`));
  }
  async function report() {
    setReporting(true);
    setTransferError("");
    try {
      await api(`/my/orders/${id}/transfer`, { method: "POST" });
      await refresh();
    } catch (e) {
      setTransferError(e.message);
    } finally {
      setReporting(false);
    }
  }

  useEffect(() => {
    let active = true;
    api(id ? `/my/orders/${id}` : "/my/orders")
      .then((result) => active && setData(result))
      .catch((e) => active && setError(e.message));
    return () => {
      active = false;
    };
  }, [id]);

  if (error)
    return (
      <div className="profile-content profile-order-page commerce-page">
        <div className="profile-heading">
          <div>
            <p className="eyebrow">MY LUMIQ</p>
            <h1>Đơn hàng</h1>
            <p className="commerce-message error">{error}</p>
          </div>
          <span className="profile-heading-mark" aria-hidden="true">
            <PackageCheck size={23} />
          </span>
        </div>
        <Link className="text-link" to="/tai-khoan/don-hang">
          Quay lại đơn hàng
        </Link>
      </div>
    );
  if (!data)
    return (
      <div className="profile-content profile-order-page commerce-page">
        <div className="profile-heading">
          <div>
            <p className="eyebrow">MY LUMIQ</p>
            <h1>{id ? "Chi tiết đơn hàng" : "Lịch sử đơn hàng"}</h1>
            <p>Đang tải đơn hàng…</p>
          </div>
          <span className="profile-heading-mark" aria-hidden="true">
            <PackageCheck size={23} />
          </span>
        </div>
      </div>
    );

  if (id) {
    return (
      <div className="profile-content profile-order-page commerce-page">
        <Link className="profile-back-link" to="/tai-khoan/don-hang">
          <ArrowLeft size={16} /> Tất cả đơn hàng
        </Link>
        <div className="profile-heading">
          <div>
            <p className="eyebrow">CHI TIẾT ĐƠN HÀNG</p>
            <h1>{data.order_code}</h1>
            <span className={`badge ${data.status}`}>
              {orderStatusLabel(data.status)}
            </span>
          </div>
          <span className="profile-heading-mark" aria-hidden="true">
            <PackageCheck size={23} />
          </span>
        </div>
        <div className="commerce-layout order-detail-layout">
          <section className="cart-list">
            <h2>Sản phẩm</h2>
            {data.items.map((item) => (
              <article className="order-item" key={item.id}>
                <div>
                  <b>{item.product_name}</b>
                  <small>
                    {item.sku}
                    {item.size ? ` · Size ${item.size}` : ""}
                    {item.color ? ` · ${item.color}` : ""}
                  </small>
                  <small>Số lượng: {item.quantity}</small>
                </div>
                <strong>{money(item.line_total)}</strong>
              </article>
            ))}
            {(data.status !== "cancelled" || data.returns.length > 0) && (
              <ReturnForm key={id} order={data} onRefresh={refresh} />
            )}
            <div className="order-history">
              <h3>Lịch sử xử lý</h3>
              {data.status_histories.map((history) => (
                <p key={history.id}>
                  <b>{orderStatusLabel(history.new_status)}</b>
                  <small>
                    {new Date(history.created_at).toLocaleString("vi-VN")}
                  </small>
                  {history.note && <span>{history.note}</span>}
                </p>
              ))}
            </div>
          </section>
          <aside className="commerce-summary">
            <h2>Thanh toán & giao hàng</h2>
            <p>
              <span>Tạm tính</span>
              <b>{money(data.subtotal)}</b>
            </p>
            <p>
              <span>Phí giao hàng</span>
              <b>{money(data.shipping_fee)}</b>
            </p>
            <p>
              <span>
                Khuyến mãi
                {data.promotion_redemption?.code
                  ? ` · ${data.promotion_redemption.code}`
                  : ""}
              </span>
              <b>−{money(data.discount_amount)}</b>
            </p>
            <p className="checkout-total">
              <strong>Tổng đơn hàng</strong>
              <strong>{money(data.total)}</strong>
            </p>
            <p>
              <span>Địa chỉ</span>
              <span>{data.shipping_address}</span>
            </p>
            <PaymentSummary order={data} />
            {data.is_demo_payment &&
              data.status !== "cancelled" &&
              data.payment?.status === "unpaid" && (
                <Link className="button" to={`/thanh-toan-mo-phong/${data.id}`}>
                  Tiếp tục thanh toán mô phỏng
                </Link>
              )}
            {!data.is_demo_payment &&
              data.payment?.method === "bank_transfer" &&
              data.status !== "cancelled" &&
              ["unpaid", "pending_verification"].includes(
                data.payment.status,
              ) && (
                <section className="transfer-instructions">
                  <h3>Thông tin chuyển khoản</h3>
                  {data.bank ? (
                    <>
                      <p>
                        {data.bank.bank_name} ·{" "}
                        <b>{data.bank.account_number}</b>
                      </p>
                      <p>{data.bank.account_holder}</p>
                      <p>Số tiền: {money(data.total)}</p>
                      <p>
                        Nội dung: <b>{data.order_code}</b>
                      </p>
                    </>
                  ) : (
                    <p>
                      Liên hệ cửa hàng để nhận thông tin chuyển khoản cho đơn
                      này.
                    </p>
                  )}
                  {data.payment.status === "unpaid" && (
                    <button
                      className="button secondary"
                      disabled={reporting}
                      onClick={report}
                    >
                      Tôi đã chuyển khoản
                    </button>
                  )}
                  <p role="status">{transferError}</p>
                </section>
              )}
            <div className="invoice-links">
              <h3>Phiếu mua hàng</h3>
              {data.invoices.map((invoice) => (
                <Link key={invoice.id} to={`/tai-khoan/phieu/${invoice.id}`}>
                  {documentName(invoice.document_type)} ·{" "}
                  {invoice.invoice_number}
                </Link>
              ))}
            </div>
          </aside>
        </div>
      </div>
    );
  }

  return (
    <div className="profile-content profile-order-page commerce-page">
      <div className="profile-heading">
        <div>
          <p className="eyebrow">MY LUMIQ</p>
          <h1>Lịch sử đơn hàng</h1>
          <p>Theo dõi trạng thái và thông tin các đơn hàng của bạn.</p>
        </div>
        <PackageCheck className="profile-heading-mark" aria-hidden="true" />
      </div>
      {data.data.length === 0 ? (
        <div className="profile-orders-empty">
          <p>Bạn chưa có đơn hàng.</p>
          <Link className="button" to="/san-pham">
            Khám phá sản phẩm <ArrowRight size={17} />
          </Link>
        </div>
      ) : (
        <div className="order-list">
          {data.data.map((order) => (
            <article key={order.id} className="order-history-entry">
              <Link
                className="customer-order-card"
                to={`/tai-khoan/don-hang/${order.id}`}
              >
                <div>
                  <b>{order.order_code}</b>
                  <small>
                    {new Date(order.created_at).toLocaleString("vi-VN")} ·{" "}
                    {order.items_count} sản phẩm
                  </small>
                </div>
                <span className={`badge ${order.status}`}>
                  {orderStatusLabel(order.status)}
                </span>
                <strong>{money(order.total)}</strong>
              </Link>
              {(order.status !== "cancelled" || order.returns_count > 0) && (
                <Link
                  className="button secondary return-action"
                  to={`/tai-khoan/don-hang/${order.id}#doi-tra`}
                >
                  {order.returns_count > 0
                    ? "Xem đổi/trả hàng"
                    : "Đổi/trả hàng"}
                </Link>
              )}
            </article>
          ))}
        </div>
      )}
    </div>
  );
}
