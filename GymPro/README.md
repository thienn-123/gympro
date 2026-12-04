# GymPro

GymPro là ứng dụng quản lý phòng gym xây dựng bằng React/Vite, Express và MongoDB/Mongoose.

## Yêu cầu

- Node.js 18 trở lên và npm
- MongoDB local hoặc MongoDB Atlas

## Cài đặt và chạy

Tạo `server/.env` từ file mẫu và điền URI MongoDB Atlas/local:

```powershell
cd server
Copy-Item .env.example .env
npm install
```

Mẫu cấu hình:

```env
PORT=5000
MONGO_URI=mongodb+srv://USER:PASSWORD@cluster.example.mongodb.net/gympro?retryWrites=true&w=majority
JWT_SECRET=replace_with_a_long_random_secret
CLIENT_URL=http://localhost:5173
```

Nạp dữ liệu demo (Admin, PT, hội viên và gói tập), sau đó khởi động API:

```powershell
npm run seed
npm run dev
```

Mở terminal thứ hai:

```powershell
cd client
npm install
npm run dev
```

Mở <http://localhost:5173>. API health check ở <http://localhost:5000/api/health>.

Không commit `server/.env`; hãy dùng secret khác khi triển khai thật. Mật khẩu demo là `Admin123!`:

- Admin: `admin@gympro.com`
- PT: `trainer@gympro.com`
- Hội viên: `member@gympro.com`

## Luồng nghiệp vụ

1. Hội viên đăng ký tài khoản, chọn gói Gym/PT và có thể nhập mã khuyến mãi.
2. Đăng ký tạo khoản thanh toán chờ xác nhận. Admin xác nhận đã thu tại trang Thanh toán.
3. Gói Gym kích hoạt sau xác nhận tiền. Gói PT chuyển sang chờ PT nhận; sau khi PT nhận, hội viên mới đặt lịch.
4. Admin ghi nhận hội viên check-in gói Gym; mỗi gói hội viên được điểm danh một lần mỗi ngày. Hội viên xem lịch sử điểm danh.
5. PT mở khung giờ trống. Hội viên chọn khung phù hợp; PT xác nhận, đánh dấu hoàn thành hoặc ghi nhận vắng mặt. Buổi hoàn thành trừ một lượt PT.
6. PT tạo giáo án cho hội viên đang phụ trách. Hội viên xem giáo án và đánh giá PT sau khi có buổi tập hoàn thành.
7. Admin quản lý người dùng, gói tập, thanh toán, mã giảm giá và thông báo; dashboard tổng hợp doanh thu và hoạt động.

Hội viên có thể thanh toán tiền mặt tại quầy hoặc chuyển khoản online bằng VietQR. Chuyển khoản cần được admin đối soát thủ công trước khi kích hoạt gói.

## QR payments and trainer demo profiles

Set these values in server/.env to enable online QR transfers:

    VIETQR_BANK_ID=your_bank_BIN_or_code
    VIETQR_BANK_NAME=your_bank_name
    VIETQR_ACCOUNT_NO=your_real_account_number
    VIETQR_ACCOUNT_NAME=YOUR_UPPERCASE_ACCOUNT_NAME

The app creates a VietQR transfer with the exact discounted amount and a unique GymPro transfer note. Members report that they transferred; an admin must verify the bank statement and confirm the payment. This project does not receive automatic bank webhooks. A PT package becomes bookable after payment confirmation and trainer acceptance.

Run npm run seed from server to add four sample PT profiles and demo packages. The sample PT accounts use the documented demo password.
