# Văn Minh · Hệ thống thiết kế web

**Phiên bản 1.0 · 23/12/2026 · Giao diện sáng · Tiếng Việt**

> **Vàng để nhận diện, xanh để điều hướng, trắng để đọc.** Với trang mới kết hợp vận tải và bưu chính, dùng đầu trang xanh đậm, ảnh chủ đạo có xe vàng, khối tác vụ trắng và một nút vàng chữ tối. Với sản phẩm chuyên bán vé, đảo đầu trang sang vàng và dùng nút xanh trong thanh điều hướng.

Tài liệu dành cho thiết kế và lập trình giao diện. Mục 1 ghi nhận website hiện tại. Mục 2–8 là quy chuẩn đề xuất cho dự án mới. Phụ lục liệt kê tài nguyên tham chiếu. Đây là bản phân tích độc lập, chưa phải bộ quy chuẩn thương hiệu chính thức.

## 1. Hai website đang dùng màu thế nào?

Đối chiếu [Xe khách Văn Minh](https://vanminh76.vn/) và [Bưu chính Văn Minh](https://buuchinhvanminh.vn/) trong Chrome ở chiều rộng 1.363 px. Đọc kiểu hiển thị sau khi trình duyệt áp CSS, xem giao diện, kiểm kê nguồn ảnh và kiểm tra lại sau khi cuộn cuối trang. Phạm vi gồm hai trang chủ tại thời điểm khảo sát. Các trang con, mọi biến thể srcset, trạng thái đăng nhập và màn hình điện thoại chưa được kiểm chứng.

| Thành phần | Xe khách | Bưu chính |
|---|---|---|
| Đầu trang | Vàng chuyển sắc, logo trái, chữ tối, mục hiện tại xanh có gạch chân | Xanh #0C7D41, chữ trắng, mục hiện tại đậm hơn |
| Nút bên phải | Đặt vé ngay, nền #00923F chữ trắng, 144 × 34 px | Đăng ký / Đăng nhập, nền #FEE800 chữ đen, 228 × 34 px |
| Banner | Xe khách vàng, địa danh, chữ đỏ, nền vàng nhạt dần | Xe tải vàng, nhân viên cầm kiện hàng, nền vàng ấm, nhãn đỏ |
| Tác vụ | Ba trường trên nền trắng, viền #00923F dày 2 px. Tìm vé xe nền #FFF300 chữ đen | Năm tab tiện ích. Tab hiện tại nền #0C7D41 chữ trắng, tab khác nền xám sáng |
| Tiêu đề khối | Xanh #0C7D41, 25 px, đậm 700, căn giữa và gạch ngắn | Cùng kiểu. Khối kêu gọi tạo đơn dùng chữ trắng |
| Thẻ | Ảnh địa danh, tên tuyến trên ảnh, giá và thời lượng ở phần trắng | Biểu tượng nét xanh, tiêu đề tối, mô tả trái, liên kết xanh phía dưới |
| Chân trang | Xanh #0C7D41 với độ đục khoảng 98%, dải bản quyền #212D33 | Cả hai phần #212D33 |

**Vì sao nhìn vào thấy vàng trước?** Trên trang xe khách, riêng đầu trang cao 118 px và banner cao 273 px đã tạo hai mảng vàng liền nhau. Trang bưu chính dùng cùng hình ảnh xe vàng và logo vàng, nhưng đầu trang và tab là xanh. Cả hai đều để nền trắng bao quanh phần lớn nội dung. Màu xuất hiện nhiều trong từng nút nhỏ chưa chắc chiếm nhiều diện tích.

### Chi tiết đo được để dựng lại

- Khung nội dung 1.230 px, banner hiển thị khoảng 1.230 × 273 px, cách đầu trang 10 px. Tỷ lệ gốc gần 4,51:1 ở cả hai trang.
- Đầu trang xe khách dùng nền tuyến tính #FFFA7B ở 0%, #FFF500 ở 40%, #FFF300 ở 80%, phủ thêm các lớp sáng, đỏ và tối dạng tròn. CSS bên dưới giản lược các lớp này.
- Khối tìm vé 1.230 × 160 px, bo 20 px. Trường ngày cao 52 px, bo 12 px. Nút tìm vé 218 × 50 px, chữ 16 px đậm 700, nằm giữa và đè lên cạnh dưới khoảng nửa nút.
- Danh sách văn phòng dùng thẻ bo 14 px, chữ #0F172A, nút bản đồ #16A34A. Một số vùng xe khách dùng vàng rgba(255, 240, 0, 0.094) trên trắng.
- Cả hai khai báo “SVN Gotham” đầu tiên, tiếp theo là system-ui, -apple-system, Segoe UI, Roboto, Arial, sans-serif. Menu xe khách 12,8 px viết hoa, menu bưu chính 17,6 px. Đây là khai báo CSS, chưa xác minh tệp font thực tế trên mọi thiết bị.
- Đỏ nổi bật trong hình quảng bá. Nút liên hệ có cả đỏ #E60808 và xanh dương #2196F3. Không suy ra màu chuẩn của logo từ các nút tiện ích.

## 2. Phân bổ màu cho dự án mới

Chọn **một** cấu hình theo tác vụ ưu tiên. Tỷ lệ dưới đây là mục tiêu thiết kế cho diện tích nền và bề mặt giao diện, loại trừ ảnh, video và chữ. Đây là tỷ lệ đề xuất, chưa đo diện tích pixel của website gốc.

| Màn hình | Trắng và xám sáng | Vàng kể cả nền nhạt | Xanh | Than đậm | Cách bố trí |
|---|---:|---:|---:|---:|---|
| Trang chủ kết hợp | 70% | 12% | 13% | 5% | Đầu xanh, CTA vàng, chân than |
| Trang bán vé | 65% | 22% | 8% | 5% | Đầu vàng, nền tuyến kem, viền xanh |
| Tra cứu, tạo đơn | 82% | 4% | 10% | 4% | Nền trắng, tab xanh, nút gửi vàng |
| Quản trị, bảng dữ liệu | 88% | 2% | 7% | 3% | Vàng ở hành động chính, xanh ở điều hướng |

Nếu banner đã phủ vàng toàn chiều ngang, giữ vùng ngay dưới trắng. Khi cần thêm nhận diện, ưu tiên ảnh phương tiện hoặc đường nhấn nhỏ. Không tô vàng toàn bộ thẻ, bảng hay nhiều nút cạnh nhau. Màu trạng thái chỉ xuất hiện ở vị trí có dữ liệu tương ứng.

### Bảng màu theo vai trò

| Vai trò | HEX | Cách dùng | Nguồn |
|---|---|---|---|
| Vàng chính | #FFF300 | Nút tác vụ nổi bật, đầu trang xe khách | Xe khách |
| Vàng bưu chính | #FEE800 | Thay vàng chính khi dùng giao diện bưu chính | Bưu chính |
| Vàng nhạt | #FFFDE7 | Nền xen kẽ, hàng được chọn kèm dấu tích | Đề xuất |
| Xanh chính | #0C7D41 | Đầu trang, tiêu đề, nền tab, nút thường | Cả hai |
| Xanh tươi | #00923F | Viền đặc trưng, icon, gạch nhấn | Xe khách |
| Xanh đậm | #166534 | Liên kết, hover xanh, vòng focus nền sáng | Đề xuất |
| Than | #212D33 | Chân trang, nền thông tin cuối | Cả hai |
| Mực / chữ phụ | #15241C / #52616B | Nội dung và chú thích | Đề xuất |
| Bề mặt / nền | #FFFFFF / #F6F8F7 | Thẻ và trang nghiệp vụ | Đề xuất |
| Đường chia / viền nhập | #DEE5E0 / #78858C | Phân nhóm nhẹ / ranh giới điều khiển | Đề xuất |

Chỉ chọn một vàng cho các nút trong cùng sản phẩm. Trên nền vàng dùng chữ mực, trên xanh đậm dùng trắng. Đỏ quảng bá chỉ nằm trong vùng hình ảnh. Trong luồng giao dịch, dành đỏ cho lỗi và hành động nguy hiểm.

### Tương phản đã tính theo sRGB

| Chữ | Nền | Tỷ lệ | Quyết định cho chữ nhỏ |
|---|---|---:|---|
| #15241C | #FFF300 | 13,89:1 | Dùng |
| #15241C | #FEE800 | 12,88:1 | Dùng |
| #FFFFFF | #0C7D41 | 5,22:1 | Dùng |
| #52616B | #FFFFFF | 6,40:1 | Dùng |
| #FFFFFF | #00923F | 4,05:1 | Đổi nền thành #0C7D41 |
| #0C7D41 | #FFF300 | 4,49:1 | Đổi chữ thành #166534, đạt 6,14:1 |
| #FFFFFF | #FFF300 | 1,16:1 | Tránh |

Mục tiêu tối thiểu 4,5:1 cho chữ thường và 3:1 cho chữ lớn, biểu tượng chức năng và ranh giới cần nhìn rõ. Với ảnh hoặc lớp trong suốt, kiểm tra trên nền đã kết hợp ở điểm khó đọc nhất.

## 3. Kiểu chữ và bố cục

Dùng SVN Gotham khi có quyền sử dụng webfont và đủ dấu tiếng Việt. Phương án thay thế là Be Vietnam Pro hoặc system-ui. Kiểm thử bằng “Đổi điểm đón”, “Ước tính cước phí”, “Nghệ An – Hà Tĩnh” và “1.250.000 ₫”. Tránh cắt dấu do đặt chiều cao cố định.

| Cấp | Máy tính, cỡ / dòng | Điện thoại | Độ đậm |
|---|---|---|---:|
| H1 | 40 / 50 | 28 / 36 | 700 |
| H2 mục | 26 / 36 | 22 / 30 | 700 |
| H3 thẻ | 18 / 26 | 17 / 24 | 700 |
| Nội dung, ô nhập | 16 / 26 | 16 / 24 | 400 |
| Menu, nút | 16 / 24 | 15 / 22 | 600–700 |
| Nhãn, ghi chú | 14 / 20 | 14 / 20 | 500–600 |

Kích thước tính bằng px, triển khai bằng rem. Trang giới thiệu dùng H2 xanh, căn giữa, gạch 60 × 3 px cách chữ 8 px. Trang nghiệp vụ căn trái, viết hoa đầu câu và bỏ gạch. Giá và mã đơn dùng số có độ rộng bằng nhau, tiền căn phải.

| Chiều rộng | Lưới | Lề tối thiểu | Khoảng cột | Khoảng giữa các mục |
|---|---|---:|---:|---:|
| ≥ 1200 px | 12 cột, tối đa 1230 px | 32 | 24 | 64 |
| 768–1199 px | 8 cột | 24 | 20 | 48 |
| < 768 px | 4 cột | 16 | 16 | 32 |

Dùng bước 4, 8, 12, 16, 20, 24, 32, 48, 64 px. Thẻ bo 14–16 px, panel chính 20 px, trường nhập 12 px, nút chính dạng viên thuốc. Chỉ dùng bóng cho panel nổi, banner và hộp thoại. Không xếp nhiều lớp thẻ có bóng.

## 4. Bản thiết kế trang chủ

1. **Điều hướng.** Đầu xanh cao 88 px trên desktop, 64 px trên điện thoại. Logo trái giữ tỷ lệ, menu giữa, đăng nhập bên phải. Nếu panel ngay dưới có nút vàng, đăng nhập dùng viền trắng. Trên điện thoại thu menu, giữ tên dịch vụ và một lối truy cập tài khoản.
2. **Ảnh chính.** Trong khung 1.230 px, bo 16 px, cách header 16 px. Đặt phương tiện và nhân viên về một phía, khoảng trống phía kia cho tiêu đề HTML. Khi ảnh chậm, màu kem và tiêu đề vẫn hiển thị.
3. **Khối thao tác.** Cách ảnh 24 px. Với hai mảng kinh doanh, cấp đầu chỉ có “Đặt vé” và “Gửi hàng”. Trong gửi hàng ưu tiên “Tra cứu vận đơn”, đặt “Tạo đơn”, “Tính cước”, “Tìm bưu cục” kế bên. Tránh hai hàng tab lồng nhau trên điện thoại.
4. **Nội dung theo dịch vụ.** Chế độ đặt vé hiện ba thẻ tuyến mỗi hàng. Chế độ gửi hàng hiện bốn thẻ dịch vụ, chuyển thành hai ở tablet và một ở mobile. Tiêu đề và hành động nằm cùng vị trí giữa các thẻ.
5. **Điểm phục vụ.** Ô tìm theo địa danh, danh sách tên, địa chỉ, giờ mở cửa, gọi điện và mở bản đồ. Ưu tiên danh sách trên điện thoại. Bản đồ tải khi yêu cầu.
6. **Tin tức và hỗ trợ.** Một bài nổi bật, tối đa bốn bài phụ. Gom các kênh hỗ trợ vào một nút có nhãn, tránh che CTA và nội dung cuối.
7. **Chân trang.** Nền than, chữ trắng, ba nhóm thông tin doanh nghiệp, trợ giúp và tải ứng dụng. Trên mobile đưa số hỗ trợ và liên kết tải trực tiếp lên trước QR.

## 5. Thành phần và hành vi

| Thành phần | Mặc định | Tương tác và ngoại lệ |
|---|---|---|
| Nút chính | Cao 50 px, đệm ngang 24 px, vàng chữ mực | Hover #FEE800, nhấn #E6D200. Khi đang xử lý giữ chiều rộng, đổi nhãn, chặn gửi lặp |
| Nút trên nền vàng | Xanh #0C7D41 chữ trắng | Hover #166534. Nút phụ nền trắng viền xanh |
| Trường nhập | Cao tối thiểu 52 px, nhãn cố định, đệm 14–16 px | Focus viền xanh và vòng ngoài. Lỗi có mô tả liên kết với trường. Không xóa dữ liệu hợp lệ |
| Tab | Cao tối thiểu 52 px, icon 20–24 px, nhãn rõ | Tab chọn nền xanh chữ trắng và đậm. Hỗ trợ phím mũi tên, Home, End. Trên mobile cho cuộn ngang riêng thanh tab |
| Thẻ tuyến | Ảnh ngang, tên điểm đi, điểm đến, giá, thời lượng | Nút “Chọn chuyến” xanh. Hết vé dùng nhãn rõ và đề xuất ngày khác |
| Thẻ dịch vụ | Icon nét xanh, tên, mô tả 2–4 dòng | Liên kết dưới cùng ghi rõ dịch vụ. Không đặt hai mục tiêu lồng nhau |
| Dòng dữ liệu | Cao tối thiểu 48 px, phân cách nhẹ | Chọn dòng có dấu tích và nền kem. Mobile giữ mã, trạng thái, thời gian trước |
| Hộp thoại | Rộng tối đa 480 px, đệm 24 px | Đưa focus vào hộp, Escape để đóng, trả focus về nút mở. Xác nhận thao tác mất dữ liệu |

**Tìm vé.** Trên desktop xếp điểm đi, điểm đến, ngày đi thành ba cột. Nút đảo chiều có tên truy cập “Đổi điểm đi và điểm đến”. Nếu dùng nút chồng viền, chừa 25 px bên dưới cộng khoảng cách khối tiếp theo. Dưới 768 px xếp dọc và đặt nút trong panel, rộng 100%. Báo ngay khi trùng điểm hoặc chọn ngày quá khứ.

**Tra cứu.** Nhãn “Mã vận đơn”, hướng dẫn ngắn, nút “Tra cứu”. Giữ nguyên mã khi lỗi kết nối. Phân biệt chưa nhập, sai định dạng, không tìm thấy và lỗi máy chủ. Kết quả ưu tiên trạng thái mới nhất, thời điểm cập nhật, sau đó mới đến lịch sử. Không gắn quy tắc độ dài mã khi API chưa xác nhận.

| Trạng thái | Chữ / nền | Dấu hiệu bổ sung |
|---|---|---|
| Đã giao, thành công | #166534 / #ECFDF3 | Dấu tích và thời gian |
| Đang vận chuyển | #175C99 / #EFF6FF | Xe và nhãn |
| Cần xử lý | #854D0E / #FFF7DF | Tam giác và hướng dẫn |
| Lỗi, giao thất bại | #B42318 / #FEF3F2 | Biểu tượng lỗi, nguyên nhân, cách thử lại |
| Chưa có dữ liệu | #52616B / #F6F8F7 | Thông báo và bước tiếp theo |

## 6. Hình ảnh và biểu tượng

- **Nhận diện.** Giữ logo đúng tỷ lệ, đủ khoảng trống tối thiểu bằng 1/4 chiều cao logo. Ưu tiên tệp vector gốc đã được duyệt. Không đổi màu, kéo giãn hoặc dựng lại từ ảnh chụp.
- **Bán vé.** Dùng xe vàng ở góc ba phần tư với điểm đến dễ nhận biết. Ảnh tuyến nên là địa danh thật, phủ tối cục bộ phía sau tên; ảnh tiện nghi ưu tiên cabin, ghế và lối đi. Không dùng ảnh xe tải cho tuyến khách.
- **Bưu chính.** Đặt xe giao hàng, kiện hàng và người giao nhận trong cùng bối cảnh. Dùng đỏ tiết chế cho nhãn chiến dịch. Tách chữ, số điện thoại, mã QR và nút khỏi ảnh để dễ thay đổi và đọc trên điện thoại.
- **Biểu tượng.** Một bộ SVG nét 1,75–2 px, đầu tròn, lưới 24 px. Icon dịch vụ 48 px, nền trong, xanh chính. Biểu tượng trang trí dùng aria-hidden. Ảnh cung cấp thông tin có alt mô tả mục đích, ảnh trang trí dùng alt rỗng.
- **Chuyển động.** Ưu tiên một ảnh tĩnh. Nếu có nhiều slide, cung cấp nút trước, sau và tạm dừng, không tự đổi khi người dùng đang thao tác. Chuyển trạng thái 160–220 ms và tôn trọng prefers-reduced-motion.

| Vị trí | Tệp đề xuất | Cách hiển thị | Ngân sách ban đầu |
|---|---|---|---|
| Banner desktop | 1230 × 273 và 2460 × 546 | Khung 4,51:1 | ≤ 300 KB bản 1× |
| Banner mobile | 720 × 540 | Bố cục riêng 4:3 | ≤ 150 KB |
| Ảnh tuyến | 760 × 320 | Cover, giữ chủ thể | ≤ 110 KB |
| Tin tức | 800 × 450 | 16:9 | ≤ 100 KB |
| Thư viện | 560 × 560 | 1:1, mở ảnh lớn khi chọn | ≤ 85 KB mỗi ảnh |

Dùng picture, srcset và sizes, ưu tiên AVIF/WebP có dự phòng. Khai báo width/height để giữ chỗ. Chỉ ảnh đầu tiên có ưu tiên cao, ảnh dưới màn hình tải muộn. Không chuyển nguyên banner rộng 6.400 px cho điện thoại. Dùng tài sản có quyền sử dụng và lưu tại hạ tầng của dự án.

## 7. CSS khởi đầu

Đặt thuộc tính `data-service="postal"` hoặc `data-service="passenger"` trên phần tử gốc. Mặc định là trang kết hợp. Với nền vàng dùng nút .vm-action--green. Các lớp minh họa được giới hạn trong tiền tố vm để dễ tích hợp.

```css
:root {
  --vm-yellow: #fff300;
  --vm-yellow-hover: #fee800;
  --vm-yellow-pressed: #e6d200;
  --vm-cream: #fffde7;
  --vm-green: #0c7d41;
  --vm-bright: #00923f;
  --vm-dark: #166534;
  --vm-ink: #15241c;
  --vm-muted: #52616b;
  --vm-paper: #fff;
  --vm-canvas: #f6f8f7;
  --vm-line: #dee5e0;
  --vm-control: #78858c;
  --vm-footer: #212d33;
  --vm-error: #b42318;
  --vm-font: "SVN Gotham", "Be Vietnam Pro", system-ui, sans-serif;
  --vm-shadow: 0 4px 16px rgb(21 36 28 / 10%);
  --vm-gutter: 16px;
}
[data-service="postal"] {
  --vm-yellow: #fee800;
  --vm-yellow-hover: #f2dd00;
}
.vm-app, .vm-app * { box-sizing: border-box; }
.vm-app { margin: 0; font: 1rem/1.6 var(--vm-font); color: var(--vm-ink); background: var(--vm-paper); }
.vm-wrap { width: min(1230px, 100% - 2 * var(--vm-gutter)); margin-inline: auto; }
.vm-header { background: var(--vm-green); color: white; }
[data-service="passenger"] .vm-header {
  background: linear-gradient(#fffa7b, #fff500 40%, #fff300 80%);
  color: var(--vm-ink);
}
.vm-title { color: var(--vm-green); font: 700 clamp(1.375rem, 2vw, 1.625rem)/1.38 var(--vm-font); text-align: center; }
.vm-title::after { content: ""; display: block; width: 60px; height: 3px; background: currentColor; margin: 8px auto 0; }
.vm-panel { padding: 20px; border: 2px solid var(--vm-bright); border-radius: 20px; background: white; box-shadow: var(--vm-shadow); }
.vm-fields { display: grid; gap: 16px; grid-template-columns: minmax(0, 1fr); }
.vm-field { width: 100%; min-height: 52px; padding: 12px 14px; font: inherit; color: var(--vm-ink); background: white; border: 1px solid var(--vm-control); border-radius: 12px; }
.vm-field[aria-invalid="true"] { border-color: var(--vm-error); }
.vm-action {
  display: inline-flex; justify-content: center; align-items: center; gap: 8px;
  min-height: 50px; padding: 12px 24px; border-radius: 999px;
  border: 1px solid var(--vm-dark); background: var(--vm-yellow);
  color: var(--vm-ink); font: 700 1rem/1.5 var(--vm-font);
  cursor: pointer; transition: background-color 180ms ease;
}
.vm-action:hover { background: var(--vm-yellow-hover); }
.vm-action:active { background: var(--vm-yellow-pressed); }
.vm-action--green { background: var(--vm-green); color: white; }
.vm-action--green:is(:hover, :active) { background: var(--vm-dark); }
.vm-action:disabled { background: var(--vm-line); color: var(--vm-muted); cursor: not-allowed; }
.vm-app :focus-visible { outline: 3px solid var(--vm-dark); outline-offset: 3px; box-shadow: 0 0 0 3px white; }
@media (min-width: 768px) {
  :root { --vm-gutter: 24px; }
  .vm-fields { grid-template-columns: repeat(3, minmax(0, 1fr)); }
  .vm-panel { padding: 30px; }
}
@media (min-width: 1200px) { :root { --vm-gutter: 32px; } }
@media (max-width: 767px) { .vm-panel .vm-action { width: 100%; } }
@media (prefers-reduced-motion: reduce) { .vm-action { transition: none; } }
```

## 8. Nghiệm thu trước khi phát hành

- [ ] Kiểm thử 320, 390, 768, 1024, 1366 và 1440 px, phóng to 200%. Không mất dấu tiếng Việt, tràn ngang trang hoặc khuất nút dưới thanh cố định.
- [ ] Mỗi khối có một hành động ưu tiên. Mọi mục tiêu chạm chính tối thiểu 44 × 44 px. Duyệt được bằng bàn phím, luôn thấy focus.
- [ ] Kiểm tra tên địa danh dài, giá nhiều chữ số, kết quả trống, mạng chậm, lỗi, gửi lặp và hết vé. Thông báo kết quả bằng vùng aria-live phù hợp.
- [ ] Kiểm tra tương phản sau khi ảnh và font tải xong. Đảm bảo nhận biết trạng thái khi xem thang xám.
- [ ] Ảnh đầu trang hiện đúng chủ thể trên điện thoại. Kiểm tra ảnh lỗi, alt, liên kết gọi điện, mã QR và nút tải ứng dụng.
- [ ] Đối chiếu màu, logo, font và quyền sử dụng tài nguyên với chủ thương hiệu trước khi phát hành.

## Phụ lục · Danh mục ảnh tham chiếu

Lượt đầu ghi nhận 191 thẻ img trên trang xe khách và 67 trên trang bưu chính. Nhiều thẻ lặp lại do danh sách, slider và biểu tượng. Sau khi cuộn, tập nguồn img và nền CSS thông thường có 71 URL xe khách và 48 URL bưu chính. Thêm một ảnh nền ở phần tử giả của tab bưu chính. Số lượng có thể đổi khi tin tức và đánh giá cập nhật.

Danh mục sau nhóm theo đường dẫn, gộp các bản trùng URL và giữ riêng tên giống nhau thuộc tháng khác nhau. Một số ảnh ẩn hoặc tải muộn chưa có kích thước tự nhiên khi kiểm tra, gồm hai avatar và một ảnh bưu chính. Danh mục phản ánh nguồn được tham chiếu, không bảo đảm từng tệp đã tải hoặc được kiểm tra từng pixel.

### Xe khách

[Logo PNG 1024 × 900](https://vanminh76.vn/wp-content/uploads/2026/03/logo_VM.png). Hai banner gốc 4096 × 908. Nhóm ảnh vuông 2295 × 2295 hiển thị khoảng 281 × 285. Ảnh tin tháng 11–12 có bản 2048 × 1365.

**2026/04** · 46 tệp

[Banner-web-1](https://vanminh76.vn/wp-content/uploads/2026/04/Banner-web-1.webp) · [Banner-web-22222](https://vanminh76.vn/wp-content/uploads/2026/04/Banner-web-22222.webp) · [Ga_Ha_Noi_-_NKS-768x512-1](https://vanminh76.vn/wp-content/uploads/2026/04/Ga_Ha_Noi_-_NKS-768x512-1.webp) · [R-768x517-1](https://vanminh76.vn/wp-content/uploads/2026/04/R-768x517-1.webp) · [ht-768x512-1](https://vanminh76.vn/wp-content/uploads/2026/04/ht-768x512-1.webp) · [vinpearlquangbinh-768x513-1](https://vanminh76.vn/wp-content/uploads/2026/04/vinpearlquangbinh-768x513-1.webp) · [DN-1](https://vanminh76.vn/wp-content/uploads/2026/04/DN-1.webp) · [3-1](https://vanminh76.vn/wp-content/uploads/2026/04/3-1.webp) · [1-copy](https://vanminh76.vn/wp-content/uploads/2026/04/1-copy.webp) · [Xe-VIP-7-768x512-1](https://vanminh76.vn/wp-content/uploads/2026/04/Xe-VIP-7-768x512-1.webp) · [27](https://vanminh76.vn/wp-content/uploads/2026/04/27.webp) · [23](https://vanminh76.vn/wp-content/uploads/2026/04/23.webp) · [24](https://vanminh76.vn/wp-content/uploads/2026/04/24.webp) · [25](https://vanminh76.vn/wp-content/uploads/2026/04/25.webp) · [26](https://vanminh76.vn/wp-content/uploads/2026/04/26.webp) · [22](https://vanminh76.vn/wp-content/uploads/2026/04/22.webp) · [28](https://vanminh76.vn/wp-content/uploads/2026/04/28.webp) · [20](https://vanminh76.vn/wp-content/uploads/2026/04/20.webp) · [17](https://vanminh76.vn/wp-content/uploads/2026/04/17.webp) · [15](https://vanminh76.vn/wp-content/uploads/2026/04/15.webp) · [16](https://vanminh76.vn/wp-content/uploads/2026/04/16.webp) · [19](https://vanminh76.vn/wp-content/uploads/2026/04/19.webp) · [18](https://vanminh76.vn/wp-content/uploads/2026/04/18.webp) · [21](https://vanminh76.vn/wp-content/uploads/2026/04/21.webp) · [3-2-1](https://vanminh76.vn/wp-content/uploads/2026/04/3-2-1.webp) · [2-3](https://vanminh76.vn/wp-content/uploads/2026/04/2-3.webp) · [3-3](https://vanminh76.vn/wp-content/uploads/2026/04/3-3.webp) · [4](https://vanminh76.vn/wp-content/uploads/2026/04/4.webp) · [5](https://vanminh76.vn/wp-content/uploads/2026/04/5.webp) · [1-1](https://vanminh76.vn/wp-content/uploads/2026/04/1-1.webp) · [14](https://vanminh76.vn/wp-content/uploads/2026/04/14.webp) · [6](https://vanminh76.vn/wp-content/uploads/2026/04/6.webp) · [11](https://vanminh76.vn/wp-content/uploads/2026/04/11.webp) · [10](https://vanminh76.vn/wp-content/uploads/2026/04/10.webp) · [8](https://vanminh76.vn/wp-content/uploads/2026/04/8.webp) · [9](https://vanminh76.vn/wp-content/uploads/2026/04/9.webp) · [12](https://vanminh76.vn/wp-content/uploads/2026/04/12.webp) · [7](https://vanminh76.vn/wp-content/uploads/2026/04/7.webp) · [1-2](https://vanminh76.vn/wp-content/uploads/2026/04/1-2.webp) · [2-2](https://vanminh76.vn/wp-content/uploads/2026/04/2-2.webp) · [3-2](https://vanminh76.vn/wp-content/uploads/2026/04/3-2.webp) · [icons8-location-24-copy](https://vanminh76.vn/wp-content/uploads/2026/04/icons8-location-24-copy.webp) · [icons8-email-24-copy](https://vanminh76.vn/wp-content/uploads/2026/04/icons8-email-24-copy.webp) · [icons8-speaker-phone-24-copy](https://vanminh76.vn/wp-content/uploads/2026/04/icons8-speaker-phone-24-copy.webp) · [qrcode-tai-ap](https://vanminh76.vn/wp-content/uploads/2026/04/qrcode-tai-ap.webp) · [logoSaleNoti-300x114-1](https://vanminh76.vn/wp-content/uploads/2026/04/logoSaleNoti-300x114-1.webp)

**2026/05** · 1 tệp

[bai-tong-768x512](https://vanminh76.vn/wp-content/uploads/2026/05/bai-tong-768x512.webp)

**2026/11** · 2 tệp

[Bia-web-va-zalo-1-1](https://vanminh76.vn/wp-content/uploads/2026/11/Bia-web-va-zalo-1-1.webp) · [Bia-web-va-zalo](https://vanminh76.vn/wp-content/uploads/2026/11/Bia-web-va-zalo.webp)

**2026/12** · 4 tệp

[1](https://vanminh76.vn/wp-content/uploads/2026/12/1.webp) · [Bia-web-va-zalo-2](https://vanminh76.vn/wp-content/uploads/2026/12/Bia-web-va-zalo-2.webp) · [Bia-web-va-zalo-1](https://vanminh76.vn/wp-content/uploads/2026/12/Bia-web-va-zalo-1.webp) · [Bia-web-va-zalo](https://vanminh76.vn/wp-content/uploads/2026/12/Bia-web-va-zalo.webp)

Ngoài 54 tệp uploads có 2 emoji SVG điện thoại và vị trí, cờ tiếng Việt, 3 icon liên hệ, 5 SVG của tiện ích đánh giá và 6 avatar Google. Không tái sử dụng ảnh cá nhân làm tài sản thương hiệu.

### Bưu chính

Hai banner 3_1 và 1_1_ có kích thước 6400 × 1419. Các icon dịch vụ 338 × 216 hoặc 108 × 69 hiển thị khoảng 74 × 47. Ảnh tin thường có bản 1200 × 672 hoặc 2666 × 1494. Tên liên kết rút gọn phần mở rộng WebP.

**2025/08** · 11 tệp

[cropped-favicon](https://buuchinhvanminh.vn/wp-content/uploads/2025/08/cropped-favicon.webp) · [icon0-w](https://buuchinhvanminh.vn/wp-content/uploads/2025/08/icon0-w.webp) · [Vuong-5](https://buuchinhvanminh.vn/wp-content/uploads/2025/08/Vuong-5.webp) · [icon1-1](https://buuchinhvanminh.vn/wp-content/uploads/2025/08/icon1-1.webp) · [Group-9051-1](https://buuchinhvanminh.vn/wp-content/uploads/2025/08/Group-9051-1.webp) · [icons8-location-24](https://buuchinhvanminh.vn/wp-content/uploads/2025/08/icons8-location-24.webp) · [icons8-email-24](https://buuchinhvanminh.vn/wp-content/uploads/2025/08/icons8-email-24.webp) · [icons8-speaker-phone-24](https://buuchinhvanminh.vn/wp-content/uploads/2025/08/icons8-speaker-phone-24.webp) · [Vuong-76](https://buuchinhvanminh.vn/wp-content/uploads/2025/08/Vuong-76.webp) · [logoSaleNoti-300x114-1](https://buuchinhvanminh.vn/wp-content/uploads/2025/08/logoSaleNoti-300x114-1.webp) · [Thiet-ke-chua-co-ten-1-1024x900-1](https://buuchinhvanminh.vn/wp-content/uploads/2025/08/Thiet-ke-chua-co-ten-1-1024x900-1.webp)

**2026/04** · 9 tệp

[3_1](https://buuchinhvanminh.vn/wp-content/uploads/2026/04/3_1.webp) · [1_1_](https://buuchinhvanminh.vn/wp-content/uploads/2026/04/1_1_.webp) · [web-64](https://buuchinhvanminh.vn/wp-content/uploads/2026/04/web-64.webp) · [web-63](https://buuchinhvanminh.vn/wp-content/uploads/2026/04/web-63.webp) · [Thiet-ke-chua-co-ten-8](https://buuchinhvanminh.vn/wp-content/uploads/2026/04/Thiet-ke-chua-co-ten-8.webp) · [icon-web](https://buuchinhvanminh.vn/wp-content/uploads/2026/04/icon-web.webp) · [icon-web-1](https://buuchinhvanminh.vn/wp-content/uploads/2026/04/icon-web-1.webp) · [icon-web-3](https://buuchinhvanminh.vn/wp-content/uploads/2026/04/icon-web-3.webp) · [icon-web-5](https://buuchinhvanminh.vn/wp-content/uploads/2026/04/icon-web-5.webp)

**2026/10** · 6 tệp

[Ban-sao-cua-FB-900x900-53](https://buuchinhvanminh.vn/wp-content/uploads/2026/10/Ban-sao-cua-FB-900x900-53.webp) · [Ban-sao-cua-FB-900x900-43](https://buuchinhvanminh.vn/wp-content/uploads/2026/10/Ban-sao-cua-FB-900x900-43.webp) · [Ban-sao-cua-FB-900x900-54](https://buuchinhvanminh.vn/wp-content/uploads/2026/10/Ban-sao-cua-FB-900x900-54.webp) · [Ban-sao-cua-web-23](https://buuchinhvanminh.vn/wp-content/uploads/2026/10/Ban-sao-cua-web-23.webp) · [Ban-sao-cua-web-17](https://buuchinhvanminh.vn/wp-content/uploads/2026/10/Ban-sao-cua-web-17.webp) · [contact_icon](https://buuchinhvanminh.vn/wp-content/uploads/2026/10/contact_icon.webp)

**2026/12** · 3 tệp

[Ban-sao-cua-web-39](https://buuchinhvanminh.vn/wp-content/uploads/2026/12/Ban-sao-cua-web-39.webp) · [Ban-sao-cua-web-37](https://buuchinhvanminh.vn/wp-content/uploads/2026/12/Ban-sao-cua-web-37.webp) · [Ban-sao-cua-FB-900x900-17](https://buuchinhvanminh.vn/wp-content/uploads/2026/12/Ban-sao-cua-FB-900x900-17.webp)

**2026/11** · 6 tệp

[Ban-sao-cua-web-33](https://buuchinhvanminh.vn/wp-content/uploads/2026/11/Ban-sao-cua-web-33.webp) · [Ban-sao-cua-web-35](https://buuchinhvanminh.vn/wp-content/uploads/2026/11/Ban-sao-cua-web-35.webp) · [Ban-sao-cua-web-32](https://buuchinhvanminh.vn/wp-content/uploads/2026/11/Ban-sao-cua-web-32.webp) · [Ban-sao-cua-web-28](https://buuchinhvanminh.vn/wp-content/uploads/2026/11/Ban-sao-cua-web-28.webp) · [Ban-sao-cua-ANH-14-15](https://buuchinhvanminh.vn/wp-content/uploads/2026/11/Ban-sao-cua-ANH-14-15.webp) · [Ban-sao-cua-web-24](https://buuchinhvanminh.vn/wp-content/uploads/2026/11/Ban-sao-cua-web-24.webp)

**2026/06** · 1 tệp

[web-84](https://buuchinhvanminh.vn/wp-content/uploads/2026/06/web-84.webp)

**2026/05** · 2 tệp

[web-78](https://buuchinhvanminh.vn/wp-content/uploads/2026/05/web-78.webp) · [web-72](https://buuchinhvanminh.vn/wp-content/uploads/2026/05/web-72.webp)

**2025/05** · 1 tệp

[HUONG-DAN-GUI-HANG-TU-QUANG-BINH-QUA-VAN-MINH](https://buuchinhvanminh.vn/wp-content/uploads/2025/05/HUONG-DAN-GUI-HANG-TU-QUANG-BINH-QUA-VAN-MINH.webp)

**2025/03** · 5 tệp

[DONG-GOI-QUAN-AO-CHUAN-CHINH-KHI-GUI-HANG](https://buuchinhvanminh.vn/wp-content/uploads/2025/03/DONG-GOI-QUAN-AO-CHUAN-CHINH-KHI-GUI-HANG.webp) · [Huong-dan-dong-goi-hang-dien-tu-dung-quy-cach-khi-gui-hang](https://buuchinhvanminh.vn/wp-content/uploads/2025/03/Huong-dan-dong-goi-hang-dien-tu-dung-quy-cach-khi-gui-hang.webp) · [Huong-dan-dong-goi-hang-my-pham-dung-quy-cach-khi-gui-hang](https://buuchinhvanminh.vn/wp-content/uploads/2025/03/Huong-dan-dong-goi-hang-my-pham-dung-quy-cach-khi-gui-hang.webp) · [Huong-dan-gui-hang-tu-Da-Nang-qua-Buu-chinh-Van-Minh](https://buuchinhvanminh.vn/wp-content/uploads/2025/03/Huong-dan-gui-hang-tu-Da-Nang-qua-Buu-chinh-Van-Minh.webp) · [HUONG-DAN-TRA-CUU-CUOC-PHI-GUI-HANG-CHINH-XAC](https://buuchinhvanminh.vn/wp-content/uploads/2025/03/HUONG-DAN-TRA-CUU-CUOC-PHI-GUI-HANG-CHINH-XAC.webp)

Trong 44 nguồn uploads có icon0-w ở phần tử giả. Ngoài ra có cờ tiếng Việt và 4 biểu tượng Facebook, TikTok, Zalo, điện thoại. Các liên kết ảnh dùng để đối chiếu, không nên nhúng trực tiếp vào website mới.

