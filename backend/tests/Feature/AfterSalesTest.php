<?php

namespace Tests\Feature;

use App\Models\Order;
use App\Models\Product;
use App\Models\User;
use Illuminate\Foundation\Testing\DatabaseTransactions;
use Illuminate\Support\Facades\Http;
use Illuminate\Support\Str;
use Tests\TestCase;

class AfterSalesTest extends TestCase
{
    use DatabaseTransactions;

    public function test_bank_order_reconciliation_and_partial_return_and_exchange(): void
    {
        Http::fake([
            config('services.delivery.geocoding_url').'*' => Http::response(['features' => [[
                'geometry' => ['type' => 'Point', 'coordinates' => [106.68, 10.75]],
                'properties' => ['street' => 'Đường thử nghiệm'],
            ]]]),
            '*' => Http::response(['code' => 'Ok', 'routes' => [['distance' => 1000]]]),
        ]);
        $customer = $this->account();
        $other = $this->account();
        $admin = $this->account();
        $admin->forceFill(['role' => 'admin'])->save();
        $product = Product::create(['name' => 'Áo test', 'price' => 100000, 'status' => 'active']);
        $original = $product->variants()->create(['sku' => 'RET-M', 'size' => 'M', 'stock' => 8, 'is_active' => true]);
        $swap = $product->variants()->create(['sku' => 'RET-L', 'size' => 'L', 'stock' => 2, 'is_active' => true]);
        $bank = ['bank_name' => 'Test bank', 'account_number' => '123456', 'account_holder' => 'Test store'];
        $this->actingAs($admin)->putJson('/api/admin/bank-account', $bank)->assertOk();
        $payload = ['payment_method' => 'bank_transfer', 'items' => [['variant_id' => $original->id, 'quantity' => 3]],
            'customer_phone' => '0901234567', 'shipping_address' => 'Địa chỉ test tại TP Hồ Chí Minh'];
        $this->actingAs($customer)->postJson('/api/shipping/quote', ['shipping_address' => $payload['shipping_address']])
            ->assertOk()->assertJsonPath('shipping_fee', 5000)->assertJsonMissingPath('latitude')->assertJsonMissingPath('longitude')->assertJsonMissingPath('map_url');
        $this->actingAs($customer)->postJson('/api/checkout', [...$payload, 'payment_method' => 'card'])->assertUnprocessable();
        $id = $this->postJson('/api/checkout', $payload)->assertCreated()->json('id');
        $order = Order::findOrFail($id);
        $this->assertSame($payload['shipping_address'], $order->shipping_address);
        $order->update(['shipping_address' => $payload['shipping_address'].' | Vị trí giao: 10.75, 106.68']);
        $this->assertSame($payload['shipping_address'], $order->fresh()->toArray()['shipping_address']);
        $this->getJson("/api/my/orders/$id")->assertOk()->assertJsonPath('bank.account_number', '123456');
        $this->actingAs($other)->postJson("/api/my/orders/$id/transfer")->assertNotFound();
        $this->actingAs($customer)->postJson("/api/my/orders/$id/transfer")->assertOk();
        $this->actingAs($admin)->patchJson("/api/admin/orders/$id", ['status' => 'processing'])->assertOk();
        $this->patchJson("/api/admin/orders/$id", ['status' => 'shipped'])->assertUnprocessable();
        $paymentUrl = '/api/admin/payments/'.$order->payment->id;
        $this->patchJson($paymentUrl, ['status' => 'paid'])->assertUnprocessable();
        $this->patchJson($paymentUrl, ['status' => 'paid', 'transaction_reference' => 'BANK-123'])->assertOk();
        $this->patchJson("/api/admin/orders/$id", ['status' => 'shipped'])->assertOk();
        $this->patchJson("/api/admin/orders/$id", ['status' => 'completed'])->assertOk();
        $this->assertCount(2, $order->invoices);
        // Simulate a historical order with a proportionate discount.
        $order->update(['discount_amount' => 30000, 'total' => $order->total - 30000]);
        $item = $order->items()->firstOrFail();
        $return = ['request_key' => (string) Str::uuid(), 'kind' => 'refund', 'reason' => 'Không vừa size', 'order_item_id' => $item->id, 'quantity' => 2];
        $this->actingAs($other)->postJson("/api/my/orders/$id/returns", $return)->assertNotFound();
        $caseId = $this->actingAs($customer)->postJson("/api/my/orders/$id/returns", $return)->assertSuccessful()->json('id');
        $this->postJson("/api/my/orders/$id/returns", $return)->assertSuccessful()->assertJsonPath('id', $caseId);
        $this->postJson("/api/my/orders/$id/returns", [...$return, 'request_key' => (string) Str::uuid()])->assertUnprocessable();
        $exchange = [...$return, 'request_key' => (string) Str::uuid(), 'kind' => 'exchange', 'replacement_sku' => $swap->sku, 'quantity' => 1];
        $swapId = $this->postJson("/api/my/orders/$id/returns", $exchange)->assertSuccessful()->json('id');
        $listed = $this->getJson('/api/my/orders')->assertOk()->json('data.0');
        $this->assertSame('paid', $listed['payment']['status']);
        $this->assertSame(2, $listed['returns_count']);
        $this->assertSame(3, (int) $listed['purchased_quantity']);
        $this->assertSame(3, (int) $listed['requested_quantity']);
        $this->actingAs($admin);
        foreach ([$caseId, $swapId] as $case) {
            $url = "/api/admin/returns/$case";
            $this->patchJson($url, ['status' => 'approved'])->assertOk();
            $this->patchJson($url, ['status' => 'received'])->assertOk();
            $amount = $this->getJson($url)->assertOk()->json('amount_due');
            $this->assertEquals($case === $caseId ? 180000 : 0, $amount);
            $complete = ['status' => 'completed', 'restocked' => true, 'settlement_reference' => 'TEST-'.$case];
            $this->patchJson($url, $complete)->assertOk();
            $this->patchJson($url, $complete)->assertOk();
        }
        $this->assertEquals(8, $original->fresh()->stock);
        $this->assertEquals(1, $swap->fresh()->stock);
        $this->assertDatabaseHas('order_item_returns', ['id' => $caseId, 'refund_amount' => 180000]);
        $this->getJson('/api/admin/payments')->assertOk()->assertJsonPath('data.0.order.returned_amount', '180000.00');
    }

    private function account(): User
    {
        return User::create(['name' => 'Test', 'email' => uniqid().'@example.test', 'password' => 'Password123'])->fresh();
    }
}
