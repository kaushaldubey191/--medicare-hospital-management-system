import crypto from 'crypto';
import fs from 'fs';
import path from 'path';
import type {
  Appointment,
  Bill,
  BillItem,
  Department,
  Doctor,
  LabReport,
  LabTest,
  Medicine,
  Patient,
  Payment,
  UserRole,
} from '../src/types';

export interface StoredUser {
  id: number;
  fullName: string;
  email: string;
  passwordHash: string;
  role: UserRole;
  phone: string;
  doctorId: number | null;
  isActive: boolean;
  createdAt: string;
}

export interface StoredLabReport extends Omit<LabReport, 'hasFile' | 'patientName' | 'patientCode' | 'testName' | 'testCode' | 'doctorName'> {
  storedFileName: string | null;
}

export interface DatabaseState {
  setupCompleted: boolean;
  nextIds: {
    users: number;
    departments: number;
    doctors: number;
    patients: number;
    appointments: number;
    bills: number;
    billItems: number;
    payments: number;
    medicines: number;
    labTests: number;
    labReports: number;
  };
  users: StoredUser[];
  departments: Department[];
  doctors: Doctor[];
  patients: Patient[];
  appointments: Appointment[];
  bills: Bill[];
  billItems: BillItem[];
  payments: Payment[];
  medicines: Medicine[];
  labTests: LabTest[];
  labReports: StoredLabReport[];
}

export const DATA_DIR = path.resolve(process.cwd(), 'data');
export const DB_PATH = path.resolve(DATA_DIR, 'medicare-db.json');
export const UPLOAD_DIR = path.resolve(DATA_DIR, 'uploads', 'lab-reports');

export function hashPassword(password: string): string {
  const salt = crypto.randomBytes(16).toString('hex');
  const hash = crypto.scryptSync(password, salt, 64).toString('hex');
  return `${salt}:${hash}`;
}

export function verifyPassword(password: string, storedHash: string): boolean {
  const parts = storedHash.split(':');
  if (parts.length !== 2) return false;
  const [salt, keyHex] = parts;
  if (!salt || !keyHex) return false;
  try {
    const keyBuf = Buffer.from(keyHex, 'hex');
    const derived = crypto.scryptSync(password, salt, keyBuf.length);
    if (derived.length !== keyBuf.length) return false;
    return crypto.timingSafeEqual(derived, keyBuf);
  } catch {
    return false;
  }
}

export function calculateAge(dob: string): number {
  const birth = new Date(dob);
  if (Number.isNaN(birth.getTime())) return 0;
  const today = new Date();
  let age = today.getFullYear() - birth.getFullYear();
  const monthDiff = today.getMonth() - birth.getMonth();
  if (monthDiff < 0 || (monthDiff === 0 && today.getDate() < birth.getDate())) {
    age -= 1;
  }
  return Math.max(0, age);
}

function isoDateOffset(daysOffset: number): string {
  const d = new Date();
  d.setDate(d.getDate() + daysOffset);
  return d.toISOString().slice(0, 10);
}

function createInitialState(): DatabaseState {
  const today = isoDateOffset(0);
  const departments: Department[] = [
    {
      id: 1,
      name: 'Cardiology',
      code: 'CARD',
      floorLocation: 'Floor 3 · East Wing',
      headDoctorName: 'Dr. Priya Nair',
      description: 'Cardiac diagnostics, echocardiography, and preventive heart care.',
      isActive: true,
    },
    {
      id: 2,
      name: 'Neurology',
      code: 'NEUR',
      floorLocation: 'Floor 4 · North Wing',
      headDoctorName: 'Dr. David Alvarez',
      description: 'Brain, spine, headache, and neuromuscular specialty services.',
      isActive: true,
    },
    {
      id: 3,
      name: 'Orthopedics',
      code: 'ORTH',
      floorLocation: 'Floor 2 · West Wing',
      headDoctorName: 'Dr. Robert Chen',
      description: 'Joint care, sports injuries, trauma surgery, and rehabilitation.',
      isActive: true,
    },
    {
      id: 4,
      name: 'Pediatrics',
      code: 'PEDI',
      floorLocation: 'Floor 1 · South Wing',
      headDoctorName: 'Dr. Sarah Jenkins',
      description: 'Newborn, child, and adolescent wellness and acute care.',
      isActive: true,
    },
    {
      id: 5,
      name: 'Dermatology',
      code: 'DERM',
      floorLocation: 'Floor 2 · East Wing',
      headDoctorName: 'Dr. Maya Patel',
      description: 'Medical and surgical treatment for skin, hair, and nail conditions.',
      isActive: true,
    },
    {
      id: 6,
      name: 'General Medicine',
      code: 'GENM',
      floorLocation: 'Floor 1 · Central',
      headDoctorName: 'Dr. Thomas Reid',
      description: 'Primary internal medicine, chronic disease management, and triage.',
      isActive: true,
    },
  ];

  const doctors: Doctor[] = [
    {
      id: 1,
      userId: null,
      departmentId: 1,
      fullName: 'Dr. Priya Nair',
      specialization: 'Interventional Cardiology',
      qualification: 'MD, DM Cardiology, FACC',
      experienceYears: 14,
      consultationFee: 180,
      phone: '+1 (555) 204-1101',
      email: 'priya.nair@medicare.local',
      availabilityStatus: 'Available',
      scheduleSummary: 'Mon - Fri, 09:00 - 16:30',
      avatarUrl: '/src/assets/images/doctor_cardiology_1798256590698.jpg',
    },
    {
      id: 2,
      userId: null,
      departmentId: 2,
      fullName: 'Dr. David Alvarez',
      specialization: 'Clinical Neurology',
      qualification: 'MD, PhD Neurology',
      experienceYears: 16,
      consultationFee: 210,
      phone: '+1 (555) 204-1102',
      email: 'david.alvarez@medicare.local',
      availabilityStatus: 'In Consultation',
      scheduleSummary: 'Mon - Thu, 08:30 - 17:00',
      avatarUrl: '/src/assets/images/doctor_neurology_1798256589983.jpg',
    },
    {
      id: 3,
      userId: null,
      departmentId: 3,
      fullName: 'Dr. Robert Chen',
      specialization: 'Orthopedic Surgery',
      qualification: 'MD, MS Orthopedics',
      experienceYears: 12,
      consultationFee: 195,
      phone: '+1 (555) 204-1103',
      email: 'robert.chen@medicare.local',
      availabilityStatus: 'Available',
      scheduleSummary: 'Tue - Sat, 09:30 - 17:30',
      avatarUrl: '/src/assets/images/doctor_orthopedics_1798256591188.jpg',
    },
    {
      id: 4,
      userId: null,
      departmentId: 4,
      fullName: 'Dr. Sarah Jenkins',
      specialization: 'Pediatric Medicine',
      qualification: 'MD, FAAP Pediatrics',
      experienceYears: 9,
      consultationFee: 135,
      phone: '+1 (555) 204-1104',
      email: 'sarah.jenkins@medicare.local',
      availabilityStatus: 'Available',
      scheduleSummary: 'Mon - Fri, 08:00 - 15:30',
      avatarUrl: '/src/assets/images/doctor_pediatrics_1798256590260.jpg',
    },
    {
      id: 5,
      userId: null,
      departmentId: 5,
      fullName: 'Dr. Maya Patel',
      specialization: 'Clinical Dermatology',
      qualification: 'MD Dermatology',
      experienceYears: 8,
      consultationFee: 145,
      phone: '+1 (555) 204-1105',
      email: 'maya.patel@medicare.local',
      availabilityStatus: 'On Leave',
      scheduleSummary: 'Mon - Wed, 10:00 - 18:00',
    },
    {
      id: 6,
      userId: null,
      departmentId: 6,
      fullName: 'Dr. Thomas Reid',
      specialization: 'Internal Medicine',
      qualification: 'MBBS, MD Internal Medicine',
      experienceYears: 18,
      consultationFee: 120,
      phone: '+1 (555) 204-1106',
      email: 'thomas.reid@medicare.local',
      availabilityStatus: 'Available',
      scheduleSummary: 'Mon - Sat, 08:30 - 16:00',
    },
  ];

  const patients: Patient[] = [
    {
      id: 1,
      patientCode: 'MC-2026-0001',
      fullName: 'Elena Rostova',
      gender: 'Female',
      dateOfBirth: '1984-04-12',
      age: calculateAge('1984-04-12'),
      phone: '+1 (555) 391-4402',
      email: 'elena.rostova@example.com',
      address: '412 Maple Ridge Ave, Suite 3B',
      bloodGroup: 'A+',
      medicalHistory: 'Mild hypertension managed with low-dose lisinopril. No known drug allergies.',
      registeredAt: isoDateOffset(-140),
    },
    {
      id: 2,
      patientCode: 'MC-2026-0002',
      fullName: 'Marcus Vance',
      gender: 'Male',
      dateOfBirth: '1972-11-08',
      age: calculateAge('1972-11-08'),
      phone: '+1 (555) 842-1904',
      email: 'marcus.vance@example.com',
      address: '88 Harbor View Blvd',
      bloodGroup: 'O+',
      medicalHistory: 'History of seasonal migraines. Routine lipid panel monitored annually.',
      registeredAt: isoDateOffset(-112),
    },
    {
      id: 3,
      patientCode: 'MC-2026-0003',
      fullName: 'Amina Hassan',
      gender: 'Female',
      dateOfBirth: '2016-06-21',
      age: calculateAge('2016-06-21'),
      phone: '+1 (555) 609-7721',
      email: 'parent.hassan@example.com',
      address: '1520 Oakwood Terrace',
      bloodGroup: 'B+',
      medicalHistory: 'Childhood immunizations up to date. Mild penicillin sensitivity noted.',
      registeredAt: isoDateOffset(-86),
    },
    {
      id: 4,
      patientCode: 'MC-2026-0004',
      fullName: 'Daniel Kowalski',
      gender: 'Male',
      dateOfBirth: '1991-02-17',
      age: calculateAge('1991-02-17'),
      phone: '+1 (555) 774-2319',
      email: 'd.kowalski@example.com',
      address: '291 Westgate Drive',
      bloodGroup: 'AB+',
      medicalHistory: 'Right meniscus tear repair (2023). Active physiotherapy follow-up.',
      registeredAt: isoDateOffset(-64),
    },
    {
      id: 5,
      patientCode: 'MC-2026-0005',
      fullName: 'Sophia Lin',
      gender: 'Female',
      dateOfBirth: '1996-09-03',
      age: calculateAge('1996-09-03'),
      phone: '+1 (555) 510-8834',
      email: 'sophia.lin@example.com',
      address: '740 Cedar Park Lane',
      bloodGroup: 'O-',
      medicalHistory: 'Eczema flare-ups during winter. Topical corticosteroid prescribed.',
      registeredAt: isoDateOffset(-34),
    },
    {
      id: 6,
      patientCode: 'MC-2026-0006',
      fullName: 'Samuel Okafor',
      gender: 'Male',
      dateOfBirth: '1965-07-29',
      age: calculateAge('1965-07-29'),
      phone: '+1 (555) 228-9145',
      email: 'samuel.okafor@example.com',
      address: '19 Birchwood Court',
      bloodGroup: 'B-',
      medicalHistory: 'Type 2 diabetes mellitus (HbA1c 6.8%). Metformin twice daily.',
      registeredAt: isoDateOffset(-14),
    },
    {
      id: 7,
      patientCode: 'MC-2026-0007',
      fullName: 'Chloe Bennett',
      gender: 'Female',
      dateOfBirth: '1989-12-02',
      age: calculateAge('1989-12-02'),
      phone: '+1 (555) 901-3367',
      email: 'chloe.bennett@example.com',
      address: '605 Riverfront Ave',
      bloodGroup: 'A-',
      medicalHistory: 'Routine preventive checkup. No chronic conditions reported.',
      registeredAt: isoDateOffset(-3),
    },
    {
      id: 8,
      patientCode: 'MC-2026-0008',
      fullName: 'Rohan Kulkarni',
      gender: 'Male',
      dateOfBirth: '1979-03-15',
      age: calculateAge('1979-03-15'),
      phone: '+1 (555) 413-6670',
      email: 'rohan.k@example.com',
      address: '302 Elmwood Heights',
      bloodGroup: 'O+',
      medicalHistory: 'Elevated LDL cholesterol. Dietary plan and follow-up ECG scheduled.',
      registeredAt: today,
    },
  ];

  const appointments: Appointment[] = [
    {
      id: 1,
      appointmentCode: 'APT-2026-101',
      patientId: 1,
      doctorId: 1,
      departmentId: 1,
      appointmentDate: today,
      appointmentTime: '09:30',
      reason: 'Blood pressure & ECG follow-up',
      notes: 'Review 30-day home BP log',
      status: 'Approved',
      createdAt: isoDateOffset(-4),
    },
    {
      id: 2,
      appointmentCode: 'APT-2026-102',
      patientId: 2,
      doctorId: 2,
      departmentId: 2,
      appointmentDate: today,
      appointmentTime: '11:00',
      reason: 'Migraine frequency evaluation',
      notes: 'Bring prior MRI summary',
      status: 'Pending',
      createdAt: isoDateOffset(-3),
    },
    {
      id: 3,
      appointmentCode: 'APT-2026-103',
      patientId: 3,
      doctorId: 4,
      departmentId: 4,
      appointmentDate: today,
      appointmentTime: '13:30',
      reason: 'Annual pediatric wellness exam',
      notes: 'School physical form required',
      status: 'Completed',
      createdAt: isoDateOffset(-5),
    },
    {
      id: 4,
      appointmentCode: 'APT-2026-104',
      patientId: 4,
      doctorId: 3,
      departmentId: 3,
      appointmentDate: today,
      appointmentTime: '15:00',
      reason: 'Post-op knee mobility check',
      notes: 'X-ray comparison requested',
      status: 'Approved',
      createdAt: isoDateOffset(-2),
    },
    {
      id: 5,
      appointmentCode: 'APT-2026-105',
      patientId: 6,
      doctorId: 6,
      departmentId: 6,
      appointmentDate: isoDateOffset(1),
      appointmentTime: '10:00',
      reason: 'HbA1c quarterly review',
      notes: 'Fasting blood sample prior to visit',
      status: 'Approved',
      createdAt: isoDateOffset(-1),
    },
    {
      id: 6,
      appointmentCode: 'APT-2026-106',
      patientId: 5,
      doctorId: 5,
      departmentId: 5,
      appointmentDate: isoDateOffset(-25),
      appointmentTime: '14:15',
      reason: 'Dermatitis follow-up',
      notes: 'Prescribed topical emollient',
      status: 'Completed',
      createdAt: isoDateOffset(-30),
    },
    {
      id: 7,
      appointmentCode: 'APT-2026-107',
      patientId: 7,
      doctorId: 6,
      departmentId: 6,
      appointmentDate: isoDateOffset(-45),
      appointmentTime: '09:00',
      reason: 'General consultation',
      notes: 'Patient rescheduled prior slot',
      status: 'Cancelled',
      createdAt: isoDateOffset(-48),
    },
    {
      id: 8,
      appointmentCode: 'APT-2026-108',
      patientId: 8,
      doctorId: 1,
      departmentId: 1,
      appointmentDate: isoDateOffset(-12),
      appointmentTime: '10:30',
      reason: 'Initial cardiac risk screening',
      notes: 'Ordered lipid panel and 12-lead ECG',
      status: 'Completed',
      createdAt: isoDateOffset(-18),
    },
    {
      id: 9,
      appointmentCode: 'APT-2026-109',
      patientId: 1,
      doctorId: 1,
      departmentId: 1,
      appointmentDate: isoDateOffset(-72),
      appointmentTime: '11:30',
      reason: 'Hypertension baseline visit',
      notes: 'Started lisinopril 10mg',
      status: 'Completed',
      createdAt: isoDateOffset(-76),
    },
    {
      id: 10,
      appointmentCode: 'APT-2026-110',
      patientId: 4,
      doctorId: 3,
      departmentId: 3,
      appointmentDate: isoDateOffset(-102),
      appointmentTime: '16:00',
      reason: 'Knee strain assessment',
      notes: 'Referred for digital X-ray',
      status: 'Completed',
      createdAt: isoDateOffset(-106),
    },
  ];

  const bills: Bill[] = [
    {
      id: 1,
      invoiceNumber: 'INV-2026-0001',
      patientId: 1,
      appointmentId: 9,
      consultationFee: 180,
      medicineCharges: 45,
      testCharges: 75,
      otherCharges: 0,
      totalAmount: 300,
      paidAmount: 300,
      paymentStatus: 'Paid',
      issuedDate: isoDateOffset(-72),
      notes: 'Cardiac baseline evaluation package',
    },
    {
      id: 2,
      invoiceNumber: 'INV-2026-0002',
      patientId: 2,
      appointmentId: 2,
      consultationFee: 210,
      medicineCharges: 35,
      testCharges: 420,
      otherCharges: 25,
      totalAmount: 690,
      paidAmount: 350,
      paymentStatus: 'Partial',
      issuedDate: isoDateOffset(-40),
      notes: 'Brain MRI co-payment received',
    },
    {
      id: 3,
      invoiceNumber: 'INV-2026-0003',
      patientId: 3,
      appointmentId: 3,
      consultationFee: 135,
      medicineCharges: 28,
      testCharges: 35,
      otherCharges: 0,
      totalAmount: 198,
      paidAmount: 198,
      paymentStatus: 'Paid',
      issuedDate: today,
      notes: 'Pediatric wellness exam & CBC',
    },
    {
      id: 4,
      invoiceNumber: 'INV-2026-0004',
      patientId: 4,
      appointmentId: 10,
      consultationFee: 195,
      medicineCharges: 40,
      testCharges: 95,
      otherCharges: 60,
      totalAmount: 390,
      paidAmount: 390,
      paymentStatus: 'Paid',
      issuedDate: isoDateOffset(-102),
      notes: 'Orthopedic assessment and X-ray',
    },
    {
      id: 5,
      invoiceNumber: 'INV-2026-0005',
      patientId: 8,
      appointmentId: 8,
      consultationFee: 180,
      medicineCharges: 52,
      testCharges: 133,
      otherCharges: 0,
      totalAmount: 365,
      paidAmount: 0,
      paymentStatus: 'Unpaid',
      issuedDate: isoDateOffset(-12),
      notes: 'Lipid panel and ECG billing pending settlement',
    },
    {
      id: 6,
      invoiceNumber: 'INV-2026-0006',
      patientId: 5,
      appointmentId: 6,
      consultationFee: 145,
      medicineCharges: 64,
      testCharges: 0,
      otherCharges: 15,
      totalAmount: 224,
      paidAmount: 224,
      paymentStatus: 'Paid',
      issuedDate: isoDateOffset(-25),
      notes: 'Dermatology consultation and topical prescriptions',
    },
    {
      id: 7,
      invoiceNumber: 'INV-2026-0007',
      patientId: 6,
      appointmentId: 5,
      consultationFee: 120,
      medicineCharges: 85,
      testCharges: 45,
      otherCharges: 0,
      totalAmount: 250,
      paidAmount: 250,
      paymentStatus: 'Paid',
      issuedDate: isoDateOffset(-135),
      notes: 'Diabetes quarterly consultation and HbA1c',
    },
  ];

  const billItems: BillItem[] = [
    { id: 1, billId: 1, category: 'Consultation', description: 'Cardiology Consultation', quantity: 1, unitPrice: 180, lineTotal: 180 },
    { id: 2, billId: 1, category: 'Laboratory', description: '12-Lead Electrocardiogram', quantity: 1, unitPrice: 75, lineTotal: 75 },
    { id: 3, billId: 1, category: 'Medicine', description: 'Lisinopril 10mg (30 days)', quantity: 1, unitPrice: 45, lineTotal: 45 },
    { id: 4, billId: 2, category: 'Consultation', description: 'Neurology Evaluation', quantity: 1, unitPrice: 210, lineTotal: 210 },
    { id: 5, billId: 2, category: 'Laboratory', description: 'Brain MRI with Contrast', quantity: 1, unitPrice: 420, lineTotal: 420 },
    { id: 6, billId: 2, category: 'Medicine', description: 'Sumatriptan 50mg', quantity: 1, unitPrice: 35, lineTotal: 35 },
    { id: 7, billId: 2, category: 'Other', description: 'Radiology Film & Digital Media', quantity: 1, unitPrice: 25, lineTotal: 25 },
    { id: 8, billId: 3, category: 'Consultation', description: 'Pediatric Wellness Visit', quantity: 1, unitPrice: 135, lineTotal: 135 },
    { id: 9, billId: 3, category: 'Laboratory', description: 'Complete Blood Count (CBC)', quantity: 1, unitPrice: 35, lineTotal: 35 },
    { id: 10, billId: 3, category: 'Medicine', description: 'Pediatric Vitamin D Drops', quantity: 1, unitPrice: 28, lineTotal: 28 },
    { id: 11, billId: 4, category: 'Consultation', description: 'Orthopedic Consultation', quantity: 1, unitPrice: 195, lineTotal: 195 },
    { id: 12, billId: 4, category: 'Laboratory', description: 'Digital Chest & Joint X-Ray', quantity: 1, unitPrice: 95, lineTotal: 95 },
    { id: 13, billId: 4, category: 'Medicine', description: 'Ibuprofen 400mg', quantity: 2, unitPrice: 20, lineTotal: 40 },
    { id: 14, billId: 4, category: 'Other', description: 'Knee Support Brace', quantity: 1, unitPrice: 60, lineTotal: 60 },
    { id: 15, billId: 5, category: 'Consultation', description: 'Cardiology Screening', quantity: 1, unitPrice: 180, lineTotal: 180 },
    { id: 16, billId: 5, category: 'Laboratory', description: 'Lipid Panel & 12-Lead ECG', quantity: 1, unitPrice: 133, lineTotal: 133 },
    { id: 17, billId: 5, category: 'Medicine', description: 'Atorvastatin 20mg', quantity: 1, unitPrice: 52, lineTotal: 52 },
    { id: 18, billId: 6, category: 'Consultation', description: 'Dermatology Visit', quantity: 1, unitPrice: 145, lineTotal: 145 },
    { id: 19, billId: 6, category: 'Medicine', description: 'Hydrocortisone Cream 1%', quantity: 2, unitPrice: 32, lineTotal: 64 },
    { id: 20, billId: 6, category: 'Other', description: 'Dressing Supplies', quantity: 1, unitPrice: 15, lineTotal: 15 },
    { id: 21, billId: 7, category: 'Consultation', description: 'Internal Medicine Review', quantity: 1, unitPrice: 120, lineTotal: 120 },
    { id: 22, billId: 7, category: 'Medicine', description: 'Metformin 500mg', quantity: 1, unitPrice: 85, lineTotal: 85 },
    { id: 23, billId: 7, category: 'Laboratory', description: 'HbA1c Diabetes Screen', quantity: 1, unitPrice: 45, lineTotal: 45 },
  ];

  const payments: Payment[] = [
    { id: 1, billId: 1, amount: 300, paymentMethod: 'Card', referenceNumber: 'TXN-88401', paymentDate: isoDateOffset(-72), recordedByName: 'Reception Desk' },
    { id: 2, billId: 2, amount: 350, paymentMethod: 'Insurance', referenceNumber: 'INS-44219', paymentDate: isoDateOffset(-39), recordedByName: 'Reception Desk' },
    { id: 3, billId: 3, amount: 198, paymentMethod: 'UPI', referenceNumber: 'UPI-91042', paymentDate: today, recordedByName: 'Reception Desk' },
    { id: 4, billId: 4, amount: 390, paymentMethod: 'Bank Transfer', referenceNumber: 'ACH-55210', paymentDate: isoDateOffset(-101), recordedByName: 'Reception Desk' },
    { id: 5, billId: 6, amount: 224, paymentMethod: 'Card', referenceNumber: 'TXN-77105', paymentDate: isoDateOffset(-25), recordedByName: 'Reception Desk' },
    { id: 6, billId: 7, amount: 250, paymentMethod: 'Cash', referenceNumber: 'CSH-20412', paymentDate: isoDateOffset(-135), recordedByName: 'Reception Desk' },
  ];

  const medicines: Medicine[] = [
    { id: 1, name: 'Amoxicillin 500mg Capsules', category: 'Antibiotics', sku: 'MED-AMX-500', manufacturer: 'Novacare Pharma', stockQuantity: 185, reorderLevel: 40, unitPrice: 14.5, expiryDate: isoDateOffset(410) },
    { id: 2, name: 'Lisinopril 10mg Tablets', category: 'Cardiovascular', sku: 'MED-LIS-010', manufacturer: 'HeartLine Labs', stockQuantity: 16, reorderLevel: 35, unitPrice: 22.0, expiryDate: isoDateOffset(265) },
    { id: 3, name: 'Metformin 500mg ER', category: 'Endocrine', sku: 'MED-MET-500', manufacturer: 'GlucoSafe Inc', stockQuantity: 142, reorderLevel: 30, unitPrice: 18.75, expiryDate: isoDateOffset(340) },
    { id: 4, name: 'Sumatriptan 50mg Tablets', category: 'Neurology', sku: 'MED-SUM-050', manufacturer: 'NeuroMed Global', stockQuantity: 11, reorderLevel: 25, unitPrice: 35.0, expiryDate: isoDateOffset(190) },
    { id: 5, name: 'Ibuprofen 400mg Coated', category: 'Analgesics', sku: 'MED-IBU-400', manufacturer: 'ReliefCore Pharma', stockQuantity: 320, reorderLevel: 60, unitPrice: 9.25, expiryDate: isoDateOffset(510) },
    { id: 6, name: 'Atorvastatin 20mg', category: 'Cardiovascular', sku: 'MED-ATO-020', manufacturer: 'HeartLine Labs', stockQuantity: 84, reorderLevel: 30, unitPrice: 26.5, expiryDate: isoDateOffset(290) },
    { id: 7, name: 'Hydrocortisone Cream 1%', category: 'Dermatology', sku: 'MED-HYD-001', manufacturer: 'DermaWell Labs', stockQuantity: 9, reorderLevel: 20, unitPrice: 16.0, expiryDate: isoDateOffset(120) },
    { id: 8, name: 'Paracetamol Pediatric Syrup', category: 'Pediatrics', sku: 'MED-PAR-PED', manufacturer: 'KiddoCare Pharma', stockQuantity: 54, reorderLevel: 25, unitPrice: 11.4, expiryDate: isoDateOffset(28) },
  ];

  const labTests: LabTest[] = [
    { id: 1, testCode: 'LAB-CBC', name: 'Complete Blood Count (CBC)', departmentId: 6, category: 'Hematology', price: 35, turnaroundTime: '4 Hours' },
    { id: 2, testCode: 'LAB-LIP', name: 'Comprehensive Lipid Panel', departmentId: 1, category: 'Cardiology', price: 58, turnaroundTime: 'Same Day' },
    { id: 3, testCode: 'LAB-ECG', name: '12-Lead Electrocardiogram', departmentId: 1, category: 'Cardiology', price: 75, turnaroundTime: '2 Hours' },
    { id: 4, testCode: 'LAB-MRI', name: 'Brain MRI with Contrast', departmentId: 2, category: 'Imaging', price: 420, turnaroundTime: '24 Hours' },
    { id: 5, testCode: 'LAB-XRY', name: 'Digital Chest & Joint X-Ray', departmentId: 3, category: 'Imaging', price: 95, turnaroundTime: '3 Hours' },
    { id: 6, testCode: 'LAB-HBA', name: 'HbA1c Diabetes Screen', departmentId: 6, category: 'Biochemistry', price: 45, turnaroundTime: 'Same Day' },
  ];

  const labReports: StoredLabReport[] = [
    {
      id: 1,
      reportCode: 'RPT-2026-001',
      patientId: 1,
      labTestId: 3,
      doctorId: 1,
      testDate: isoDateOffset(-72),
      testCharges: 75,
      status: 'Completed',
      resultSummary: 'Normal sinus rhythm, HR 68 bpm. No ischemic ST-T changes observed.',
      fileName: null,
      storedFileName: null,
      mimeType: null,
    },
    {
      id: 2,
      reportCode: 'RPT-2026-002',
      patientId: 2,
      labTestId: 4,
      doctorId: 2,
      testDate: isoDateOffset(-40),
      testCharges: 420,
      status: 'Completed',
      resultSummary: 'No acute intracranial abnormality. Mild nonspecific white matter foci consistent with migraine history.',
      fileName: null,
      storedFileName: null,
      mimeType: null,
    },
    {
      id: 3,
      reportCode: 'RPT-2026-003',
      patientId: 3,
      labTestId: 1,
      doctorId: 4,
      testDate: today,
      testCharges: 35,
      status: 'Completed',
      resultSummary: 'WBC 7.4, Hemoglobin 12.8 g/dL, Platelets 290k — all indices within pediatric reference range.',
      fileName: null,
      storedFileName: null,
      mimeType: null,
    },
    {
      id: 4,
      reportCode: 'RPT-2026-004',
      patientId: 8,
      labTestId: 2,
      doctorId: 1,
      testDate: isoDateOffset(-12),
      testCharges: 58,
      status: 'In Progress',
      resultSummary: 'Sample received at clinical chemistry bench; fasting lipid interpretation pending review.',
      fileName: null,
      storedFileName: null,
      mimeType: null,
    },
    {
      id: 5,
      reportCode: 'RPT-2026-005',
      patientId: 4,
      labTestId: 5,
      doctorId: 3,
      testDate: today,
      testCharges: 95,
      status: 'Pending',
      resultSummary: 'Scheduled for right knee weight-bearing digital radiograph.',
      fileName: null,
      storedFileName: null,
      mimeType: null,
    },
  ];

  return {
    setupCompleted: false,
    nextIds: {
      users: 1,
      departments: 7,
      doctors: 7,
      patients: 9,
      appointments: 11,
      bills: 8,
      billItems: 24,
      payments: 7,
      medicines: 9,
      labTests: 7,
      labReports: 6,
    },
    users: [],
    departments,
    doctors,
    patients,
    appointments,
    bills,
    billItems,
    payments,
    medicines,
    labTests,
    labReports,
  };
}

class HospitalStore {
  private state: DatabaseState;

  constructor() {
    fs.mkdirSync(DATA_DIR, { recursive: true });
    fs.mkdirSync(UPLOAD_DIR, { recursive: true });
    this.state = this.load();
    this.applyEnvAdminOverride();
  }

  private load(): DatabaseState {
    if (fs.existsSync(DB_PATH)) {
      try {
        const raw = fs.readFileSync(DB_PATH, 'utf-8');
        return JSON.parse(raw) as DatabaseState;
      } catch {
        // Fallback to clean state if file is unreadable
      }
    }
    const fresh = createInitialState();
    this.persist(fresh);
    return fresh;
  }

  private applyEnvAdminOverride(): void {
    const envPassword = process.env.ADMIN_INITIAL_PASSWORD?.trim();
    if (!envPassword) return;
    const existingAdmin = this.state.users.find((u) => u.email.toLowerCase() === 'admin@medicare.local');
    if (existingAdmin) {
      if (!verifyPassword(envPassword, existingAdmin.passwordHash)) {
        existingAdmin.passwordHash = hashPassword(envPassword);
        existingAdmin.isActive = true;
      }
    } else {
      this.state.users.push({
        id: this.state.nextIds.users++,
        fullName: 'Hospital Administrator',
        email: 'admin@medicare.local',
        passwordHash: hashPassword(envPassword),
        role: 'admin',
        phone: '+1 (555) 200-0100',
        doctorId: null,
        isActive: true,
        createdAt: new Date().toISOString(),
      });
    }
    this.state.setupCompleted = true;
    this.save();
  }

  private persist(nextState: DatabaseState): void {
    const tmpPath = `${DB_PATH}.tmp`;
    fs.writeFileSync(tmpPath, JSON.stringify(nextState, null, 2), 'utf-8');
    fs.renameSync(tmpPath, DB_PATH);
  }

  public get data(): DatabaseState {
    return this.state;
  }

  public save(): void {
    this.persist(this.state);
  }

  public needsSetup(): boolean {
    const envPassword = process.env.ADMIN_INITIAL_PASSWORD?.trim();
    if (envPassword) return false;
    return !this.state.setupCompleted || !this.state.users.some((u) => u.role === 'admin' && u.isActive);
  }

  public generatePatientCode(): string {
    const year = new Date().getFullYear();
    const num = String(this.state.nextIds.patients).padStart(4, '0');
    return `MC-${year}-${num}`;
  }

  public generateAppointmentCode(): string {
    const year = new Date().getFullYear();
    const num = String(100 + this.state.nextIds.appointments).padStart(3, '0');
    return `APT-${year}-${num}`;
  }

  public generateInvoiceNumber(): string {
    const year = new Date().getFullYear();
    const num = String(this.state.nextIds.bills).padStart(4, '0');
    return `INV-${year}-${num}`;
  }

  public generateReportCode(): string {
    const year = new Date().getFullYear();
    const num = String(this.state.nextIds.labReports).padStart(3, '0');
    return `RPT-${year}-${num}`;
  }
}

export const store = new HospitalStore();
