# MediCare Hospital Management System

A complete, responsive full-stack **Hospital Management System** for managing patients, doctors, departments, appointments, billing & invoices, pharmacy inventory, laboratory tests & uploaded reports, and monthly/yearly analytics with role-based access control.

## Modules Included
- **Authentication & RBAC**: Admin, Doctor, and Receptionist logins with salted `scrypt` password hashing, server-verified session tokens, and role-scoped API permissions.
- **Dashboard**: Real-time KPI summary (Total Patients, Total Doctors, Total Appointments, Total Revenue), Chart.js monthly revenue trend, appointment status breakdown, today's schedule, and recent registrations.
- **Patients**: Automatic Patient ID generation (`MC-2026-0001`), full CRUD, medical history editing, blood group/gender filtering, and instant search.
- **Doctors**: Profiles with specialization, qualification, experience, consultation fee, availability status, and full CRUD.
- **Departments**: Cardiology, Neurology, Orthopedics, Pediatrics, Dermatology, and General Medicine with Admin add/edit/delete.
- **Appointments**: Booking with patient/doctor/department selection, conflict-aware listing, status workflow (`Pending`, `Approved`, `Completed`, `Cancelled`), and search/filters.
- **Billing & Payments**: Itemized invoice generation (consultation, medicine, lab test, and other charges), partial/full payment recording, payment history ledger, and clean printable invoice view.
- **Pharmacy**: Medicine catalog with SKU, stock quantity, reorder alerts, expiry tracking, quick stock adjustments, and CRUD.
- **Laboratory**: Lab test catalog, patient test orders, status workflow (`Pending`, `In Progress`, `Completed`), and secure report file upload/download (PDF, PNG, JPG, TXT).
- **Reports & SQL Export**: Patient, Doctor, Appointment, Revenue, and Pharmacy Stock reports with Chart.js visualizations, monthly/yearly view toggle, CSV export, and downloadable `database.sql`.

## Running the Interactive App Locally
```bash
npm install
npm run dev
```
Open `http://localhost:3000`.

### First-Run Setup
If `ADMIN_INITIAL_PASSWORD` is not set in your environment, the first screen displays a one-time **Hospital Admin Setup** form where you choose passwords for your Admin account (and optional Doctor & Receptionist staff accounts). Once completed, sign-in locks to your hashed credentials stored on the server.

### Environment Variables
Copy `.env.example` to `.env`:
- `ADMIN_INITIAL_PASSWORD` *(optional)*: Sets/overrides the initial password for `admin@medicare.local`.

## MySQL / XAMPP Schema (`database.sql`)
This repository also includes `/database.sql` — a complete normalized MySQL 8+ / MariaDB schema for all 11 tables (`users`, `departments`, `doctors`, `patients`, `appointments`, `bills`, `bill_items`, `payments`, `medicines`, `lab_tests`, `lab_reports`) with primary keys, foreign keys, indexes, and starter reference data.

To import into XAMPP MySQL:
1. Start **Apache** and **MySQL** in the XAMPP Control Panel.
2. Open `http://localhost/phpmyadmin`.
3. Create a database or open the **Import** tab and upload `database.sql`.
4. Connect your PHP PDO backend (`config/db.php`) using prepared statements and `password_hash()` / `password_verify()` against the imported `medicare_hms` tables.
