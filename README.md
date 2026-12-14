<div align="center">

# AureliaPOS — Universal Multi-Retail ERP, POS, Storefront & GPS Dispatch Platform

**Full-Stack TypeScript Retail Management System supporting 5 Industry Verticals, Fixed-Viewport Supermarket Billing, Mobile Barcode Ordering, Flexible Category & Barcode Printing, Real-Time Customer Pole Display, and Two-Stage OTP Courier Tracking.**

[![TypeScript](https://img.shields.io/badge/TypeScript-5.8-3178C6?style=for-the-badge&logo=typescript&logoColor=white)](https://www.typescriptlang.org/)
[![React](https://img.shields.io/badge/React-Vite-61DAFB?style=for-the-badge&logo=react&logoColor=black)](https://react.dev/)
[![Express](https://img.shields.io/badge/Express-REST%20%2B%20WebSocket-000000?style=for-the-badge&logo=express&logoColor=white)](https://expressjs.com/)
[![SQLite](https://img.shields.io/badge/SQLite-WAL%20Embedded%20DB-003B57?style=for-the-badge&logo=sqlite&logoColor=white)](https://www.sqlite.org/)

</div>

---

## Table of Contents

1. [Platform Overview & Capabilities](#platform-overview--capabilities)
2. [System Architecture & Diagrams](#system-architecture--diagrams)
3. [Multi-Surface Visual Walkthrough (Website, POS & Admin)](#multi-surface-visual-walkthrough-website-pos--admin)
   - [Customer Storefront & 4-Photo Product Gallery](#1-customer-storefront--4-photo-product-gallery)
   - [Counter POS Terminal & Long Thermal Receipts](#2-counter-pos-terminal--long-thermal-receipts)
   - [Customer-Facing Pole Display](#3-customer-facing-pole-display)
   - [Mobile Ordering & Barcode POS Handheld App](#4-mobile-ordering--barcode-pos-handheld-app)
   - [ERP Admin Console (KPIs, Categories, Barcodes, Stock Reports, POs & Dispatch)](#5-erp-admin-console-kpis-categories-barcodes-stock-reports-pos--dispatch)
   - [Delivery Rider GPS & Two-Stage OTP App](#6-delivery-rider-gps--two-stage-otp-app)
   - [Brand Assets & Production Build Center](#7-brand-assets--production-build-center)
4. [Supported Retail Verticals & Store Provisioning](#supported-retail-verticals--store-provisioning)
5. [Database Schema (16 SQLite Tables)](#database-schema-16-sqlite-tables)
6. [REST API & WebSocket Reference](#rest-api--websocket-reference)
7. [Repository & Project Structure](#repository--project-structure)
8. [Quick Start, Testing & Production Builds](#quick-start-testing--production-builds)
9. [Demo Accounts & Test OTPs](#demo-accounts--test-otps)

---

## Platform Overview & Capabilities

AureliaPOS (`aurelia-retail-os`) unifies e-commerce retail, counter billing, back-office ERP, handheld barcode ordering, and live courier telemetry inside a single monorepo workspace powered by `@aurelia/shared`, `@aurelia/server`, and `@aurelia/web`:

| Module / Surface | Route | Security Gate | Primary Capabilities |
| :--- | :--- | :--- | :--- |
| **Customer Storefront** | `/` | Customer Login required before cart add / order submit | Multi-store switcher (`5` verticals), live search, dynamic categories, **4 original product photos** per SKU (plus optional ERP-uploaded 3D view), checkout, printable invoice, and live GPS order tracker |
| **Counter POS Terminal** | `/pos` | POS Cashier / Manager PIN (`PosLoginGate`) | Non-scrolling locked desktop viewport (`h-[calc(100vh-57px)]`), internal scrollable catalog cards with real product photos, barcode scanner modal & `F1`/`F2`/`F4`/`F9` shortcuts, walk-in customer save (optional phone), plywood sq.ft calculator, split payment, shift cash drawer, 80mm / 58mm / A4 thermal long receipts |
| **Mobile Ordering & Barcode POS** | `/mobile-pos` | POS Cashier / Manager PIN (`PosLoginGate`) | Handheld-sized `430px` ordering UI, camera/USB/manual barcode scanning straight into bills, walk-in customer records (name required, mobile optional), customer directory, and mobile bill printing |
| **Customer Pole Display** | `/customer-view` | Synced to store terminal | Dual-screen customer-facing display via WebSocket channel `customer-view:<storeId>` showing live items, GST breakdown, savings, QR digital bill, and payment status |
| **ERP & Back-Office Console** | `/erp` | Staff / Manager Login (`PosLoginGate`) | Revenue & channel KPIs, flexible categories CRUD, 4-photo + optional 3D product upload, Bulk CSV import, EAN-13 generator & A4/thermal barcode sticker printing, Stock In / Stock Out / Audit ledger & valuation reports, Vendor POs & atomic GRN receiving, live dispatch OTP monitor, and Retail Store Cloning |
| **Delivery Rider GPS App** | `/delivery-app` | Driver Login (`DRIVER` role) | Multi-tab courier app (`Queue`, `Active Delivery`, `Earnings`, `Profile`), order acceptance, Store Desk Pickup OTP verification (`"Yes, product taken"`), live GPS coordinate streaming, Customer OTP proof-of-delivery & COD Cash/UPI collection |
| **Brand & Build Center** | `/builds` | Public reference | Vector & PNG icons, live splash screen previews, PWA manifests (`manifest-pos.webmanifest`, `manifest-driver.webmanifest`), and portable build artifacts |

---

## System Architecture & Diagrams

### 1. High-Level System Architecture

```mermaid
flowchart TB
    subgraph Clients["Frontend Surfaces (React + Vite + Tailwind CSS v4)"]
        Web["Customer Website (/)"]
        POS["Counter POS Terminal (/pos)"]
        MPOS["Mobile Barcode POS (/mobile-pos)"]
        Pole["Customer Pole Display (/customer-view)"]
        ERP["ERP & Back-Office Admin (/erp)"]
        Rider["Delivery Rider GPS App (/delivery-app)"]
    end

    subgraph Realtime["Real-Time Transport"]
        WS["WebSocket Hub (/ws)<br/>Channels: store:{id}, delivery:{id}, customer-view:{id}"]
        REST["REST API (/api/*) + Multipart Uploads (/uploads/*)"]
    end

    subgraph Backend["Unified Node.js Server (@aurelia/server)"]
        Auth["Auth & Role Middleware<br/>(CUSTOMER, POS_CASHIER, STORE_MANAGER, DRIVER)"]
        Calc["Shared Tax & Pricing Engine (@aurelia/shared)<br/>GST, CGST/SGST Slabs, Plywood Sq.Ft, EAN-13"]
        ERPSvc["ERP Engine<br/>Categories, PO/GRN, Stock Ledger & Valuation Reports"]
        OrderSvc["Order & Delivery Engine<br/>Atomic Stock Deduction, ETA, Two-Stage OTP"]
    end

    subgraph Storage["Persistence & Static Assets"]
        DB[("SQLite WAL Database<br/>(16 Relational Tables)")]
        Media["Product Galleries & Uploads<br/>(/products/*.jpg & /uploads/*)"]
    end

    Web & POS & MPOS & ERP & Rider --> REST
    POS --> WS
    Pole <--> WS
    ERP & Rider & Web <--> WS

    REST --> Auth & Calc & ERPSvc & OrderSvc
    Auth & ERPSvc & OrderSvc --> DB
    REST --> Media
```

### 2. Order, Stock Deduction & Two-Stage OTP Delivery Lifecycle

```mermaid
sequenceDiagram
    actor Cust as Customer / Cashier
    participant UI as Storefront / POS / Mobile POS
    participant API as Express Server + SQLite
    participant ERP as ERP Dispatch Console
    actor Driver as Delivery Rider App

    Cust->>UI: Login + Scan/Select Products + Checkout
    UI->>API: POST /api/orders (Bearer token)
    API->>API: Calculate GST slabs, deduct stockQty & log POS_SALE / WEB_ORDER
    API-->>UI: 201 Order + Receipt (80mm / 58mm / A4) + deliveryId
    API-->>ERP: Broadcast order:created via WebSocket

    Note over ERP,Driver: Stage 1 — Store Pickup Handover
    Driver->>API: POST /api/deliveries/:id/accept
    ERP-->>Driver: Staff shares Store Pickup OTP (e.g. 3194)
    Driver->>API: POST /api/deliveries/:id/pickup (pickupOtp + "Yes, product taken")
    API->>API: Verify pickupOtp, set status = IN_TRANSIT

    loop Live Route Telemetry
        Driver->>API: POST /api/deliveries/:id/location (lat, lng, speed, heading)
        API-->>UI: Broadcast delivery:gps to Storefront & ERP Map
    end

    Note over Driver,Cust: Stage 2 — Customer OTP & COD Settlement
    Driver->>API: POST /api/deliveries/:id/complete (customerOtp + paymentMethod)
    API->>API: Verify customerOtp, settle COD_PENDING -> PAID, credit rider payout
    API-->>ERP: Broadcast delivery:updated (status = DELIVERED / COMPLETED)
```

### 3. ERP Inventory, Flexible Categories & Procurement Flow

```mermaid
flowchart LR
    V["Vendor Directory"] --> PO["Create Purchase Order<br/>(PO Status: SENT)"]
    PO --> GRN["Receive Goods (GRN)<br/>Atomic Stock + Cost Update"]
    GRN --> Ledger["inventory_movements Ledger"]

    Cat["Flexible Category CRUD<br/>(/api/categories)"] --> Catalog["Product Catalog & Upload<br/>(4 Photos + Optional 3D Asset + EAN-13)"]
    Catalog --> Labels["Printable Barcode Stickers<br/>(A4 3-Col Sheet / Thermal Roll)"]
    Catalog --> Sync["Synced to Website, POS & Mobile POS"]

    Scan["Scan to Inventory<br/>(Camera / USB / Manual)"] --> Adjust["Stock In (+) / Stock Out (-) / Audit Count"]
    Adjust --> Guard{"Prevent Negative<br/>Stock on Exit"}
    Guard -- Valid --> Ledger
    Ledger --> Report["Stock Audit & Valuation Report<br/>(A4 Print + CSV Export)"]
```

---

## Multi-Surface Visual Walkthrough (Website, POS & Admin)

### 1. Customer Storefront & 4-Photo Product Gallery

- Customers switch across all seeded retail storefronts (`FreshMart Hypermarket`, `TimberCraft & Ply Depot`, `Atelier Oak & Living`, `VoltEdge Tech Mart`, `CarePlus Medico & Mart`), filter by real-time ERP categories, search SKUs/names, inspect **4 distinct original photos** per product inside a clean lightbox gallery (zero default 3D box — with an optional `3D View` tab only if an admin uploaded a 3D file in ERP), and authenticate (`CustomerAuthModal`) prior to cart additions.

![Customer Storefront Website](docs/screenshots/01-customer-website.png)

<details open>
<summary><strong>Single Product 4-Photo Gallery Modal</strong> — Displays 4 different original photos of the exact product with zoom and slide navigation</summary>

![Single Product 4-Photo Gallery Modal](docs/screenshots/02-product-4-photos.png)

</details>

---

### 2. Counter POS Terminal & Long Thermal Receipts

- **Fixed Non-Scrollable Desktop Shell**: Locked to `lg:h-[calc(100vh-57px)]` so top Register Controls, search/scanner bar, customer details, recent invoices bar, and the `Checkout & Print Bill (F4)` footer never scroll off-screen (`scrollHeight === innerHeight`).
- **Smooth Independent Panes**: Left product grid displays original photos per SKU with 1-tap billing and quick 4-photo modal inspection; right bill lines scroll smoothly inside the active cart container while supporting `Save Record` walk-in customers (`phone` optional), line discounts, and 1-click **22-item supermarket bill** simulation.

![Counter POS Terminal Fixed Viewport](docs/screenshots/03-pos-terminal.png)

<details open>
<summary><strong>Supermarket Long Thermal Receipt Print Preview</strong> — Supports 80mm continuous thermal rolls, 58mm thermal paper, A4 Tax Invoices & raw ESC/POS TXT export</summary>

![Long Supermarket Thermal Receipt Preview](docs/screenshots/04-thermal-long-bill.png)

</details>

---

### 3. Customer-Facing Pole Display

- Dedicated second-screen display (`/customer-view`) synchronized live over WebSocket (`customer-view:<storeId>`), showing running cart items, instant MRP savings, GST totals, loyalty points earned, and QR digital receipt code after checkout.

![Customer Pole Display](docs/screenshots/05-customer-pole-display.png)

---

### 4. Mobile Ordering & Barcode POS Handheld App

- Built for store floor staff and queue-busting billing (`/mobile-pos`): authenticated POS login/logout, camera (`BarcodeDetector`) + manual/USB barcode input adding items straight into the active bill, walk-in customer records supporting **Name only or Name + Optional Mobile**, Customer directory lookup, Payment tender (`CASH`, `UPI`, `CARD`), and instant thermal printing.

![Mobile Ordering and Barcode POS Handheld App](docs/screenshots/06-mobile-pos-app.png)

---

### 5. ERP Admin Console (KPIs, Categories, Barcodes, Stock Reports, POs & Dispatch)

All back-office ERP operations live behind Manager/Staff authentication (`/erp`):

#### A. Revenue KPIs, Sales Channel Breakdown & Low-Stock Reorder Queue

![ERP Admin Overview Dashboard](docs/screenshots/07-erp-admin-overview.png)

#### B. Flexible Categories & Catalog Sync

- Create, rename (automatically cascades across products), and delete empty categories dynamically; filter SKUs per category, scan barcodes to find/create items, edit SKUs, print barcode stickers, or bulk import via CSV.

![ERP Catalog and Flexible Categories Manager](docs/screenshots/08-erp-catalog-categories.png)

#### C. ERP Product Upload Modal (4 Photo Slots, Optional 3D Upload & EAN-13 Generator)

- Upload up to **4 distinct photos** per product (`galleryImages`), optionally attach a **3D-visualized image/model** (`model3dUrl`, shown only when present), pick or inline-create categories, and auto-generate valid check-digit **EAN-13** barcodes with live SVG preview.

![ERP Upload Product 4-Photo and Barcode Modal](docs/screenshots/15-erp-upload-4photos.png)

#### D. Printable Barcode Sticker Sheets (A4 3-Col Sheet & Thermal Roll)

- Select individual products or filter by category, choose copies per SKU, and print calibrated barcode stickers via `#printable-bill-root`.

![ERP Printable Barcode Stickers Modal](docs/screenshots/09-erp-barcode-labels.png)

#### E. Inventory Entry/Exit, Audit Ledger, Valuation KPIs & Printable Stock Report

- Dedicated **Stock In (`STOCK_IN`)**, **Stock Out (`STOCK_OUT`)** (guarded against negative stock), and **Physical Audit Count (`AUDIT_SET`)** modes, **Scan to Inventory** barcode lookup, live projected balance preview, immutable `inventory_movements` ledger, per-SKU In/Out and cost/retail profit valuation report table, **Print Report (A4)** modal, and **Export CSV**.

![ERP Inventory Stock In Out Audit and Valuation Report](docs/screenshots/10-erp-inventory-reports.png)

#### F. Vendors & Purchase Orders (POs) with Goods Receipt (GRN)

- Issue multi-line Purchase Orders to suppliers, print PO documents, and execute 1-click **Receive Stock (GRN)** to atomically increment inventory and log `PO_RECEIPT` movements.

![ERP Purchase Orders and Vendors](docs/screenshots/11-erp-purchase-orders.png)

#### G. Live GPS Dispatch & Store Pickup OTP Console

- Monitor active assignments on an interactive Leaflet route map (`accuracy_meters`, `speed_kmh`, `heading_deg`, ETA) alongside **Store Pickup OTP** and **Customer Delivery OTP** verification codes.

![ERP Delivery Dispatch and Live GPS Monitor](docs/screenshots/12-erp-dispatch-otp.png)

---

### 6. Delivery Rider GPS & Two-Stage OTP App

- Authenticated courier companion app (`/delivery-app`) featuring 4 mobile pages (`Queue`, `Active`, `Earnings`, `Profile`): riders accept pending jobs, enter the **Store Desk Pickup OTP** and tap **`Yes, product taken`**, stream live GPS telemetry along the customer route, and verify the **Customer Delivery OTP + COD Cash/UPI Collection** to close orders.

![Delivery Rider GPS and Pickup OTP App](docs/screenshots/13-delivery-rider-gps.png)

---

### 7. Brand Assets & Production Build Center

- Centralized asset viewer (`/builds`) showcasing SVG vector marks, generated `192px`/`512px` PNG app icons, splash screen testers, PWA manifests, and portable production packaging details.

![Brand Assets and Build Center](docs/screenshots/14-brand-and-builds.png)

---

## Supported Retail Verticals & Store Provisioning

From **ERP -> Create / Clone Retail POS**, operators can spin up unlimited isolated retail stores pre-configured from `RETAIL_VERTICAL_TEMPLATES` in [packages/shared/src/verticals.ts](packages/shared/src/verticals.ts):

| Vertical Key | Seeded Store | Key Features Enabled | Starter Categories |
| :--- | :--- | :--- | :--- |
| `supermarket` | **FreshMart Hypermarket** (`34` SKUs) | Barcode scanning, weight scale (`kg`/`g`), batch/expiry tracking, multi-slab GST & continuous 80mm bills | `Rice & Flour Bags`, `Fresh Produce & Dairy`, `Bakery & Chocolates`, `Cool Drinks & Beverages`, `Packaged Foods & Pantry`, `Mops, Detergents & Cleaners`, `Shampoo, Conditioner & Care` |
| `plywood` | **TimberCraft & Ply Depot** (`10` SKUs) | Sheet dimension & thickness metadata (`8×4 ft`, sq.ft calculator) & contractor B2B GSTIN billing | `Marine & BWP Plywood`, `MDF & HDHMR Boards`, `Decorative Laminates`, `Natural Veneers`, `Architectural Hardware`, `Adhesives & Edge Bands` |
| `furniture` | **Atelier Oak & Living** (`8` SKUs) | White-glove assembly scheduling & dispatch workflows | `Living Room`, `Dining & Kitchen`, `Bedroom & Wardrobes`, `Home Office`, `Lighting & Decor` |
| `electronics` | **VoltEdge Tech Mart** (`8` SKUs) | Serial/IMEI tracking, extended warranty plans & installation dispatch | `Televisions & Audio`, `Cooling & Appliances`, `Laptops & Accessories`, `Smart Home & Networking`, `Power & Cables` |
| `pharmacy` | **CarePlus Medico & Mart** (`8` SKUs) | Batch lot & expiry tracking, medical devices & OTC wellness | `Prescription Care`, `Vitamins & Supplements`, `Medical Devices`, `First Aid & Hygiene`, `Nutrition & Hydration` |

---

## Database Schema (16 SQLite Tables)

Defined in [apps/server/src/db/database.ts](apps/server/src/db/database.ts) using built-in Node SQLite (`WAL` mode + foreign keys enabled):

```mermaid
erDiagram
    stores ||--o{ categories : organizes
    stores ||--o{ products : stocks
    stores ||--o{ customers : serves
    stores ||--o{ vendors : procures_from
    stores ||--o{ purchase_orders : issues
    stores ||--o{ orders : processes
    stores ||--o{ pos_shifts : opens
    stores ||--o{ inventory_movements : tracks
    stores ||--o{ deliveries : dispatches

    users ||--o{ sessions : authenticates
    vendors ||--o{ purchase_orders : fulfills
    purchase_orders ||--o{ purchase_order_items : contains
    products ||--o{ purchase_order_items : replenished_in
    products ||--o{ inventory_movements : audited_in

    orders ||--o{ order_items : contains
    orders ||--o| deliveries : dispatches_via
    drivers ||--o{ deliveries : assigned_to
    deliveries ||--o{ delivery_gps_points : streams
```

<details>
<summary><strong>Complete Table Reference (All 16 Tables)</strong></summary>

1. `stores` — Multi-tenant store profiles, vertical settings, tax labels/IDs, receipt footer/width, coordinates, and feature flags JSON.
2. `users` — Role accounts (`CUSTOMER`, `POS_CASHIER`, `STORE_MANAGER`, `DRIVER`) with PBKDF2-HMAC password/PIN hashes, staff/rider codes, and loyalty points.
3. `sessions` — Stateful bearer tokens with expiry timestamps per role session.
4. `categories` — Flexible per-store categories (`UNIQUE(store_id, name)`), colors, sort orders.
5. `products` — Full SKU catalog with `barcode`, `image_url`, `gallery_json` (up to 4 photos), optional `model_3d_url`, `mrp`, `price`, `cost_price`, `tax_rate`, `hsn_code`, `stock_qty`, `reorder_level`, batch/serial/dimension JSON.
6. `customers` — Store customer directory including walk-in entries with optional phone/email/address, GSTIN, and loyalty balances.
7. `vendors` — Supplier directory with GSTIN, contact info, payment terms, and ratings.
8. `purchase_orders` & `purchase_order_items` — Procurement pipeline (`SENT`, `RECEIVED`) with expected dates and unit costs.
9. `orders` & `order_items` — Omnichannel bills (`POS`, `WEB`) storing tax breakdowns, MRP savings, tender splits, batch/serial snapshots, and `PAID` / `COD_PENDING` state.
10. `drivers`, `deliveries` & `delivery_gps_points` — Courier roster, two-stage OTP fields (`pickup_otp`, `otp_code`), COD amounts/collection metadata, rider payout, and breadcrumb GPS telemetry (`lat`, `lng`, `accuracy_meters`, `speed_kmh`, `heading_deg`).
11. `inventory_movements` — Immutable ledger recording `PO_RECEIPT`, `POS_SALE`, `WEB_ORDER`, and `ADJUSTMENT` deltas plus `balance_after`.
12. `pos_shifts` — Register cash drawer sessions tracking `opening_cash`, `expected_cash`, `actual_cash`, and `order_count`.

</details>

---

## REST API & WebSocket Reference

All API routes are mounted under `/api` in [apps/server/src/app.ts](apps/server/src/app.ts):

| Domain | Endpoints | Description |
| :--- | :--- | :--- |
| **Health** | `GET /api/health` | Service status check, store count & active product count |
| **Auth** | `POST /api/auth/register`, `POST /api/auth/login`, `GET /api/auth/me`, `POST /api/auth/logout` | Multi-role authentication (`CUSTOMER`, `POS_CASHIER`, `STORE_MANAGER`, `DRIVER`) |
| **Stores** | `GET /api/stores`, `GET /api/stores/vertical-templates`, `GET /api/stores/:idOrSlug`, `POST /api/stores`, `PATCH /api/stores/:id` | Multi-tenant store lookup & 1-click vertical store cloning with starter seed |
| **Products & Media** | `GET /api/products`, `POST /api/products`, `PATCH /api/products/:id`, `DELETE /api/products/:id`, `POST /api/products/bulk-csv`, `GET /api/products/csv-template`, `POST /api/uploads`, `GET /api/assets/product-art` | Full SKU CRUD (`galleryImages`, optional `model3dUrl`, auto EAN-13), Multer upload for photos & `.glb`/`.gltf`, bulk CSV ingestion |
| **Categories** | `GET /api/categories`, `POST /api/categories`, `PATCH /api/categories/:id`, `DELETE /api/categories/:id` | Dynamic category management (renaming cascades across store products) |
| **Inventory & Reports** | `GET /api/inventory/movements`, `POST /api/inventory/adjust`, `GET /api/inventory/report`, `GET /api/analytics` | Stock In (`STOCK_IN`), Stock Out (`STOCK_OUT`), Audit Count (`AUDIT_SET`), valuation summary & KPI analytics |
| **Procurement** | `GET /api/vendors`, `POST /api/vendors`, `GET /api/purchase-orders`, `POST /api/purchase-orders`, `POST /api/purchase-orders/:id/receive` | Supplier creation, Purchase Order issuing & atomic Goods Receipt (GRN) |
| **Customers, POS & Orders** | `GET /api/customers`, `POST /api/customers`, `GET /api/orders`, `GET /api/orders/:id`, `POST /api/orders`, `GET /api/shifts`, `POST /api/shifts/open`, `POST /api/shifts/:id/close`, `GET /api/customer-display/:storeId`, `POST /api/customer-display/:storeId` | Authenticated order checkout (enforces Customer / POS session), walk-in customer capture (optional mobile), shift drawer & Pole Display sync |
| **Deliveries & GPS** | `GET /api/drivers`, `PATCH /api/drivers/:id/status`, `GET /api/deliveries`, `GET /api/deliveries/:id`, `POST /api/deliveries/:id/accept`, `POST /api/deliveries/:id/pickup`, `POST /api/deliveries/:id/location`, `POST /api/deliveries/:id/complete`, `POST /api/deliveries/:id/assign`, `POST /api/deliveries/:id/status` | Full two-stage OTP dispatch lifecycle (`pickupOtp` + customer POD `otpCode` + COD cash/UPI collection + real-time telemetry) |

### WebSocket Protocol (`/ws`)

Managed by `RealtimeHub` ([apps/server/src/ws/hub.ts](apps/server/src/ws/hub.ts)):

- Client subscribes: `{ "type": "subscribe", "channel": "store:freshmart" | "delivery:<id>" | "customer-view:freshmart" }`
- POS Terminal pushes cart live: `{ "type": "customer-view:sync", "payload": PosCustomerDisplayState }`
- Server broadcasts events: `customer-view:update`, `order:created`, `po:received`, `inventory:adjusted`, `delivery:gps`, `delivery:updated`

---

## Repository & Project Structure

```text
Pos- Retail/
├── apps/
│   ├── server/                         # Unified Express + SQLite + WebSocket Backend
│   │   └── src/
│   │       ├── __tests__/api.test.ts   # End-to-end REST & OTP workflow integration tests
│   │       ├── db/
│   │       │   ├── database.ts         # SQLite schema & safe column migrations (16 tables)
│   │       │   ├── mappers.ts          # Product gallery, dimension & domain row mappers
│   │       │   └── seed.ts             # Multi-vertical catalog seeder (68 products, 5 stores)
│   │       ├── routes/
│   │       │   ├── auth.ts             # Token & PBKDF2 authentication endpoints
│   │       │   ├── deliveries.ts       # Courier accept, Store Pickup OTP, GPS & Customer OTP POD
│   │       │   ├── erp.ts              # Categories, Vendors, PO/GRN, Inventory & Analytics
│   │       │   ├── orders.ts           # Customers, authenticated Orders, Shifts & Pole Display
│   │       │   ├── products.ts         # Catalog CRUD, CSV import, Multer media uploads
│   │       │   └── stores.ts           # Multi-tenant store profiles & vertical templates
│   │       ├── utils/productArt.ts     # Dynamic SKU vector artwork fallback generator
│   │       ├── ws/hub.ts               # Real-time WebSocket pub/sub hub
│   │       ├── app.ts                  # Express app factory & production static hosting
│   │       └── index.ts                # Server entrypoint (default port 4000)
│   └── web/                            # React 18 + Vite + Tailwind CSS v4 Frontend
│       ├── public/
│       │   ├── icons/                  # Auto-generated 192px/512px PNG & SVG app icons
│       │   ├── products/               # 280 unique product gallery photos (<sku>-[1..4].jpg)
│       │   ├── manifest-*.webmanifest  # PWA installation manifests
│       │   └── sw.js                   # Offline-aware Service Worker
│       └── src/
│           ├── components/
│           │   ├── auth/               # CustomerAuthModal & PosLoginGate components
│           │   ├── barcodes/           # BarcodeScannerModal & BarcodeLabelPrintModal
│           │   ├── brand/              # BrandMark & interactive SplashScreen overlays
│           │   ├── erp/                # ErpInventoryReportsPanel (Stock In/Out & Valuation)
│           │   ├── maps/               # LiveGpsMap (Leaflet telemetry + route polyline)
│           │   ├── print/              # ThermalReceipt (58mm/80mm/A4), BarcodeSvg & PrintModal
│           │   ├── products/           # Product3DViewer (4-photo gallery + opt. 3D) & DetailModal
│           │   └── WorkspaceShell.tsx    # Platform navigation bar
│           ├── context/                # AuthContext (multi-role sessions) & StoreContext
│           ├── hooks/                  # useRealtime WebSocket hook
│           ├── lib/api.ts              # Typed REST client
│           └── pages/
│               ├── StorefrontPage.tsx  # Customer E-Commerce Storefront (/)
│               ├── PosTerminalPage.tsx # Fixed-Viewport Counter POS (/pos)
│               ├── MobilePosAppPage.tsx# Handheld Barcode Ordering & POS (/mobile-pos)
│               ├── CustomerViewPage.tsx# Synced Customer Pole Display (/customer-view)
│               ├── ErpAdminPage.tsx    # Back-Office ERP & Store Builder (/erp)
│               ├── DeliveryAppPage.tsx # Delivery Rider GPS & OTP App (/delivery-app)
│               └── BuildsBrandPage.tsx # Brand System & Build Center (/builds)
├── packages/
│   └── shared/                         # Shared Types, Tax/Pricing Math, Vertical Templates
│       └── src/
│           ├── __tests__/              # Tax, MRP savings, EAN-13 & geometry unit tests
│           ├── calculations.ts         # Line-item GST, CGST/SGST slabs, EAN-13, Haversine ETA
│           ├── types.ts                # Domain interfaces across backend & frontend
│           └── verticals.ts            # 5 vertical templates + custom retail configuration
├── docs/
│   └── screenshots/                    # Verified live application & admin screenshots
├── scripts/
│   ├── dev.mjs                         # Concurrent backend + Vite dev launcher
│   ├── generate-icons.mjs              # SVG -> multi-size PNG PWA icon pipeline
│   └── package-builds.mjs              # Assembles standalone bundle into builds/
├── design-system/aureliapos/           # Design tokens & surface style specifications
├── package.json                        # NPM workspaces root scripts
└── tsconfig.base.json                  # Strict TypeScript compiler defaults
```

---

## Quick Start, Testing & Production Builds

### Prerequisites

- **Node.js `22+`** (uses native `node:sqlite`)
- **npm `10+`**

### 1. Install Dependencies

```bash
npm install
```

### 2. Run in Development Mode (Hot Reload)

Starts Express API/WebSocket server on **`http://localhost:4000`** and Vite frontend on **`http://localhost:5173`** (Vite proxies `/api`, `/uploads`, and `/ws` automatically):

```bash
npm run dev
```

### 3. Typecheck & Run Automated Tests

```bash
npm run typecheck
npm run test
```

### 4. Build & Run Unified Production Bundle

Generates PWA PNG/SVG app icons, compiles `@aurelia/shared`, builds `@aurelia/server` and `@aurelia/web`, and packages the self-contained runtime into `builds/aurelia-pos-production/`:

```bash
npm run build
node builds/aurelia-pos-production/start-aurelia.mjs
```

Then open **`http://localhost:4000`**.

---

## Demo Accounts & Test OTPs

Seeded automatically on first boot by [apps/server/src/db/seed.ts](apps/server/src/db/seed.ts):

| Role / Surface | Identifier / Staff ID | PIN / Password | Purpose |
| :--- | :--- | :--- | :--- |
| **Customer Account** | `ananya@aureliapos.io` | `customer123` | Storefront login, cart additions & order tracking |
| **POS Cashier** | `POS-01` or `kavya@freshmart.io` | `1234` | Unlocks POS Terminal, Mobile POS & ERP Console |
| **Store Manager** | `MGR-01` or `manager@aureliapos.io` | `9999` | Manager access to ERP, Procurement, Stock Audit & Store Builder |
| **Delivery Rider #1** | `RDR-01` or `arjun@dispatch.io` | `1111` | Courier app login (`ORD-FM-2026-000144` Store Pickup OTP: `3194` · Customer OTP: `8420`) |
| **Delivery Rider #2** | `RDR-02` or `vikram@dispatch.io` | `2222` | Secondary Courier Shift (`KA-01-TR-9034`) |
