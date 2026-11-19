import assert from "node:assert/strict";
import { test } from "node:test";
import { buildVariants } from "../src/pages/admin/productVariants.js";

test("regenerating variants preserves existing stock and gives colliding SKUs a suffix", () => {
  const existing = {
    size: "M",
    color: "Đỏ",
    sku: "P5-M-DO",
    stock: 7,
    is_active: false,
  };
  const product = {
    id: 5,
    has_size: true,
    has_color: true,
    variants: [existing],
  };
  const variants = buildVariants(product, ["M"], ["Đỏ", "Do"]);
  assert.deepEqual(variants[0], existing);
  assert.equal(variants[1].sku, "P5-M-DO-2");
  assert.equal(variants[1].stock, 0);
});
