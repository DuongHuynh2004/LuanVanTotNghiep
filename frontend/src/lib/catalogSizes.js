const clothingOrder = [
  "XXS",
  "XS",
  "S",
  "M",
  "L",
  "XL",
  "XXL",
  "2XL",
  "XXXL",
  "3XL",
  "4XL",
  "5XL",
];

export function sizeKey(size = "") {
  const key = size.trim().toUpperCase();
  return /^FREE[\s-]*SIZE$/.test(key) ? "FREESIZE" : key;
}

export function groupCatalogSizes(rows, categoryId) {
  const groups = new Map();
  for (const row of rows) {
    const category = String(row.category_id ?? "");
    if (categoryId && category !== categoryId) continue;
    const key = sizeKey(row.size);
    if (!key) continue;
    const numeric = /^\d+(?:[.,]\d+)?$/.test(key);
    if (numeric && row.category?.trim().toLocaleLowerCase("vi") !== "phụ kiện")
      continue;
    const free = key === "FREESIZE";
    const id = numeric ? "number-" + category : free ? "free" : "letter";
    if (!groups.has(id)) {
      groups.set(id, {
        id,
        title: numeric ? "Phụ kiện size số" : free ? "Một cỡ" : "Cỡ chữ",
        category: numeric ? category : "",
        sizes: new Map(),
      });
    }
    const group = groups.get(id);
    group.sizes.set(key, {
      value: row.size,
      label: free ? "Một cỡ (Free size)" : key,
    });
  }
  return [...groups.values()]
    .sort((a, b) => {
      const rank = (group) =>
        group.id === "letter" ? 0 : group.id === "free" ? 2 : 1;
      return rank(a) - rank(b) || a.title.localeCompare(b.title, "vi");
    })
    .map((group) => ({
      ...group,
      sizes: [...group.sizes.values()].sort((a, b) => {
        const rank = (size) =>
          clothingOrder.includes(size)
            ? clothingOrder.indexOf(size)
            : clothingOrder.length;
        return (
          rank(a.label) - rank(b.label) ||
          a.label.localeCompare(b.label, "vi", { numeric: true })
        );
      }),
    }));
}
