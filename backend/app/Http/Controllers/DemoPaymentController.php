<?php

namespace App\Http\Controllers;

use App\Models\Order;
use App\Services\DemoPaymentService;
use Illuminate\Http\Request;
use Illuminate\Support\Carbon;
use Illuminate\Support\Facades\Crypt;
use Illuminate\Support\Facades\DB;

class DemoPaymentController extends Controller
{
    public function session(Request $request, int $order, DemoPaymentService $service): array
    {
        $service->expireOrders();

        return DB::transaction(function () use ($request, $order) {
            $record = Order::where('user_id', $request->user()->id)->lockForUpdate()->findOrFail($order);
            $demo = DB::table('demo_payments')->where('order_id', $order)->first();
            abort_unless($demo, 404);
            $payment = $record->payment()->lockForUpdate()->firstOrFail();
            $available = $record->status === 'pending' && $payment->status === 'unpaid' && now()->lt($demo->deadline);
            if ($request->isMethod('post')) {
                abort_unless($available, 422, 'Đơn không còn chờ thanh toán.');
                if (! $demo->token_hash || now()->gte($demo->qr_expires_at)) {
                    $token = bin2hex(random_bytes(32));
                    $expires = now()->addMinutes(5)->min(Carbon::parse($demo->deadline));
                    DB::table('demo_payments')->where('order_id', $order)->update([
                        'token_hash' => hash('sha256', $token), 'token_cipher' => Crypt::encryptString($token),
                        'qr_expires_at' => $expires,
                    ]);
                    $demo = DB::table('demo_payments')->where('order_id', $order)->first();
                }
            }
            $active = $available && $demo->token_hash && now()->lt($demo->qr_expires_at);

            return [
                'order' => $record->load('items', 'payment'), 'reference' => 'HK'.$record->user_id.' '.$record->order_code,
                'deadline' => Carbon::parse($demo->deadline)->toIso8601String(),
                'expires_at' => $demo->qr_expires_at ? Carbon::parse($demo->qr_expires_at)->toIso8601String() : null,
                'server_time' => now()->toIso8601String(), 'can_generate' => $available,
                'token' => $active ? Crypt::decryptString($demo->token_cipher) : null,
            ];
        });
    }

    public function transfer(Request $request, string $token, DemoPaymentService $service): array
    {
        $service->expireOrders();
        $hash = hash('sha256', $token);
        $id = DB::table('demo_payments')->where('token_hash', $hash)->value('order_id');
        abort_unless($id, 410, 'Mã mô phỏng đã hết hạn hoặc được thay thế.');

        return DB::transaction(function () use ($request, $id, $hash) {
            $order = Order::lockForUpdate()->findOrFail($id);
            $payment = $order->payment()->lockForUpdate()->firstOrFail();
            $demo = DB::table('demo_payments')->where('order_id', $id)->first();
            abort_unless($demo->token_hash === $hash, 410, 'Mã đã được thay thế.');
            if ($demo->submitted_at && in_array($payment->status, ['pending_verification', 'paid'], true)) {
                return ['submitted' => true, 'status' => $payment->status];
            }
            abort_unless($order->status === 'pending' && $payment->status === 'unpaid'
                && now()->lt($demo->deadline), 410, 'Đơn không còn chờ thanh toán.');
            if ($request->isMethod('post')) {
                abort_unless(now()->lt($demo->qr_expires_at), 410, 'Mã đã hết hạn. Vui lòng tạo lại QR.');
                $reference = 'DEMO-'.$order->id.'-'.substr($hash, 0, 12);
                $payment->update(['status' => 'pending_verification', 'transaction_reference' => $reference]);
                DB::table('demo_payments')->where('order_id', $id)->update(['submitted_at' => now()]);
                DB::table('payment_events')->insert([
                    'payment_id' => $payment->id, 'actor_id' => $order->user_id,
                    'status' => 'pending_verification', 'reference' => $reference, 'created_at' => now(),
                ]);

                return ['submitted' => true, 'status' => 'pending_verification'];
            }

            return ['submitted' => false, 'amount' => $order->total, 'order_id' => $id, 'can_generate' => true,
                'reference' => 'HK'.$order->user_id.' '.$order->order_code,
                'expires_at' => Carbon::parse($demo->qr_expires_at)->toIso8601String(),
                'server_time' => now()->toIso8601String()];
        });
    }
}
