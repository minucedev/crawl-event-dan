# crawl-event-dan

Tool CLI Node.js + TypeScript để crawl địa điểm và sự kiện nổi bật ở Đà Nẵng theo hướng API-first.

## Mục tiêu

- Thu thập dữ liệu thực tế từ API ngoài.
- Chuẩn hóa, loại trùng, chấm điểm và lọc chất lượng.
- Dùng Gemini để enrich mô tả ngắn, không tạo facts mới.
- Xuất JSON daily để dùng cho dashboard/app khác.

## Nguồn dữ liệu

- Places: Google Places API
- Events: SerpAPI (Google Events)
- Enrichment: Gemini API (guardrail evidence-map)

## Cài đặt

```bash
npm install
cp .env.example .env
```

Điền key vào `.env`:

- `GEMINI_API_KEY`
- `GOOGLE_PLACES_API_KEY`
- `SERPAPI_KEY`

## Cách dùng

Build:

```bash
npm run build
```

Chạy 1 lần:

```bash
node dist/index.js danang-highlights --date=2026-04-20 --radius=30 --days=7 --limit=50
```

Output:

- `data/danang-highlights-YYYY-MM-DD.json`

## Cách hoạt động

Pipeline chạy theo thứ tự:

1. Parse CLI args và validate ENV.
2. Gọi Google Places + SerpAPI (có cache TTL).
3. Map dữ liệu thô về schema chuẩn.
4. Normalize text/address, dedupe, rank, tính confidence.
5. Quality gate loại record thiếu field quan trọng hoặc confidence thấp.
6. Gemini enrich (`highlights`, `why_notable`, `travel_tips`, `best_time_hint`) với rule bám evidence.
7. Nếu events trong window rỗng thì fallback sang `upcoming` gần nhất.
8. Ghi file JSON + meta (`api_usage`, `warnings`, `dropped_records`).

## Scripts

- `npm run dev`: chạy trực tiếp bằng tsx
- `npm run build`: compile TypeScript
- `npm run daily:once`: chạy pipeline 1 lần
- `npm run daily`: daily runner có retry 1 lần sau 30 phút nếu fail
- `npm test`: chạy unit + integration tests (mocked API)
- `npm run smoke -- --date=YYYY-MM-DD`: kiểm tra output (duplicate/window)

## Kiểm thử

```bash
npm test
```

## Runbook daily job

- `docs/daily-job-runbook.md`
