<div align="center">

<img src="https://img.shields.io/badge/React-18.3-61DAFB?style=for-the-badge&logo=react&logoColor=white" />
<img src="https://img.shields.io/badge/TypeScript-5.5-3178C6?style=for-the-badge&logo=typescript&logoColor=white" />
<img src="https://img.shields.io/badge/Vite-5.3-646CFF?style=for-the-badge&logo=vite&logoColor=white" />
<img src="https://img.shields.io/badge/Tailwind_CSS-3.4-06B6D4?style=for-the-badge&logo=tailwindcss&logoColor=white" />
<img src="https://img.shields.io/badge/License-MIT-f97316?style=for-the-badge" />

<br /><br />

# 🔥 Bharat Gas Agency CRM

### Enterprise-grade Customer Relationship & Operations Management System  
### for Bharat Gas (LPG) Distributors

**Built for real daily operations at a Bharat Gas agency in Siliguri, West Bengal**

[Live Demo](#) · [Documentation](#documentation) · [Report Bug](https://github.com/Aranya2801/Bharat-Gas-Agency-CRM/issues) · [Request Feature](https://github.com/Aranya2801/Bharat-Gas-Agency-CRM/issues)

</div>

---

## 📋 Table of Contents

- [Overview](#-overview)
- [Features](#-features)
- [Tech Stack](#-tech-stack)
- [Project Structure](#-project-structure)
- [Quick Start](#-quick-start)
- [Demo Accounts](#-demo-accounts)
- [Data Files](#-data-files)
- [Architecture](#-architecture)
- [Screenshots](#-screenshots)
- [Roadmap](#-roadmap)
- [Contributing](#-contributing)
- [License](#-license)

---

## 🌟 Overview

**Bharat Gas Agency CRM** is a production-ready, full-featured management platform designed specifically for Bharat Gas LPG distributors across India. Built with MIT-level engineering standards, it covers the complete operational lifecycle of a gas agency — from customer onboarding and KYC management to cylinder booking, delivery tracking, inventory control, subsidy management, invoicing, and analytics.

> This is a **real operational tool** — not a demo project. It is actively used for managing daily gas agency operations in Siliguri, West Bengal.

---

## ✨ Features

### 👥 Customer Management
- Complete customer registry with LPG Consumer Numbers
- Category support: Domestic, Commercial, Industrial
- KYC document management (Aadhar, PAN, Ration Card, Voter ID)
- Subsidy tracking: BPL, PMUY, Regular
- Bank account linkage for subsidy transfers
- Advanced search, filter, and sort
- Bulk export to Excel (.xlsx)
- Customer detail side panel with booking history

### 📦 Order & Booking Management
- Multi-type order support: Regular, Emergency, Advance, Commercial, New Connection
- Real-time order status pipeline: Pending → Confirmed → Out for Delivery → Delivered
- Priority levels: Low / Normal / High / Emergency
- OTP-based delivery verification
- Payment tracking: Cash, UPI, Net Banking, Card, Cheque, Credit
- Automatic subsidy deduction
- Invoice auto-generation

### 🏭 Inventory Management
- Live cylinder stock tracking per type
- Radial gauge charts for visual stock monitoring
- Automatic low-stock alerts with reorder levels
- Stock adjustment with reason tracking (Receipt, Delivery, Return, Condemnation)
- Cylinder categories: Full, Empty, Defective, In-Transit, With Customers

### 📊 Reports & Analytics
- Monthly revenue trend charts (AreaChart)
- Daily order trend (14-day BarChart)
- Customer category & subsidy distribution (PieCharts)
- Payment method breakdown
- One-click PDF export (jsPDF + autoTable)
- Full Excel export with 3 sheets (Revenue / Orders / Customers)
- KPI cards with growth indicators

### 🖨️ Billing & Invoicing
- Auto-generated invoices with GST breakdown (CGST + SGST)
- Subsidy deduction on invoice
- Professional invoice PDF with agency branding
- Payment status tracking

### ⚙️ Settings
- Agency profile & GST configuration
- Cylinder pricing management
- Delivery slot & OTP configuration
- Notification preferences (SMS, Email, WhatsApp, Push)
- Security: 2FA, session timeout, login alerts
- Dark / Light mode
- Language: English / Hindi / Bengali

### 🔐 Authentication
- Role-based access control: Super Admin, Admin, Manager, Operator, Delivery Agent, Accountant, Viewer
- Demo accounts for all roles
- JWT token management
- Protected routes

---

## 🛠️ Tech Stack

| Layer          | Technology                                      |
|----------------|-------------------------------------------------|
| UI Framework   | React 18 + TypeScript 5.5                       |
| Build Tool     | Vite 5.3 (< 500ms HMR)                         |
| Styling        | Tailwind CSS 3.4 + Custom CSS Variables         |
| State Management | Zustand 4.5 + Immer (immutable updates)      |
| Data Fetching  | TanStack React Query 5                          |
| Forms          | React Hook Form 7 + Zod validation              |
| Charts         | Recharts 2.12 (Area, Bar, Line, Pie, Radial)   |
| Animations     | Framer Motion 11                                |
| Tables         | TanStack Table 8 (virtual scrolling)            |
| PDF Export     | jsPDF + jsPDF-AutoTable                         |
| Excel Export   | SheetJS (xlsx)                                  |
| Local Storage  | Dexie (IndexedDB) + LocalForage                 |
| Routing        | React Router DOM 6                              |
| Icons          | Lucide React                                    |
| Notifications  | React Hot Toast                                 |
| Testing        | Vitest + Testing Library + Playwright           |
| Linting        | ESLint + Prettier + TypeScript strict mode      |

---

## 📁 Project Structure

```
Bharat-Gas-Agency-CRM/
├── src/
│   ├── components/
│   │   ├── UI/
│   │   │   ├── Sidebar.tsx          # Collapsible navigation sidebar
│   │   │   └── Header.tsx           # Top header with search & profile
│   │   ├── Dashboard/               # Dashboard widgets
│   │   ├── Customers/               # Customer components
│   │   ├── Orders/                  # Order components
│   │   ├── Inventory/               # Inventory components
│   │   ├── Reports/                 # Report components
│   │   └── Auth/                    # Auth components
│   ├── pages/
│   │   ├── LoginPage.tsx            # Animated login with demo accounts
│   │   ├── DashboardPage.tsx        # Main analytics dashboard
│   │   ├── CustomersPage.tsx        # Full CRUD customer management
│   │   ├── OrdersPage.tsx           # Order booking & tracking
│   │   ├── InventoryPage.tsx        # Cylinder stock management
│   │   ├── ReportsPage.tsx          # Analytics + PDF/Excel export
│   │   └── SettingsPage.tsx         # Agency & user settings
│   ├── store/
│   │   └── index.ts                 # Zustand store (auth, UI, data slices)
│   ├── services/
│   │   ├── dataService.ts           # API service layer (pluggable)
│   │   └── pdfService.ts            # PDF generation (jsPDF)
│   ├── utils/
│   │   └── index.ts                 # 40+ utility functions
│   ├── types/
│   │   └── index.ts                 # 50+ TypeScript interfaces
│   ├── hooks/                       # Custom React hooks
│   ├── App.tsx                      # Router + layout
│   ├── main.tsx                     # Entry point
│   └── index.css                    # Design system CSS
├── data/
│   ├── customers.json               # Sample customer data (8 records)
│   ├── orders.json                  # Sample order data (6 records)
│   └── inventory.json               # Sample inventory (4 cylinder types)
├── tests/
│   ├── unit/                        # Vitest unit tests
│   └── integration/                 # Integration tests
├── .github/
│   └── workflows/
│       └── ci.yml                   # GitHub Actions CI pipeline
├── docs/                            # Documentation
├── public/
│   └── assets/                      # Static assets
├── index.html                       # App entry (with loading screen)
├── vite.config.ts
├── tailwind.config.js
├── tsconfig.json
├── package.json
└── LICENSE                          # MIT License
```

---

## 🚀 Quick Start

### Prerequisites
- Node.js >= 18.0.0
- npm >= 9.0.0

### Installation

```bash
# 1. Clone the repository
git clone https://github.com/Aranya2801/Bharat-Gas-Agency-CRM.git
cd Bharat-Gas-Agency-CRM

# 2. Install dependencies
npm install

# 3. Start development server
npm run dev
# Opens at http://localhost:3000

# 4. Build for production
npm run build

# 5. Preview production build
npm run preview
```

### Available Scripts

```bash
npm run dev           # Start dev server (Vite HMR)
npm run build         # TypeScript check + production build
npm run preview       # Preview production build
npm run lint          # ESLint check
npm run lint:fix      # Auto-fix lint issues
npm run format        # Prettier format
npm run type-check    # TypeScript type check only
npm test              # Run unit tests (Vitest)
npm run test:watch    # Watch mode tests
npm run test:coverage # Coverage report
npm run test:e2e      # Playwright end-to-end tests
```

---

## 🔑 Demo Accounts

| Role             | Email                        | Password      |
|------------------|------------------------------|---------------|
| **Admin**        | admin@bharatgas.in           | admin123      |
| **Manager**      | manager@bharatgas.in         | manager123    |
| **Operator**     | operator@bharatgas.in        | operator123   |
| **Delivery Agent** | agent@bharatgas.in         | agent123      |

> Click any demo account button on the login page to auto-fill credentials.

---

## 📂 Data Files

The `data/` directory contains sample JSON data for local development:

| File                   | Description                          | Records |
|------------------------|--------------------------------------|---------|
| `data/customers.json`  | Sample Siliguri customer data        | 8       |
| `data/orders.json`     | Sample LPG orders with all statuses  | 6       |
| `data/inventory.json`  | Cylinder stock for 4 types           | 4       |

> **For production**: Replace `src/services/dataService.ts` fetch calls with your real API endpoints. The service layer is fully abstracted.

---

## 🏗️ Architecture

```
┌──────────────────────────────────────────────────┐
│                   React UI Layer                  │
│  Pages → Components → Hooks → Utils              │
├──────────────────────────────────────────────────┤
│              State Management (Zustand)           │
│  Auth | UI | Customers | Orders | Inventory      │
├──────────────────────────────────────────────────┤
│           Service Layer (dataService.ts)          │
│  CustomerService | OrderService | InventoryService│
├──────────────────────────────────────────────────┤
│              Data Layer                           │
│  Local JSON (dev) → REST API (production)        │
└──────────────────────────────────────────────────┘
```

### Key Design Decisions
- **Zustand + Immer** for predictable, immutable state updates
- **Service abstraction** — swap local JSON for real API with zero UI changes
- **TypeScript strict mode** — 50+ interfaces, zero `any` types
- **CSS Variables** — full dark mode support without JavaScript
- **Code splitting** — all pages are lazy-loaded for fast initial load
- **Offline-first** — Zustand persists critical data to localStorage

---

## 🗺️ Roadmap

- [x] Authentication & role-based access
- [x] Customer CRUD with KYC management
- [x] Order booking & status pipeline
- [x] Inventory management with gauges
- [x] Analytics dashboard with charts
- [x] PDF & Excel export
- [x] Settings panel
- [ ] Deliveries module (route optimization)
- [ ] Billing & invoices module
- [ ] Complaints & ticketing
- [ ] WhatsApp/SMS notification integration
- [ ] Mobile PWA support
- [ ] Real-time updates (WebSocket)
- [ ] Multi-branch support
- [ ] Subsidy reconciliation module
- [ ] Government portal integration (DBTL)
- [ ] Hindi / Bengali UI localization

---

## 🤝 Contributing

Contributions are welcome! Please follow these steps:

1. Fork the repository
2. Create a feature branch: `git checkout -b feature/amazing-feature`
3. Commit with conventional commits: `git commit -m 'feat: add amazing feature'`
4. Push: `git push origin feature/amazing-feature`
5. Open a Pull Request

Please ensure all tests pass and TypeScript compiles without errors.

---

## 📄 License

This project is licensed under the **MIT License** — see the [LICENSE](LICENSE) file for details.

---

<div align="center">

**Built with ❤️ for Bharat Gas Agencies across India**

Made by [Aranya2801](https://github.com/Aranya2801) · Siliguri, West Bengal

⭐ Star this repo if it helps your agency operations!

</div>
