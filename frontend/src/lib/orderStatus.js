const orderLabels = {
  pending: "Chờ xử lý",
  processing: "Đang xử lý",
  shipped: "Đang giao",
  completed: "Hoàn tất",
  cancelled: "Đã hủy",
};

const paymentLabels = {
  unpaid: "Chưa thanh toán",
  pending_verification: "Chờ xác nhận",
  paid: "Đã thanh toán",
  refund_pending: "Chờ hoàn tiền",
  refunded: "Đã hoàn tiền",
};

export const orderStatusOptions = Object.entries(orderLabels);
export const paymentStatusOptions = Object.entries(paymentLabels);
export const orderStatusLabel = (status) => orderLabels[status] || status;
export const paymentStatusLabel = (status) => paymentLabels[status] || status;
