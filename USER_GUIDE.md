# Pathumi Garment — Factory Staff User Guide

## 1. Opening the System
1. Double-click the **Pathumi Attendance System** icon on the Desktop.
2. Wait a few seconds for your web browser to open automatically.
3. Sign in with your assigned **Username** and **Password**.

> **Note:** No internet connection is required. All records are saved on this computer.

---

## 2. Entering Daily Attendance (From the Physical Sign-In Book)
1. Click **Daily Attendance** in the left menu.
2. Select the **Date** at the top right.
3. All active employees are listed. You can search by **Name** or **Employee ID** (`PG001`, `PG002`, etc.) or filter by designation.
4. For each employee:
   - Enter **Get-In** time (e.g. `08:00 AM` / `08:00`).
   - Enter **Get-Out** time (e.g. `06:00 PM` / `18:00`).
   - Verify **Break (m)** (default is `60` minutes).
   - **Working Hours** and **OT Hours** are calculated automatically!
   - If an employee is **Absent**, **Leave**, **Holiday**, or **Weekly Off**, select that status from the dropdown (no Get-In/Get-Out time is needed).
   - If a time is missing in the physical book, select **Missing Time Entry** (shown in amber).
5. Click **Save All Attendance** at the top right, review the summary, and click **Confirm & Save All**.

---

## 3. Correcting a Saved Attendance Record
1. On the **Daily Attendance** page, find the saved employee row and click **Edit**.
2. Update the Get-In, Get-Out, Break, or Status.
3. Enter a **Reason for Modification** (required for audit tracking) and click **Save Correction**.

---

## 4. Generating Monthly Reports & Exports
1. Click **Monthly Reports** in the left menu.
2. Choose **Company Monthly Report** or **Individual Employee Report**.
3. Select the **Month** and **Year**.
4. Click **Export PDF**, **Export Excel**, or **Print Report**.

---

## 5. Creating a Backup & Copying to USB (Administrator)
1. Click **Backup & Restore** in the left menu.
2. Click **Create Manual Backup Now** (automatic daily backups also run at the configured time).
3. To copy to a USB drive:
   - Open the `backups/` folder shown on the page.
   - Copy the newest `pathumi_backup_...` folder onto your USB drive.
