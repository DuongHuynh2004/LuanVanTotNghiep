<?php

namespace Tests\Feature;

use App\Models\Order;
use App\Models\User;
use Illuminate\Foundation\Testing\DatabaseTransactions;
use Illuminate\Support\Facades\DB;
use Tests\TestCase;

class DemoPaymentTest extends TestCase
{
    use DatabaseTransactions;

    public function test_qr_expiry_regeneration_submission_and_confirmation(): void
    {
        $user = User::create(['name' => 'Demo', 'email' => uniqid().'@example.test', 'password' => 'Password123']);
        $user->forceFill(['status' => 'active'])->save();
        $order = Order::create(['user_id' => $user->id, 'order_code' => 'DEMO-'.uniqid(), 'customer_name' => 'Demo',
            'customer_email' => $user->email, 'customer_phone' => '0901234567', 'shipping_address' => 'Địa chỉ thử nghiệm',
            'subtotal' => 100000, 'shipping_fee' => 0, 'shipping_distance_meters' => 0, 'discount_amount' => 0, 'total' => 100000, 'status' => 'pending']);
        $payment = $order->payment()->create(['method' => 'bank_transfer', 'status' => 'unpaid']);
        DB::table('demo_payments')->insert(['order_id' => $order->id, 'deadline' => now()->addHours(24)]);
        $url = '/api/my/orders/'.$order->id.'/demo-payment';
        $token = $this->actingAs($user)->postJson($url)->assertOk()->json('token');
        $this->postJson($url)->assertOk()->assertJsonPath('token', $token);
        $this->travel(6)->minutes();
        $this->postJson('/api/demo-transfer/'.$token)->assertStatus(410);
        $new = $this->postJson($url)->assertOk()->json('token');
        $this->assertNotSame($new, $token);
        $this->postJson('/api/demo-transfer/'.$token)->assertStatus(410);
        $this->postJson('/api/demo-transfer/'.$new)->assertOk()->assertJsonPath('submitted', true);
        $this->postJson('/api/demo-transfer/'.$new)->assertOk();
        $this->assertSame(1, DB::table('payment_events')->where('payment_id', $payment->id)->count());
        $this->getJson($url)->assertOk()->assertJsonPath('token', null);
        $this->postJson($url)->assertUnprocessable();
        $user->forceFill(['role' => 'admin'])->save();
        $this->patchJson('/api/admin/payments/'.$payment->id, ['status' => 'paid',
            'transaction_reference' => $payment->fresh()->transaction_reference])->assertOk();
        $this->assertSame('processing', $order->fresh()->status);
        $this->getJson($url)->assertOk()->assertJsonPath('can_generate', false);
        $expired = $order->replicate();
        $expired->order_code = 'EXPIRED-'.uniqid();
        $expired->status = 'pending';
        $expired->save();
        $expired->payment()->create(['method' => 'bank_transfer', 'status' => 'unpaid']);
        DB::table('demo_payments')->insert(['order_id' => $expired->id, 'deadline' => now()->subMinute()]);
        $this->getJson('/api/my/orders/'.$expired->id.'/demo-payment')->assertOk()
            ->assertJsonPath('order.status', 'cancelled')->assertJsonPath('can_generate', false);
        $this->getJson('/api/my/orders/'.$expired->id.'/demo-payment')->assertOk();
        $this->assertSame(1, $expired->statusHistories()->count());
    }
}
