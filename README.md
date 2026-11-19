# LUMIQ Store

LUMIQ là website bán hàng thời trang bằng tiếng Việt. Giao diện được xây dựng
bằng React, Vite và React Router; backend dùng Laravel, PHP và MySQL. Website
bao gồm trang cửa hàng, tài khoản khách hàng, thanh toán COD hoặc chuyển khoản và khu vực quản trị.

## Yêu cầu

- Windows với WampServer (hoặc môi trường tương đương), MySQL và phpMyAdmin.
- PHP 8.3 trở lên và Composer.
- Node.js và npm.
- Database MySQL `lumiq` cùng schema cửa hàng đã được cung cấp.
- Kết nối Internet để tải font, ảnh Unsplash và các dịch vụ bản đồ bên ngoài.

## Cài đặt lần đầu

### 1. Cấu hình Laravel

Các lệnh bên dưới giả sử bạn mở PowerShell tại thư mục gốc của dự án:

```powershell
cd .\backend
composer install
if (-not (Test-Path .env)) { Copy-Item .env.example .env }
php artisan key:generate
```

Chỉ chạy `key:generate` khi cài mới. Nếu đã có `backend/.env`, giữ nguyên
`APP_KEY`; không tạo khóa mới trên cửa hàng đang hoạt động.

Mở `backend/.env`, điền thông tin MySQL của máy. Ví dụ cấu hình mặc định cho
WampServer cục bộ:

```dotenv
APP_URL=http://127.0.0.1:8000
DB_CONNECTION=mysql
DB_HOST=127.0.0.1
DB_PORT=3306
DB_DATABASE=lumiq
DB_USERNAME=root
DB_PASSWORD=
```

File dump đầy đủ nằm tại [`backend/database/lumiq.sql`](backend/database/lumiq.sql).
Nếu database cũ chưa có cột `product_images.color`, chạy
[`add_product_image_color.sql`](backend/database/add_product_image_color.sql) trong database của cửa hàng.
Đảm bảo MySQL đang chạy và database `lumiq` đã có schema cửa hàng. Không chạy
`php artisan migrate`, `migrate:fresh`, `db:wipe` hoặc seed dữ liệu mẫu: dự án
dùng schema MySQL có sẵn, không dùng migration Laravel để tạo/cập nhật dữ liệu.

Nếu database chưa có các bảng đơn hàng, thanh toán và khuyến mãi, hãy chọn đúng
database `lumiq` trong phpMyAdmin, sau đó nhập
[`backend/database/create_orders.sql`](backend/database/create_orders.sql).
File này tạo các bảng thương mại còn thiếu nhưng **không nâng cấp cột của bảng
đã tồn tại**. Sao lưu database trước khi thay đổi schema và không nhập lại file
dump đầy đủ nếu mục đích chỉ là cập nhật ứng dụng.

Tạo liên kết ảnh upload và xóa cache cấu hình:

```powershell
php artisan storage:link
php artisan config:clear
```

### 2. Cài đặt frontend

Mở cửa sổ PowerShell khác:

```powershell
cd .\frontend
npm ci
```

## Chạy ứng dụng khi phát triển

Chạy Laravel tại `backend`:

```powershell
cd .\backend
php artisan serve --host=127.0.0.1 --port=8000
```

Chạy Vite tại `frontend` ở một cửa sổ khác:

```powershell
cd .\frontend
npm run dev
```

Mở <http://127.0.0.1:5173>. Vite proxy các đường dẫn `/api` và `/storage` tới
Laravel trên cổng 8000 để session và CSRF hoạt động cùng origin.

## Chạy bản build qua Laravel hoặc WampServer

Từ thư mục `frontend`, tạo và publish bản build:

```powershell
npm run build
```

Lệnh này build React vào `frontend/dist` rồi chép ứng dụng vào
`backend/public/app`. Laravel phục vụ bản này tại <http://127.0.0.1:8000> khi
chạy `php artisan serve`, hoặc qua VirtualHost Apache.

Để chạy bằng Apache của WampServer:

1. Tạo VirtualHost trỏ DocumentRoot tới
   `đường-dẫn-tới-project/backend/public`.
2. Bật `rewrite_module` và cho phép `.htaccess` bằng `AllowOverride All`.
3. Đặt `APP_URL` trong `backend/.env` đúng URL VirtualHost rồi chạy
   `php artisan config:clear`.
4. Khởi động lại Apache và mở URL VirtualHost.

Không trỏ DocumentRoot vào thư mục gốc dự án hoặc `backend`; các thư mục này có
file cấu hình và mã nguồn không dành để public trực tiếp.

## Tạo tài khoản quản trị

Đăng ký tài khoản tại `/dang-ky`, xác minh email nếu được yêu cầu, rồi cấp quyền
admin cho email đó:

```powershell
cd .\backend
php artisan lumiq:admin ten@email.com
```

Đăng xuất, đăng nhập lại và mở `/admin`. Không có tài khoản hoặc mật khẩu admin
mặc định. Endpoint đăng ký công khai chỉ tạo tài khoản khách hàng.

## Cấu hình email xác minh

Đăng ký và đặt lại mật khẩu sử dụng mã OTP qua email. Cấu hình SMTP trong
`backend/.env` theo các biến `MAIL_*` ở `.env.example`. Với Gmail, cần bật xác
minh 2 bước và tạo App Password; điền App Password vào `MAIL_PASSWORD`, không
đưa mật khẩu vào mã nguồn hoặc chat.

Sau khi cập nhật cấu hình:

```powershell
cd .\backend
php artisan config:clear
```

Tài khoản mới cần xác minh trước khi đăng nhập. Tài khoản cũ chưa có
`email_verified_at` cũng cần xác minh qua `/xac-minh-email`.

## Giao hàng theo địa chỉ

Khách nhập địa chỉ và kiểm tra địa chỉ tìm được cùng phí giao trước khi đặt hàng.
LUMIQ tính phí theo tuyến đường ô tô từ kho ở 801/2 Phạm Thế Hiển, TP. Hồ Chí Minh.
Mức mặc định là 5.000 đồng/km, làm tròn lên từng km và giao trong phạm vi 40 km.

Các thiết lập nằm trong `backend/config/services.php` và có thể ghi đè trong
`backend/.env`:

```dotenv
STORE_ORIGIN_ADDRESS="801/2 Phạm Thế Hiển, Phường Chánh Hưng, Thành phố Hồ Chí Minh, Việt Nam"
DELIVERY_MAX_DISTANCE_KM=40
OSRM_ROUTING_URL=https://router.project-osrm.org/route/v1/driving
SHIPPING_RATE_PER_KM=5000
```

Máy chủ dùng Photon để tìm địa chỉ và OSRM để tính đường đi. Nếu chưa tra được tuyến, khách có thể chỉnh địa chỉ hoặc thử lại.

## Chức năng chính

Sau khi có schema cửa hàng, nhập [after_sales.sql](backend/database/after_sales.sql)
vào cùng database để tạo bảng đối soát và đổi/trả (cả khi cài mới từ dump).
Tại Quản trị → Thanh toán, nhập tài khoản ngân hàng thực của cửa hàng để bật
chuyển khoản. Mỗi đơn lưu riêng tài khoản nhận tại thời điểm đặt.
Admin đối chiếu sao kê hoặc tiền COD thực nhận trước khi xác nhận thanh toán.
Hoàn tất đơn sẽ phát hành hóa đơn nội bộ.

Trong chi tiết đơn đã hoàn tất và thu tiền, khách có thể yêu cầu trả từng món
hoặc đổi sang size/màu khác của cùng sản phẩm. Admin duyệt, xác nhận nhận hàng,
rồi ghi mã hoàn tiền hoặc mã giao hàng đổi. Tiền hoàn tính trên tiền hàng sau
giảm giá, không gồm phí giao ban đầu. Chỉ nhập lại hàng khi admin đánh dấu
đủ điều kiện bán. Hóa đơn hiển thị các khoản hoàn bên cạnh tổng đơn gốc.

- Trang chủ, bộ sưu tập, tìm kiếm/lọc sản phẩm, chi tiết sản phẩm, giỏ hàng và
  thanh toán COD hoặc chuyển khoản.
- Trang Giới thiệu, Liên hệ và Chính sách bảo mật.
- Đăng ký, đăng nhập, OTP email, hồ sơ cá nhân, đổi mật khẩu và lịch sử đơn.
- Quản trị sản phẩm, biến thể/size/màu/SKU/tồn kho, ảnh, danh mục và khách hàng.
- Quản lý đơn hàng, thanh toán, phiếu nội bộ và mã khuyến mãi.
- Dashboard tồn kho và doanh thu theo khoảng thời gian.

Các phiếu trong hệ thống là chứng từ nội bộ, **không phải hóa đơn VAT**. Trạng
thái thanh toán và trạng thái xử lý đơn được quản lý riêng. Đơn hoàn tất tạo
phiếu cuối; khi đặt đơn, hệ thống tạo biên nhận đặt hàng.

## Kiểm thử và định dạng

Backend:

```powershell
cd .\backend
php scripts/test-isolated.php
```

Script dùng kết nối MySQL trong `backend/.env` để tạo database tạm, sao chép
cấu trúc bảng, chạy PHPUnit và xóa database tạm. Tài khoản MySQL trên máy
phát triển cần có quyền tạo và xóa database.

Frontend:

```powershell
cd .\frontend
npm test
npx prettier --check src tests vite.config.js
npm run build
```

`npm run build` cũng publish bản frontend vào `backend/public/app`.

## Cấu trúc dự án

```text
frontend/
  src/
    components/       Thành phần dùng chung của cửa hàng
    pages/            Trang cửa hàng, tài khoản và thanh toán
    pages/admin/      Khung giao diện và các trang quản trị
    contexts/         Context đăng nhập và giỏ hàng
    lib/              Hàm gọi API, xử lý giỏ hàng và chọn biến thể
    styles/global.css Nạp CSS theo thứ tự, các file bên cạnh chia theo giao diện
    App.jsx           Khai báo URL và quyền truy cập các trang
    main.jsx          Điểm khởi chạy React
  tests/              Kiểm thử frontend
backend/
  app/                Controller, model, middleware và service
  config/             Cấu hình Laravel, gồm dịch vụ giao hàng
  database/           Bản dump MySQL và script tạo bảng thương mại
  routes/web.php      API và fallback phục vụ React
  tests/              Kiểm thử PHP
  public/app/         Bản React đã build và publish
```

Ảnh sản phẩm upload được lưu trong `backend/storage/app/public/products`; URL
`/storage/...` cần symbolic link/junction do `php artisan storage:link` tạo.
Không đưa `backend/.env`, khóa SMTP hoặc thông tin nhạy cảm vào repository.

Để lần theo một thao tác, bắt đầu ở trang React trong `frontend/src/pages`.
Hàm `api()` trong `lib/api.js` gửi request tới route trong
`backend/routes/web.php`. Ví dụ, khi khách đặt hàng, `Checkout.jsx` gửi giỏ
hàng tới `CheckoutController::store`. Controller lấy phí giao từ
`RouteDistanceService`, kiểm tra mã qua `PromotionService`, rồi ghi đơn và
trừ tồn kho trong cùng một transaction. Khi sửa cách tạo biến thể ở trang
quản trị, xem `pages/admin/productVariants.js` và các test trong `frontend/tests`.
