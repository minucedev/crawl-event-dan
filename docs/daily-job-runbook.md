# Daily Job Runbook

## Mục tiêu

Chạy job hằng ngày để tạo file highlights mới cho Đà Nẵng, có retry tự động 1 lần sau 30 phút nếu lần chạy đầu thất bại.

## Prerequisites

- Node.js >= 20
- Đã chạy `npm install`
- Đã cấu hình `.env` hợp lệ (`GEMINI_API_KEY`, `GOOGLE_PLACES_API_KEY`, `SERPAPI_KEY`)

## Lệnh chuẩn

1) Build:

```bash
npm run build
```

2) Chạy hằng ngày (retry 1 lần):

```bash
npm run daily
```

Script `scripts/daily-runner.mjs` sẽ:
- chạy `node dist/index.js danang-highlights ...`
- nếu fail, chờ `RETRY_DELAY_MINUTES` (mặc định 30) rồi retry 1 lần

## Biến môi trường vận hành

- `REPORT_DATE` (mặc định hôm nay, `YYYY-MM-DD`)
- `REPORT_RADIUS_KM` (mặc định `30`)
- `REPORT_EVENT_DAYS` (mặc định `7`)
- `REPORT_LIMIT` (mặc định `50`)
- `RETRY_DELAY_MINUTES` (mặc định `30`)

Ví dụ:

```bash
REPORT_DATE=2026-04-20 REPORT_LIMIT=80 npm run daily
```

## Kỳ vọng output

- File: `data/danang-highlights-YYYY-MM-DD.json`
- Trong `meta` có:
  - `api_usage`
  - `dropped_records`
  - `warnings`

## Quan sát lỗi

- Nếu một source lỗi (ví dụ SerpAPI rate-limit), pipeline vẫn có thể trả kết quả partial + warning.
- Nếu cả 2 lần chạy đều fail, process exit code sẽ là `1` để scheduler đánh dấu thất bại.
