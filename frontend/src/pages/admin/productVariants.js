const emptyVariant = () => ({
  size: "",
  color: "",
  sku: "",
  stock: 0,
  is_active: true,
});

export const uniqueValues = (values) => [
  ...new Map(
    values
      .filter(Boolean)
      .map((value) => [value.trim().toLocaleLowerCase(), value.trim()]),
  ).values(),
];

export const variantKey = (variant) =>
  JSON.stringify([variant.size || "", variant.color || ""]);

const skuPart = (value) =>
  String(value || "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[đĐ]/g, "D")
    .replace(/[^a-zA-Z0-9]+/g, "-")
    .replace(/^-|-$/g, "")
    .toUpperCase() || "X";

const suggestedSku = (product, size, color) =>
  [
    product.id ? `P${product.id}` : skuPart(product.name).slice(0, 40),
    size && skuPart(size),
    color && skuPart(color),
  ]
    .filter(Boolean)
    .join("-")
    .slice(0, 100);

export const createProductForm = () => ({
  name: "",
  description: "",
  price: "",
  status: "active",
  has_size: true,
  has_color: true,
  variants: [],
  images: [],
});

export function buildVariants(product, sizes, colors) {
  const existing = new Map(
    product.variants.map((variant) => [variantKey(variant), variant]),
  );
  const usedSkus = new Set();
  return (product.has_size ? sizes : [""]).flatMap((size) =>
    (product.has_color ? colors : [""]).map((color) => {
      const previous = existing.get(variantKey({ size, color }));
      const variant = previous || {
        ...emptyVariant(),
        size,
        color,
        sku: suggestedSku(product, size, color),
      };
      let sku = variant.sku;
      let suffix = 2;
      while (usedSkus.has(sku.toLocaleLowerCase())) {
        const suffixText = `-${suffix++}`;
        sku = `${variant.sku.slice(0, 100 - suffixText.length)}${suffixText}`;
      }
      usedSkus.add(sku.toLocaleLowerCase());
      return { ...variant, size, color, sku };
    }),
  );
}
