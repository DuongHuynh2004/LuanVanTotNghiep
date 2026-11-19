<?php

namespace App\Http\Controllers;

use App\Services\RouteDistanceService;
use Illuminate\Http\Request;

class ShippingController extends Controller
{
    public function quote(Request $request, RouteDistanceService $routes)
    {
        $data = $request->validate([
            'shipping_address' => 'required|string|min:10|max:1000',
            ...RouteDistanceService::POINT_RULES,
        ]);

        return $routes->quote($data['shipping_address'], $data['point'] ?? null);
    }
}
