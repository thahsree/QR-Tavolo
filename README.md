# QR TAVOLO — QR Table Ordering Platform for Restaurants

> **"SCAN • ORDER • ENJOY"**  
> A high-performance, real-time table self-ordering and management platform for restaurants. Built with **NestJS**, **Next.js**, **React Native (Expo)**, and **PostgreSQL**.

---

## 📌 Brand Identity & Visual Language
- **Brand Palette:** Pure White (`#FFFFFF`), Crimson Red (`#E11D23`), and Jet Black (`#111111`).
- **Core Philosophy:** Clean, high-contrast, minimalist, fast-loading, zero visual fatigue.
- **White-Label Mandate:** When inside the diner or staff apps, **NEVER display the Tavolo platform logo**. Only display the client restaurant's name (e.g. "The Fisherman's Wharf"), outlet location, and role badges. The app looks and feels like that restaurant's dedicated proprietary system.

---

## 🛡️ Role-Based Access Control (RBAC) & Phone OTP Auth
All staff and owners authenticate **exclusively using their mobile phone number and OTP** (no manual role toggles, no passwords, no raw KDS switchers):
1. **👑 Owner Account (`+919820000001`):**
   - Full master access to Live Orders, Menu 86 Stock toggles, Daily Sales Reports, and **Staff Management**.
   - Owner adds staff members by entering **Name + Phone Number + Role** (`BILLER`, `KITCHEN`, or `SECONDARY_ADMIN`), or deletes them.
2. **💼 Secondary Admin (`+919820000002`):**
   - Floor operations, service calls, and live kitchen monitoring.
3. **🧾 Biller / Cashier (`+919820000003`):**
   - Table floor layout, table turn status, cash/card bill settlement, and call waiter alerts.
4. **🍳 Kitchen Staff (`+919820000004`):**
   - Live kitchen ticket board with preparation timers, cooking progress, and 1-tap ticket bumping.

---

## 🛠️ Technology Stack & Architecture

| Tier | Technology | Key Responsibility & Performance Role |
|---|---|---|
| **API & Core Engine** | **NestJS (with Fastify Adapter)** | High-throughput modular monolith, sub-millisecond route dispatch, OpenAPI docs, Zod validation. |
| **Diner Ordering (PWA)** | **Next.js 15+ (App Router)** | Instant first paint (<1.2s on 4G mobile), edge-cached menus, zero app-install friction. |
| **Staff & Operations App** | **React Native (Expo SDK 52)** | Cross-platform mobile app with pure Phone OTP login and dynamic RBAC views. |
| **Owner Dashboard** | **Next.js 15+ (App Router)** | Web dashboard for high-volume order feeds, 86 stock toggles, and revenue analytics. |
| **Database** | **PostgreSQL 16+** | Multi-tenant ACID transaction engine, composite indexing on `restaurant_id`, integer paise currency. |
| **ORM & Seeders** | **Prisma ORM** | Type-safe queries, migration history, seeders for pilot restaurants. |
| **Cache & Real-Time Bus** | **Redis 7 & Socket.IO** | Bi-directional order updates delivered to staff devices in **< 2 seconds**. |

---

## 🧩 Monorepo Workspace Structure

```
qr-tavolo/
├── apps/
│   ├── api/             # NestJS Fastify backend (Auth, Staff, Orders, Menu, Tables, Realtime)
│   ├── customer-web/    # Next.js 15 Diner Web App (Scan QR -> Order -> Live Tracker)
│   ├── owner-web/       # Next.js 15 Owner Web Dashboard (KPIs, Live Feed, Quick 86)
│   └── staff-mobile/    # Expo SDK 52 React Native Staff App (Phone OTP + RBAC Auto-Routing)
├── packages/
│   ├── shared-types/    # Shared TypeScript enums, models, and Zod DTO contracts
│   └── database/        # Prisma schema and seed scripts
```

---

## 🚀 How to Run the Project

### 1. Prerequisites
- **Node.js**: v18.0.0 or higher (v20+ recommended)
- **npm**: v9+ (Turborepo & npm workspaces enabled)

### 2. Build Shared Packages
Before starting the apps, compile the shared type contracts:
```bash
npm --workspace=@tavolo/shared-types run build
```

### 3. Run Applications

You can run individual apps or run them concurrently:

| Application | Command | Default Port / URL |
|---|---|---|
| **API Server (NestJS)** | `npm run dev:api` | `http://localhost:4000` (Swagger docs at `/docs`) |
| **Customer Diner Web** | `npm run dev:customer` | `http://localhost:3000` |
| **Owner Web Dashboard** | `npm run dev:owner` | `http://localhost:3001` |
| **Staff Mobile App (Expo)** | `npm run dev:staff` | Expo Metro Bundler (Press `w` for web, scan QR for Expo Go) |

---

## 📱 Quick Demo Credentials (Staff Mobile App)

On the Staff Mobile login screen, use any of the quick 1-tap demo buttons:
- **👑 Owner**: Phone `9820000001` (Demo OTP: `1234`) → Lands on Owner Suite (Staff Management, Live Orders, Menu 86, Sales Reports)
- **💼 Secondary Admin**: Phone `9820000002` (Demo OTP: `1234`) → Lands on Floor & Operations Dashboard
- **🧾 Biller**: Phone `9820000003` (Demo OTP: `1234`) → Lands on Floor Table Grid & Bill Settlement
- **🍳 Kitchen**: Phone `9820000004` (Demo OTP: `1234`) → Lands on Kitchen Ticket Display with Bumping

---

## 📄 Key Artifacts & Prototypes
- **[Full Implementation Plan & Product / UI Design Specification](file:///C:/Users/USER/.gemini/antigravity/brain/c52a00e8-9347-4787-a6a9-5661e013bd90/qr_tavolo_implementation_plan.md)**
- **[Interactive UI Design Prototype (HTML)](file:///C:/Users/USER/.gemini/antigravity/brain/c52a00e8-9347-4787-a6a9-5661e013bd90/tavolo_interactive_prototype.html)** (Open directly in any web browser)
- **Brand Logo:** `TAVOLO Logo with Rounded Q.png`
