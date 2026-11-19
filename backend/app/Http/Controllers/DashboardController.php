<?php

namespace App\Http\Controllers;

use App\Models\Product;
use App\Models\User;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

class DashboardController extends Controller
{
    public function __invoke(Request $request): array
    {
        $data = $request->validate([
            'period' => 'nullable|in:day,week,month,year',
        ]);
        $period = $data['period'] ?? 'week';
        $ordersAvailable = collect([
            'orders',
            'order_items',
            'order_status_histories',
        ])->every(fn ($table) => Schema::hasTable($table));
        $ordersPending = 0;
        $ordersProcessing = 0;
        $completedValue = 0.0;
        $completedOrders = 0;
        $recentOrders = collect();
        $salesByBucket = collect();
        $now = now();
        $startDate = match ($period) {
            'day' => $now->copy()->startOfDay(),
            'week' => $now->copy()->startOfDay()->subDays(6),
            'month' => $now->copy()->startOfDay()->subDays(29),
            'year' => $now->copy()->startOfMonth()->subMonths(11),
        };

        if ($ordersAvailable) {
            $ordersPending = DB::table('orders')->where('status', 'pending')->count();
            $ordersProcessing = DB::table('orders')->where('status', 'processing')->count();
            $completedOrdersQuery = DB::table('orders')
                ->where('status', 'completed')
                ->whereBetween('created_at', [$startDate, $now]);
            $completedValue = (float) (clone $completedOrdersQuery)->sum('total');
            $completedOrders = $completedOrdersQuery->count();
            $recentOrders = DB::table('orders')
                ->select('id', 'order_code', 'customer_name', 'total', 'status', 'created_at')
                ->orderByDesc('created_at')
                ->orderByDesc('id')
                ->limit(6)
                ->get();
            $salesQuery = DB::table('orders')
                ->where('status', 'completed')
                ->whereBetween('created_at', [$startDate, $now]);

            $salesByBucket = match ($period) {
                'day' => $salesQuery
                    ->selectRaw('FLOOR(HOUR(created_at) / 4) AS bucket, SUM(total) AS total')
                    ->groupBy('bucket')
                    ->pluck('total', 'bucket'),
                'week' => $salesQuery
                    ->selectRaw('DATE(created_at) AS bucket, SUM(total) AS total')
                    ->groupBy('bucket')
                    ->pluck('total', 'bucket'),
                'month' => $salesQuery
                    ->selectRaw('FLOOR(DATEDIFF(DATE(created_at), DATE(?)) / 6) AS bucket, SUM(total) AS total', [$startDate->toDateString()])
                    ->groupBy('bucket')
                    ->pluck('total', 'bucket'),
                'year' => $salesQuery
                    ->selectRaw("DATE_FORMAT(created_at, '%Y-%m') AS bucket, SUM(total) AS total")
                    ->groupBy('bucket')
                    ->pluck('total', 'bucket'),
            };
        }

        $weekdays = ['CN', 'T2', 'T3', 'T4', 'T5', 'T6', 'T7'];
        $salesChart = match ($period) {
            'day' => collect(range(0, 5))->map(fn ($bucket) => [
                'date' => $now->toDateString().'-'.$bucket,
                'label' => str_pad((string) ($bucket * 4), 2, '0', STR_PAD_LEFT).'–'.str_pad((string) (($bucket + 1) * 4), 2, '0', STR_PAD_LEFT).'h',
                'total' => (float) ($salesByBucket[$bucket] ?? 0),
            ]),
            'week' => collect(range(6, 0))->map(function ($daysAgo) use ($salesByBucket, $weekdays, $now) {
                $date = $now->copy()->startOfDay()->subDays($daysAgo);
                $dateKey = $date->toDateString();

                return [
                    'date' => $dateKey,
                    'label' => $weekdays[$date->dayOfWeek],
                    'total' => (float) ($salesByBucket[$dateKey] ?? 0),
                ];
            }),
            'month' => collect(range(0, 4))->map(function ($bucket) use ($salesByBucket, $startDate, $now) {
                $bucketStart = $startDate->copy()->addDays($bucket * 6);
                $bucketEnd = $bucketStart->copy()->addDays(5)->min($now);

                return [
                    'date' => $bucketStart->toDateString(),
                    'label' => $bucketStart->format('d/m').'–'.$bucketEnd->format('d/m'),
                    'total' => (float) ($salesByBucket[$bucket] ?? 0),
                ];
            }),
            'year' => collect(range(11, 0))->map(function ($monthsAgo) use ($salesByBucket, $now) {
                $date = $now->copy()->startOfMonth()->subMonths($monthsAgo);
                $dateKey = $date->format('Y-m');

                return [
                    'date' => $dateKey,
                    'label' => $date->format('m/Y'),
                    'total' => (float) ($salesByBucket[$dateKey] ?? 0),
                ];
            }),
        };

        return [
            'products' => Product::count(),
            'active' => Product::where('status', 'active')->count(),
            'customers' => User::where('role', 'customer')->count(),
            'stock' => (int) DB::table('product_variants')->sum('stock'),
            'low_stock' => DB::table('product_variants')
                ->join('products', 'products.id', '=', 'product_variants.product_id')
                ->where('stock', '<=', 5)
                ->select('products.id as product_id', 'products.name', 'products.status', 'product_variants.sku', 'product_variants.stock')
                ->orderBy('stock')
                ->limit(6)
                ->get(),
            'recent' => Product::with('images')->latest()->limit(5)->get(),
            'orders_available' => $ordersAvailable,
            'orders_pending' => $ordersPending,
            'orders_processing' => $ordersProcessing,
            'completed_orders' => $completedOrders,
            'completed_value' => $completedValue,
            'period' => $period,
            'sales_chart' => $salesChart,
            'recent_orders' => $recentOrders,
        ];
    }
}
