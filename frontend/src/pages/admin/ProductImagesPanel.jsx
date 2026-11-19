import { Plus, Upload } from "lucide-react";
import { Field } from "../../components/StoreUI";

export function ProductImagesPanel({
  images,
  colors,
  onChange,
  uploading,
  onUpload,
}) {
  return (
    <section className="panel image-panel">
      <h3>Hình ảnh sản phẩm</h3>
      <p className="muted">
        Ảnh đầu tiên là ảnh đại diện. JPG, PNG, WebP; tối đa 5 MB/ảnh, 12
        ảnh/sản phẩm.
      </p>
      <label className="upload-box">
        <Upload size={25} />
        <b>{uploading ? "Đang tải ảnh…" : "Chọn ảnh từ máy"}</b>
        <input
          type="file"
          accept="image/jpeg,image/png,image/webp"
          multiple
          disabled={uploading}
          onChange={onUpload}
        />
      </label>
      {images.map((image, index) => (
        <div className="image-editor" key={index}>
          <img src={image.image_path} alt={"Ảnh " + (index + 1)} />
          <Field
            label={index === 0 ? "Ảnh đại diện" : "Ảnh " + (index + 1)}
            value={image.image_path}
            required
            onChange={(e) =>
              onChange(
                images.map((item, position) =>
                  position === index
                    ? { ...item, image_path: e.target.value }
                    : item,
                ),
              )
            }
          />
          {colors.length > 0 && (
            <label className="field">
              Màu của ảnh {index + 1}
              <select
                value={colors.includes(image.color) ? image.color : ""}
                onChange={(event) =>
                  onChange(
                    images.map((item, position) =>
                      position === index
                        ? { ...item, color: event.target.value || null }
                        : item,
                    ),
                  )
                }
              >
                <option value="">Ảnh chung</option>
                {colors.map((color) => (
                  <option key={color} value={color}>
                    {color}
                  </option>
                ))}
              </select>
            </label>
          )}
          <div className="actions">
            {index > 0 && (
              <button
                type="button"
                onClick={() =>
                  onChange([
                    image,
                    ...images.filter((_, position) => position !== index),
                  ])
                }
              >
                Đặt làm đại diện
              </button>
            )}
            <button
              type="button"
              onClick={() =>
                onChange(images.filter((_, position) => position !== index))
              }
            >
              Xóa ảnh
            </button>
          </div>
        </div>
      ))}
      <button
        className="text-link"
        type="button"
        disabled={images.length >= 12}
        onClick={() => onChange([...images, { image_path: "" }])}
      >
        <Plus size={16} /> Thêm ảnh bằng URL
      </button>
    </section>
  );
}
