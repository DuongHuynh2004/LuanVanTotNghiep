<?php

namespace App\Services;

use Illuminate\Http\Client\ConnectionException;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\Http;
use Illuminate\Validation\ValidationException;

class RouteDistanceService
{
    public const POINT_RULES = [
        'point' => 'sometimes|required|array:latitude,longitude',
        'point.latitude' => 'required_with:point|numeric|between:-90,90',
        'point.longitude' => 'required_with:point|numeric|between:-180,180',
    ];

    public function quote(string $address, ?array $point = null): array
    {
        $address = trim($address);
        $key = 'delivery-quote:'.hash('sha256', json_encode([$address, $point, config('services.delivery')]));

        return Cache::remember($key, now()->addMinutes(10), function () use ($address, $point) {
            if ($point !== null) {
                return ['matched_address' => 'Điểm đã chọn trên bản đồ', ...$this->route((float) $point['latitude'], (float) $point['longitude'])];
            }
            try {
                $response = Http::acceptJson()
                    ->withOptions(['verify' => base_path('resources/certs/cacert.pem')])
                    ->connectTimeout(8)->timeout(12)
                    ->get(config('services.delivery.geocoding_url'), [
                        'q' => $address,
                        'lat' => config('services.delivery.origin_latitude'),
                        'lon' => config('services.delivery.origin_longitude'),
                        'limit' => 1,
                    ]);
            } catch (ConnectionException) {
                $this->fail('Chưa kết nối được dịch vụ tìm địa chỉ. Vui lòng thử lại.');
            }
            if (! $response->successful()) {
                $this->fail('Dịch vụ tìm địa chỉ đang bận. Vui lòng thử lại.');
            }
            $feature = $response->json('features.0', []);
            $point = $feature['geometry']['coordinates'] ?? [];
            $place = $feature['properties'] ?? [];
            if (($feature['geometry']['type'] ?? '') !== 'Point' || ! is_numeric($point[0] ?? null)
                || ! is_numeric($point[1] ?? null) || empty($place['street']) && empty($place['name'])
                || in_array($place['type'] ?? '', ['city', 'country', 'state', 'district', 'county'], true)) {
                $this->fail('Chưa xác định được đường giao hàng. Vui lòng nhập số nhà, tên đường, phường/xã và thành phố.');
            }
            $label = implode(', ', array_unique(array_filter([
                trim(($place['housenumber'] ?? '').' '.($place['street'] ?? $place['name'] ?? '')),
                $place['district'] ?? null, $place['city'] ?? null, $place['state'] ?? null,
            ])));

            return ['matched_address' => $label, ...$this->route((float) $point[1], (float) $point[0])];
        });
    }

    private function route(float $latitude, float $longitude): array
    {
        $originAddress = (string) config('services.delivery.origin_address');
        if ($originAddress === '') {
            $this->fail('Cửa hàng chưa cấu hình địa chỉ để tính phí giao hàng.');
        }

        if (! is_finite($latitude) || ! is_finite($longitude)
            || abs($latitude) > 90 || abs($longitude) > 180) {
            $this->fail('Dịch vụ chưa xác định được địa chỉ giao hàng.');
        }

        $origin = [
            'latitude' => (float) config('services.delivery.origin_latitude'),
            'longitude' => (float) config('services.delivery.origin_longitude'),
        ];
        $target = [
            'latitude' => $latitude,
            'longitude' => $longitude,
        ];

        $a = sin(deg2rad($latitude - $origin['latitude']) / 2) ** 2
            + cos(deg2rad($latitude)) * cos(deg2rad($origin['latitude']))
            * sin(deg2rad($longitude - $origin['longitude']) / 2) ** 2;
        $directMeters = 6371000 * 2 * asin(sqrt(min(1, max(0, $a))));
        $maximumDistance = (int) config('services.delivery.maximum_distance_km', 40);
        if ($directMeters > $maximumDistance * 1000) {
            $this->fail('Điểm giao nằm ngoài phạm vi giao hàng của cửa hàng.');
        }

        $url = rtrim((string) config('services.delivery.routing_url'), '/')
            .'/'.implode(',', [$origin['longitude'], $origin['latitude']])
            .';'.implode(',', [$target['longitude'], $target['latitude']])
            .'?overview=false';

        try {
            $response = Http::acceptJson()
                ->withOptions(['verify' => base_path('resources/certs/cacert.pem')])
                ->connectTimeout(8)
                ->timeout(12)
                ->get($url);
        } catch (ConnectionException $exception) {
            report($exception);
            $this->fail('Không kết nối được dịch vụ tính tuyến đường. Vui lòng thử lại.');
        }

        if (! $response->successful()) {
            report(new \RuntimeException(
                'OpenStreetMap routing service returned HTTP '.$response->status().'.',
            ));
            $this->fail('Chưa tính được tuyến giao hàng. Vui lòng thử lại sau.');
        }

        $meters = $response->json('routes.0.distance');
        if ($response->json('code') !== 'Ok' || ! is_numeric($meters) || $meters < 0) {
            $this->fail('Không tìm thấy tuyến đường giao hàng đến địa chỉ này.');
        }

        if ($meters > $maximumDistance * 1000) {
            $this->fail(sprintf(
                'Địa chỉ nằm ngoài phạm vi giao hàng %d km của LUMIQ.',
                $maximumDistance,
            ));
        }

        foreach ($response->json('waypoints', []) as $waypoint) {
            if (($waypoint['distance'] ?? 0) > 500) {
                $this->fail('Chưa tìm được tuyến đường phù hợp. Vui lòng kiểm tra lại địa chỉ.');
            }
        }

        $rate = (int) config('services.delivery.shipping_rate_per_km', 5000);
        $kilometers = (int) ceil($meters / 1000);

        return [
            'distance_meters' => (int) $meters,
            'kilometers_charged' => $kilometers,
            'maximum_distance_km' => $maximumDistance,
            'rate_per_km' => $rate,
            'shipping_fee' => $kilometers * $rate,
        ];
    }

    private function fail(string $message): never
    {
        throw ValidationException::withMessages([
            'shipping_address' => $message,
        ]);
    }
}
