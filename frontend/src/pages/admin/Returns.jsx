import { useState } from "react";
import { api } from "../../lib/api";
import { money } from "../../lib/money";
import { returnStatuses } from "../../components/AfterSales";
import { AdminDialog, ListPagination, useAdminList } from "./AdminTools";

const nextSteps = {
  requested: ["approved", "rejected"],
  approved: ["received", "rejected"],
  received: ["completed", "rejected"],
};
const actions = {
  approved: "Duyệt yêu cầu",
  received: "Xác nhận đã nhận hàng",
  completed: "Hoàn tất xử lý",
  rejected: "Từ chối",
};
export function Returns() {
  const list = useAdminList("returns");
  const [detail, setDetail] = useState(null),
    [next, setNext] = useState(""),
    [busy, setBusy] = useState(false),
    [error, setError] = useState("");
  async function open(row) {
    setError("");
    setBusy(true);
    try {
      const data = await api("/admin/returns/" + row.id);
      setDetail({ ...data, row });
      setNext(nextSteps[data.record.status]?.[0] || "");
    } catch (e) {
      setError(e.message);
    } finally {
      setBusy(false);
    }
  }
  async function save(event) {
    event.preventDefault();
    const fields = Object.fromEntries(new FormData(event.currentTarget));
    setBusy(true);
    setError("");
    try {
      await api("/admin/returns/" + detail.record.id, {
        method: "PATCH",
        body: JSON.stringify({
          ...fields,
          status: next,
          restocked: fields.restocked === "on",
        }),
      });
      setDetail(null);
      list.refresh();
    } catch (e) {
      setError(e.message);
    } finally {
      setBusy(false);
    }
  }
  return (
    <div>
      <div className="admin-heading">
        <h1>Đổi / trả hàng</h1>
      </div>
      <section className="panel">
        <select
          aria-label="Trạng thái yêu cầu"
          value={list.params.get("status") || ""}
          onChange={(e) =>
            list.setParams(e.target.value ? { status: e.target.value } : {})
          }
        >
          <option value="">Tất cả trạng thái</option>
          {Object.entries(returnStatuses).map(([key, label]) => (
            <option key={key} value={key}>
              {label}
            </option>
          ))}
        </select>
        {!detail && <p role="status">{error || list.error}</p>}
        <div className="table-wrap">
          <table>
            <thead>
              <tr>
                <th>Đơn hàng</th>
                <th>Món hàng</th>
                <th>Yêu cầu</th>
                <th>Trạng thái</th>
                <th></th>
              </tr>
            </thead>
            <tbody>
              {list.data?.data.map((row) => (
                <tr key={row.id}>
                  <td>
                    {row.order_code}
                    <small>{row.customer_name}</small>
                  </td>
                  <td>
                    {row.product_name} × {row.quantity}
                    <small>{row.sku}</small>
                  </td>
                  <td>{row.kind === "refund" ? "Trả hàng" : "Đổi biến thể"}</td>
                  <td>{returnStatuses[row.status]}</td>
                  <td>
                    <button disabled={busy} onClick={() => open(row)}>
                      Chi tiết #{row.id}
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        {list.data?.total === 0 && <p className="empty">Chưa có yêu cầu.</p>}
        <ListPagination list={list} />
      </section>
      {detail && (
        <AdminDialog
          title={"Yêu cầu #" + detail.record.id}
          busy={busy}
          onClose={() => setDetail(null)}
        >
          <p>
            {detail.row.order_code} · {detail.row.product_name} ×{" "}
            {detail.record.quantity}
          </p>
          <p>Lý do: {detail.record.reason}</p>
          {detail.record.kind === "exchange" ? (
            <p>SKU thay thế: {detail.record.replacement_sku}</p>
          ) : (
            <p>
              Tiền hàng hoàn sau giảm giá: <b>{money(detail.amount_due)}</b>
            </p>
          )}
          {detail.record.settlement_reference && (
            <p>Tham chiếu: {detail.record.settlement_reference}</p>
          )}
          {detail.history.map((h, i) => (
            <p key={i}>
              {new Date(h.created_at).toLocaleString("vi-VN")} · {h.actor} ·{" "}
              {returnStatuses[h.status]} {h.note && " · " + h.note}
            </p>
          ))}
          {next && (
            <form onSubmit={save}>
              <label className="field">
                Bước xử lý
                <select value={next} onChange={(e) => setNext(e.target.value)}>
                  {nextSteps[detail.record.status].map((s) => (
                    <option key={s} value={s}>
                      {actions[s]}
                    </option>
                  ))}
                </select>
              </label>
              {next === "completed" && (
                <>
                  <label className="field">
                    {detail.record.kind === "refund"
                      ? "Mã giao dịch / phiếu chi đã hoàn tiền"
                      : "Mã vận đơn / phiếu giao hàng đổi"}
                    <input
                      name="settlement_reference"
                      required
                      maxLength="120"
                    />
                  </label>
                  <label>
                    <input name="restocked" type="checkbox" /> Hàng nhận lại đủ
                    điều kiện nhập kho
                  </label>
                </>
              )}
              <label className="field">
                Ghi chú cho khách
                <textarea
                  name="note"
                  required={next === "rejected"}
                  maxLength="1000"
                />
              </label>
              <button className="button" disabled={busy}>
                Lưu xử lý
              </button>
            </form>
          )}
          <p role="alert">{error}</p>
        </AdminDialog>
      )}
    </div>
  );
}
