export type UserRole = 'admin' | 'doctor' | 'receptionist';

export interface User {
  id: number;
  fullName: string;
  email: string;
  role: UserRole;
  phone: string;
  doctorId?: number | null;
  isActive: boolean;
  createdAt: string;
}

export interface Department {
  id: number;
  name: string;
  code: string;
  floorLocation: string;
  headDoctorName: string;
  description: string;
  isActive: boolean;
}

export type DoctorAvailability = 'Available' | 'In Consultation' | 'On Leave';

export interface Doctor {
  id: number;
  userId?: number | null;
  departmentId: number;
  departmentName?: string;
  fullName: string;
  specialization: string;
  qualification: string;
  experienceYears: number;
  consultationFee: number;
  phone: string;
  email: string;
  availabilityStatus: DoctorAvailability;
  scheduleSummary: string;
  avatarUrl?: string;
}

export type Gender = 'Male' | 'Female' | 'Other';
export type BloodGroup = 'A+' | 'A-' | 'B+' | 'B-' | 'AB+' | 'AB-' | 'O+' | 'O-';

export interface Patient {
  id: number;
  patientCode: string;
  fullName: string;
  gender: Gender;
  dateOfBirth: string;
  age: number;
  phone: string;
  email: string;
  address: string;
  bloodGroup: BloodGroup;
  medicalHistory: string;
  registeredAt: string;
}

export type AppointmentStatus = 'Pending' | 'Approved' | 'Completed' | 'Cancelled';

export interface Appointment {
  id: number;
  appointmentCode: string;
  patientId: number;
  patientName?: string;
  patientCode?: string;
  doctorId: number;
  doctorName?: string;
  departmentId: number;
  departmentName?: string;
  appointmentDate: string;
  appointmentTime: string;
  reason: string;
  notes: string;
  status: AppointmentStatus;
  createdAt: string;
}

export type PaymentStatus = 'Unpaid' | 'Partial' | 'Paid';
export type PaymentMethod = 'Cash' | 'Card' | 'Bank Transfer' | 'Insurance' | 'UPI';

export interface BillItem {
  id: number;
  billId: number;
  category: 'Consultation' | 'Medicine' | 'Laboratory' | 'Other';
  description: string;
  quantity: number;
  unitPrice: number;
  lineTotal: number;
}

export interface Payment {
  id: number;
  billId: number;
  invoiceNumber?: string;
  patientName?: string;
  amount: number;
  paymentMethod: PaymentMethod;
  referenceNumber: string;
  paymentDate: string;
  recordedByName?: string;
}

export interface Bill {
  id: number;
  invoiceNumber: string;
  patientId: number;
  patientName?: string;
  patientCode?: string;
  appointmentId?: number | null;
  consultationFee: number;
  medicineCharges: number;
  testCharges: number;
  otherCharges: number;
  totalAmount: number;
  paidAmount: number;
  paymentStatus: PaymentStatus;
  issuedDate: string;
  notes: string;
  items?: BillItem[];
  payments?: Payment[];
}

export interface Medicine {
  id: number;
  name: string;
  category: string;
  sku: string;
  manufacturer: string;
  stockQuantity: number;
  reorderLevel: number;
  unitPrice: number;
  expiryDate: string;
}

export interface LabTest {
  id: number;
  testCode: string;
  name: string;
  departmentId: number | null;
  departmentName?: string;
  category: string;
  price: number;
  turnaroundTime: string;
}

export type LabReportStatus = 'Pending' | 'In Progress' | 'Completed';

export interface LabReport {
  id: number;
  reportCode: string;
  patientId: number;
  patientName?: string;
  patientCode?: string;
  labTestId: number;
  testName?: string;
  testCode?: string;
  doctorId: number | null;
  doctorName?: string;
  testDate: string;
  testCharges: number;
  status: LabReportStatus;
  resultSummary: string;
  fileName: string | null;
  mimeType: string | null;
  hasFile: boolean;
}

export interface DashboardSummary {
  totalPatients: number;
  totalDoctors: number;
  totalAppointments: number;
  totalRevenue: number;
  pendingAppointments: number;
  lowStockCount: number;
  unpaidBillsAmount: number;
  todayAppointments: Appointment[];
  recentPatients: Patient[];
  monthlyRevenue: { label: string; revenue: number; collected: number }[];
  appointmentsByStatus: Record<AppointmentStatus, number>;
  departmentStats: { name: string; doctors: number; appointments: number }[];
}

export interface ReportSummary {
  period: 'monthly' | 'yearly';
  revenueTrend: { label: string; billed: number; collected: number }[];
  appointmentTrend: { label: string; completed: number; pending: number; cancelled: number }[];
  patientRegistrations: { label: string; count: number }[];
  doctorWorkload: {
    id: number;
    fullName: string;
    departmentName: string;
    totalAppointments: number;
    completedAppointments: number;
    availabilityStatus: DoctorAvailability;
  }[];
  pharmacyAlerts: Medicine[];
  bloodGroupDistribution: { bloodGroup: string; count: number }[];
  totals: {
    patients: number;
    appointments: number;
    revenueBilled: number;
    revenueCollected: number;
    outstandingBalance: number;
    inventoryValue: number;
  };
}
