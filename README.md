# Thiệp Trường Giang & Mỹ Linh — chạy độc lập

Giao diện hiện tại được giữ từ bản đã tải về. Ảnh và nhạc dùng Cloudinary do bạn quản lý. Mã QR mừng cưới, font và trang trí được lưu trong dự án. Bản phát hành không gọi API/CDN của nền tảng mẫu, không có thành phần đăng nhập nền tảng, analytics, kiểm tra DevTools hay chuyển hướng chống xem mã.

## Chạy

Cần Node.js 18 trở lên; không cần cài thư viện.

```sh
cd truong-giang-my-linh-wedding
npm start
```

Mở `http://127.0.0.1:8010/`. Đổi cổng bằng `PORT=8011 npm start`. `npm start` chuẩn bị bản độc lập trước khi chạy server. `npm run build` cập nhật riêng các file phát hành và không tải bất cứ file nào từ Internet.

Giữ lại cả dự án để đưa lên hosting Node.js; không chỉ upload `dist` nếu cần link theo khách và API lời chúc. Đặt `SITE_URL=https://ten-mien-cua-ban` trong biến môi trường hoặc `.env` để có URL chia sẻ chính xác. Có thể đặt `HOST=0.0.0.0` khi hosting yêu cầu server lắng nghe trên mọi giao diện mạng.

## Nội dung và link khách

Sửa `source/invitation.json`, lưu rồi tải lại trang khi đang chạy server:

- `basicInfo`: cô dâu, chú rể và gia đình.
- `mainScreen`, `introMent`, `profile`, `endingPhoto`: nội dung và ảnh từng phần.
- `weddingDate`, `weddingInvitation.ceremonies`, `mainScreen.textV4.bottom.text`: ngày giờ cưới.
- `weddingLocation.locations`: địa chỉ và bản đồ.
- `gallery.images`: danh sách ảnh album.
- `account.groups`: tài khoản và QR mừng cưới.
- `backgroundMusic.customFileKey`: nhạc nền.
- `urlShare`: nội dung chia sẻ.
- `guestInvite`: tên khách mặc định.

Link cá nhân hỗ trợ `/?guest=Anh%20Nam` hoặc `/?Anh%20Nam`. Không có tên trên URL thì dùng tên khách mặc định. Dùng `encodeURIComponent(tenKhach)` để tạo phần tên trên link.

Ảnh và nhạc hiện dùng link gốc trong tài khoản Cloudinary `dvglujyon`. Khi hiển thị, ảnh JPEG/WebP được tự tối ưu bằng `c_limit`, `f_auto`, `q_auto`, tối đa 1200px theo màn hình; ảnh gốc trong cấu hình không bị thay đổi. QR PNG và ảnh crop để chia sẻ giữ nguyên. Có kết nối sớm tới CDN, thumbnail tải trễ và nhạc chỉ tải trước metadata trước khi phát. File trong `dist/media/couple/` được giữ làm bản sao dự phòng, không được dùng thay link Cloudinary. Bạn vẫn có thể thêm file local bằng đường dẫn `/media/photos/anh-bia.jpg`; không dùng đường dẫn ổ đĩa `/Users/...`.

## Lời chúc

Form và giao diện sổ lưu bút gọi `/api/wishes`. Server dùng Cloudflare D1 khi có `WISHES_WORKER_URL` và `WISHES_WORKER_TOKEN`. Cấu hình đã có trên Supabase vẫn dùng được khi không đặt hai biến Worker.

### Thử lời chúc trên máy

Mở một terminal tại thư mục gốc để tạo bảng và chạy Worker cục bộ ở cổng 8787.

```sh
npx wrangler@4 d1 execute DB --local --persist-to .wrangler/wishes-local --file cloudflare/schema.sql --config cloudflare/wrangler.toml
npx wrangler@4 dev --local --ip 127.0.0.1 --port 8787 --persist-to .wrangler/wishes-local --var WISHES_WORKER_TOKEN:local-test-only --config cloudflare/wrangler.toml
```

Giữ terminal đó chạy. Mở terminal thứ hai để chạy thiệp ở cổng 8011.

```sh
WISHES_WORKER_URL=http://127.0.0.1:8787 WISHES_WORKER_TOKEN=local-test-only PORT=8011 npm run dev
```

Mở `http://127.0.0.1:8011/` và gửi lời chúc. Dữ liệu thử được lưu trong `.wrangler/wishes-local` và có thể đọc lại sau khi khởi động lại. Hai lệnh local dùng chung giá trị token thử.

### Tạo kho D1 mới

Đăng nhập Wrangler bằng tài khoản Cloudflare Workers Free rồi chạy các lệnh từ thư mục gốc của dự án. Lệnh deploy tạo Worker và cơ sở dữ liệu D1 mới nếu chưa có. Lệnh SQL tạo bảng rỗng.

```sh
npx wrangler@4 login
npx wrangler@4 deploy --config cloudflare/wrangler.toml
npx wrangler@4 d1 execute DB --remote --file cloudflare/schema.sql --config cloudflare/wrangler.toml
npx wrangler@4 secret put WISHES_WORKER_TOKEN --config cloudflare/wrangler.toml
```

Dùng một chuỗi ngẫu nhiên tạo bằng `openssl rand -hex 32` cho secret của Worker. Đặt cùng giá trị trong biến `WISHES_WORKER_TOKEN` trên hosting Node.js và đặt `WISHES_WORKER_URL` thành địa chỉ HTTPS mà Wrangler in sau khi deploy. Khi chạy local, đặt hai biến trong `.env` theo `.env.example`. Triển khai lại hoặc khởi động lại server sau khi đổi biến môi trường.

Giữ khóa trong biến môi trường phía máy chủ. Nếu tiếp tục dùng Supabase, đặt `SUPABASE_URL` và `SUPABASE_SECRET_KEY` riêng trên hosting. Với dự án Supabase mới, chạy `supabase/wishes.sql` trong SQL Editor. Thiếu cấu hình hoặc dịch vụ lưu bị lỗi thì phần gửi/tải lời chúc báo lỗi, còn nội dung thiệp, ảnh và nhạc vẫn hoạt động. RSVP hiện chưa có dịch vụ lưu.

Google Maps vẫn cần Internet để hiển thị bản đồ. Tiện ích tạo QR link/ngân hàng trong thư viện có thể dùng QRServer/VietQR. Ảnh QR mừng cưới được phục vụ từ `dist/media/qr/`. Các dịch vụ trên không phải nền tảng mẫu.

Máy chủ nén gzip HTML/JS/CSS và hỗ trợ ETag để trình duyệt tái sử dụng file không đổi. HTML theo khách không được cache dùng chung. CSP chỉ cho phép CDN Cloudinary của bạn cùng các dịch vụ bản đồ/QR đã khai báo; không mở lại kết nối tới nền tảng mẫu.

## Sao lưu và kiểm tra

```sh
npm run check
npm test
npm run backup
```

Bản sao lưu trước khi tách nằm tại `backups/before-independence.tar.gz`. Lệnh backup tạo file mới theo thời gian, không ghi đè bản cũ và không đưa `.env` vào gói. Sao lưu riêng cấu hình bí mật và dữ liệu lời chúc. Lưu gói backup trên ổ đĩa khác hoặc trên dịch vụ lưu trữ của bạn.

`scripts/download.py` đã được vô hiệu hóa: chạy nhầm không thể tải mẫu cũ đè lên thiệp. `source/original.html`, `source/download-report.json` và `source/extra-urls.json` chỉ giữ lịch sử nguồn mẫu; server chỉ phục vụ `dist`, không phục vụ các file này.

Các gói JavaScript giao diện vẫn là mã đã biên dịch từ bản mẫu Mộng Mer, không phải source React/Next.js gốc. Việc tách này loại bỏ phụ thuộc vận hành vào họ; các sửa giao diện lớn về sau nên chuyển dần sang source ứng dụng tự quản. Không cần truy cập tài khoản nền tảng mẫu để chạy dự án.
