-- MediCare Hospital Management System
-- Normalized MySQL 8+ / MariaDB (XAMPP) Database Schema
-- Tables: users, departments, doctors, patients, appointments,
--         bills, bill_items, payments, medicines, lab_tests, lab_reports

CREATE DATABASE IF NOT EXISTS medicare_hms
  CHARACTER SET utf8mb4
  COLLATE utf8mb4_unicode_ci;

USE medicare_hms;

SET FOREIGN_KEY_CHECKS = 0;

DROP TABLE IF EXISTS lab_reports;
DROP TABLE IF EXISTS lab_tests;
DROP TABLE IF EXISTS payments;
DROP TABLE IF EXISTS bill_items;
DROP TABLE IF EXISTS bills;
DROP TABLE IF EXISTS appointments;
DROP TABLE IF EXISTS medicines;
DROP TABLE IF EXISTS doctors;
DROP TABLE IF EXISTS patients;
DROP TABLE IF EXISTS departments;
DROP TABLE IF EXISTS users;

SET FOREIGN_KEY_CHECKS = 1;

-- 1. Users & Role-Based Access Control
CREATE TABLE users (
  id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  full_name VARCHAR(120) NOT NULL,
  email VARCHAR(160) NOT NULL UNIQUE,
  password_hash VARCHAR(255) NOT NULL,
  role ENUM('admin', 'doctor', 'receptionist') NOT NULL,
  phone VARCHAR(30) DEFAULT NULL,
  is_active TINYINT(1) NOT NULL DEFAULT 1,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  INDEX idx_users_role (role)
) ENGINE=InnoDB;

-- 2. Departments
CREATE TABLE departments (
  id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  name VARCHAR(100) NOT NULL UNIQUE,
  code VARCHAR(16) NOT NULL UNIQUE,
  floor_location VARCHAR(80) NOT NULL DEFAULT '',
  head_doctor_name VARCHAR(120) NOT NULL DEFAULT '',
  description TEXT,
  is_active TINYINT(1) NOT NULL DEFAULT 1,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
) ENGINE=InnoDB;

-- 3. Doctors
CREATE TABLE doctors (
  id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  user_id INT UNSIGNED DEFAULT NULL,
  department_id INT UNSIGNED NOT NULL,
  full_name VARCHAR(120) NOT NULL,
  specialization VARCHAR(120) NOT NULL,
  qualification VARCHAR(160) NOT NULL,
  experience_years SMALLINT UNSIGNED NOT NULL DEFAULT 0,
  consultation_fee DECIMAL(10, 2) NOT NULL DEFAULT 0.00,
  phone VARCHAR(30) NOT NULL,
  email VARCHAR(160) NOT NULL UNIQUE,
  availability_status ENUM('Available', 'In Consultation', 'On Leave') NOT NULL DEFAULT 'Available',
  schedule_summary VARCHAR(160) NOT NULL DEFAULT 'Mon - Fri, 09:00 - 17:00',
  avatar_url VARCHAR(255) DEFAULT NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT fk_doctors_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE SET NULL,
  CONSTRAINT fk_doctors_department FOREIGN KEY (department_id) REFERENCES departments(id) ON DELETE RESTRICT,
  INDEX idx_doctors_dept (department_id),
  INDEX idx_doctors_status (availability_status)
) ENGINE=InnoDB;

-- 4. Patients
CREATE TABLE patients (
  id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  patient_code VARCHAR(24) NOT NULL UNIQUE,
  full_name VARCHAR(120) NOT NULL,
  gender ENUM('Male', 'Female', 'Other') NOT NULL,
  date_of_birth DATE NOT NULL,
  age SMALLINT UNSIGNED NOT NULL,
  phone VARCHAR(30) NOT NULL,
  email VARCHAR(160) DEFAULT NULL,
  address TEXT NOT NULL,
  blood_group ENUM('A+', 'A-', 'B+', 'B-', 'AB+', 'AB-', 'O+', 'O-') NOT NULL,
  medical_history TEXT,
  registered_at DATE NOT NULL DEFAULT (CURRENT_DATE),
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  INDEX idx_patients_name (full_name),
  INDEX idx_patients_blood (blood_group)
) ENGINE=InnoDB;

-- 5. Appointments
CREATE TABLE appointments (
  id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  appointment_code VARCHAR(24) NOT NULL UNIQUE,
  patient_id INT UNSIGNED NOT NULL,
  doctor_id INT UNSIGNED NOT NULL,
  department_id INT UNSIGNED NOT NULL,
  appointment_date DATE NOT NULL,
  appointment_time TIME NOT NULL,
  reason VARCHAR(255) NOT NULL DEFAULT '',
  notes TEXT,
  status ENUM('Pending', 'Approved', 'Completed', 'Cancelled') NOT NULL DEFAULT 'Pending',
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT fk_appointments_patient FOREIGN KEY (patient_id) REFERENCES patients(id) ON DELETE CASCADE,
  CONSTRAINT fk_appointments_doctor FOREIGN KEY (doctor_id) REFERENCES doctors(id) ON DELETE RESTRICT,
  CONSTRAINT fk_appointments_department FOREIGN KEY (department_id) REFERENCES departments(id) ON DELETE RESTRICT,
  INDEX idx_appointments_date (appointment_date),
  INDEX idx_appointments_status (status)
) ENGINE=InnoDB;

-- 6. Bills (Invoices)
CREATE TABLE bills (
  id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  invoice_number VARCHAR(32) NOT NULL UNIQUE,
  patient_id INT UNSIGNED NOT NULL,
  appointment_id INT UNSIGNED DEFAULT NULL,
  consultation_fee DECIMAL(10, 2) NOT NULL DEFAULT 0.00,
  medicine_charges DECIMAL(10, 2) NOT NULL DEFAULT 0.00,
  test_charges DECIMAL(10, 2) NOT NULL DEFAULT 0.00,
  other_charges DECIMAL(10, 2) NOT NULL DEFAULT 0.00,
  total_amount DECIMAL(10, 2) NOT NULL DEFAULT 0.00,
  paid_amount DECIMAL(10, 2) NOT NULL DEFAULT 0.00,
  payment_status ENUM('Unpaid', 'Partial', 'Paid') NOT NULL DEFAULT 'Unpaid',
  issued_date DATE NOT NULL DEFAULT (CURRENT_DATE),
  notes TEXT,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT fk_bills_patient FOREIGN KEY (patient_id) REFERENCES patients(id) ON DELETE CASCADE,
  CONSTRAINT fk_bills_appointment FOREIGN KEY (appointment_id) REFERENCES appointments(id) ON DELETE SET NULL,
  INDEX idx_bills_status (payment_status),
  INDEX idx_bills_issued (issued_date)
) ENGINE=InnoDB;

-- 7. Bill Line Items
CREATE TABLE bill_items (
  id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  bill_id INT UNSIGNED NOT NULL,
  category ENUM('Consultation', 'Medicine', 'Laboratory', 'Other') NOT NULL,
  description VARCHAR(200) NOT NULL,
  quantity INT UNSIGNED NOT NULL DEFAULT 1,
  unit_price DECIMAL(10, 2) NOT NULL DEFAULT 0.00,
  line_total DECIMAL(10, 2) NOT NULL DEFAULT 0.00,
  CONSTRAINT fk_bill_items_bill FOREIGN KEY (bill_id) REFERENCES bills(id) ON DELETE CASCADE
) ENGINE=InnoDB;

-- 8. Payments History
CREATE TABLE payments (
  id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  bill_id INT UNSIGNED NOT NULL,
  amount DECIMAL(10, 2) NOT NULL,
  payment_method ENUM('Cash', 'Card', 'Bank Transfer', 'Insurance', 'UPI') NOT NULL,
  reference_number VARCHAR(64) DEFAULT NULL,
  payment_date DATE NOT NULL DEFAULT (CURRENT_DATE),
  recorded_by INT UNSIGNED DEFAULT NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT fk_payments_bill FOREIGN KEY (bill_id) REFERENCES bills(id) ON DELETE CASCADE,
  CONSTRAINT fk_payments_user FOREIGN KEY (recorded_by) REFERENCES users(id) ON DELETE SET NULL
) ENGINE=InnoDB;

-- 9. Medicines (Pharmacy Inventory)
CREATE TABLE medicines (
  id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  name VARCHAR(160) NOT NULL,
  category VARCHAR(80) NOT NULL,
  sku VARCHAR(40) NOT NULL UNIQUE,
  manufacturer VARCHAR(120) NOT NULL DEFAULT '',
  stock_quantity INT UNSIGNED NOT NULL DEFAULT 0,
  reorder_level INT UNSIGNED NOT NULL DEFAULT 20,
  unit_price DECIMAL(10, 2) NOT NULL DEFAULT 0.00,
  expiry_date DATE NOT NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  INDEX idx_medicines_category (category),
  INDEX idx_medicines_expiry (expiry_date)
) ENGINE=InnoDB;

-- 10. Laboratory Tests Catalog
CREATE TABLE lab_tests (
  id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  test_code VARCHAR(24) NOT NULL UNIQUE,
  name VARCHAR(160) NOT NULL,
  department_id INT UNSIGNED DEFAULT NULL,
  category VARCHAR(80) NOT NULL,
  price DECIMAL(10, 2) NOT NULL DEFAULT 0.00,
  turnaround_time VARCHAR(60) NOT NULL DEFAULT 'Same Day',
  CONSTRAINT fk_lab_tests_dept FOREIGN KEY (department_id) REFERENCES departments(id) ON DELETE SET NULL
) ENGINE=InnoDB;

-- 11. Laboratory Reports (Patient Test Records)
CREATE TABLE lab_reports (
  id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  report_code VARCHAR(24) NOT NULL UNIQUE,
  patient_id INT UNSIGNED NOT NULL,
  lab_test_id INT UNSIGNED NOT NULL,
  doctor_id INT UNSIGNED DEFAULT NULL,
  test_date DATE NOT NULL,
  test_charges DECIMAL(10, 2) NOT NULL DEFAULT 0.00,
  status ENUM('Pending', 'In Progress', 'Completed') NOT NULL DEFAULT 'Pending',
  result_summary TEXT,
  file_name VARCHAR(255) DEFAULT NULL,
  file_path VARCHAR(255) DEFAULT NULL,
  mime_type VARCHAR(100) DEFAULT NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT fk_lab_reports_patient FOREIGN KEY (patient_id) REFERENCES patients(id) ON DELETE CASCADE,
  CONSTRAINT fk_lab_reports_test FOREIGN KEY (lab_test_id) REFERENCES lab_tests(id) ON DELETE RESTRICT,
  CONSTRAINT fk_lab_reports_doctor FOREIGN KEY (doctor_id) REFERENCES doctors(id) ON DELETE SET NULL,
  INDEX idx_lab_reports_status (status)
) ENGINE=InnoDB;

-- Seed Departments
INSERT INTO departments (name, code, floor_location, head_doctor_name, description) VALUES
  ('Cardiology', 'CARD', 'Floor 3 · East Wing', 'Dr. Priya Nair', 'Cardiac diagnostics, echocardiography, and preventive heart care.'),
  ('Neurology', 'NEUR', 'Floor 4 · North Wing', 'Dr. David Alvarez', 'Brain, spine, headache, and neuromuscular specialty services.'),
  ('Orthopedics', 'ORTH', 'Floor 2 · West Wing', 'Dr. Robert Chen', 'Joint care, sports injuries, trauma surgery, and rehabilitation.'),
  ('Pediatrics', 'PEDI', 'Floor 1 · South Wing', 'Dr. Sarah Jenkins', 'Newborn, child, and adolescent wellness and acute care.'),
  ('Dermatology', 'DERM', 'Floor 2 · East Wing', 'Dr. Maya Patel', 'Medical and surgical treatment for skin, hair, and nail conditions.'),
  ('General Medicine', 'GENM', 'Floor 1 · Central', 'Dr. Thomas Reid', 'Primary internal medicine, chronic disease management, and triage.');

-- Seed Laboratory Test Catalog
INSERT INTO lab_tests (test_code, name, department_id, category, price, turnaround_time) VALUES
  ('LAB-CBC', 'Complete Blood Count (CBC)', 6, 'Hematology', 35.00, '4 Hours'),
  ('LAB-LIP', 'Comprehensive Lipid Panel', 1, 'Cardiology', 58.00, 'Same Day'),
  ('LAB-ECG', '12-Lead Electrocardiogram', 1, 'Cardiology', 75.00, '2 Hours'),
  ('LAB-MRI', 'Brain MRI with Contrast', 2, 'Imaging', 420.00, '24 Hours'),
  ('LAB-XRY', 'Digital Chest & Joint X-Ray', 3, 'Imaging', 95.00, '3 Hours'),
  ('LAB-HBA', 'HbA1c Diabetes Screen', 6, 'Biochemistry', 45.00, 'Same Day');

-- Note: Create user accounts via password_hash() (bcrypt/Argon2id) in PHP
-- or through the MediCare first-run Admin setup screen in the web app.
