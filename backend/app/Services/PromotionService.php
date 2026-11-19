<?php

namespace App\Services;

use App\Models\Promotion;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\ValidationException;

class PromotionService
{
    public function findUsablePromotion(string $code, float $subtotal, int $userId, bool $lock = false): Promotion
    {
        $query = Promotion::query()->where('code', $code);
        if ($lock) {
            $query->lockForUpdate();
        }
        $promotion = $query->first();

        if (! $promotion || ! $promotion->is_active
            || now()->lt($promotion->starts_at)
            || now()->gte($promotion->ends_at)) {
            throw ValidationException::withMessages([
                'promotion_code' => 'Mã khuyến mãi không hợp lệ hoặc đã hết hạn.',
            ]);
        }
        if ($subtotal < (float) $promotion->minimum_subtotal) {
            throw ValidationException::withMessages([
                'promotion_code' => 'Đơn hàng chưa đạt giá trị tối thiểu của mã khuyến mãi.',
            ]);
        }
        $redemptions = DB::table('promotion_redemptions')
            ->where('promotion_id', $promotion->id)
            ->where('user_id', $userId)
            ->whereNull('reversed_at')
            ->count();
        if ($redemptions >= $promotion->per_customer_limit) {
            throw ValidationException::withMessages([
                'promotion_code' => 'Bạn đã sử dụng hết số lần cho phép của mã này.',
            ]);
        }

        return $promotion;
    }

    public function discount(Promotion $promotion, float $subtotal): float
    {
        return min(
            $subtotal,
            round($subtotal * (float) $promotion->discount_percent / 100, 2),
        );
    }
}
