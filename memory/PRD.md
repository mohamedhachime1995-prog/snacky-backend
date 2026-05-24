# Snacky — Product Requirements (PRD)

## Original Problem Statement
Build "Snacky" — a Moroccan mobile-first food ordering app for tacos, sandwiches, pastilla & drinks. Arabic UI, orange/red/yellow palette. GPS-restricted delivery (3km from Sultan Moulay Slimane University). Admin dashboard with thermal 80mm tickets. Delivery agent portal with WhatsApp OTP.

## Personas
- **Customer**: Browses catalog, orders for pickup/delivery, tracks orders.
- **Admin**: Manages products, prints tickets, dispatches to agents, views stats & live map.
- **Delivery Agent**: Self-registers, receives dispatched orders, accepts infinite concurrent, tracks personal archive.

## Tech Stack
- React + TailwindCSS + Shadcn UI + Leaflet (OpenStreetMap)
- FastAPI + MongoDB (Motor)
- APScheduler (nightly cron at 00:00 Africa/Casablanca)
- JWT auth + bcrypt + httpOnly cookies + localStorage Bearer
- Local image storage + public file serving
- WhatsApp wa.me links (OTP delivery — no SMS cost)

## Implemented Features (CHANGELOG)
### Feb 2026
- ✅ Customer auth (email/phone/password) + admin/delivery roles
- ✅ Catalog with categories, drag/arrow reorder, out-of-stock toggles
- ✅ GPS delivery zone (3km from FST/SMS-U) enforced server-side
- ✅ Cart, pickup time/location, checkout confirmation modal
- ✅ Admin: stats, product CRUD, image upload, dynamic logo
- ✅ Admin: order list, pickup-time sort, late orders red highlight, sound alerts
- ✅ Admin: 80mm thermal ticket print (auto-marks printed + auto-dispatches to delivery)
- ✅ Admin: archive system (manual + nightly cron) with per-day delete
- ✅ Admin: delivery agents map (live), online/offline, WhatsApp OTP share
- ✅ Delivery agent portal: self-register, OTP login, infinite concurrent accept
- ✅ Delivery agent: Archive tab (filter by day/week/all)
- ✅ Admin stats: split "Revenue" into **المداخيل المفترضة** (non-cancelled total) + **المداخيل المحققة** (completed total)
- ✅ Daily order number counter — resets to **100** at 00:00 Africa/Casablanca (atomic via MongoDB `daily_order_counters`)
- ✅ Ticket minimalized: shows only Order# (daily), customer name, address, total, time — items list removed

## Roadmap / Backlog
### P1
- WhatsApp/SMS notifications to customers on status changes
### P2
- Coupon & promotional offers system
- CSV export for delivery agent archive
- Cron to soft-delete unused images in object storage
- Top-products / peak-hours analytics dashboard
### Refactor
- Split `server.py` (~2250 lines) into routers (`routes/admin.py`, `routes/delivery.py`, `routes/auth.py`, `routes/orders.py`)

## Key Endpoints
- `POST /api/orders` → returns `daily_number`
- `GET /api/admin/orders` / `GET /api/admin/orders/{id}` → includes `daily_number`
- `GET /api/admin/stats` → returns `revenue_expected`, `revenue_realized`, `revenue` (compat)
- `POST /api/admin/orders/archive` / `DELETE /api/admin/archive/{id}`
- `GET/POST /api/delivery/archive`
- `PATCH /api/products/{id}/availability`

## DB Collections
- `users`, `products`, `orders`, `delivery_archive`, `archived_orders`, `daily_order_counters` (new)
- `daily_order_counters`: `{ _id: "YYYY-MM-DD" (Casablanca), seq: <int> }` — atomic `$inc` upsert

## Environments
- Local: http://localhost:3000 (frontend) + http://localhost:8000 (backend)

## Credentials
See `/app/memory/test_credentials.md`
