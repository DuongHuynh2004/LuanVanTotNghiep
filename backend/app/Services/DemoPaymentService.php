<?php

namespace App\Services;

use App\Models\Order;
use App\Models\ProductVariant;
use Illuminate\Support\Facades\DB;

class DemoPaymentService
{
    public function expireOrders(): void
    {
        $ids = DB::table('demo_payments')->where('deadline', '<=', now())->pluck('order_id');
        foreach ($ids as $id) {
            DB::transaction(function () use ($id) {
                $order = Order::lockForUpdate()->find($id);
                $payment = $order?->payment()->lockForUpdate()->first();
                if (! $order || $order->status !== 'pending' || $payment?->status !== 'unpaid') {
                    return;
                }
                if (! $order->stock_restored_at) {
                    foreach ($order->items as $item) {
                        $query = ProductVariant::query();
                        if ($item->product_variant_id) {
                            $query->whereKey($item->product_variant_id);
                        } else {
                            $query->where('product_id', $item->product_id)->where('sku', $item->sku);
                        }
                        $query->increment('stock', $item->quantity);
                    }
                    DB::table('promotion_redemptions')->where('order_id', $id)->whereNull('reversed_at')->update(['reversed_at' => now()]);
                }
                $order->update(['status' => 'cancelled', 'stock_restored_at' => now()]);
                $order->statusHistories()->create([
                    'old_status' => 'pending', 'new_status' => 'cancelled',
                    'note' => 'Đơn mô phỏng quá hạn thanh toán 24 giờ.', 'created_at' => now(),
                ]);
            });
        }
    }
}
