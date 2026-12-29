# Pathumi Garment — Employee Attendance Management System

A complete, offline-first local web application for **Pathumi Garment** (Sri Lanka) to replace manual attendance calculation books with automated working-hour and overtime calculations, monthly reporting, PDF/Excel exports, audit logs, and local database backups.

---

## Technology Stack

- **Frontend:** React 18, Vite, Tailwind CSS, React Router, Axios, Lucide React, Recharts, jsPDF, ExcelJS
- **Backend:** Node.js, Express.js, Mongoose, Zod, bcrypt, JSON Web Tokens (JWT)
- **Database:** Local MongoDB Community Server (`mongodb://127.0.0.1:27017/pathumi_attendance`)

---

## Prerequisites (Windows)

1. **Node.js** (v18 or later, tested on v22.17.0)
2. **MongoDB Community Server** (installed locally, e.g., `C:\Program Files\MongoDB\Server\8.0\`)

---

## Installation & Build

1. **Install backend dependencies:**
   ```powershell
   cd backend
   npm install
   ```

2. **Configure environment variables:**
   Copy `.env.example` to `backend/.env` and update `JWT_SECRET` if needed.
   Default database URI: `mongodb://127.0.0.1:27017/pathumi_attendance`.

3. **Install frontend dependencies & build production bundle:**
   ```powershell
   cd frontend
   npm install
   npm run build
   ```
   The Express backend automatically serves the built `frontend/dist` folder at `http://127.0.0.1:5000`.

---

## Running on Windows (For Factory Staff)

Double-click **`scripts\start-pathumi.bat`** to:
1. Check/start local MongoDB.
2. Start the Pathumi Attendance Server (without duplicates).
3. Open `http://127.0.0.1:5000` in your default web browser.

To stop the application safely, double-click **`scripts\stop-pathumi.bat`**.

### Creating a Desktop Shortcut

1. Right-click on the Windows Desktop → **New → Shortcut**.
2. Browse to `scripts\start-pathumi.bat` inside the project folder.
3. Name the shortcut: **`Pathumi Attendance System`**.
4. Click **Finish**.

---

## Initial Administrator Setup

On first launch, no user accounts exist in the database.
The login screen will automatically display the **Initial System Setup** form where you create the first Administrator account (`Name`, `Username`, `Password`). No default passwords are hardcoded in source code.

---

## Future Salary System Integration

Reusable REST APIs are available for external/future salary systems:
- `GET /api/reports/monthly?year=2026&month=12` — Company-wide monthly summary
- `GET /api/reports/employee/:employeeId?startDate=YYYY-MM-DD&endDate=YYYY-MM-DD` — Employee working & OT minutes by date range
