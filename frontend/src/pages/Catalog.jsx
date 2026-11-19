import { useEffect, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { ArrowUpRight, Package, ChevronLeft, ChevronRight } from "lucide-react";
import { CatalogToolbar } from "../components/CatalogToolbar";
import { api } from "../lib/api";
import { money } from "../lib/money";
import { Notice, ProductImage } from "../components/StoreUI";

function ProductCard({ product }) {
  const inStock = product.variants.some((variant) => variant.stock > 0);
  const content = (
    <>
      <div className="product-photo">
        <ProductImage product={product} />
        {inStock ? (
          <ArrowUpRight size={20} />
        ) : (
          <span className="sold-out-label">Hết hàng</span>
        )}
      </div>
      <h3>{product.name}</h3>
      <strong>{money(product.price)}</strong>
    </>
  );
  return inStock ? (
    <Link className="product-card" to={"/san-pham/" + product.id}>
      {content}
    </Link>
  ) : (
    <article className="product-card sold-out">{content}</article>
  );
}

export function Catalog({ home = false }) {
  const [params, setParams] = useSearchParams();
  const [data, setData] = useState(null);
  const [error, setError] = useState("");
  const [categories, setCategories] = useState([]);
  const [categoriesError, setCategoriesError] = useState("");
  useEffect(() => {
    if (home) return undefined;
    let alive = true;
    setCategoriesError("");
    api("/categories")
      .then((result) => alive && setCategories(result.data))
      .catch((e) => alive && setCategoriesError(e.message));
    return () => {
      alive = false;
    };
  }, [home]);
  const query = home ? "" : params.toString();
  useEffect(() => {
    let alive = true;
    setData(null);
    setError("");
    api("/products?" + query)
      .then((d) => alive && setData(d))
      .catch((e) => alive && setError(e.message));
    return () => {
      alive = false;
    };
  }, [query]);
  return (
    <>
      <section
        id={home ? undefined : "catalog-list"}
        className={`catalog section${home ? " catalog-home" : " catalog-page"}`}
      >
        <div className="section-heading catalog-heading">
          <div className="catalog-heading-copy">
            {home && <p className="eyebrow">THE EVERYDAY EDIT</p>}
            <h2>
              {home ? "Thiết yếu, theo cách của bạn." : "Khám phá sản phẩm"}
            </h2>
          </div>
          {home && (
            <Link className="text-link" to="/san-pham">
              Xem tất cả <ArrowUpRight size={17} />
            </Link>
          )}
        </div>
        {!home && (
          <CatalogToolbar
            params={params}
            setParams={setParams}
            total={data?.total}
            categories={categories}
          />
        )}
        {!home && <Notice>{categoriesError}</Notice>}
        <Notice>{error}</Notice>
        {!data && !error ? (
          <p className="empty">Đang tải sản phẩm…</p>
        ) : data?.data.length ? (
          <>
            <div className="product-grid">
              {data.data.slice(0, home ? 4 : 12).map((product) => (
                <ProductCard key={product.id} product={product} />
              ))}
            </div>
            {!home && data.last_page > 1 && (
              <div className="pagination">
                <button
                  disabled={data.current_page === 1}
                  onClick={() =>
                    setParams({
                      ...Object.fromEntries(params),
                      page: data.current_page - 1,
                    })
                  }
                >
                  <ChevronLeft />
                </button>
                <span>
                  {data.current_page} / {data.last_page}
                </span>
                <button
                  disabled={data.current_page === data.last_page}
                  onClick={() =>
                    setParams({
                      ...Object.fromEntries(params),
                      page: data.current_page + 1,
                    })
                  }
                >
                  <ChevronRight />
                </button>
              </div>
            )}
          </>
        ) : (
          data && (
            <div className="empty">
              <Package size={30} />
              <h3>
                {params.size > 0
                  ? "Không tìm thấy sản phẩm phù hợp"
                  : "Bộ sưu tập đang được chuẩn bị"}
              </h3>
              <p>
                {params.size > 0
                  ? "Hãy thử thay đổi bộ lọc."
                  : "Những thiết kế mới sẽ sớm có mặt tại đây."}
              </p>
            </div>
          )
        )}
      </section>
    </>
  );
}
