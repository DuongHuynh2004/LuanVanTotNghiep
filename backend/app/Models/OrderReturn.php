<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\HasMany;

class OrderReturn extends Model
{
    protected $table = 'order_item_returns';

    protected $hidden = ['request_key'];

    public function history(): HasMany
    {
        return $this->hasMany(ReturnEvent::class, 'return_id')->orderBy('id');
    }
}
