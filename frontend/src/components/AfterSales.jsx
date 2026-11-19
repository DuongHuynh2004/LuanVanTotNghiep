import { useEffect, useRef, useState } from "react";
import { useLocation } from "react-router-dom";
import { api } from "../lib/api";
import { money } from "../lib/money";
import { paymentStatusLabel } from "../lib/orderStatus";

export const returnStatuses = {
  requested: "Chờ duyệt",
  approved: "Chờ nhận hàng",
  received: "Đã nhận hàng",
  completed: "Đã hoàn tất",
  rejected: "Đã từ chối",
};
export function PaymentSummary({ order }) {
  if (!order.payment) return null;
  const completed = (order.returns || []).filter(
    (r) => r.status === "completed",
  );
  const refunded =
    order.payment.status === "refunded"
      ? Number(order.total)
      : completed.reduce((sum, r) => sum + Number(r.refund_amount), 0);
  return (
    <section className="settlement-summary">
      <p>
        <b>
          {order.payment.method === "bank_transfer"
            ? "Chuyển khoản ngân hàng"
            : "Thanh toán khi nhận hàng (COD)"}
        </b>{" "}
        · {paymentStatusLabel(order.payment.status)}
      </p>
      {completed.map((r) => (
        <p key={r.id}>
          Đổi/trả #{r.id} ·{" "}
          {r.kind === "refund"
            ? "Hoàn " + money(r.refund_amount)
            : "Đã đổi sang SKU " + r.replacement_sku}
        </p>
      ))}
      {refunded > 0 && (
        <p>
          Đã hoàn {money(refunded)} · Thực thu{" "}
          {money(Number(order.total) - refunded)}
        </p>
      )}
    </section>
  );
}

export function BankSettings() {
  const [bank, setBank] = useState(null),
    [message, setMessage] = useState(""),
    [busy, setBusy] = useState(false);
  useEffect(() => {
    api("/payment-options")
      .then((r) => setBank(r.bank || {}))
      .catch((e) => setMessage(e.message));
  }, []);
  async function save(event) {
    event.preventDefault();
    setBusy(true);
    setMessage("");
    try {
      await api("/admin/bank-account", {
        method: "PUT",
        body: JSON.stringify(
          Object.fromEntries(new FormData(event.currentTarget)),
        ),
      });
      setMessage("Đã lưu tài khoản cho các đơn mới.");
    } catch (e) {
      setMessage(e.message);
    } finally {
      setBusy(false);
    }
  }
  return (
    <details className="panel bank-settings">
      <summary>Tài khoản nhận chuyển khoản</summary>
      {bank && (
        <form onSubmit={save}>
          <label className="field">
            Ngân hàng
            <input
              name="bank_name"
              defaultValue={bank.bank_name}
              required
              maxLength={120}
            />
          </label>
          <label className="field">
            Số tài khoản
            <input
              name="account_number"
              defaultValue={bank.account_number}
              required
              pattern="[0-9]{4,40}"
              inputMode="numeric"
            />
          </label>
          <label className="field">
            Chủ tài khoản
            <input
              name="account_holder"
              defaultValue={bank.account_holder}
              required
              maxLength={150}
            />
          </label>
          <button className="button" disabled={busy}>
            Lưu tài khoản
          </button>
        </form>
      )}
      <p role="status">{message}</p>
    </details>
  );
}

export function ReturnForm({ order, onRefresh }) {
  const { hash } = useLocation();
  const section = useRef(null);
  const [open, setOpen] = useState(
    hash === "#doi-tra" && order.returns.length === 0,
  );
  const [quantity, setQuantity] = useState("1");
  useEffect(() => {
    if (hash === "#doi-tra")
      section.current?.scrollIntoView({ block: "start" });
  }, [hash]);
  const [itemId, setItemId] = useState(""),
    [kind, setKind] = useState("refund");
  const [variants, setVariants] = useState([]),
    [busy, setBusy] = useState(false),
    [message, setMessage] = useState("");
  const [requestKey, setKey] = useState(() => crypto.randomUUID());
  const remaining = (item) =>
    item.quantity -
    order.returns
      .filter((r) => r.order_item_id === item.id && r.status !== "rejected")
      .reduce((sum, r) => sum + Number(r.quantity), 0);
  const item = order.items.find((i) => String(i.id) === itemId);
  const availableVariants = variants.filter(
    (variant) => variant.stock >= Number(quantity),
  );
  useEffect(() => {
    let active = true;
    setVariants([]);
    if (kind === "exchange" && item?.product_id)
      api("/products/" + item.product_id)
        .then(
          (p) =>
            active &&
            setVariants(
              p.variants.filter((v) => v.stock > 0 && v.sku !== item.sku),
            ),
        )
        .catch(() => active && setVariants([]));
    return () => {
      active = false;
    };
  }, [item?.product_id, item?.sku, kind]);
  async function submit(e) {
    e.preventDefault();
    setBusy(true);
    setMessage("");
    try {
      await api(`/my/orders/${order.id}/returns`, {
        method: "POST",
        body: JSON.stringify({
          ...Object.fromEntries(new FormData(e.currentTarget)),
          request_key: requestKey,
        }),
      });
      await onRefresh();
      setKey(crypto.randomUUID());
      setItemId("");
      setQuantity("1");
      setOpen(false);
      setMessage(
        "Đã gửi yêu cầu đổi/trả. Bạn có thể theo dõi trạng thái tại đây.",
      );
    } catch (err) {
      setMessage(err.message);
    } finally {
      setBusy(false);
    }
  }
  return (
    <section className="after-sales" id="doi-tra" ref={section}>
      <h3>Đổi / trả hàng</h3>
      {order.status !== "completed" && order.status !== "cancelled" && (
        <p>Bạn có thể gửi yêu cầu đổi/trả tại đây sau khi đơn hoàn tất và cửa hàng xác nhận đã thu tiền.</p>
      )}
      {order.status === "completed" && order.payment?.status !== "paid" && (
        <p>Bạn có thể gửi yêu cầu đổi/trả sau khi cửa hàng xác nhận đã thu tiền.</p>
      )}
      {order.returns.map((r) => (
        <details key={r.id}>
          <summary>
            #{r.id} · {r.kind === "refund" ? "Trả hàng" : "Đổi hàng"} ·{" "}
            {returnStatuses[r.status]}
          </summary>
          <p>
            {order.items.find((i) => i.id === r.order_item_id)?.product_name} ×{" "}
            {r.quantity} · {r.reason}
          </p>
          {r.replacement_sku && <p>SKU đổi: {r.replacement_sku}</p>}
          {r.kind === "refund" && r.status === "completed" && (
            <p>Đã hoàn {money(r.refund_amount)}</p>
          )}
          {r.history?.map((h) => (
            <p key={h.id}>
              {new Date(h.created_at).toLocaleString("vi-VN")} ·{" "}
              {returnStatuses[h.status]} {h.note && " · " + h.note}
            </p>
          ))}
        </details>
      ))}
      {order.status === "completed" &&
        order.payment?.status === "paid" &&
        order.items.some((i) => remaining(i) > 0) && (
          <>
            <button
              type="button"
              className="button secondary return-action"
              aria-expanded={open}
              disabled={busy}
              onClick={() => setOpen(!open)}
            >
              {open ? "Đóng biểu mẫu" : "Yêu cầu đổi/trả hàng"}
            </button>
            {open && (
              <form onSubmit={submit}>
                <label className="field">
                  Sản phẩm
                  <select
                    name="order_item_id"
                    required
                    value={itemId}
                    onChange={(e) => {
                      setItemId(e.target.value);
                      setQuantity("1");
                    }}
                  >
                    <option value="">Chọn món đã mua</option>
                    {order.items
                      .filter((i) => remaining(i) > 0)
                      .map((i) => (
                        <option key={i.id} value={i.id}>
                          {i.product_name} · {i.sku} (còn {remaining(i)})
                        </option>
                      ))}
                  </select>
                </label>
                <label className="field">
                  Số lượng
                  <input
                    key={itemId}
                    name="quantity"
                    type="number"
                    min="1"
                    max={item ? remaining(item) : 1}
                    value={quantity}
                    onChange={(e) => setQuantity(e.target.value)}
                    required
                  />
                </label>
                <label className="field">
                  Hướng xử lý
                  <select
                    name="kind"
                    value={kind}
                    onChange={(e) => setKind(e.target.value)}
                  >
                    <option value="refund">Trả hàng và hoàn tiền</option>
                    <option value="exchange">
                      Đổi size / màu cùng sản phẩm
                    </option>
                  </select>
                </label>
                {kind === "exchange" && (
                  <label className="field">
                    Biến thể muốn nhận
                    <select
                      name="replacement_sku"
                      required
                      key={itemId + ":" + quantity}
                    >
                      <option value="">
                        {availableVariants.length
                          ? "Chọn biến thể"
                          : "Chưa có size/màu khác đủ số lượng"}
                      </option>
                      {availableVariants.map((v) => (
                        <option key={v.id} value={v.sku}>
                          {[v.size, v.color, v.sku].filter(Boolean).join(" · ")}
                        </option>
                      ))}
                    </select>
                  </label>
                )}
                <label className="field">
                  Lý do
                  <textarea name="reason" maxLength="1000" required />
                </label>
                <button
                  disabled={
                    busy ||
                    !item ||
                    (kind === "exchange" && !availableVariants.length)
                  }
                  className="button"
                >
                  Gửi yêu cầu
                </button>
              </form>
            )}
          </>
        )}
      <p role="status">{message}</p>
    </section>
  );
}
