<?php

namespace Tests\Unit;

use App\Services\RouteDistanceService;
use Illuminate\Support\Facades\Http;
use Illuminate\Validation\ValidationException;
use Tests\TestCase;

class AddressDeliveryTest extends TestCase
{
    private function fakeDelivery(array $point, int $meters): void
    {
        Http::preventStrayRequests();
        Http::fake([
            config('services.delivery.geocoding_url').'*' => Http::response(['features' => [[
                'geometry' => ['type' => 'Point', 'coordinates' => $point],
                'properties' => ['street' => 'Test Street'],
            ]]]),
            '*route/v1/driving/*' => Http::response(['code' => 'Ok', 'routes' => [['distance' => $meters]]]),
        ]);
    }

    public function test_address_at_delivery_boundary_receives_quote(): void
    {
        config(['services.delivery.maximum_distance_km' => 40]);
        $this->fakeDelivery([106.68, 10.75], 40000);
        $quote = app(RouteDistanceService::class)->quote('Test Street, Ho Chi Minh City');
        $this->assertSame(200000, $quote['shipping_fee']);
        $this->assertSame(40000, $quote['distance_meters']);
        $this->assertSame(40, $quote['maximum_distance_km']);
        Http::assertSentCount(2);
    }

    public function test_route_over_forty_km_is_rejected(): void
    {
        config(['services.delivery.maximum_distance_km' => 40]);
        $this->fakeDelivery([106.68, 10.75], 40001);
        $this->expectException(ValidationException::class);
        app(RouteDistanceService::class)->quote('Another Street, Ho Chi Minh City');
    }

    public function test_distant_address_is_rejected_before_routing(): void
    {
        $this->fakeDelivery([105.85, 21.03], 0);
        try {
            app(RouteDistanceService::class)->quote('Test Street, Ha Noi');
            $this->fail('Must reject distant point');
        } catch (ValidationException $e) {
            Http::assertSentCount(1);
        }
    }
}
