# VQA Task 1 JSON Validator (Cloudflare Pages Web App)

Ứng dụng web tĩnh (HTML/CSS/JavaScript) chuyển đổi 100% logic kiểm tra từ `Task1_Validation_VQA_Json_ver14.py`:
- Kiểm tra toàn bộ **19 nhóm lỗi** (`검수결과_QC` + 18 quy tắc chuẩn).
- Tự động nạp danh sách ánh xạ cố định **`scene_task_map.txt`** (`<tên_scene>\t<frame>\t<tên_task>`, 135.000 cặp `scene + frame` / 1.350 Task) để hiển thị cột **Task** trên cả 19 sheet (web + Excel) và thống kê lỗi theo từng Task.
- Chạy **100% trực tiếp trên trình duyệt** (không upload dữ liệu lên server, tốc độ tức thì kể cả file JSON lớn).
- Xuất báo cáo **Excel `.xlsx`** đủ 19 sheet với đầy đủ màu tiêu đề, căn lề, viền và độ rộng cột.

## Cập nhật danh sách Scene → Task

Thay toàn bộ nội dung file `scene_task_map.txt` theo định dạng mỗi dòng:
```text
<tên_scene><TAB><frame><TAB><tên_task>
```
Sau đó `git push` lên nhánh `main` để Cloudflare Pages tự động cập nhật.

## Deploy lên Cloudflare Pages

1. Push repo này lên GitHub (`https://github.com/thaitranit/Navigation-App.git`).
2. Vào **Cloudflare Dashboard** → **Workers & Pages** → **Create** → chọn tab **Pages** → **Connect to Git**.
3. Chọn repository `thaitranit/Navigation-App`, cấu hình:
   - **Production branch:** `main`
   - **Framework preset:** `None`
   - **Build command:** *(để trống)*
   - **Build output directory:** `.` (hoặc để trống)
4. Bấm **Save and Deploy**.

## Chạy thử trên máy (Local)

```bash
python3 -m http.server 8000
```
Sau đó mở http://localhost:8000 trên trình duyệt.
