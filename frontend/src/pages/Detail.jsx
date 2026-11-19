import { useContext, useEffect, useRef, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { ChevronLeft, Leaf, Minus, Plus } from "lucide-react";
import { api } from "../lib/api";
import { money } from "../lib/money";
import { Cart } from "../contexts/storeContexts";
import { Notice, ProductImage } from "../components/StoreUI";
import {
  imageIndexForColor,
  matchingVariant,
  quantityInput,
  committedQuantity,
} from "../lib/productSelection";

export function Detail() {
  const navigate = useNavigate();
  const { id } = useParams();
  const [product, setProduct] = useState(null);
  const [error, setError] = useState("");
  const [color, setColor] = useState("");
  const [size, setSize] = useState("");
  const [quantity, setQuantity] = useState("1");
  const [image, setImage] = useState(0);
  const { setCart } = useContext(Cart);
  const [cartMessage, setCartMessage] = useState("");
  const [pendingAction, setPendingAction] = useState(null);
  const sizeOptions = useRef(null);
  useEffect(() => {
    let active = true;
    setProduct(null);
    setPendingAction(null);
    setCartMessage("");
    setError("");
    setImage(0);
    setColor("");
    setSize("");
    setQuantity("1");
    api("/products/" + id)
      .then((product) => {
        if (!active) return;
        const first =
          product.variants.find((v) => v.stock > 0) || product.variants[0];
        const firstColor = product.has_color ? first?.color || "" : "";
        const sizes = [
          ...new Set(
            product.variants
              .filter(
                (v) =>
                  v.stock > 0 && (!product.has_color || v.color === firstColor),
              )
              .map((v) => v.size)
              .filter(Boolean),
          ),
        ];
        setColor(firstColor);
        setImage(imageIndexForColor(product.images, firstColor));
        setSize(sizes.length === 1 ? sizes[0] : "");
        setProduct(product);
      })
      .catch((e) => active && setError(e.message));
    return () => {
      active = false;
    };
  }, [id]);
  const colors = product
    ? [...new Set(product.variants.map((v) => v.color).filter(Boolean))]
    : [];
  const sizes = product
    ? [...new Set(product.variants.map((v) => v.size).filter(Boolean))].sort(
        (a, b) => {
          const order = ["XXS", "XS", "S", "M", "L", "XL", "XXL", "2XL", "3XL"];
          return order.includes(a) && order.includes(b)
            ? order.indexOf(a) - order.indexOf(b)
            : a.localeCompare(b, "vi", { numeric: true });
        },
      )
    : [];
  const onlyVariant =
    product?.variants.length === 1 ? product.variants[0] : null;
  const selected =
    onlyVariant || (product ? matchingVariant(product, color, size) : null);
  const stock = selected?.stock || 0;
  const colorInStock = selected
    ? stock > 0
    : product?.variants.some(
        (v) => v.stock > 0 && (!product.has_color || v.color === color),
      );
  const displayedImage = product?.images[image];
  function chooseColor(value) {
    setPendingAction(null);
    setCartMessage("");
    setColor(value);
    setImage(imageIndexForColor(product.images, value));
    const available = product.variants.filter(
      (v) => v.color === value && v.stock > 0,
    );
    if (!available.some((v) => v.size === size && v.stock > 0)) {
      const choices = [
        ...new Set(available.map((v) => v.size).filter(Boolean)),
      ];
      setSize(choices.length === 1 ? choices[0] : "");
    }
    setQuantity("1");
  }
  function purchase(action, variant = selected, requested = quantity) {
    if (!variant) {
      setPendingAction(action);
      setCartMessage("");
      sizeOptions.current?.querySelector("button:enabled")?.focus();
      return;
    }
    if (variant.stock <= 0) return;
    setPendingAction(null);
    const variantId = Number(variant.id);
    const count = Number(committedQuantity(requested, variant.stock));
    const item = { productId: Number(product.id), variantId, quantity: count };
    if (action === "checkout") {
      navigate("/thanh-toan", { state: { buyNowItem: item } });
      return;
    }
    setCart((items) => {
      const existing = items.find((item) => item.variantId === variantId);
      if (existing) {
        return items.map((item) =>
          item.variantId === variantId
            ? {
                ...item,
                quantity: Math.min(item.quantity + count, variant.stock),
              }
            : item,
        );
      }
      return [...items, item];
    });
    setCartMessage("Đã thêm sản phẩm vào giỏ hàng.");
  }
  return (
    <main className="section">
      <Link className="text-link" to="/san-pham">
        <ChevronLeft size={16} /> Tất cả sản phẩm
      </Link>
      <Notice>{error}</Notice>
      {product ? (
        <div className="detail">
          <div>
            <div className="detail-photo">
              {displayedImage ? (
                <img src={displayedImage.image_path} alt={product.name} />
              ) : image === -1 && product.images.length > 0 ? (
                <p className="empty">Chưa có ảnh cho màu {color}.</p>
              ) : (
                <ProductImage product={product} />
              )}
            </div>
            <div className="thumbnails">
              {product.images.map((im, i) => (
                <button
                  type="button"
                  key={im.id}
                  onClick={() => {
                    setImage(i);
                  }}
                  aria-label={"Xem ảnh " + (i + 1)}
                  aria-pressed={displayedImage === im}
                >
                  <img src={im.image_path} alt="" />
                </button>
              ))}
            </div>
          </div>
          <div>
            <p className="eyebrow">LUMIQ ESSENTIALS</p>
            <h1>{product.name}</h1>
            <h2>{money(product.price)}</h2>
            <p className="description">
              {product.description ||
                "Thiết kế tinh giản cho cuộc sống mỗi ngày."}
            </p>
            <div className="product-options">
              {!!product.has_color && colors.length > 0 && (
                <div className="product-option-row">
                  <span id="product-color-label" className="option-label">
                    Màu
                  </span>
                  {colors.length === 1 ? (
                    <span className="single-color">{colors[0]}</span>
                  ) : (
                    <div
                      className="option-buttons"
                      role="group"
                      aria-labelledby="product-color-label"
                    >
                      {colors.map((value) => (
                        <button
                          type="button"
                          className="option-button"
                          key={value}
                          aria-pressed={color === value}
                          onClick={() => chooseColor(value)}
                        >
                          {value}
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              )}
              {!!product.has_size && sizes.length > 0 && (
                <div className="product-option-row">
                  <span id="product-size-label" className="option-label">
                    Size
                  </span>
                  {onlyVariant ? (
                    <span className="single-color">{onlyVariant.size}</span>
                  ) : (
                    <div
                      className="option-buttons"
                      role="group"
                      aria-labelledby="product-size-label"
                      ref={sizeOptions}
                    >
                      {sizes.map((value) => {
                        const candidate = matchingVariant(
                          product,
                          color,
                          value,
                        );
                        return (
                          <button
                            type="button"
                            className="option-button size-button"
                            key={value}
                            aria-pressed={size === value}
                            disabled={!candidate || candidate.stock <= 0}
                            title={
                              !candidate || candidate.stock <= 0
                                ? "Hết hàng"
                                : undefined
                            }
                            onClick={() => {
                              setSize(value);
                              setQuantity("1");
                              if (pendingAction)
                                purchase(pendingAction, candidate, 1);
                            }}
                          >
                            {value}
                          </button>
                        );
                      })}
                    </div>
                  )}
                  {!selected && colorInStock && (
                    <p
                      className="selection-status size-selection-hint"
                      role="status"
                    >
                      {pendingAction === "checkout"
                        ? "Chọn size để sang thanh toán."
                        : pendingAction === "cart"
                          ? "Chọn size để thêm vào giỏ hàng."
                          : "Vui lòng chọn kích thước phù hợp."}
                    </p>
                  )}
                </div>
              )}
              <div className="product-option-row">
                <label className="option-label" htmlFor="product-quantity">
                  Số lượng
                </label>
                <div className="quantity-control">
                  <button
                    type="button"
                    aria-label="Giảm số lượng"
                    disabled={!stock || Number(quantity) <= 1}
                    onClick={() =>
                      setQuantity(
                        committedQuantity(Number(quantity) - 1, stock),
                      )
                    }
                  >
                    <Minus size={16} />
                  </button>
                  <input
                    id="product-quantity"
                    type="text"
                    inputMode="numeric"
                    pattern="[0-9]*"
                    autoComplete="off"
                    value={colorInStock ? quantity : "0"}
                    disabled={!stock}
                    onFocus={(e) => e.target.select()}
                    onChange={(e) =>
                      setQuantity(quantityInput(e.target.value, stock))
                    }
                    onBlur={() =>
                      setQuantity(committedQuantity(quantity, stock))
                    }
                  />
                  <button
                    type="button"
                    aria-label="Tăng số lượng"
                    disabled={!stock || Number(quantity) >= stock}
                    onClick={() =>
                      setQuantity(
                        committedQuantity(Number(quantity) + 1, stock),
                      )
                    }
                  >
                    <Plus size={16} />
                  </button>
                </div>
              </div>
              {(selected || !colorInStock) && (
                <p className="selection-status" role="status">
                  {stock > 0 ? `Còn ${stock} sản phẩm` : "Hết hàng"}
                </p>
              )}
            </div>
            <div className="detail-note">
              <Leaf size={20} /> Dễ kết hợp. Thoải mái mỗi ngày.
            </div>
            <button
              className="button cart-add-button"
              disabled={!colorInStock}
              onClick={() => purchase("cart")}
            >
              Thêm vào giỏ hàng
            </button>
            <button
              className="button secondary cart-add-button"
              type="button"
              disabled={!colorInStock}
              onClick={() => purchase("checkout")}
            >
              Thanh toán ngay
            </button>
            <p className="selection-status" role="status">
              {cartMessage}
            </p>
          </div>
        </div>
      ) : (
        !error && <p className="empty">Đang tải…</p>
      )}
    </main>
  );
}
