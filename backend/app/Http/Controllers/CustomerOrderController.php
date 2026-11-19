<?php

namespace App\Http\Controllers;

use App\Models\Invoice;
use App\Models\Order;
use App\Services\DemoPaymentService;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

class CustomerOrderController extends Controller
{
    public function index()
    {
        $this->ensureOrderTables();
        app(DemoPaymentService::class)->expireOrders();

        return Order::query()
            ->where('user_id', request()->user()->id)
            ->withCount(['items', 'returns'])
            ->withSum('items as purchased_quantity', 'quantity')
            ->withSum(['returns as requested_quantity' => fn ($query) => $query->where('status', '!=', 'rejected')], 'quantity')
            ->with('payment:id,order_id,status')
            ->with('invoices:id,order_id,invoice_number,document_type,issued_at')
            ->with('promotionRedemption:id,order_id,code,discount_amount,reversed_at')
            ->orderByDesc('created_at')
            ->paginate(10);
    }

    public function show(int $order)
    {
        $this->ensureOrderTables();
        app(DemoPaymentService::class)->expireOrders();

        $record = Order::query()
            ->where('user_id', request()->user()->id)
            ->with([
                'items:id,order_id,product_id,product_name,sku,size,color,unit_price,quantity,line_total',
                'payment:id,order_id,method,status,paid_at',
                'returns.history:id,return_id,status,note,created_at',
                'invoices:id,order_id,invoice_number,document_type,issued_at',
                'statusHistories:id,order_id,old_status,new_status,note,created_at',
                'promotionRedemption:id,order_id,code,discount_amount,reversed_at',
            ])
            ->findOrFail($order);
        $record->setAttribute('is_demo_payment', DB::table('demo_payments')->where('order_id', $order)->exists());
        if ($record->payment?->method === 'bank_transfer') {
            $record->setAttribute('bank', DB::table('order_bank_accounts')->where('order_id', $order)->first(['bank_name', 'account_number', 'account_holder']));
        }

        return $record;
    }

    public function invoice(int $invoice)
    {
        abort_unless(Schema::hasTable('invoices'), 503, 'Chưa có bảng phiếu mua hàng.');

        return Invoice::query()
            ->whereHas('order', fn ($query) => $query->where('user_id', request()->user()->id))
            ->with(['order.items', 'order.payment:id,order_id,method,status,paid_at', 'order.returns'])
            ->findOrFail($invoice);
    }

    private function ensureOrderTables(): void
    {
        abort_unless(
            Schema::hasTable('orders')
                && Schema::hasTable('order_items')
                && Schema::hasTable('order_status_histories')
                && Schema::hasTable('invoices')
                && Schema::hasTable('promotion_redemptions'),
            503,
            'Chưa đủ bảng đơn hàng theo schema lumiq.sql. Hãy kiểm tra database đã nhập đủ bảng commerce chưa.',
        );
    }
}
