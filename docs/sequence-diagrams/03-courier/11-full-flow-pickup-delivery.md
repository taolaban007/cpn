# Toàn luồng tài xế lấy hàng và giao hàng

Tài liệu này nối các thao tác của tài xế với điều phối, hub, Scan Service và Delivery Service. Tài xế có thể được phân công nhiệm vụ **PICKUP** để lấy kiện từ người gửi hoặc nhiệm vụ **DELIVERY** để giao kiện từ hub đến người nhận. Đây là hai chặng công việc khác nhau, thường được ngăn bởi việc tiếp nhận và xử lý kiện tại hub.

## Sơ đồ tổng thể

```mermaid
flowchart LR
    A[Tạo vận đơn] --> B{Lấy hàng ở đâu?}
    B -->|Tại địa chỉ| C[Ops duyệt và Dispatch mở điều phối PICKUP]
    B -->|Tại quầy| D[Ops tiếp nhận]
    C --> E[Dispatch gán task PICKUP ưu tiên để giữ SLA/độ phủ]
    E --> E1[Tài xế lấy, quét PICKUP]
    C --> E2[Các task PICKUP còn mở vào pool tự nhận]
    E2 --> E3[Tài xế đúng hub/khu vực/ca và còn tải bấm nhận]
    E3 --> E1
    E1 --> F[Hub nhận và kiểm tra kiện/manifest/seal]
    D --> F
    F --> G{Hub xác nhận hợp lệ?}
    G -->|Có| H[Phân loại, đóng bao/trung chuyển]
    G -->|Không| X[Hold và chuyển sang sơ đồ Case A-D]
    X --> Y{Sự cố đã xử lý?}
    Y -->|Có, được phép tiếp tục| H
    Y -->|Không, hoàn/claim/đóng case| Z[Kết thúc hoặc tiếp tục luồng hoàn/claim]
    H --> I[Dispatch mở điều phối DELIVERY]
    I --> I1[Dispatch gán task DELIVERY ưu tiên/SLA]
    I1 --> J[Tài xế đến người nhận, xác minh và thu COD nếu có]
    I --> I2[Các task DELIVERY còn mở vào pool tự nhận]
    I2 --> I3[Tài xế đúng hub phát/khu vực/ca và còn tải bấm nhận]
    I3 --> J
    J --> K{Kết quả giao}
    K -->|Thành công| L[Ghi delivery attempt và POD/OTP nếu có]
    L --> M[DELIVERED]
    K -->|Thất bại| N[Chọn NDR/giao lại hoặc bắt đầu hoàn]
    N -->|NDR/giao lại| I
    N -->|Hoàn| O[RETURN_STARTED → RETURN_COMPLETED]
```

Sơ đồ trên là bản đồ điều hướng. Các bước kỹ thuật, nhánh lỗi và điều kiện quay lại được mô tả trong các sơ đồ chi tiết bên dưới.

## 1. Tạo vận đơn và yêu cầu lấy hàng

Merchant Web hoặc Customer Mobile tạo vận đơn. Khi chọn lấy tận nơi, có yêu cầu lấy hàng gắn với vận đơn. Ops duyệt yêu cầu. Sự kiện duyệt được gửi qua outbox và Dispatch Service tạo nhiệm vụ `PICKUP`, tránh tạo nhiệm vụ hoạt động trùng cho cùng yêu cầu hoặc vận đơn.

Nếu đơn được tiếp nhận trực tiếp tại quầy, không cần tài xế đến lấy. Luồng xử lý bắt đầu từ khâu quầy/hub.

Khi yêu cầu lấy được duyệt, trạng thái yêu cầu lấy là `APPROVED`. Sự kiện điều phối có thể làm trạng thái vận đơn thành `TASK_ASSIGNED`. Nhiệm vụ và trạng thái vận đơn là hai bản ghi khác nhau.

## 2. Tài xế nhận và thực hiện nhiệm vụ PICKUP

1. Tài xế đăng nhập Courier Mobile, mở tab **Nhiệm vụ** và chọn nhiệm vụ loại **Nhận hàng**.
2. Tài xế xem mã vận đơn, địa chỉ lấy, tên và số điện thoại người gửi, ghi chú và hub được phân công.
3. Tài xế gọi người gửi hoặc mở chỉ đường nếu cần xác nhận vị trí/giờ nhận.
4. Tại điểm lấy, tài xế đối chiếu mã vận đơn và kiện. Đơn hủy, kiện đã được nhận, đơn quầy hoặc đơn không thuộc nhiệm vụ sẽ bị chặn khỏi việc xác nhận lấy theo các điều kiện hiện tại của ứng dụng.
5. Tài xế quét mã kiện. Ứng dụng gửi scan type `PICKUP`, mã vận đơn, vị trí/hub, tài xế, thời điểm, ghi chú và `idempotencyKey` đến Scan Service.
6. Nếu có minh chứng ảnh, ứng dụng tải ảnh lên Media/MinIO rồi đưa thông tin ảnh vào ghi chú của scan.
7. Scan Service ghi nhận sự kiện và phát event `scan.pickup_confirmed`. Shipment Service xử lý event và đặt trạng thái kiện thành `PICKUP_COMPLETED`.
8. Sau khi scan thành công, Courier Mobile cập nhật nhiệm vụ PICKUP thành `COMPLETED`.

Nếu mất mạng, thao tác scan được đưa vào hàng đợi offline và thử gửi lại khi có mạng. Khóa idempotency giúp backend nhận biết lần gửi lại của cùng thao tác.

## 3. Bàn giao kiện cho hub

Sau khi xác nhận lấy, tài xế vận chuyển kiện đến hub nhận đã được chỉ định và bàn giao cho nhân viên tại hub. Từ thời điểm đó, kiện đi vào khâu vận hành hub. Tùy tuyến, nhân viên có thể quét inbound, kiểm đếm, đóng bao/niêm phong manifest, nhận bao tại hub kế tiếp và quét outbound để chuyển tiếp.

Các event vận hành thường làm vận đơn đi qua `MANIFEST_SEALED`, `MANIFEST_RECEIVED`, `SCAN_INBOUND`, `SCAN_OUTBOUND` hoặc `IN_TRANSIT`. Không phải đơn nào cũng đi qua mọi trạng thái; tuyến và cách gom chuyến quyết định các scan cần có.

Việc tài xế hoàn tất nhiệm vụ PICKUP **không có nghĩa** đơn đã được giao cho người nhận. Hub phải tiếp nhận và điều phối chặng giao.

## 4. Điều phối nhiệm vụ DELIVERY

Khi kiện sẵn sàng ở chặng giao cuối, Dispatch/điều phối gán nhiệm vụ `DELIVERY` cho tài xế. Tài xế xem mã kiện, tên/số điện thoại người nhận, địa chỉ giao và chỉ dẫn giao hàng. Tài xế có thể gọi người nhận hoặc mở bản đồ trước khi đi giao.

Từ chi tiết nhiệm vụ, thao tác chính mở luồng ghi nhận bằng chứng giao. Với nhiệm vụ `PICKUP`, thao tác chính mở màn hình quét nhận hàng. Với nhiệm vụ `DELIVERY`, ứng dụng mở luồng Delivery Proof.

## 5. Giao thành công

1. Tài xế đến địa chỉ và đối chiếu kiện với vận đơn/người nhận.
2. Nếu có COD, tài xế thu đúng số tiền COD của vận đơn. Theo dõi/ghi nhận tiền COD là luồng nghiệp vụ liên quan nhưng riêng với event xác nhận kiện đã giao; tài xế dùng chức năng COD tương ứng trong app để ghi nhận thu/nộp.
3. Tài xế gửi kết quả giao thành công. Payload có thể chứa mã vận đơn, nhiệm vụ, tài xế, thời điểm, ghi chú, mã OTP và thông tin POD nếu có.
4. Delivery Service lưu lần giao. Nếu payload có ảnh/ghi chú POD thì lưu POD; nếu có mã OTP thì xác minh và lưu kết quả OTP.
5. Delivery Service phát `delivery.delivered`. Shipment Service nhận sự kiện và chuyển vận đơn sang `DELIVERED`.
6. App quay lại danh sách Nhiệm vụ. Kết quả delivery được lưu ở backend, gồm attempt và POD/OTP tương ứng với thông tin đã gửi.

Trong code hiện tại, OTP và POD được gửi nếu form có dữ liệu. Không nên hiểu rằng hệ thống bắt buộc phải có cả hai trong mọi lần giao thành công.

## 6. Giao thất bại, NDR và hoàn hàng

Nếu không giao được, tài xế chọn lý do thất bại và hướng xử lý. Ứng dụng gửi `failReasonCode`, ghi chú, mã nhiệm vụ và lựa chọn của tài xế lên Delivery Service.

- **Tạo NDR:** ghi nhận giao thất bại/ngoại lệ để Ops hoặc CSKH tiếp tục liên hệ, hẹn giao lại hay điều phối lượt giao mới. Khi Dispatch tạo/gán nhiệm vụ giao lại, tài xế thực hiện lại chặng giao theo nhiệm vụ mới.
- **Bắt đầu hoàn:** phát sự kiện bắt đầu hoàn và chuyển đơn vào luồng `RETURN_STARTED`. Hàng sẽ được phân công và quét theo quy trình hoàn về người gửi/hub.

Ứng dụng gửi lựa chọn người dùng chọn. Backend quản lý event và chuyển trạng thái. Giao thất bại không tự đồng nghĩa với hoàn hàng.

## Các trạng thái chính

```text
Lấy hàng tận nơi
UPDATED / CREATED
  → TASK_ASSIGNED
  → PICKUP_COMPLETED
  → MANIFEST_SEALED / SCAN_OUTBOUND / IN_TRANSIT
  → SCAN_INBOUND tại hub tiếp theo (nếu tuyến có)
  → TASK_ASSIGNED cho chặng giao
  → DELIVERED
```

Nhánh thất bại:

```text
TASK_ASSIGNED
  → DELIVERY_FAILED
  → NDR_CREATED
  → điều phối giao lại → TASK_ASSIGNED
```

Hoặc:

```text
DELIVERY_FAILED / NDR_CREATED
  → RETURN_STARTED
  → RETURN_COMPLETED
```

## Phân vai theo chặng

| Chặng | Vai trò chính | Hành động xác nhận | Trạng thái/kết quả tiêu biểu |
|---|---|---|---|
| Yêu cầu lấy | Merchant/Customer, Ops | Ops duyệt yêu cầu | `APPROVED`, rồi tạo nhiệm vụ `PICKUP` |
| Lấy tại người gửi | Tài xế lấy hàng | Quét `PICKUP`, có thể kèm minh chứng | kiện `PICKUP_COMPLETED`, nhiệm vụ `COMPLETED` |
| Tiếp nhận và trung chuyển | Nhân viên hub/điều phối | inbound/outbound, manifest/niêm phong theo tuyến | `SCAN_INBOUND`, `MANIFEST_*`, `SCAN_OUTBOUND`, `IN_TRANSIT` |
| Phát chặng cuối | Dispatch và tài xế giao | Gán nhiệm vụ `DELIVERY` | `TASK_ASSIGNED` |
| Giao thành công | Tài xế giao, người nhận | attempt, OTP/POD nếu gửi, thu COD theo vận đơn | `DELIVERED` |
| Giao không thành công | Tài xế, Ops/CSKH, Dispatch | lý do + lựa chọn NDR/hoàn | `DELIVERY_FAILED`, `NDR_CREATED` hoặc `RETURN_STARTED` |

## Sơ đồ tuần tự rút gọn

```mermaid
sequenceDiagram
    participant C as Merchant/Customer
    participant O as Ops
    participant D as Dispatch
    participant M as Courier Mobile
    participant S as Scan Service
    participant H as Hub
    participant V as Delivery Service
    participant SH as Shipment Service
    participant CS as CSKH/QA

    C->>O: Tạo yêu cầu lấy hàng
    alt Request bị từ chối hoặc đơn bị hủy
        O-->>C: Trả lý do; không tạo task lấy
    else Request được duyệt
        O->>D: Event pickup.approved
        D->>D: Tạo task PICKUP và tìm courier
        alt Chưa có courier phù hợp
            D-->>O: Task chờ điều phối/gán lại
        else Đã gán courier
            D-->>M: Nhiệm vụ PICKUP + thông tin lấy hàng
            M->>M: Đến điểm lấy, đối chiếu người gửi, mã và kiện
            alt Người gửi vắng, kiện chưa sẵn sàng hoặc mã sai
                M->>D: Báo lý do, không xác nhận pickup
                D-->>M: Hẹn lại, gán lại hoặc đóng/hủy task theo quyết định
            else Kiện và mã hợp lệ
                M->>S: Gửi scan PICKUP + idempotencyKey
                alt Scan được backend chấp nhận
                    S->>SH: Event scan.pickup_confirmed
                    SH->>SH: Trạng thái PICKUP_COMPLETED
                    M->>D: Đánh dấu task PICKUP COMPLETED
                else Mất mạng
                    M->>M: Queue offline và retry cùng idempotencyKey
                    M->>S: Gửi lại scan khi có mạng
                    S->>SH: Event sau khi scan hợp lệ
                else Scan bị từ chối/trùng trạng thái
                    S-->>M: Trả lỗi; chưa xác nhận đã lấy
                    M->>O: Xin kiểm tra phân công/mã/trạng thái
                end
            end

            M->>H: Bàn giao kiện hoặc bao
            H->>H: Đếm, đối chiếu manifest, seal, mã và scan
            alt Thông tin khớp
                H->>D: Báo kiện sẵn sàng cho chặng phát
            else Sai thông tin giao hàng
                H->>CS: Mở xác minh/change request
                CS->>O: Duyệt hoặc từ chối yêu cầu
                O->>H: In nhãn mới và xác nhận nếu duyệt
            else Sai số lượng/mã/manifest hoặc thiếu scan
                H->>H: Hold kiện/bao, đếm lại và audit
                alt Đối soát được
                    H->>D: Tiếp tục luồng sau khi lưu audit
                else Chưa rõ/thiếu kiện
                    H->>CS: Mở investigation, thu scan/CCTV/phiếu bàn giao
                    CS->>CS: Tìm thấy thì trả về luồng; không tìm thấy thì kết luận/claim
                end
            else Kiện hỏng hoặc seal bất thường
                H->>H: Cách ly, chụp ảnh, ghi cân nặng và seal
                H->>CS: Mở ticket/giám định
                CS-->>H: Cho tiếp tục, giữ lại, hoàn hoặc mở claim
            end

            D-->>M: Gán task DELIVERY khi kiện sẵn sàng phát
            M->>M: Đến người nhận, xác minh kiện và thông tin nhận
            alt Giao thành công, dữ liệu hợp lệ
                opt Đơn có COD
                    M->>M: Thu đúng số tiền trên vận đơn, lưu biên nhận
                    alt Số tiền thiếu/lệch hoặc không nộp khớp
                        M->>CS: Báo chênh lệch COD và gửi chứng từ
                        CS->>CS: Đối chiếu ledger, biên nhận và lần nộp tiền
                    end
                end
                M->>V: Submit delivery success; OTP/POD nếu có
                V->>V: Lưu attempt, POD/OTP được gửi và idempotency
                V->>SH: Event delivery.delivered
                SH->>SH: Trạng thái DELIVERED
            else Payload/điều kiện backend không hợp lệ
                V-->>M: Trả lỗi validation hoặc trạng thái không cho phép
                M->>M: Kiểm tra mã đơn, task, trạng thái và trường bắt buộc
                M->>V: Gửi lại payload đã sửa nếu vẫn đủ điều kiện giao
            else Người nhận vắng/từ chối/sai địa chỉ hoặc lỗi phát
                M->>V: Submit lý do + lựa chọn NDR hoặc hoàn
                alt NDR/giao lại
                    V->>SH: delivery.failed / ndr.created
                    D-->>M: Sau xử lý, gán task giao lại
                else Bắt đầu hoàn
                    V->>SH: return.started
                    D-->>M: Gán task RETURN theo tuyến hoàn
                end
            else Mất mạng/lỗi tạm thời khi submit
                M->>M: Queue/retry payload với cùng idempotencyKey
                M->>V: Gửi lại khi kết nối được khôi phục
            end
        end
    end
```

Sơ đồ tuần tự tách lỗi kỹ thuật khi ghi nhận kết quả khỏi lỗi giao tại hiện trường. Payload sai/OTP sai cần sửa và xác minh lại; người nhận vắng, từ chối hoặc sai địa chỉ phải đi qua nhánh delivery failure/NDR/return. Chênh lệch COD có luồng đối soát riêng, không tự đổi trạng thái kiện thành giao thất bại.

## Code tham chiếu

- Tạo nhiệm vụ lấy sau khi Ops duyệt: [tasks.service.ts](../../../services/dispatch-service/src/application/services/tasks.service.ts#L386)
- Nút thao tác theo loại nhiệm vụ: [TaskDetailScreen.tsx](../../../apps/courier-mobile/src/screens/tasks/TaskDetailScreen.tsx#L655)
- Ghi scan lấy hàng và hoàn tất nhiệm vụ: [PickupScanScreen.tsx](../../../apps/courier-mobile/src/screens/scan/PickupScanScreen.tsx#L610)
- Event-to-status cho vận đơn: [shipment-state-machine.ts](../../../services/shipment-service/src/domain/state-machine/shipment-state-machine.ts#L8)
- Lưu delivery attempt, POD/OTP và phát event thành công: [delivery.service.ts](../../../services/delivery-service/src/application/services/delivery.service.ts#L100)

## Luồng riêng khi hub phát hiện sự cố

Sự cố tại hub cần được tách khỏi luồng quét và chuyển kiện bình thường. Nguyên tắc vận hành là **dừng thao tác có thể làm sai lệch custody**, giữ nguyên mã kiện và bằng chứng đang có, rồi đưa vụ việc vào đúng hồ sơ xử lý. Không tự sửa ngầm scan hoặc nhãn để làm cho số liệu khớp.

```mermaid
flowchart TD
    A[Hub nhận bao hoặc quét kiện] --> B{Đối chiếu mã, bao, seal, kiện và dữ liệu}
    B -->|Khớp| C[Tiếp nhận và tiếp tục phân loại]
    B -->|Sai/thiếu thông tin đơn| D[Giữ kiện ở trạng thái chờ xác minh]
    B -->|Sai mã, không có trong manifest hoặc lệch số lượng| E[Tạm dừng nhận/đóng bao/xuất chuyến liên quan]
    B -->|Bao rách, seal lệch, kiện hư hỏng| F[Cách ly kiện, chụp ảnh và lập biên bản]
    B -->|Không tìm thấy kiện hoặc thiếu scan bàn giao| G[Mở hồ sơ truy vết theo điểm scan cuối]

    D --> H{Có yêu cầu thay đổi hợp lệ?}
    H -->|Có| I[CSKH/đơn vị có quyền tạo change request]
    I --> I1{Ops/người có quyền duyệt?}
    I1 -->|Không hoặc cần bổ sung| I2[Từ chối hoặc giữ chờ, phản hồi người yêu cầu]
    I2 --> I
    I1 -->|Có| J[Cập nhật đúng trường được duyệt và audit]
    J --> K[In lại nhãn và xác nhận đã in]
    K --> C
    H -->|Không hoặc thông tin chưa đủ| L[Giữ hold, liên hệ CSKH/đơn vị gửi để xác minh]
    L --> H

    E --> M[Lập danh sách mã lệch và kiểm đếm lại]
    M --> N[Đối chiếu manifest, scan, phiếu bàn giao và CCTV]
    N -->|Tìm ra nguyên nhân, số liệu hợp lệ| O{Có thao tác sửa/đối soát được quyền?}
    O -->|Có| O1[Sửa hoặc lập scan/biên bản đúng quy trình, lưu audit]
    O1 --> C
    O -->|Không| O2[Giữ hold, mở ticket hoặc chuyển điều tra]
    O2 --> G
    N -->|Chưa rõ hoặc thất lạc| G

    F --> P[Định danh trách nhiệm tại hub/tuyến vận chuyển]
    P --> Q{Khách hàng yêu cầu bồi thường?}
    Q -->|Có| R[CSKH mở ticket, chuyển hồ sơ claim khi đủ điều kiện]
    Q -->|Chưa có| S[Lưu biên bản, giữ kiện và chờ quyết định]
    S --> S1{Được phép tiếp tục vận chuyển?}
    S1 -->|Có| C
    S1 -->|Không| S

    G --> T[Điều tra điểm đứt custody]
    T --> U{Tìm thấy kiện?}
    U -->|Có| V[Ghi vị trí, người tìm thấy, audit và scan kiểm soát]
    U -->|Không, có tranh chấp trách nhiệm| W[Thu giải trình hub/tuyến, CCTV và phiếu bàn giao]
    W --> X{Đã đủ bằng chứng để kết luận?}
    X -->|Chưa| W
    X -->|Có| X1[Chốt trách nhiệm, mở claim nếu đủ căn cứ]
```

### Case A — Khách hàng/đơn vị gửi yêu cầu đổi thông tin

Áp dụng cho đổi số điện thoại, địa chỉ giao, ghi chú giao hoặc trường thông tin nhận hàng. Không sửa trực tiếp dữ liệu vận đơn theo lời nhắn miệng tại hub.

1. CSKH/đơn vị có thẩm quyền tạo change request, gắn mã vận đơn, loại yêu cầu, giá trị cần đổi, người yêu cầu và bằng chứng/xác minh cần thiết.
2. Shipment Service kiểm tra vận đơn còn ở giai đoạn được phép đổi. Các loại đổi thông tin giao hàng bị chặn khi vận đơn đã đến `TASK_ASSIGNED` hoặc các trạng thái sau đó trong danh sách khóa.
3. Người có quyền duyệt request. Khi duyệt, backend cập nhật metadata người nhận và ghi lại người duyệt/thời điểm.
4. Backend đánh dấu `requiresLabelReprint` và `blocksOpsUntilLabelReprint`, đồng thời khóa thao tác khai thác tương ứng. Ops phải in nhãn mới và gọi thao tác xác nhận in lại nhãn.
5. Sau xác nhận, cờ cần in lại được gỡ. Hub mới tiếp tục phân loại/điều phối bằng địa chỉ và nhãn mới.
6. Nếu request không đủ căn cứ hoặc bị từ chối, không áp dụng dữ liệu mới; CSKH phản hồi người gửi/người nhận và giữ luồng theo thông tin hiện hành.

```mermaid
flowchart TD
    A[Khách/CSKH gửi yêu cầu đổi thông tin] --> B[Shipment Service kiểm tra trạng thái vận đơn]
    B --> C{Đang ở trạng thái cho phép đổi?}
    C -->|Không| C1[Từ chối đổi theo luồng này, báo CSKH]
    C -->|Có| D[Change request chờ người có quyền duyệt]
    D --> E{Request đủ căn cứ và được duyệt?}
    E -->|Không, cần bổ sung| E1[Giữ nguyên dữ liệu hiện tại, yêu cầu bổ sung]
    E1 --> D
    E -->|Bị từ chối| E2[Thông báo người yêu cầu, tiếp tục theo dữ liệu hiện tại]
    E -->|Được duyệt| F[Cập nhật metadata, ghi người duyệt/thời gian]
    F --> G[Khóa thao tác Ops đến khi in lại nhãn]
    G --> H[Ops in/dán nhãn mới và đối chiếu mã kiện]
    H --> I{Nhãn đúng và in thành công?}
    I -->|Không| I1[Giữ hold, in lại hoặc chuyển cấp xử lý]
    I1 --> H
    I -->|Có| J[Xác nhận label-reprint]
    J --> K[Gỡ cờ chặn]
    K --> L[Hub tiếp tục phân loại/đóng bao/điều phối]
```

### Case B — Mã vận đơn, manifest hoặc scan sai/thiếu/không khớp

Ví dụ: kiện vật lý không có trong manifest, manifest khai một số lượng nhưng hub nhận số lượng khác, cùng mã xuất hiện hai lần, scan bị ghi nhầm vị trí/hub, hoặc có kiện nhưng thiếu scan bàn giao.

1. Nhân viên dừng bước đang làm liên quan đến kiện/bao/chuyến. Không quét một mã khác thay cho kiện thực tế.
2. Kiểm đếm vật lý lần nữa và đối chiếu mã vận đơn, manifest, mã bao, seal, phiếu bàn giao, thời gian và hub nguồn.
3. Ghi nhận mã kiện thật, mã/scan đang lệch, số lượng dự kiến và thực nhận, người bàn giao/nhận, thời điểm, ảnh/seal/CCTV nếu có. Giữ kiện ở khu vực chờ xử lý để tránh đi nhầm tuyến.
4. Nếu xác định được lỗi nhập liệu và người dùng có quyền sửa, thực hiện thao tác sửa được hỗ trợ, lưu audit trail rồi quét/đối chiếu lại.
5. Nếu kiện thật sự thiếu hoặc không truy được scan/custody, chuyển sang **Case C — điều tra kiện thất lạc**.
6. Nếu đang có sai lệch manifest hoặc seal, không xác nhận đóng bao/nhận chuyến như đã khớp trước khi kiểm đếm và xử lý xong.

Các endpoint manifest cho phép thêm/bớt kiện khi trạng thái manifest còn cho sửa; manifest đã sealed/received thì state machine chặn sửa danh sách kiện. Vì vậy cần xử lý chênh lệch trước lúc niêm phong/nhận hoặc dùng quy trình nghiệp vụ có quyền sau đó, thay vì sửa trực tiếp cơ sở dữ liệu.

### Case C — Kiện thất lạc, trôi nổi hoặc đứt dấu vết bàn giao

1. Tra vận đơn, current location, scan timeline, manifest, điểm scan cuối và phiếu bàn giao.
2. Mở investigation case và chỉ định điểm nghi đứt custody: hub lưu kho, tuyến linehaul, phân loại sai hoặc chặng phát cuối.
3. Lưu nhật ký điều tra gồm từng lần kiểm tra, địa điểm, nhân viên, mã bao/seal, khối lượng ghi nhận, độ lệch cân và bất thường.
4. Đơn vị/hub bị nghi ngờ có thể gửi giải trình và bằng chứng, gồm khung giờ CCTV, phiếu bàn giao và ghi chú. Trạng thái bằng chứng tranh chấp được đưa cho người phụ trách xem xét.
5. Nếu tìm thấy kiện, ghi vị trí tìm thấy, người xử lý và scan/đưa kiện về đúng luồng. Đóng điều tra với kết luận tìm thấy.
6. Nếu không tìm thấy và trách nhiệm đã được xem xét, chốt bên chịu trách nhiệm. Nếu có khiếu nại/bồi thường, chuyển sang claim; investigation và claim là hai hồ sơ liên kết nhưng khác mục đích.

Các loại break point được mô hình hóa gồm mất tại hub, mất trên linehaul, phân loại sai và không hạch toán ở chặng phát cuối. Hồ sơ có thể ghi bằng chứng tranh chấp, gia hạn hạn điều trần, kết luận tìm thấy hoặc chuyển claim.

### Case D — Hư hỏng, thiếu hàng hoặc khiếu nại của khách hàng công ty

1. Khi phát hiện kiện hư, rách, seal bất thường hoặc hàng bên trong thiếu, không tiếp tục giao như một kiện bình thường. Chụp ảnh tình trạng kiện/bao/seal, ghi cân nặng thực tế và thời điểm phát hiện.
2. Ghi nhận người bàn giao và người nhận qua từng chặng, manifest/bao liên quan, scan cuối trước khi phát hiện và các điểm đã qua. Giữ kiện để giám định theo phân quyền.
3. Nếu khách hàng/merchant khiếu nại, CSKH tạo ticket theo loại như `DAMAGE_COMPLAINT`, `LOST_IN_TRANSIT` hoặc `COD_DISCREPANCY`, đính kèm ảnh và thông tin vận đơn.
4. Nếu ticket cần bồi thường, CSKH chuyển ticket sang hồ sơ claim. Claim ghi loại sự cố (hư hỏng/thất lạc), số tiền đề nghị, giá trị khai báo, đơn vị chịu trách nhiệm, kết quả giám định và quyết định bồi thường/thanh toán.
5. Nếu liên quan lỗi hub/tuyến hoặc chưa rõ trách nhiệm, mở investigation để phân định điểm đứt. Hồ sơ investigation có thể chuyển tiếp thành claim khi kết luận đủ căn cứ.
6. Chỉ đưa kiện trở lại vận hành sau khi có quyết định xử lý: tiếp tục giao, đóng gói lại, giữ để giám định hoặc hoàn hàng. Trạng thái cụ thể phụ thuộc quyết định nghiệp vụ.

```mermaid
flowchart LR
    A[Khách/merchant báo hư hỏng, mất hàng hoặc COD lệch] --> B[CSKH mở ticket và thu thông tin/bằng chứng]
    B --> C{Loại sự cố}
    C -->|Sai dữ liệu giao nhận| D[Change request, duyệt và in lại nhãn]
    C -->|COD lệch| E[Đối chiếu số tiền, biên nhận, lần thu/nộp và ledger]
    E --> E1{Đối soát được?}
    E1 -->|Có| E2[Điều chỉnh/ghi nhận đối soát có audit]
    E1 -->|Không hoặc có tranh chấp| E3[Chuyển CSKH/Finance điều tra chứng từ]
    C -->|Hư hỏng/thất lạc, đủ căn cứ| F[Claim bồi thường]
    C -->|Chưa rõ kiện đứt ở đâu| G[Investigation truy custody]
    G --> G1{Tìm thấy?}
    G1 -->|Có| G2[Ghi vị trí, audit và scan kiểm soát]
    G1 -->|Không/có tranh chấp| H[Thu CCTV, seal, scan, manifest, phiếu bàn giao]
    H --> H1{Đã đủ căn cứ kết luận?}
    H1 -->|Chưa| H
    H1 -->|Có, xác định mất/hư và trách nhiệm| F
    H1 -->|Không đủ cơ sở claim| H2[Đóng điều tra/ticket với lý do và bằng chứng]
    F --> I[Giám định, xác định giá trị và bên chịu trách nhiệm]
    I --> I1{Hồ sơ được duyệt?}
    I1 -->|Có| J[Phê duyệt bồi thường và thanh toán/settle]
    I1 -->|Thiếu bằng chứng| I2[Bổ sung hồ sơ hoặc điều tra thêm]
    I2 --> I
    I1 -->|Không| I3[Từ chối có lý do, thông báo và lưu audit]
```

## Bảng chọn luồng sự cố

| Tình huống ở hub | Hồ sơ/luồng chính | Việc cần làm trước | Điều kiện quay lại luồng chuẩn |
|---|---|---|---|
| Khách đổi địa chỉ/số điện thoại/ghi chú | Change request | Xác minh, duyệt, cập nhật, khóa và in lại nhãn | Ops xác nhận đã in nhãn mới |
| Không khớp mã/manifest/số lượng | Kiểm kê và xử lý manifest/scan | Dừng đóng bao/xuất chuyến liên quan, đếm và đối chiếu chứng từ | Số liệu vật lý và hệ thống khớp, có audit thao tác sửa |
| Có kiện nhưng thiếu scan hoặc không rõ điểm bàn giao | Investigation | Tra timeline, vị trí cuối, bao/seal và phiếu giao nhận | Tìm thấy và ghi nhận đúng custody hoặc có quyết định kết luận |
| Bao/kiện rách, seal lệch, hàng hư/thiếu | Ticket + giám định, có thể Investigation/Claim | Cách ly, chụp ảnh, ghi khối lượng, seal và người bàn giao | Có quyết định tiếp tục giao, đóng gói lại, hoàn hoặc bồi thường |
| Khách hàng công ty khiếu nại mất/hỏng | CSKH ticket, investigation/claim khi đủ điều kiện | Gắn mã vận đơn và bằng chứng, rà scan/manifest | Claim được kết luận; luồng kiện tiếp tục theo quyết định |
| COD thu/nộp lệch | COD reconciliation + CSKH/Finance nếu tranh chấp | Giữ biên nhận, số tiền, người thu/nộp và mã đơn | Chốt sổ đối soát có audit; không tự đổi trạng thái giao |

## Điều phối kết hợp quota nền và tài xế tự nhận thêm

Mục tiêu là bảo đảm đơn được phủ bởi tài xế phù hợp mà không ép từng tài xế phải hoàn thành một số lượng đơn cố định. Dispatch điều phối một phần tải nền để giữ SLA và độ phủ. Các task còn mở được công bố thành pool tự nhận để tài xế chủ động nhận thêm chuyến và tăng thu nhập.

**Quota là mục tiêu phân bổ của hệ thống theo hub/khu vực/ca, không phải định mức bắt buộc cá nhân.** Tài xế không bị phạt vì không nhận task tự chọn. Mọi task tự nhận phải hiển thị rõ cước/thu nhập dự kiến, khoảng cách, số kiện/COD, thời gian lấy/giao, hub và khu vực trước khi xác nhận.

```mermaid
flowchart TD
    A[Task PICKUP được duyệt hoặc task DELIVERY sẵn sàng] --> B[Chuẩn hóa địa chỉ, tọa độ, hub nguồn/đích và khung giờ]
    B --> C{Có dữ liệu định tuyến hợp lệ?}
    C -->|Không| C1[Đưa vào hàng chờ xử lý dữ liệu, không mở pool sai khu vực]
    C1 --> C2[Ops/điều phối xác minh hub và địa chỉ]
    C2 --> B
    C -->|Có| D[Lập tập tài xế đủ điều kiện]
    D --> E[Kiểm tra ACTIVE, ca làm, quyền, phương tiện/năng lực và tải hiện tại]
    E --> F[So khớp hub, khu vực/phường, geofence và loại task]
    F --> G{Có tài xế phù hợp?}
    G -->|Không| G1[Giữ task chờ hoặc chuyển điều phối thủ công]
    G1 --> G2{Có cho phép mở rộng khu vực?}
    G2 -->|Không| G1
    G2 -->|Có, được Ops duyệt| G3[Mở rộng sang vùng/hub liền kề có tuyến hợp lệ]
    G3 --> D
    G -->|Có| H[Dispatch chia tải nền và pool tự nhận]
    H --> I[Phần nền: phân bổ công bằng task ưu tiên/SLA]
    H --> J[Phần tự chọn: công bố task mở có thu nhập dự kiến]
    I --> K[Tài xế xem task đã gán và xác nhận/điều phối đổi người nếu có xung đột]
    J --> L[Tài xế lọc task theo hub, khu vực, thời gian và loại việc]
    L --> M{Task còn mở và tài xế vẫn đủ điều kiện?}
    M -->|Không| M1[Báo task vừa được nhận/đã hết hạn, tải lại danh sách]
    M -->|Có| N[Giữ task nguyên tử và ghi assignment/audit]
    N --> O{Giữ assignment thành công?}
    O -->|Không, tài xế khác nhận trước| M1
    O -->|Có| P[Task biến mất khỏi pool và hiện trong Nhiệm vụ]
    K --> Q[Thực hiện task theo luồng PICKUP/DELIVERY]
    P --> Q
```

### Cách tính phạm vi đủ điều kiện

Áp dụng riêng cho từng loại task. Tài xế chỉ thấy/nhận task nếu toàn bộ điều kiện an toàn dưới đây đúng:

| Kiểm tra | PICKUP | DELIVERY |
|---|---|---|
| Hub dùng để đối chiếu | Hub lấy/origin hub của người gửi | Hub phát/destination hub của người nhận |
| Địa bàn | Phường/xã, vùng hoặc geofence tại điểm lấy | Phường/xã, vùng hoặc geofence tại điểm giao |
| Tư cách | Tài khoản đang ACTIVE, đúng vai trò, đúng ca/quyền lấy | Tài khoản đang ACTIVE, đúng vai trò, đúng ca/quyền phát |
| Sức chứa | Tải xe, số kiện, khoảng cách và các task đang chạy | Tải xe, số kiện, COD đang giữ và các task đang chạy |
| Task có thể nhận | Chưa hủy/hoàn tất, chưa có courier hoạt động, chưa hết hạn | Chặng cuối đã sẵn sàng, chưa giao/hoàn, chưa có courier hoạt động |
| Vượt phạm vi | Chỉ khi điều phối mở vùng liền kề và có tuyến hợp lệ | Chỉ khi điều phối mở vùng liền kề và có tuyến hợp lệ |

Địa chỉ lấy không dùng hub phát để lọc tài xế, và ngược lại. Nếu vận đơn đổi địa chỉ, đang khóa chờ in nhãn, bị hold do sự cố, đã vào luồng hoàn hoặc đang chờ điều tra, không đưa task liên quan vào pool tự nhận cho đến khi trạng thái được giải quyết.

### Chính sách phân bổ nền và nhận thêm

1. Mỗi hub/ca/khu vực cấu hình một phần tải cần Dispatch chủ động gán để bảo đảm các tuyến khó, task SLA gấp và độ phủ cơ bản.
2. Phần còn lại được đưa vào pool tự nhận. Tài xế có thể nhận ít, nhiều hoặc không nhận thêm tùy ca, vị trí, sức chứa và lựa chọn cá nhân.
3. Task nền được chia theo điều kiện phù hợp, tải hiện tại, SLA, cân bằng giữa tài xế trong cùng vùng và lịch sử tải gần đây. Không dồn toàn bộ việc dễ/thu nhập cao cho cùng một người.
4. Task tự nhận hiển thị thu nhập/cước dự kiến và đặc điểm chuyến trước khi tài xế bấm nhận. Chỉ ghi assignment sau khi server xác nhận task còn mở và kiểm tra điều kiện lần cuối.
5. Nhận task là thao tác nguyên tử. Nếu hai tài xế nhấn gần như đồng thời, chỉ một assignment thành công; người còn lại nhận thông báo task đã có người nhận.
6. Cấu hình giới hạn tải theo thời gian, tải xe, khoảng cách, COD và giờ kết thúc ca để tránh nhận vượt sức hoặc trùng lịch. Khi vượt giới hạn, app không cho nhận thêm nhưng vẫn giữ task nền phù hợp hoặc chuyển lại điều phối.
7. Task không được ai nhận trong thời gian cấu hình sẽ hết hạn khỏi pool và quay về Dispatch/Ops để gán lại, mở rộng vùng có phê duyệt hoặc xử lý nguyên nhân thiếu người.
8. Huỷ/bỏ task sau khi đã nhận phải ghi lý do và trả task về điều phối/pool theo trạng thái. Task đang có scan, đang giữ tiền COD, đang giao dở hoặc đã đóng không được trả pool như task mới.

### Luồng tự nhận task cụ thể

```mermaid
sequenceDiagram
    participant D as Dispatch
    participant MD as Masterdata/Auth
    participant P as Pool task mở
    participant C as Courier Mobile
    participant DB as Dispatch DB
    D->>MD: Lấy hubCodes, vùng tuyến và trạng thái tài xế
    D->>D: Lọc theo loại task, hub đúng chiều, khu vực, ca và tải
    D->>DB: Gán phần quota nền bằng cơ chế công bằng
    D->>P: Công bố task còn lại cùng thu nhập và thời hạn
    C->>P: Lọc task theo PICKUP/DELIVERY, hub và khu vực
    P-->>C: Chỉ trả task đang mở và phù hợp tài xế
    C->>DB: Bấm nhận task với taskId
    DB->>DB: Khóa hàng/transaction, kiểm tra lại task và courier
    alt Task còn mở và tài xế đủ điều kiện
        DB-->>C: Assignment thành công
        DB->>P: Gỡ task khỏi pool
    else Task đã được nhận hoặc tài xế không còn phù hợp
        DB-->>C: Từ chối, trả lý do và làm mới pool
    end
```

### Hành vi khi lỗi

| Lỗi | Kết quả mong muốn |
|---|---|
| Không xác định được hub/địa chỉ/phường | Không mở task ra pool diện rộng; đưa về Ops xác minh dữ liệu |
| Không có tài xế đúng vùng | Chờ tài xế, báo điều phối và chỉ mở vùng liền kề khi người có quyền cho phép |
| Tài xế nghỉ ca/disabled/mất quyền hoặc hub không khớp | Không hiển thị/không cho claim; server kiểm tra lại khi nhận |
| Task vừa bị người khác nhận | Atomic claim thất bại, báo task hết và refresh danh sách |
| Task đã bị huỷ, giao, hoàn, hold hoặc yêu cầu in nhãn | Không vào pool; nếu status đổi trong lúc bấm nhận thì trả conflict |
| Tài xế hết tải, trùng giờ hoặc vượt ngưỡng COD | Chặn nhận thêm và giải thích giới hạn cụ thể |
| Không có mạng khi bấm nhận | Không hiển thị “đã nhận” giả. Retry bằng request idempotent; xác nhận assignment từ server |
| Courier bỏ task trước khi thao tác | Ghi lý do, kiểm tra đã có scan/COD chưa, sau đó mới trả Dispatch hoặc pool |

### Ranh giới hiện tại và phần cần phát triển

Code hiện có auto-assign task PICKUP theo hub nguồn/khu vực lấy và task DELIVERY theo hub đích/khu vực giao; hệ thống cũng có dữ liệu phân tuyến courier theo hub/địa bàn. Endpoint `assign`/`reassign` hiện là API điều phối, app đang lấy danh sách nhiệm vụ đã gán. Chưa thấy API pool task mở và thao tác courier tự claim trong Courier Mobile.

Vì vậy **quota nền + pool nhận thêm là đề xuất bổ sung**, chưa phải hành vi đang chạy. Muốn triển khai cần bổ sung backend list-open-tasks có lọc phạm vi, atomic claim/assignment dành cho courier, giới hạn tải/ca và UI hiển thị thu nhập dự kiến. Không dùng danh sách task đang mở chung cho tất cả courier.

Tham chiếu logic hiện tại: [autoAssignDeliveryTask](../../../services/dispatch-service/src/application/services/tasks.service.ts#L1150), [autoAssignPickupTask](../../../services/dispatch-service/src/application/services/tasks.service.ts#L1422), [API assign/reassign cho điều phối](../../../services/dispatch-service/src/api/controllers/tasks.controller.ts#L78), [danh sách task Courier Mobile](../../../apps/courier-mobile/src/features/tasks/tasks.api.ts#L10).

## Ranh giới chức năng hiện tại

- Change request cho thông tin giao hàng được kiểm tra theo trạng thái vận đơn. Sau khi duyệt, cần xác nhận in lại nhãn trước khi các thao tác Ops bị chặn được tiếp tục.
- Manifest có state machine cho phép sửa danh sách kiện ở trạng thái còn mở; trạng thái đã niêm phong/nhận không cho thay đổi danh sách bằng thao tác sửa thông thường.
- Investigation/claim là hồ sơ xử lý nghiệp vụ và trách nhiệm. Chúng không tự sửa một scan sai thành scan đúng và cũng không thay thế việc lập audit/evidence.
- Courier có luồng báo vấn đề tại chặng giao. Case sai lệch kiểm kê hub, manifest hoặc seal thường do Ops xử lý. Nếu hệ thống chưa có một thao tác chuyên biệt cho một kiểu sai số cụ thể, ghi nhận incident/evidence và chuyển đúng vai trò xử lý thay vì giả định có nút tự động.
- Phản hồi khách hàng/merchant đi qua CSKH ticket. Claim chỉ được mở/đẩy tiếp khi loại sự cố và bằng chứng cần thiết phù hợp.
- COD discrepancy đi qua đối soát COD/Finance và có thể liên kết ticket. Không coi mọi lệch COD là claim bồi thường hàng hóa.
- Sơ đồ gom các nhóm lỗi vận hành có thể gặp, nhưng không thể liệt kê mọi nguyên nhân vật lý hoặc mọi thông báo validation của từng endpoint. Mỗi nhóm cần được ghi mã đơn, thời gian, người thao tác, vị trí, chứng từ và ảnh/CCTV liên quan.
- **Điểm cần lưu ý trong code hiện tại:** `verifyLatestForShipment` lấy bản ghi OTP gần nhất rồi cập nhật `VERIFIED` cùng mã nhận từ payload; hàm này chưa so sánh mã nhập với mã OTP đã phát. Do đó sơ đồ không khẳng định mã OTP sai sẽ bị backend từ chối. Muốn dùng OTP làm điều kiện xác nhận giao, cần bổ sung kiểm tra này ở backend.

## Tham chiếu code

- Duyệt yêu cầu lấy và tạo nhiệm vụ: [tasks.service.ts](../../../services/dispatch-service/src/application/services/tasks.service.ts#L386)
- Duyệt request đổi thông tin và khóa chờ in nhãn: [change-requests.service.ts](../../../services/shipment-service/src/application/services/change-requests.service.ts#L50)
- Xác nhận đã in nhãn: [shipments.service.ts](../../../services/shipment-service/src/application/services/shipments.service.ts#L250)
- Chặn thao tác Ops khi còn yêu cầu in nhãn: [ops-hub-scope.guard.ts](../../../services/gateway-bff/src/common/guards/ops-hub-scope.guard.ts#L608)
- Quy tắc sửa manifest theo trạng thái: [manifests.service.ts](../../../services/manifest-service/src/application/services/manifests.service.ts#L122)
- Điều tra, giải trình và kết luận tìm thấy: [investigations.service.ts](../../../services/shipment-service/src/application/services/investigations.service.ts#L118)
- Chuyển điều tra sang claim: [investigations.service.ts](../../../services/shipment-service/src/application/services/investigations.service.ts#L228)
- Ticket khiếu nại khách hàng và chuyển claim: [cskh.service.ts](../../../services/shipment-service/src/application/services/cskh.service.ts#L706)
