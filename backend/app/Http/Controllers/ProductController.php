<?php

namespace App\Http\Controllers;

use App\Models\Category;
use App\Models\Product;
use App\Models\ProductVariant;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\Rule;
use Illuminate\Validation\ValidationException;

class ProductController extends Controller
{
    public function filterOptions(): array
    {
        $variants = ProductVariant::query()->where('is_active', true)
            ->whereHas('product', fn ($query) => $query->where('status', 'active'));

        $sizeQuery = DB::table('product_variants as v')->join('products as p', 'p.id', '=', 'v.product_id')
            ->where('v.is_active', true)->where('p.status', 'active')->whereNotNull('v.size')
            ->select('p.name as product', 'v.size');
        if (Category::isInstalled()) {
            $sizeQuery->leftJoin('categories as c', 'c.id', '=', 'p.category_id')
                ->addSelect('c.id as category_id', 'c.name as category');
        }

        return [
            'size_options' => $sizeQuery->distinct()->orderBy('p.name')->get(),
            'sizes' => (clone $variants)->whereNotNull('size')->distinct()->orderBy('size')->pluck('size'),
            'colors' => (clone $variants)->whereNotNull('color')->distinct()->orderBy('color')->pluck('color'),
        ];
    }

    public function index(Request $request)
    {
        $query = Product::with(['images', 'variants'])->withSum('variants', 'stock');
        if (Category::isInstalled()) {
            $query->with('category');
            if ($request->filled('category_id')) {
                $query->where('category_id', $request->integer('category_id'));
                if (! $request->is('api/admin/*')) {
                    $query->whereHas('category', fn ($q) => $q->where('status', 'active'));
                }
            }
        }
        if (! $request->is('api/admin/*')) {
            $query->where('status', 'active')->with(['variants' => fn ($q) => $q->where('is_active', true)]);
            $filters = $request->validate([
                'size' => 'nullable|string|max:20',
                'color' => 'nullable|string|max:50',
                'in_stock' => 'nullable|in:1',
                'sort' => 'nullable|in:newest,price_asc,price_desc',
            ]);
            if ($request->anyFilled(['size', 'color', 'in_stock'])) {
                $query->whereHas('variants', function ($variants) use ($filters) {
                    $variants->where('is_active', true);
                    foreach (['size', 'color'] as $field) {
                        if (isset($filters[$field])) {
                            if ($field === 'size' && preg_match('/^free[\s-]*size$/i', trim($filters[$field]))) {
                                $variants->whereRaw("LOWER(REPLACE(REPLACE(TRIM(size), ' ', ''), '-', '')) = ?", ['freesize']);
                            } else {
                                $variants->where($field, $filters[$field]);
                            }
                        }
                    }
                    if (isset($filters['in_stock'])) {
                        $variants->where('stock', '>', 0);
                    }
                });
            }
            $sort = $filters['sort'] ?? 'newest';
            if ($sort !== 'newest') {
                $query->orderBy('price', $sort === 'price_asc' ? 'asc' : 'desc');
            }
        } elseif ($request->filled('status')) {
            $query->where('status', $request->string('status')->toString());
        }
        if ($request->filled('q')) {
            $query->where('name', 'like', '%'.$request->string('q')->toString().'%');
        }

        return $query->orderByDesc('id')->paginate(12);
    }

    public function show(Request $request, Product $product)
    {
        if (! $request->is('api/admin/*')) {
            abort_unless($product->status === 'active', 404);
        }

        return $product->load(['images', 'variants' => fn ($q) => $request->is('api/admin/*') ? $q : $q->where('is_active', true)]);
    }

    public function save(Request $request, ?Product $product = null)
    {
        $product ??= new Product;
        $categoryRules = [];
        if ($request->has('category_id')) {
            abort_unless(Category::isInstalled(), 503, 'Hãy nhập database/add_categories.sql trước khi gán danh mục.');
            $categoryRules['category_id'] = 'nullable|integer|exists:categories,id';
        }
        $data = $request->validate([
            ...$categoryRules,
            'name' => 'required|string|max:255',
            'description' => 'nullable|string|max:20000',
            'price' => 'required|numeric|min:0|max:9999999999.99',
            'status' => 'required|in:active,inactive',
            'has_size' => 'required|boolean',
            'has_color' => 'required|boolean',
            'variants' => 'required|array|min:1|max:100',
            'variants.*.size' => 'nullable|string|max:20',
            'variants.*.color' => 'nullable|string|max:50',
            'variants.*.sku' => ['required', 'string', 'max:100', 'distinct:ignore_case', Rule::unique('product_variants', 'sku')->where(fn ($q) => $q->where('product_id', '!=', $product->id ?? 0))],
            'variants.*.stock' => 'required|integer|min:0|max:4294967295',
            'variants.*.is_active' => 'required|boolean',
            'images' => 'present|array|max:12',
            'images.*.color' => 'nullable|string|max:50',
            'images.*.image_path' => ['required', 'string', 'max:500', 'regex:~^(https?://[^\s]+|/storage/products/[a-zA-Z0-9._-]+)$~'],
        ]);
        $keys = [];
        foreach ($data['variants'] as &$variant) {
            $variant['size'] = $data['has_size'] ? ($variant['size'] ?? null) : null;
            $variant['color'] = $data['has_color'] ? ($variant['color'] ?? null) : null;
            if (($data['has_size'] && ! $variant['size']) || ($data['has_color'] && ! $variant['color'])) {
                throw ValidationException::withMessages(['variants' => 'Vui lòng nhập đủ kích thước và màu đã bật.']);
            }
            $key = mb_strtolower(($variant['size'] ?? '').'|'.($variant['color'] ?? ''));
            if (in_array($key, $keys)) {
                throw ValidationException::withMessages(['variants' => 'Các biến thể không được trùng kích thước và màu.']);
            }
            $keys[] = $key;
        }
        unset($variant);

        $colors = array_column($data['variants'], 'color');
        foreach ($data['images'] as $index => $image) {
            if (isset($image['color']) && ! in_array($image['color'], $colors, true)) {
                throw ValidationException::withMessages(["images.$index.color" => 'Màu của ảnh phải thuộc danh sách màu sản phẩm.']);
            }
        }

        return DB::transaction(function () use ($data, $product) {
            $product->fill(collect($data)->except(['variants', 'images'])->all())->save();
            $product->variants()->delete();
            $product->variants()->createMany($data['variants']);
            $product->images()->delete();
            foreach ($data['images'] as $i => $image) {
                $product->images()->create([
                    'image_path' => $image['image_path'],
                    'color' => $image['color'] ?? null,
                    'is_primary' => $i === 0,
                    'sort_order' => $i,
                ]);
            }

            return $product->load(['variants', 'images']);
        });
    }

    public function destroy(Product $product)
    {
        $product->delete();

        return response()->json(['message' => 'Đã xóa sản phẩm.']);
    }

    public function upload(Request $request)
    {
        $request->validate(['image' => 'required|image|mimes:jpg,jpeg,png,webp|max:5120']);
        $path = $request->file('image')->store('products', 'public');

        return ['image_path' => '/storage/'.$path];
    }
}
