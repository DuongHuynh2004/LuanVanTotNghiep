<?php

namespace App\Http\Controllers;

use App\Models\Order;
use App\Models\Payment;
use App\Services\DemoPaymentService;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;
use Illuminate\Validation\Rule;
use Illuminate\Validation\ValidationException;

class PaymentController extends Controller
{
    public function bank(): array
    {
        return ['bank' => DB::table('store_bank_account')->where('id', 1)->first(['bank_name', 'account_number', 'account_holder'])];
    }

    public function saveBank(Request $request): array
    {
        $bank = $request->validate([
            'bank_name' => 'required|string|max:120',
            'account_number' => ['required', 'string', 'regex:/^[0-9]{4,40}$/'],
            'account_holder' => 'required|string|max:150',
        ]);
        DB::table('store_bank_account')->updateOrInsert(['id' => 1], $bank);

        return $this->bank();
    }

    public function reportTransfer(Request $request, int $order): array
    {
        DB::transaction(function () use ($request, $order) {
            $owned = Order::where('user_id', $request->user()->id)->lockForUpdate()->findOrFail($order);
            $payment = $owned->payment()->lockForUpdate()->firstOrFail();
            abort_if(DB::table('demo_payments')->where('order_id', $order)->exists(), 422, 'Hãy mở trang chuyển khoản mô phỏng để thực hiện giao dịch thử.');
            abort_unless($owned->status !== 'cancelled' && $payment->method === 'bank_transfer'
                && in_array($payment->status, ['unpaid', 'pending_verification'], true), 422, 'Đơn không còn chờ chuyển khoản.');
            if ($payment->status === 'unpaid') {
                $payment->update(['status' => 'pending_verification']);
                DB::table('payment_events')->insert(['payment_id' => $payment->id, 'actor_id' => $request->user()->id, 'status' => 'pending_verification', 'created_at' => now()]);
            }
        });

        return ['message' => 'Đã gửi thông báo chuyển khoản để cửa hàng đối soát.'];
    }

    private const TRANSITIONS = [
        'unpaid' => ['pending_verification', 'paid'],
        'pending_verification' => ['unpaid', 'paid'],
        'paid' => ['refund_pending'],
        'refund_pending' => ['refunded'],
        'refunded' => [],
    ];

    public function index(Request $request)
    {
        app(DemoPaymentService::class)->expireOrders();
        $this->ensurePaymentsTable();
        $data = $request->validate([
            'q' => 'nullable|string|max:100',
            'status' => 'nullable|in:unpaid,pending_verification,paid,refund_pending,refunded',
            'method' => 'nullable|in:cod,bank_transfer',
        ]);

        return Payment::query()
            ->with(['order' => fn ($query) => $query->select('id', 'order_code', 'customer_name', 'customer_email', 'total', 'status')
                ->withSum(['returns as returned_amount' => fn ($returns) => $returns->where('status', 'completed')], 'refund_amount')])
            ->when($data['status'] ?? null, fn ($query, $status) => $query->where('status', $status))
            ->when($data['method'] ?? null, fn ($query, $method) => $query->where('method', $method))
            ->when($data['q'] ?? null, function ($query, $search) {
                $query->whereHas('order', fn ($order) => $order
                    ->where('order_code', 'like', '%'.$search.'%')
                    ->orWhere('customer_name', 'like', '%'.$search.'%')
                    ->orWhere('customer_email', 'like', '%'.$search.'%'));
            })
            ->orderByDesc('id')
            ->paginate(15)
            ->withQueryString()
            ->through(function (Payment $payment) {
                $next = self::TRANSITIONS[$payment->status] ?? [];
                if ($payment->order->status === 'cancelled') {
                    $next = array_intersect($next, ['refund_pending', 'refunded']);
                } else {
                    $next = array_diff($next, ['refund_pending', 'refunded']);
                }
                if ($payment->method === 'cod') {
                    $next = array_diff($next, ['pending_verification']);
                }

                return $payment->setAttribute('allowed_statuses', array_values($next));
            });
    }

    public function update(Request $request, int $payment)
    {
        $this->ensurePaymentsTable();
        $data = $request->validate([
            'status' => ['required', Rule::in(Payment::STATUSES)],
            'transaction_reference' => 'nullable|string|max:100',
            'refund_reference' => 'nullable|string|max:120',
        ]);

        $record = DB::transaction(function () use ($data, $payment, $request) {
            $orderId = Payment::findOrFail($payment)->order_id;
            Order::lockForUpdate()->findOrFail($orderId);
            $record = Payment::query()->lockForUpdate()->with('order')->findOrFail($payment);
            $nextStatus = $data['status'];
            $demo = DB::table('demo_payments')->where('order_id', $orderId)->first();
            if ($demo && $nextStatus === 'paid') {
                abort_unless($demo->submitted_at && $record->transaction_reference === ($data['transaction_reference'] ?? null),
                    422, 'Cần giao dịch mô phỏng đã gửi và đúng mã DEMO để xác nhận.');
            }
            if ($nextStatus === 'pending_verification' && ($record->order->status === 'cancelled' || $record->method !== 'bank_transfer')) {
                throw ValidationException::withMessages(['status' => 'Chỉ đối soát chuyển khoản của đơn đang hoạt động.']);
            }
            if ($nextStatus === $record->status && in_array($nextStatus, ['paid', 'refunded', 'refund_pending'], true)) {
                return $record;
            }
            if ($nextStatus === 'paid' && $record->method === 'bank_transfer' && empty($data['transaction_reference'])) {
                throw ValidationException::withMessages(['transaction_reference' => 'Nhập mã giao dịch trên sao kê để xác nhận đã nhận tiền.']);
            }
            if ($nextStatus === 'refunded' && empty($data['refund_reference'])) {
                throw ValidationException::withMessages(['refund_reference' => 'Nhập mã giao dịch hoàn hoặc số phiếu chi.']);
            }
            if ($nextStatus !== $record->status
                && ! in_array($nextStatus, self::TRANSITIONS[$record->status] ?? [], true)) {
                throw ValidationException::withMessages([
                    'status' => 'Không thể chuyển trạng thái thanh toán theo luồng hiện tại.',
                ]);
            }

            if ($nextStatus === 'paid' && $record->order?->status === 'cancelled') {
                throw ValidationException::withMessages([
                    'status' => 'Không thể xác nhận thanh toán cho đơn đã hủy.',
                ]);
            }
            if (in_array($nextStatus, ['refund_pending', 'refunded'], true)
                && $record->order?->status !== 'cancelled') {
                throw ValidationException::withMessages([
                    'status' => 'Chỉ xử lý hoàn tiền sau khi đơn đã bị hủy.',
                ]);
            }
            if ($nextStatus === 'refunded' && $record->status !== 'refund_pending') {
                throw ValidationException::withMessages([
                    'status' => 'Khoản thanh toán cần ở trạng thái chờ hoàn tiền trước.',
                ]);
            }

            $record->status = $nextStatus;
            if (array_key_exists('transaction_reference', $data) && ! in_array($nextStatus, ['refunded', 'refund_pending'], true)) {
                $record->transaction_reference = $data['transaction_reference'];
            }
            if ($nextStatus === 'paid') {
                $record->confirmed_by_user_id = $request->user()->id;
                $record->paid_at ??= now();
            } elseif ($nextStatus === 'unpaid') {
                $record->confirmed_by_user_id = null;
                $record->paid_at = null;
            }
            $record->save();
            if ($nextStatus === 'paid' && DB::table('demo_payments')->where('order_id', $record->order_id)->exists()
                && $record->order->status === 'pending') {
                $record->order->update(['status' => 'processing']);
                $record->order->statusHistories()->create([
                    'changed_by_user_id' => $request->user()->id, 'old_status' => 'pending', 'new_status' => 'processing',
                    'note' => 'Đã xác nhận thanh toán mô phỏng và xác nhận đơn.', 'created_at' => now(),
                ]);
            }

            $bankRef = $nextStatus === 'paid' && $record->method === 'bank_transfer' ? $record->transaction_reference : null;
            $inserted = DB::table('payment_events')->insertOrIgnore([
                'payment_id' => $record->id, 'actor_id' => $request->user()->id, 'status' => $nextStatus,
                'reference' => $nextStatus === 'refunded' ? $data['refund_reference'] : $record->transaction_reference,
                'bank_credit_reference' => $bankRef, 'created_at' => now(),
            ]);
            if (! $inserted) {
                throw ValidationException::withMessages(['transaction_reference' => 'Mã giao dịch này đã được đối soát.']);
            }

            return $record;
        });

        return $record->fresh()->load([
            'order:id,order_code,customer_name,customer_email,total,status',
            'confirmedBy:id,name',
        ]);
    }

    private function ensurePaymentsTable(): void
    {
        abort_unless(
            Schema::hasTable('payments'),
            503,
            'Chưa có bảng thanh toán payments trong cơ sở dữ liệu.',
        );
    }
}
