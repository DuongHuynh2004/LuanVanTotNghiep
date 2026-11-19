<?php

namespace App\Http\Controllers;

use App\Models\Order;
use App\Models\ProductVariant;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\ValidationException;

class ReturnController extends Controller
{
    public function index(Request $request)
    {
        $query = DB::table('order_item_returns as r')
            ->join('orders as o', 'o.id', '=', 'r.order_id')
            ->join('order_items as i', 'i.id', '=', 'r.order_item_id')
            ->select('r.*', 'o.order_code', 'o.customer_name', 'i.product_name', 'i.sku')
            ->orderByDesc('r.id');
        if ($request->filled('status')) {
            $query->where('r.status', $request->string('status')->toString());
        }

        return $query->paginate(15);
    }

    public function create(Request $request, int $order)
    {
        $data = $request->validate([
            'request_key' => 'required|uuid',
            'order_item_id' => 'required|integer',
            'quantity' => 'required|integer|min:1',
            'reason' => 'required|string|max:1000',
            'kind' => 'required|in:refund,exchange',
            'replacement_sku' => 'required_if:kind,exchange|nullable|string|max:100',
        ]);

        return DB::transaction(function () use ($request, $order, $data) {
            $record = Order::where('user_id', $request->user()->id)->lockForUpdate()->findOrFail($order);
            $existing = DB::table('order_item_returns')->where('order_id', $order)->where('request_key', $data['request_key'])->first();
            if ($existing) {
                return $existing;
            }
            $this->check($record->status === 'completed' && $record->payment?->status === 'paid', 'Chỉ tiếp nhận yêu cầu cho đơn đã hoàn tất và thu tiền.');
            $item = $record->items()->findOrFail($data['order_item_id']);
            $used = DB::table('order_item_returns')->where('order_item_id', $item->id)->where('status', '!=', 'rejected')->sum('quantity');
            $this->check($used + $data['quantity'] <= $item->quantity, 'Số lượng yêu cầu vượt số lượng còn được đổi/trả.');
            if ($data['kind'] === 'exchange') {
                $variant = ProductVariant::where('product_id', $item->product_id)->where('sku', $data['replacement_sku'])->where('is_active', true)->first();
                $this->check($variant && $variant->sku !== $item->sku && $variant->stock >= $data['quantity'], 'Chọn biến thể khác cùng sản phẩm và còn đủ hàng.');
            }
            $id = DB::table('order_item_returns')->insertGetId([
                ...$data, 'replacement_sku' => $variant->sku ?? null, 'order_id' => $order,
                'created_at' => now(), 'updated_at' => now(),
            ]);
            $this->log($id, $request->user()->id, 'requested', $data['reason']);

            return DB::table('order_item_returns')->find($id);
        }, 3);
    }

    public function update(Request $request, int $id)
    {
        $data = $request->validate([
            'status' => 'required|in:approved,received,completed,rejected',
            'note' => 'required_if:status,rejected|nullable|string|max:1000',
            'settlement_reference' => 'required_if:status,completed|nullable|string|max:120',
            'restocked' => 'sometimes|boolean',
        ]);

        return DB::transaction(function () use ($request, $id, $data) {
            $orderId = DB::table('order_item_returns')->where('id', $id)->value('order_id');
            $order = Order::lockForUpdate()->findOrFail($orderId);
            $record = DB::table('order_item_returns')->where('id', $id)->lockForUpdate()->first();
            $next = $data['status'];
            if ($record->status === $next) {
                return $record;
            }
            $allowed = ['requested' => ['approved', 'rejected'], 'approved' => ['received', 'rejected'], 'received' => ['completed', 'rejected']];
            $this->check(in_array($next, $allowed[$record->status] ?? [], true), 'Yêu cầu đã thay đổi hoặc bước xử lý không hợp lệ.');
            $changes = ['status' => $next, 'updated_at' => now()];
            if ($next === 'completed') {
                $item = $order->items()->findOrFail($record->order_item_id);
                if ($record->kind === 'exchange') {
                    $changed = ProductVariant::where('product_id', $item->product_id)->where('sku', $record->replacement_sku)
                        ->where('is_active', true)->where('stock', '>=', $record->quantity)->decrement('stock', $record->quantity);
                    $this->check($changed === 1, 'Biến thể đổi không còn đủ tồn kho.');
                } else {
                    $changes['refund_amount'] = $this->refundDue($order, $record, $item);
                }
                if ($data['restocked'] ?? false) {
                    $changed = ProductVariant::where('product_id', $item->product_id)->where('sku', $item->sku)->increment('stock', $record->quantity);
                    $this->check($changed === 1, 'SKU gốc không còn trong kho. Kiểm tra hàng trước khi nhập lại.');
                }
                $changes['restocked'] = $data['restocked'] ?? false;
                $changes['settlement_reference'] = $data['settlement_reference'];
            }
            DB::table('order_item_returns')->where('id', $id)->update($changes);
            $this->log($id, $request->user()->id, $next, $data['note'] ?? null);

            return DB::table('order_item_returns')->find($id);
        }, 3);
    }

    public function detail(int $id): array
    {
        $record = DB::table('order_item_returns')->find($id);
        abort_unless($record, 404);
        $order = Order::findOrFail($record->order_id);
        $item = $order->items()->findOrFail($record->order_item_id);

        return [
            'record' => $record,
            'amount_due' => $record->kind === 'refund' && $record->status !== 'completed' ? $this->refundDue($order, $record, $item) : $record->refund_amount,
            'history' => DB::table('order_return_history as h')->leftJoin('users as u', 'u.id', '=', 'h.actor_id')
                ->where('return_id', $id)->orderBy('h.id')->get(['h.status', 'h.note', 'h.created_at', 'u.name as actor']),
        ];
    }

    private function refundDue(Order $order, object $record, object $item): float
    {
        // Allocate the merchandise discount across lines, then across returned units.
        // Cumulative rounding makes a full return equal the paid merchandise amount.
        $before = (float) $order->items()->where('id', '<', $item->id)->sum('line_total');
        $ratio = $order->subtotal > 0 ? 1 - $order->discount_amount / $order->subtotal : 0;
        $net = round(($before + $item->line_total) * $ratio, 2) - round($before * $ratio, 2);
        $done = DB::table('order_item_returns')->where('order_item_id', $item->id)->where('kind', 'refund')->where('status', 'completed')->sum('quantity');

        return round($net * ($done + $record->quantity) / $item->quantity, 2) - round($net * $done / $item->quantity, 2);
    }

    private function check(bool $valid, string $message): void
    {
        if (! $valid) {
            throw ValidationException::withMessages(['return' => $message]);
        }
    }

    private function log(int $id, int $actor, string $status, ?string $note): void
    {
        DB::table('order_return_history')->insert(['return_id' => $id, 'actor_id' => $actor, 'status' => $status, 'note' => $note, 'created_at' => now()]);
    }
}
