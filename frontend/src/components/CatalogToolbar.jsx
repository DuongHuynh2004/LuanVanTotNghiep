import { useEffect, useRef, useState } from "react";
import { ArrowUpDown, SlidersHorizontal, X } from "lucide-react";
import { api } from "../lib/api";
import { groupCatalogSizes, sizeKey } from "../lib/catalogSizes";
import "./CatalogToolbar.css";

const filterKeys = ["category_id", "size", "color", "in_stock"];

function FilterGroup({ title, options, value, onChange }) {
  if (!options.length) return null;
  return (
    <fieldset>
      <legend>{title}</legend>
      <div className="filter-choices">
        {options.map(([id, label]) => (
          <button
            key={id}
            type="button"
            aria-pressed={value === id}
            onClick={() => onChange(value === id ? "" : id)}
          >
            {label}
          </button>
        ))}
      </div>
    </fieldset>
  );
}

export function CatalogToolbar({ params, setParams, total, categories }) {
  const panel = useRef(null);
  const [draft, setDraft] = useState({});
  const [options, setOptions] = useState({ size_options: [], colors: [] });
  const [error, setError] = useState("");
  useEffect(() => {
    let active = true;
    api("/catalog/options")
      .then((data) => active && setOptions(data))
      .catch((err) => active && setError(err.message));
    return () => {
      active = false;
    };
  }, []);

  function update(changes) {
    const next = new URLSearchParams(params);
    next.delete("page");
    for (const [key, value] of Object.entries(changes)) {
      if (value) next.set(key, value);
      else next.delete(key);
    }
    setParams(next);
  }
  function openFilters() {
    setDraft(
      Object.fromEntries(filterKeys.map((key) => [key, params.get(key) || ""])),
    );
    panel.current.showModal();
  }
  const count = filterKeys.filter((key) => params.get(key)).length;
  const setFilter = (key, value) =>
    setDraft((previous) => ({ ...previous, [key]: value }));
  const sizeGroups = groupCatalogSizes(options.size_options, draft.category_id);
  function chooseCategory(category) {
    const available = groupCatalogSizes(options.size_options, category);
    setDraft((previous) => ({
      ...previous,
      category_id: category,
      size: available.some((group) =>
        group.sizes.some(
          (size) => sizeKey(size.value) === sizeKey(previous.size),
        ),
      )
        ? previous.size
        : "",
    }));
  }
  return (
    <div className="catalog-controls">
      <span aria-live="polite">
        {total == null ? "Đang tải…" : `Kết quả: ${total} sản phẩm`}
        {params.get("q") && ` cho “${params.get("q")}”`}
      </span>
      <div className="catalog-actions">
        <label className="catalog-sort">
          <ArrowUpDown size={17} aria-hidden="true" />
          <select
            aria-label="Sắp xếp theo"
            value={
              ["price_asc", "price_desc"].includes(params.get("sort"))
                ? params.get("sort")
                : ""
            }
            onChange={(e) => update({ sort: e.target.value })}
          >
            <option value="" hidden disabled>
              Sắp xếp theo
            </option>
            <option value="price_asc">Giá từ thấp đến cao</option>
            <option value="price_desc">Giá từ cao đến thấp</option>
          </select>
        </label>
        <button
          type="button"
          className="catalog-filter-trigger"
          aria-haspopup="dialog"
          onClick={openFilters}
        >
          <SlidersHorizontal size={17} /> Bộ lọc{count > 0 && ` (${count})`}
        </button>
      </div>
      <dialog
        ref={panel}
        aria-labelledby="catalog-filter-title"
        className="catalog-filter-panel"
      >
        <form
          onSubmit={(event) => {
            event.preventDefault();
            update(draft);
            panel.current.close();
          }}
        >
          <div className="filter-heading">
            <h2 id="catalog-filter-title">Bộ lọc</h2>
            <button
              type="button"
              aria-label="Đóng bộ lọc"
              onClick={() => panel.current.close()}
            >
              <X />
            </button>
          </div>
          <div className="filter-fields">
            <FilterGroup
              title="Danh mục"
              options={categories.map((item) => [String(item.id), item.name])}
              value={draft.category_id}
              onChange={chooseCategory}
            />
            {sizeGroups.length > 0 && (
              <fieldset className="catalog-size-section">
                <legend>Kích thước</legend>
                {sizeGroups.map((group) => (
                  <div
                    key={group.id}
                    className="catalog-size-group"
                    role="group"
                    aria-label={group.title}
                  >
                    <h3>{group.title}</h3>
                    <div className="filter-choices">
                      {group.sizes.map(({ value, label }) => {
                        const selected = sizeKey(draft.size) === sizeKey(value);
                        return (
                          <button
                            key={value}
                            type="button"
                            aria-pressed={selected}
                            onClick={() =>
                              setDraft((previous) => ({
                                ...previous,
                                size: selected ? "" : value,
                                category_id:
                                  group.category || previous.category_id,
                              }))
                            }
                          >
                            {label}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                ))}
              </fieldset>
            )}
            <FilterGroup
              title="Màu sắc"
              options={options.colors.map((v) => [v, v])}
              value={draft.color}
              onChange={(v) => setFilter("color", v)}
            />
            {error && <p role="alert">{error}</p>}
            <label className="filter-stock">
              <input
                type="checkbox"
                checked={draft.in_stock === "1"}
                onChange={(e) =>
                  setFilter("in_stock", e.target.checked ? "1" : "")
                }
              />{" "}
              Chỉ hiện sản phẩm còn hàng
            </label>
          </div>
          <div className="filter-footer">
            <button
              type="button"
              onClick={() =>
                setDraft(Object.fromEntries(filterKeys.map((key) => [key, ""])))
              }
            >
              Xóa bộ lọc
            </button>
            <button type="submit">Xem kết quả</button>
          </div>
        </form>
      </dialog>
    </div>
  );
}
