import crypto from 'crypto';
import dotenv from 'dotenv';
import express, { type NextFunction, type Request, type Response } from 'express';
import fs from 'fs';
import path from 'path';
import { createServer as createViteServer } from 'vite';
import { z } from 'zod';
import {
  UPLOAD_DIR,
  calculateAge,
  hashPassword,
  store,
  verifyPassword,
  type StoredUser,
} from './server/store';
import type {
  Appointment,
  AppointmentStatus,
  Bill,
  DashboardSummary,
  LabReport,
  ReportSummary,
  User,
  UserRole,
} from './src/types';

dotenv.config();

const app = express();
const PORT = Number(process.env.PORT) || 3000;

// In-memory session map keyed by SHA-256 hash of Bearer token
interface SessionRecord {
  userId: number;
  role: UserRole;
  expiresAt: number;
}
const sessions = new Map<string, SessionRecord>();
const SESSION_TTL_MS = 1000 * 60 * 60 * 12; // 12 hours

function hashToken(token: string): string {
  return crypto.createHash('sha256').update(token).digest('hex');
}

function sanitizeUser(u: StoredUser): User {
  return {
    id: u.id,
    fullName: u.fullName,
    email: u.email,
    role: u.role,
    phone: u.phone,
    doctorId: u.doctorId,
    isActive: u.isActive,
    createdAt: u.createdAt,
  };
}

function createSession(user: StoredUser): string {
  const token = crypto.randomBytes(32).toString('hex');
  sessions.set(hashToken(token), {
    userId: user.id,
    role: user.role,
    expiresAt: Date.now() + SESSION_TTL_MS,
  });
  return token;
}

interface AuthedRequest extends Request {
  currentUser?: StoredUser;
  sessionTokenHash?: string;
}

function requireAuth(req: AuthedRequest, res: Response, next: NextFunction): void {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    res.status(401).json({ error: 'Authentication required. Please sign in.' });
    return;
  }
  const token = authHeader.slice(7).trim();
  if (!token) {
    res.status(401).json({ error: 'Authentication token is missing.' });
    return;
  }
  const tokenHash = hashToken(token);
  const session = sessions.get(tokenHash);
  if (!session || session.expiresAt < Date.now()) {
    sessions.delete(tokenHash);
    res.status(401).json({ error: 'Your session has expired. Please sign in again.' });
    return;
  }
  const user = store.data.users.find((u) => u.id === session.userId && u.isActive);
  if (!user) {
    sessions.delete(tokenHash);
    res.status(401).json({ error: 'Account is inactive or unavailable.' });
    return;
  }
  req.currentUser = user;
  req.sessionTokenHash = tokenHash;
  next();
}

function requireRoles(...roles: UserRole[]) {
  return (req: AuthedRequest, res: Response, next: NextFunction): void => {
    if (!req.currentUser) {
      res.status(401).json({ error: 'Authentication required.' });
      return;
    }
    if (!roles.includes(req.currentUser.role)) {
      res.status(403).json({ error: 'You do not have permission to perform this action.' });
      return;
    }
    next();
  };
}

function parseId(raw: string | string[] | undefined): number | null {
  if (typeof raw !== 'string') return null;
  const num = Number(raw);
  if (!Number.isInteger(num) || num <= 0) return null;
  return num;
}

function formatZodError(err: z.ZodError): string {
  return err.issues.map((i) => `${i.path.join('.') || 'field'}: ${i.message}`).join(', ');
}

function enrichAppointment(apt: Appointment): Appointment {
  const patient = store.data.patients.find((p) => p.id === apt.patientId);
  const doctor = store.data.doctors.find((d) => d.id === apt.doctorId);
  const dept = store.data.departments.find((d) => d.id === apt.departmentId);
  return {
    ...apt,
    patientName: patient?.fullName ?? 'Unknown Patient',
    patientCode: patient?.patientCode ?? '',
    doctorName: doctor?.fullName ?? 'Unassigned',
    departmentName: dept?.name ?? 'General',
  };
}

function enrichBill(bill: Bill): Bill {
  const patient = store.data.patients.find((p) => p.id === bill.patientId);
  const items = store.data.billItems.filter((i) => i.billId === bill.id);
  const payments = store.data.payments.filter((p) => p.billId === bill.id);
  return {
    ...bill,
    patientName: patient?.fullName ?? 'Unknown Patient',
    patientCode: patient?.patientCode ?? '',
    items,
    payments,
  };
}

function enrichLabReport(r: typeof store.data.labReports[number]): LabReport {
  const patient = store.data.patients.find((p) => p.id === r.patientId);
  const test = store.data.labTests.find((t) => t.id === r.labTestId);
  const doctor = r.doctorId ? store.data.doctors.find((d) => d.id === r.doctorId) : null;
  return {
    id: r.id,
    reportCode: r.reportCode,
    patientId: r.patientId,
    patientName: patient?.fullName ?? 'Unknown Patient',
    patientCode: patient?.patientCode ?? '',
    labTestId: r.labTestId,
    testName: test?.name ?? 'Lab Test',
    testCode: test?.testCode ?? '',
    doctorId: r.doctorId,
    doctorName: doctor?.fullName ?? '—',
    testDate: r.testDate,
    testCharges: r.testCharges,
    status: r.status,
    resultSummary: r.resultSummary,
    fileName: r.fileName,
    mimeType: r.mimeType,
    hasFile: Boolean(r.storedFileName),
  };
}

function recomputeBillTotals(bill: Bill): void {
  const total = Number(
    (
      bill.consultationFee +
      bill.medicineCharges +
      bill.testCharges +
      bill.otherCharges
    ).toFixed(2)
  );
  const paid = Number(
    store.data.payments
      .filter((p) => p.billId === bill.id)
      .reduce((acc, p) => acc + p.amount, 0)
      .toFixed(2)
  );
  bill.totalAmount = total;
  bill.paidAmount = paid;
  if (paid <= 0) {
    bill.paymentStatus = 'Unpaid';
  } else if (paid + 0.01 < total) {
    bill.paymentStatus = 'Partial';
  } else {
    bill.paymentStatus = 'Paid';
  }
}

function buildMonthLabels(count = 6): { key: string; label: string }[] {
  const now = new Date();
  const labels: { key: string; label: string }[] = [];
  for (let i = count - 1; i >= 0; i -= 1) {
    const d = new Date(now.getFullYear(), now.getMonth() - i, 1);
    const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
    const label = d.toLocaleDateString('en-US', { month: 'short', year: '2-digit' });
    labels.push({ key, label });
  }
  return labels;
}

app.use(express.json({ limit: '6mb' }));

// Security headers suitable for AI Studio iframe runtime
app.use((_req, res, next) => {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
  next();
});

// ========================
// AUTH & BOOTSTRAP ROUTES
// ========================
app.get('/api/auth/status', (_req, res) => {
  res.json({
    needsSetup: store.needsSetup(),
    hasUsers: store.data.users.length > 0,
  });
});

const setupSchema = z.object({
  adminName: z.string().trim().min(2).max(120),
  adminEmail: z.string().trim().email().max(160),
  adminPassword: z.string().min(8, 'Password must be at least 8 characters').max(128),
  staffPassword: z.string().min(8).max(128).optional().or(z.literal('')),
  createSampleStaff: z.boolean().optional(),
});

app.post('/api/auth/setup', (req, res) => {
  if (!store.needsSetup()) {
    res.status(409).json({ error: 'Hospital administrator account is already configured.' });
    return;
  }
  const parsed = setupSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: formatZodError(parsed.error) });
    return;
  }

  const { adminName, adminEmail, adminPassword, staffPassword, createSampleStaff } = parsed.data;
  const now = new Date().toISOString();

  const adminUser: StoredUser = {
    id: store.data.nextIds.users++,
    fullName: adminName,
    email: adminEmail.toLowerCase(),
    passwordHash: hashPassword(adminPassword),
    role: 'admin',
    phone: '+1 (555) 200-0100',
    doctorId: null,
    isActive: true,
    createdAt: now,
  };
  store.data.users.push(adminUser);

  const staffSecret = staffPassword && staffPassword.length >= 8 ? staffPassword : adminPassword;
  if (createSampleStaff) {
    const doctorUser: StoredUser = {
      id: store.data.nextIds.users++,
      fullName: 'Dr. Priya Nair',
      email: 'doctor@medicare.local',
      passwordHash: hashPassword(staffSecret),
      role: 'doctor',
      phone: '+1 (555) 204-1101',
      doctorId: 1,
      isActive: true,
      createdAt: now,
    };
    const receptionUser: StoredUser = {
      id: store.data.nextIds.users++,
      fullName: 'Hannah Brooks',
      email: 'reception@medicare.local',
      passwordHash: hashPassword(staffSecret),
      role: 'receptionist',
      phone: '+1 (555) 200-0200',
      doctorId: null,
      isActive: true,
      createdAt: now,
    };
    store.data.users.push(doctorUser, receptionUser);
    const primaryDoctor = store.data.doctors.find((d) => d.id === 1);
    if (primaryDoctor) {
      primaryDoctor.userId = doctorUser.id;
    }
  }

  store.data.setupCompleted = true;
  store.save();

  const token = createSession(adminUser);
  res.status(201).json({
    token,
    user: sanitizeUser(adminUser),
  });
});

const loginSchema = z.object({
  email: z.string().trim().email(),
  password: z.string().min(1),
});

app.post('/api/auth/login', (req, res) => {
  const parsed = loginSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Please provide a valid email and password.' });
    return;
  }
  const email = parsed.data.email.toLowerCase();
  const user = store.data.users.find((u) => u.email.toLowerCase() === email && u.isActive);
  if (!user || !verifyPassword(parsed.data.password, user.passwordHash)) {
    res.status(401).json({ error: 'Invalid email address or password.' });
    return;
  }
  const token = createSession(user);
  res.json({
    token,
    user: sanitizeUser(user),
  });
});

app.post('/api/auth/logout', requireAuth, (req: AuthedRequest, res) => {
  if (req.sessionTokenHash) {
    sessions.delete(req.sessionTokenHash);
  }
  res.json({ ok: true });
});

app.get('/api/auth/me', requireAuth, (req: AuthedRequest, res) => {
  res.json({ user: sanitizeUser(req.currentUser!) });
});

// ========================
// STAFF USERS (ADMIN ONLY)
// ========================
app.get('/api/users', requireAuth, requireRoles('admin'), (_req, res) => {
  res.json({ users: store.data.users.map(sanitizeUser) });
});

const createUserSchema = z.object({
  fullName: z.string().trim().min(2).max(120),
  email: z.string().trim().email().max(160),
  password: z.string().min(8).max(128),
  role: z.enum(['admin', 'doctor', 'receptionist']),
  phone: z.string().trim().max(30).optional().default(''),
  doctorId: z.number().int().positive().nullable().optional(),
});

app.post('/api/users', requireAuth, requireRoles('admin'), (req, res) => {
  const parsed = createUserSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: formatZodError(parsed.error) });
    return;
  }
  const email = parsed.data.email.toLowerCase();
  if (store.data.users.some((u) => u.email.toLowerCase() === email)) {
    res.status(409).json({ error: 'An account with this email already exists.' });
    return;
  }
  const user: StoredUser = {
    id: store.data.nextIds.users++,
    fullName: parsed.data.fullName,
    email,
    passwordHash: hashPassword(parsed.data.password),
    role: parsed.data.role,
    phone: parsed.data.phone ?? '',
    doctorId: parsed.data.doctorId ?? null,
    isActive: true,
    createdAt: new Date().toISOString(),
  };
  store.data.users.push(user);
  store.save();
  res.status(201).json({ user: sanitizeUser(user) });
});

app.delete('/api/users/:id', requireAuth, requireRoles('admin'), (req: AuthedRequest, res) => {
  const id = parseId(req.params.id);
  if (!id) {
    res.status(400).json({ error: 'Invalid user ID.' });
    return;
  }
  if (req.currentUser!.id === id) {
    res.status(400).json({ error: 'You cannot delete your own active admin account.' });
    return;
  }
  const idx = store.data.users.findIndex((u) => u.id === id);
  if (idx === -1) {
    res.status(404).json({ error: 'User not found.' });
    return;
  }
  store.data.users.splice(idx, 1);
  // Revoke any active sessions belonging to deleted user
  for (const [k, s] of sessions.entries()) {
    if (s.userId === id) sessions.delete(k);
  }
  store.save();
  res.json({ ok: true });
});

// ========================
// DASHBOARD
// ========================
app.get('/api/dashboard', requireAuth, (req: AuthedRequest, res) => {
  const today = new Date().toISOString().slice(0, 10);
  const role = req.currentUser!.role;
  const scopedDoctorId = role === 'doctor' ? req.currentUser!.doctorId : null;

  const allAppointments = scopedDoctorId
    ? store.data.appointments.filter((a) => a.doctorId === scopedDoctorId)
    : store.data.appointments;

  const todayAppointments = allAppointments
    .filter((a) => a.appointmentDate === today)
    .sort((a, b) => a.appointmentTime.localeCompare(b.appointmentTime))
    .map(enrichAppointment);

  const recentPatients = [...store.data.patients]
    .sort((a, b) => b.registeredAt.localeCompare(a.registeredAt) || b.id - a.id)
    .slice(0, 5);

  const totalRevenue = Number(
    store.data.payments.reduce((acc, p) => acc + p.amount, 0).toFixed(2)
  );
  const unpaidBillsAmount = Number(
    store.data.bills
      .reduce((acc, b) => acc + Math.max(0, b.totalAmount - b.paidAmount), 0)
      .toFixed(2)
  );

  const appointmentsByStatus: Record<AppointmentStatus, number> = {
    Pending: 0,
    Approved: 0,
    Completed: 0,
    Cancelled: 0,
  };
  for (const apt of allAppointments) {
    appointmentsByStatus[apt.status] += 1;
  }

  const months = buildMonthLabels(6);
  const monthlyRevenue = months.map((m) => {
    const revenue = Number(
      store.data.bills
        .filter((b) => b.issuedDate.startsWith(m.key))
        .reduce((acc, b) => acc + b.totalAmount, 0)
        .toFixed(2)
    );
    const collected = Number(
      store.data.payments
        .filter((p) => p.paymentDate.startsWith(m.key))
        .reduce((acc, p) => acc + p.amount, 0)
        .toFixed(2)
    );
    return { label: m.label, revenue, collected };
  });

  const departmentStats = store.data.departments.map((dept) => ({
    name: dept.name,
    doctors: store.data.doctors.filter((d) => d.departmentId === dept.id).length,
    appointments: store.data.appointments.filter((a) => a.departmentId === dept.id).length,
  }));

  const payload: DashboardSummary = {
    totalPatients: store.data.patients.length,
    totalDoctors: store.data.doctors.length,
    totalAppointments: allAppointments.length,
    totalRevenue,
    pendingAppointments: appointmentsByStatus.Pending,
    lowStockCount: store.data.medicines.filter((m) => m.stockQuantity <= m.reorderLevel).length,
    unpaidBillsAmount,
    todayAppointments,
    recentPatients,
    monthlyRevenue,
    appointmentsByStatus,
    departmentStats,
  };

  res.json(payload);
});

// ========================
// DEPARTMENTS
// ========================
const departmentSchema = z.object({
  name: z.string().trim().min(2).max(100),
  code: z.string().trim().min(2).max(16).transform((s) => s.toUpperCase()),
  floorLocation: z.string().trim().max(80).default(''),
  headDoctorName: z.string().trim().max(120).default(''),
  description: z.string().trim().max(500).default(''),
  isActive: z.boolean().optional().default(true),
});

app.get('/api/departments', requireAuth, (_req, res) => {
  res.json({ departments: store.data.departments });
});

app.post('/api/departments', requireAuth, requireRoles('admin'), (req, res) => {
  const parsed = departmentSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: formatZodError(parsed.error) });
    return;
  }
  const dup = store.data.departments.some(
    (d) => d.name.toLowerCase() === parsed.data.name.toLowerCase() || d.code === parsed.data.code
  );
  if (dup) {
    res.status(409).json({ error: 'A department with that name or code already exists.' });
    return;
  }
  const dept = {
    id: store.data.nextIds.departments++,
    ...parsed.data,
  };
  store.data.departments.push(dept);
  store.save();
  res.status(201).json({ department: dept });
});

app.put('/api/departments/:id', requireAuth, requireRoles('admin'), (req, res) => {
  const id = parseId(req.params.id);
  if (!id) {
    res.status(400).json({ error: 'Invalid department ID.' });
    return;
  }
  const dept = store.data.departments.find((d) => d.id === id);
  if (!dept) {
    res.status(404).json({ error: 'Department not found.' });
    return;
  }
  const parsed = departmentSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: formatZodError(parsed.error) });
    return;
  }
  Object.assign(dept, parsed.data);
  store.save();
  res.json({ department: dept });
});

app.delete('/api/departments/:id', requireAuth, requireRoles('admin'), (req, res) => {
  const id = parseId(req.params.id);
  if (!id) {
    res.status(400).json({ error: 'Invalid department ID.' });
    return;
  }
  const hasDoctors = store.data.doctors.some((d) => d.departmentId === id);
  if (hasDoctors) {
    res.status(409).json({ error: 'Cannot delete a department that still has assigned doctors.' });
    return;
  }
  const idx = store.data.departments.findIndex((d) => d.id === id);
  if (idx === -1) {
    res.status(404).json({ error: 'Department not found.' });
    return;
  }
  store.data.departments.splice(idx, 1);
  store.save();
  res.json({ ok: true });
});

// ========================
// DOCTORS
// ========================
const doctorSchema = z.object({
  departmentId: z.number().int().positive(),
  fullName: z.string().trim().min(2).max(120),
  specialization: z.string().trim().min(2).max(120),
  qualification: z.string().trim().min(2).max(160),
  experienceYears: z.number().int().min(0).max(70),
  consultationFee: z.number().min(0).max(10000),
  phone: z.string().trim().min(6).max(30),
  email: z.string().trim().email().max(160),
  availabilityStatus: z.enum(['Available', 'In Consultation', 'On Leave']),
  scheduleSummary: z.string().trim().max(160).default('Mon - Fri, 09:00 - 17:00'),
  avatarUrl: z.string().trim().max(255).optional(),
});

app.get('/api/doctors', requireAuth, (_req, res) => {
  const doctors = store.data.doctors.map((d) => ({
    ...d,
    departmentName: store.data.departments.find((dep) => dep.id === d.departmentId)?.name ?? 'General',
  }));
  res.json({ doctors });
});

app.post('/api/doctors', requireAuth, requireRoles('admin'), (req, res) => {
  const parsed = doctorSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: formatZodError(parsed.error) });
    return;
  }
  const dept = store.data.departments.find((d) => d.id === parsed.data.departmentId);
  if (!dept) {
    res.status(400).json({ error: 'Selected department does not exist.' });
    return;
  }
  const doctor = {
    id: store.data.nextIds.doctors++,
    userId: null,
    ...parsed.data,
  };
  store.data.doctors.push(doctor);
  store.save();
  res.status(201).json({ doctor: { ...doctor, departmentName: dept.name } });
});

app.put('/api/doctors/:id', requireAuth, requireRoles('admin'), (req, res) => {
  const id = parseId(req.params.id);
  if (!id) {
    res.status(400).json({ error: 'Invalid doctor ID.' });
    return;
  }
  const doctor = store.data.doctors.find((d) => d.id === id);
  if (!doctor) {
    res.status(404).json({ error: 'Doctor not found.' });
    return;
  }
  const parsed = doctorSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: formatZodError(parsed.error) });
    return;
  }
  const dept = store.data.departments.find((d) => d.id === parsed.data.departmentId);
  if (!dept) {
    res.status(400).json({ error: 'Selected department does not exist.' });
    return;
  }
  Object.assign(doctor, parsed.data);
  store.save();
  res.json({ doctor: { ...doctor, departmentName: dept.name } });
});

app.delete('/api/doctors/:id', requireAuth, requireRoles('admin'), (req, res) => {
  const id = parseId(req.params.id);
  if (!id) {
    res.status(400).json({ error: 'Invalid doctor ID.' });
    return;
  }
  const hasAppointments = store.data.appointments.some((a) => a.doctorId === id);
  if (hasAppointments) {
    res.status(409).json({ error: 'Cannot delete a doctor who has existing appointments.' });
    return;
  }
  const idx = store.data.doctors.findIndex((d) => d.id === id);
  if (idx === -1) {
    res.status(404).json({ error: 'Doctor not found.' });
    return;
  }
  store.data.doctors.splice(idx, 1);
  store.save();
  res.json({ ok: true });
});

// ========================
// PATIENTS
// ========================
const patientSchema = z.object({
  fullName: z.string().trim().min(2).max(120),
  gender: z.enum(['Male', 'Female', 'Other']),
  dateOfBirth: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Use YYYY-MM-DD format'),
  phone: z.string().trim().min(6).max(30),
  email: z.string().trim().email().max(160).optional().or(z.literal('')),
  address: z.string().trim().min(2).max(300),
  bloodGroup: z.enum(['A+', 'A-', 'B+', 'B-', 'AB+', 'AB-', 'O+', 'O-']),
  medicalHistory: z.string().trim().max(2000).default(''),
});

app.get('/api/patients', requireAuth, (req, res) => {
  const search = String(req.query.search ?? '').trim().toLowerCase();
  const bloodGroup = String(req.query.bloodGroup ?? '').trim();
  const gender = String(req.query.gender ?? '').trim();

  let list = [...store.data.patients];
  if (search) {
    list = list.filter(
      (p) =>
        p.fullName.toLowerCase().includes(search) ||
        p.patientCode.toLowerCase().includes(search) ||
        p.phone.toLowerCase().includes(search) ||
        p.email.toLowerCase().includes(search)
    );
  }
  if (bloodGroup) list = list.filter((p) => p.bloodGroup === bloodGroup);
  if (gender) list = list.filter((p) => p.gender === gender);

  list.sort((a, b) => b.id - a.id);
  res.json({ patients: list });
});

app.get('/api/patients/:id', requireAuth, (req, res) => {
  const id = parseId(req.params.id);
  if (!id) {
    res.status(400).json({ error: 'Invalid patient ID.' });
    return;
  }
  const patient = store.data.patients.find((p) => p.id === id);
  if (!patient) {
    res.status(404).json({ error: 'Patient not found.' });
    return;
  }
  const appointments = store.data.appointments
    .filter((a) => a.patientId === id)
    .map(enrichAppointment);
  const bills = store.data.bills.filter((b) => b.patientId === id).map(enrichBill);
  const labReports = store.data.labReports
    .filter((r) => r.patientId === id)
    .map(enrichLabReport);
  res.json({ patient, appointments, bills, labReports });
});

app.post('/api/patients', requireAuth, requireRoles('admin', 'receptionist'), (req, res) => {
  const parsed = patientSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: formatZodError(parsed.error) });
    return;
  }
  const patientCode = store.generatePatientCode();
  const patient = {
    id: store.data.nextIds.patients++,
    patientCode,
    fullName: parsed.data.fullName,
    gender: parsed.data.gender,
    dateOfBirth: parsed.data.dateOfBirth,
    age: calculateAge(parsed.data.dateOfBirth),
    phone: parsed.data.phone,
    email: parsed.data.email ?? '',
    address: parsed.data.address,
    bloodGroup: parsed.data.bloodGroup,
    medicalHistory: parsed.data.medicalHistory,
    registeredAt: new Date().toISOString().slice(0, 10),
  };
  store.data.patients.push(patient);
  store.save();
  res.status(201).json({ patient });
});

app.put('/api/patients/:id', requireAuth, requireRoles('admin', 'receptionist', 'doctor'), (req: AuthedRequest, res) => {
  const id = parseId(req.params.id);
  if (!id) {
    res.status(400).json({ error: 'Invalid patient ID.' });
    return;
  }
  const patient = store.data.patients.find((p) => p.id === id);
  if (!patient) {
    res.status(404).json({ error: 'Patient not found.' });
    return;
  }
  // Doctors may update medical history only
  if (req.currentUser!.role === 'doctor') {
    const medSchema = z.object({ medicalHistory: z.string().trim().max(2000) });
    const parsed = medSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: formatZodError(parsed.error) });
      return;
    }
    patient.medicalHistory = parsed.data.medicalHistory;
    store.save();
    res.json({ patient });
    return;
  }
  const parsed = patientSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: formatZodError(parsed.error) });
    return;
  }
  Object.assign(patient, {
    ...parsed.data,
    email: parsed.data.email ?? '',
    age: calculateAge(parsed.data.dateOfBirth),
  });
  store.save();
  res.json({ patient });
});

app.delete('/api/patients/:id', requireAuth, requireRoles('admin', 'receptionist'), (req, res) => {
  const id = parseId(req.params.id);
  if (!id) {
    res.status(400).json({ error: 'Invalid patient ID.' });
    return;
  }
  const idx = store.data.patients.findIndex((p) => p.id === id);
  if (idx === -1) {
    res.status(404).json({ error: 'Patient not found.' });
    return;
  }
  store.data.patients.splice(idx, 1);
  // Cascade cleanup matching MySQL ON DELETE CASCADE
  store.data.appointments = store.data.appointments.filter((a) => a.patientId !== id);
  const removedBillIds = new Set(store.data.bills.filter((b) => b.patientId === id).map((b) => b.id));
  store.data.bills = store.data.bills.filter((b) => b.patientId !== id);
  store.data.billItems = store.data.billItems.filter((i) => !removedBillIds.has(i.billId));
  store.data.payments = store.data.payments.filter((p) => !removedBillIds.has(p.billId));
  store.data.labReports = store.data.labReports.filter((r) => r.patientId !== id);
  store.save();
  res.json({ ok: true });
});

// ========================
// APPOINTMENTS
// ========================
const appointmentSchema = z.object({
  patientId: z.number().int().positive(),
  doctorId: z.number().int().positive(),
  departmentId: z.number().int().positive(),
  appointmentDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  appointmentTime: z.string().regex(/^\d{2}:\d{2}$/),
  reason: z.string().trim().min(2).max(255),
  notes: z.string().trim().max(1000).optional().default(''),
  status: z.enum(['Pending', 'Approved', 'Completed', 'Cancelled']).optional().default('Pending'),
});

app.get('/api/appointments', requireAuth, (req: AuthedRequest, res) => {
  const search = String(req.query.search ?? '').trim().toLowerCase();
  const status = String(req.query.status ?? '').trim();
  const date = String(req.query.date ?? '').trim();

  let list = store.data.appointments.map(enrichAppointment);
  if (req.currentUser!.role === 'doctor' && req.currentUser!.doctorId) {
    list = list.filter((a) => a.doctorId === req.currentUser!.doctorId);
  }
  if (status) list = list.filter((a) => a.status === status);
  if (date) list = list.filter((a) => a.appointmentDate === date);
  if (search) {
    list = list.filter(
      (a) =>
        (a.patientName ?? '').toLowerCase().includes(search) ||
        (a.doctorName ?? '').toLowerCase().includes(search) ||
        (a.departmentName ?? '').toLowerCase().includes(search) ||
        a.appointmentCode.toLowerCase().includes(search) ||
        a.reason.toLowerCase().includes(search)
    );
  }
  list.sort((a, b) => b.appointmentDate.localeCompare(a.appointmentDate) || a.appointmentTime.localeCompare(b.appointmentTime));
  res.json({ appointments: list });
});

app.post('/api/appointments', requireAuth, requireRoles('admin', 'receptionist'), (req, res) => {
  const parsed = appointmentSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: formatZodError(parsed.error) });
    return;
  }
  const patient = store.data.patients.find((p) => p.id === parsed.data.patientId);
  const doctor = store.data.doctors.find((d) => d.id === parsed.data.doctorId);
  const dept = store.data.departments.find((d) => d.id === parsed.data.departmentId);
  if (!patient || !doctor || !dept) {
    res.status(400).json({ error: 'Selected patient, doctor, or department does not exist.' });
    return;
  }
  const appointmentCode = store.generateAppointmentCode();
  const apt: Appointment = {
    id: store.data.nextIds.appointments++,
    appointmentCode,
    ...parsed.data,
    createdAt: new Date().toISOString().slice(0, 10),
  };
  store.data.appointments.push(apt);
  store.save();
  res.status(201).json({ appointment: enrichAppointment(apt) });
});

app.put('/api/appointments/:id', requireAuth, (req: AuthedRequest, res) => {
  const id = parseId(req.params.id);
  if (!id) {
    res.status(400).json({ error: 'Invalid appointment ID.' });
    return;
  }
  const apt = store.data.appointments.find((a) => a.id === id);
  if (!apt) {
    res.status(404).json({ error: 'Appointment not found.' });
    return;
  }
  if (req.currentUser!.role === 'doctor') {
    if (req.currentUser!.doctorId && apt.doctorId !== req.currentUser!.doctorId) {
      res.status(403).json({ error: 'You can only update your own appointments.' });
      return;
    }
    const statusSchema = z.object({
      status: z.enum(['Pending', 'Approved', 'Completed', 'Cancelled']),
      notes: z.string().trim().max(1000).optional(),
    });
    const parsed = statusSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: formatZodError(parsed.error) });
      return;
    }
    apt.status = parsed.data.status;
    if (parsed.data.notes !== undefined) apt.notes = parsed.data.notes;
    store.save();
    res.json({ appointment: enrichAppointment(apt) });
    return;
  }
  const parsed = appointmentSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: formatZodError(parsed.error) });
    return;
  }
  Object.assign(apt, parsed.data);
  store.save();
  res.json({ appointment: enrichAppointment(apt) });
});

app.delete('/api/appointments/:id', requireAuth, requireRoles('admin', 'receptionist'), (req, res) => {
  const id = parseId(req.params.id);
  if (!id) {
    res.status(400).json({ error: 'Invalid appointment ID.' });
    return;
  }
  const idx = store.data.appointments.findIndex((a) => a.id === id);
  if (idx === -1) {
    res.status(404).json({ error: 'Appointment not found.' });
    return;
  }
  store.data.appointments.splice(idx, 1);
  store.save();
  res.json({ ok: true });
});

// ========================
// BILLING & PAYMENTS
// ========================
const createBillSchema = z.object({
  patientId: z.number().int().positive(),
  appointmentId: z.number().int().positive().nullable().optional(),
  consultationFee: z.number().min(0).max(100000),
  medicineCharges: z.number().min(0).max(100000),
  testCharges: z.number().min(0).max(100000),
  otherCharges: z.number().min(0).max(100000),
  notes: z.string().trim().max(500).optional().default(''),
  initialPayment: z.number().min(0).max(100000).optional().default(0),
  paymentMethod: z.enum(['Cash', 'Card', 'Bank Transfer', 'Insurance', 'UPI']).optional().default('Card'),
});

app.get('/api/bills', requireAuth, requireRoles('admin', 'receptionist'), (_req, res) => {
  const bills = [...store.data.bills]
    .sort((a, b) => b.id - a.id)
    .map(enrichBill);
  const payments = [...store.data.payments]
    .sort((a, b) => b.id - a.id)
    .map((p) => {
      const bill = store.data.bills.find((b) => b.id === p.billId);
      const patient = bill ? store.data.patients.find((pt) => pt.id === bill.patientId) : null;
      return {
        ...p,
        invoiceNumber: bill?.invoiceNumber ?? '',
        patientName: patient?.fullName ?? 'Unknown',
      };
    });
  res.json({ bills, payments });
});

app.post('/api/bills', requireAuth, requireRoles('admin', 'receptionist'), (req: AuthedRequest, res) => {
  const parsed = createBillSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: formatZodError(parsed.error) });
    return;
  }
  const patient = store.data.patients.find((p) => p.id === parsed.data.patientId);
  if (!patient) {
    res.status(400).json({ error: 'Selected patient does not exist.' });
    return;
  }

  const today = new Date().toISOString().slice(0, 10);
  const invoiceNumber = store.generateInvoiceNumber();
  const bill: Bill = {
    id: store.data.nextIds.bills++,
    invoiceNumber,
    patientId: parsed.data.patientId,
    appointmentId: parsed.data.appointmentId ?? null,
    consultationFee: parsed.data.consultationFee,
    medicineCharges: parsed.data.medicineCharges,
    testCharges: parsed.data.testCharges,
    otherCharges: parsed.data.otherCharges,
    totalAmount: 0,
    paidAmount: 0,
    paymentStatus: 'Unpaid',
    issuedDate: today,
    notes: parsed.data.notes,
  };
  store.data.bills.push(bill);

  const lineDefs: { cat: 'Consultation' | 'Medicine' | 'Laboratory' | 'Other'; desc: string; amount: number }[] = [
    { cat: 'Consultation', desc: 'Physician Consultation Fee', amount: parsed.data.consultationFee },
    { cat: 'Medicine', desc: 'Pharmacy & Medications', amount: parsed.data.medicineCharges },
    { cat: 'Laboratory', desc: 'Diagnostic & Lab Tests', amount: parsed.data.testCharges },
    { cat: 'Other', desc: 'Hospital & Miscellaneous Charges', amount: parsed.data.otherCharges },
  ];
  for (const item of lineDefs) {
    if (item.amount > 0) {
      store.data.billItems.push({
        id: store.data.nextIds.billItems++,
        billId: bill.id,
        category: item.cat,
        description: item.desc,
        quantity: 1,
        unitPrice: item.amount,
        lineTotal: item.amount,
      });
    }
  }

  const total = Number(
    (bill.consultationFee + bill.medicineCharges + bill.testCharges + bill.otherCharges).toFixed(2)
  );
  if (parsed.data.initialPayment > 0) {
    const capped = Math.min(parsed.data.initialPayment, total);
    store.data.payments.push({
      id: store.data.nextIds.payments++,
      billId: bill.id,
      amount: capped,
      paymentMethod: parsed.data.paymentMethod,
      referenceNumber: `PAY-${Date.now().toString().slice(-6)}`,
      paymentDate: today,
      recordedByName: req.currentUser!.fullName,
    });
  }

  recomputeBillTotals(bill);
  store.save();
  res.status(201).json({ bill: enrichBill(bill) });
});

const recordPaymentSchema = z.object({
  amount: z.number().positive().max(100000),
  paymentMethod: z.enum(['Cash', 'Card', 'Bank Transfer', 'Insurance', 'UPI']),
  referenceNumber: z.string().trim().max(64).optional().default(''),
});

app.post('/api/bills/:id/payments', requireAuth, requireRoles('admin', 'receptionist'), (req: AuthedRequest, res) => {
  const id = parseId(req.params.id);
  if (!id) {
    res.status(400).json({ error: 'Invalid bill ID.' });
    return;
  }
  const bill = store.data.bills.find((b) => b.id === id);
  if (!bill) {
    res.status(404).json({ error: 'Invoice not found.' });
    return;
  }
  const parsed = recordPaymentSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: formatZodError(parsed.error) });
    return;
  }
  const remaining = Math.max(0, Number((bill.totalAmount - bill.paidAmount).toFixed(2)));
  if (remaining <= 0) {
    res.status(400).json({ error: 'This invoice is already fully paid.' });
    return;
  }
  const paymentAmount = Math.min(parsed.data.amount, remaining);
  store.data.payments.push({
    id: store.data.nextIds.payments++,
    billId: bill.id,
    amount: paymentAmount,
    paymentMethod: parsed.data.paymentMethod,
    referenceNumber: parsed.data.referenceNumber || `PAY-${Date.now().toString().slice(-6)}`,
    paymentDate: new Date().toISOString().slice(0, 10),
    recordedByName: req.currentUser!.fullName,
  });
  recomputeBillTotals(bill);
  store.save();
  res.status(201).json({ bill: enrichBill(bill) });
});

app.delete('/api/bills/:id', requireAuth, requireRoles('admin'), (req, res) => {
  const id = parseId(req.params.id);
  if (!id) {
    res.status(400).json({ error: 'Invalid bill ID.' });
    return;
  }
  const idx = store.data.bills.findIndex((b) => b.id === id);
  if (idx === -1) {
    res.status(404).json({ error: 'Invoice not found.' });
    return;
  }
  store.data.bills.splice(idx, 1);
  store.data.billItems = store.data.billItems.filter((i) => i.billId !== id);
  store.data.payments = store.data.payments.filter((p) => p.billId !== id);
  store.save();
  res.json({ ok: true });
});

// ========================
// PHARMACY / MEDICINES
// ========================
const medicineSchema = z.object({
  name: z.string().trim().min(2).max(160),
  category: z.string().trim().min(2).max(80),
  sku: z.string().trim().min(2).max(40).transform((s) => s.toUpperCase()),
  manufacturer: z.string().trim().max(120).default(''),
  stockQuantity: z.number().int().min(0).max(1000000),
  reorderLevel: z.number().int().min(0).max(100000).default(20),
  unitPrice: z.number().min(0).max(100000),
  expiryDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
});

app.get('/api/medicines', requireAuth, (_req, res) => {
  res.json({ medicines: [...store.data.medicines].sort((a, b) => a.name.localeCompare(b.name)) });
});

app.post('/api/medicines', requireAuth, requireRoles('admin'), (req, res) => {
  const parsed = medicineSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: formatZodError(parsed.error) });
    return;
  }
  if (store.data.medicines.some((m) => m.sku === parsed.data.sku)) {
    res.status(409).json({ error: 'A medicine with this SKU already exists.' });
    return;
  }
  const medicine = {
    id: store.data.nextIds.medicines++,
    ...parsed.data,
  };
  store.data.medicines.push(medicine);
  store.save();
  res.status(201).json({ medicine });
});

app.put('/api/medicines/:id', requireAuth, requireRoles('admin', 'receptionist'), (req, res) => {
  const id = parseId(req.params.id);
  if (!id) {
    res.status(400).json({ error: 'Invalid medicine ID.' });
    return;
  }
  const medicine = store.data.medicines.find((m) => m.id === id);
  if (!medicine) {
    res.status(404).json({ error: 'Medicine not found.' });
    return;
  }
  const parsed = medicineSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: formatZodError(parsed.error) });
    return;
  }
  Object.assign(medicine, parsed.data);
  store.save();
  res.json({ medicine });
});

app.patch('/api/medicines/:id/stock', requireAuth, requireRoles('admin', 'receptionist'), (req, res) => {
  const id = parseId(req.params.id);
  if (!id) {
    res.status(400).json({ error: 'Invalid medicine ID.' });
    return;
  }
  const medicine = store.data.medicines.find((m) => m.id === id);
  if (!medicine) {
    res.status(404).json({ error: 'Medicine not found.' });
    return;
  }
  const parsed = z.object({ stockQuantity: z.number().int().min(0).max(1000000) }).safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: formatZodError(parsed.error) });
    return;
  }
  medicine.stockQuantity = parsed.data.stockQuantity;
  store.save();
  res.json({ medicine });
});

app.delete('/api/medicines/:id', requireAuth, requireRoles('admin'), (req, res) => {
  const id = parseId(req.params.id);
  if (!id) {
    res.status(400).json({ error: 'Invalid medicine ID.' });
    return;
  }
  const idx = store.data.medicines.findIndex((m) => m.id === id);
  if (idx === -1) {
    res.status(404).json({ error: 'Medicine not found.' });
    return;
  }
  store.data.medicines.splice(idx, 1);
  store.save();
  res.json({ ok: true });
});

// ========================
// LABORATORY TESTS & REPORTS
// ========================
const labTestSchema = z.object({
  testCode: z.string().trim().min(2).max(24).transform((s) => s.toUpperCase()),
  name: z.string().trim().min(2).max(160),
  departmentId: z.number().int().positive().nullable().optional(),
  category: z.string().trim().min(2).max(80),
  price: z.number().min(0).max(100000),
  turnaroundTime: z.string().trim().max(60).default('Same Day'),
});

const labReportSchema = z.object({
  patientId: z.number().int().positive(),
  labTestId: z.number().int().positive(),
  doctorId: z.number().int().positive().nullable().optional(),
  testDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  testCharges: z.number().min(0).max(100000),
  status: z.enum(['Pending', 'In Progress', 'Completed']),
  resultSummary: z.string().trim().max(2000).default(''),
});

const ALLOWED_REPORT_MIME = new Map<string, string>([
  ['application/pdf', '.pdf'],
  ['image/png', '.png'],
  ['image/jpeg', '.jpg'],
  ['text/plain', '.txt'],
]);

app.get('/api/lab', requireAuth, (_req, res) => {
  const tests = store.data.labTests.map((t) => ({
    ...t,
    departmentName: t.departmentId
      ? store.data.departments.find((d) => d.id === t.departmentId)?.name ?? 'General'
      : 'General',
  }));
  const reports = [...store.data.labReports]
    .sort((a, b) => b.id - a.id)
    .map(enrichLabReport);
  res.json({ tests, reports });
});

app.post('/api/lab/tests', requireAuth, requireRoles('admin', 'doctor'), (req, res) => {
  const parsed = labTestSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: formatZodError(parsed.error) });
    return;
  }
  const test = {
    id: store.data.nextIds.labTests++,
    testCode: parsed.data.testCode,
    name: parsed.data.name,
    departmentId: parsed.data.departmentId ?? null,
    category: parsed.data.category,
    price: parsed.data.price,
    turnaroundTime: parsed.data.turnaroundTime,
  };
  store.data.labTests.push(test);
  store.save();
  res.status(201).json({ test });
});

app.delete('/api/lab/tests/:id', requireAuth, requireRoles('admin'), (req, res) => {
  const id = parseId(req.params.id);
  if (!id) {
    res.status(400).json({ error: 'Invalid test ID.' });
    return;
  }
  if (store.data.labReports.some((r) => r.labTestId === id)) {
    res.status(409).json({ error: 'Cannot delete a lab test that has existing patient reports.' });
    return;
  }
  const idx = store.data.labTests.findIndex((t) => t.id === id);
  if (idx === -1) {
    res.status(404).json({ error: 'Lab test not found.' });
    return;
  }
  store.data.labTests.splice(idx, 1);
  store.save();
  res.json({ ok: true });
});

app.post('/api/lab/reports', requireAuth, requireRoles('admin', 'doctor', 'receptionist'), (req, res) => {
  const parsed = labReportSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: formatZodError(parsed.error) });
    return;
  }
  const patient = store.data.patients.find((p) => p.id === parsed.data.patientId);
  const test = store.data.labTests.find((t) => t.id === parsed.data.labTestId);
  if (!patient || !test) {
    res.status(400).json({ error: 'Selected patient or lab test does not exist.' });
    return;
  }
  const reportCode = store.generateReportCode();
  const report = {
    id: store.data.nextIds.labReports++,
    reportCode,
    patientId: parsed.data.patientId,
    labTestId: parsed.data.labTestId,
    doctorId: parsed.data.doctorId ?? null,
    testDate: parsed.data.testDate,
    testCharges: parsed.data.testCharges,
    status: parsed.data.status,
    resultSummary: parsed.data.resultSummary,
    fileName: null,
    storedFileName: null,
    mimeType: null,
  };
  store.data.labReports.push(report);
  store.save();
  res.status(201).json({ report: enrichLabReport(report) });
});

app.put('/api/lab/reports/:id', requireAuth, requireRoles('admin', 'doctor'), (req, res) => {
  const id = parseId(req.params.id);
  if (!id) {
    res.status(400).json({ error: 'Invalid report ID.' });
    return;
  }
  const report = store.data.labReports.find((r) => r.id === id);
  if (!report) {
    res.status(404).json({ error: 'Lab report not found.' });
    return;
  }
  const updateSchema = z.object({
    status: z.enum(['Pending', 'In Progress', 'Completed']),
    resultSummary: z.string().trim().max(2000),
  });
  const parsed = updateSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: formatZodError(parsed.error) });
    return;
  }
  report.status = parsed.data.status;
  report.resultSummary = parsed.data.resultSummary;
  store.save();
  res.json({ report: enrichLabReport(report) });
});

app.post('/api/lab/reports/:id/upload', requireAuth, requireRoles('admin', 'doctor'), (req, res) => {
  const id = parseId(req.params.id);
  if (!id) {
    res.status(400).json({ error: 'Invalid report ID.' });
    return;
  }
  const report = store.data.labReports.find((r) => r.id === id);
  if (!report) {
    res.status(404).json({ error: 'Lab report not found.' });
    return;
  }
  const uploadSchema = z.object({
    fileName: z.string().trim().min(1).max(200),
    mimeType: z.string().trim().min(1).max(100),
    base64Data: z.string().min(1).max(6_000_000),
  });
  const parsed = uploadSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: formatZodError(parsed.error) });
    return;
  }
  const ext = ALLOWED_REPORT_MIME.get(parsed.data.mimeType);
  if (!ext) {
    res.status(400).json({ error: 'Only PDF, PNG, JPG, or TXT report files are allowed.' });
    return;
  }
  const buffer = Buffer.from(parsed.data.base64Data, 'base64');
  if (buffer.length === 0 || buffer.length > 4 * 1024 * 1024) {
    res.status(400).json({ error: 'Report file must be smaller than 4 MB.' });
    return;
  }
  const safeBaseName = path.basename(parsed.data.fileName).replace(/[^a-zA-Z0-9._-]/g, '_');
  const storedName = `${crypto.randomUUID()}${ext}`;
  const targetPath = path.resolve(UPLOAD_DIR, storedName);
  if (!targetPath.startsWith(UPLOAD_DIR + path.sep)) {
    res.status(400).json({ error: 'Invalid upload destination.' });
    return;
  }
  fs.mkdirSync(UPLOAD_DIR, { recursive: true });
  fs.writeFileSync(targetPath, buffer);

  if (report.storedFileName) {
    const oldPath = path.resolve(UPLOAD_DIR, path.basename(report.storedFileName));
    if (oldPath.startsWith(UPLOAD_DIR + path.sep) && fs.existsSync(oldPath)) {
      fs.unlinkSync(oldPath);
    }
  }
  report.fileName = safeBaseName;
  report.storedFileName = storedName;
  report.mimeType = parsed.data.mimeType;
  report.status = 'Completed';
  store.save();
  res.json({ report: enrichLabReport(report) });
});

app.get('/api/lab/reports/:id/file', requireAuth, (req, res) => {
  const id = parseId(req.params.id);
  if (!id) {
    res.status(400).json({ error: 'Invalid report ID.' });
    return;
  }
  const report = store.data.labReports.find((r) => r.id === id);
  if (!report || !report.storedFileName) {
    res.status(404).json({ error: 'No uploaded file attached to this report.' });
    return;
  }
  const resolved = path.resolve(UPLOAD_DIR, path.basename(report.storedFileName));
  if (!resolved.startsWith(UPLOAD_DIR + path.sep) || !fs.existsSync(resolved)) {
    res.status(404).json({ error: 'Report file could not be found on the server.' });
    return;
  }
  const downloadName = path.basename(report.fileName ?? 'lab-report').replace(/[^a-zA-Z0-9._-]/g, '_');
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Content-Type', report.mimeType ?? 'application/octet-stream');
  res.setHeader('Content-Disposition', `attachment; filename="${downloadName}"`);
  fs.createReadStream(resolved).pipe(res);
});

app.delete('/api/lab/reports/:id', requireAuth, requireRoles('admin'), (req, res) => {
  const id = parseId(req.params.id);
  if (!id) {
    res.status(400).json({ error: 'Invalid report ID.' });
    return;
  }
  const idx = store.data.labReports.findIndex((r) => r.id === id);
  if (idx === -1) {
    res.status(404).json({ error: 'Lab report not found.' });
    return;
  }
  const [removed] = store.data.labReports.splice(idx, 1);
  if (removed?.storedFileName) {
    const oldPath = path.resolve(UPLOAD_DIR, path.basename(removed.storedFileName));
    if (oldPath.startsWith(UPLOAD_DIR + path.sep) && fs.existsSync(oldPath)) {
      fs.unlinkSync(oldPath);
    }
  }
  store.save();
  res.json({ ok: true });
});

// ========================
// REPORTS & SQL EXPORT
// ========================
app.get('/api/reports', requireAuth, (req, res) => {
  const period = req.query.period === 'yearly' ? 'yearly' : 'monthly';
  const buckets =
    period === 'yearly'
      ? Array.from({ length: 4 }, (_, i) => {
          const year = String(new Date().getFullYear() - (3 - i));
          return { key: year, label: year };
        })
      : buildMonthLabels(6);

  const revenueTrend = buckets.map((b) => ({
    label: b.label,
    billed: Number(
      store.data.bills
        .filter((bill) => bill.issuedDate.startsWith(b.key))
        .reduce((acc, bill) => acc + bill.totalAmount, 0)
        .toFixed(2)
    ),
    collected: Number(
      store.data.payments
        .filter((p) => p.paymentDate.startsWith(b.key))
        .reduce((acc, p) => acc + p.amount, 0)
        .toFixed(2)
    ),
  }));

  const appointmentTrend = buckets.map((b) => {
    const list = store.data.appointments.filter((a) => a.appointmentDate.startsWith(b.key));
    return {
      label: b.label,
      completed: list.filter((a) => a.status === 'Completed').length,
      pending: list.filter((a) => a.status === 'Pending' || a.status === 'Approved').length,
      cancelled: list.filter((a) => a.status === 'Cancelled').length,
    };
  });

  const patientRegistrations = buckets.map((b) => ({
    label: b.label,
    count: store.data.patients.filter((p) => p.registeredAt.startsWith(b.key)).length,
  }));

  const doctorWorkload = store.data.doctors.map((d) => {
    const apts = store.data.appointments.filter((a) => a.doctorId === d.id);
    return {
      id: d.id,
      fullName: d.fullName,
      departmentName: store.data.departments.find((dep) => dep.id === d.departmentId)?.name ?? 'General',
      totalAppointments: apts.length,
      completedAppointments: apts.filter((a) => a.status === 'Completed').length,
      availabilityStatus: d.availabilityStatus,
    };
  });

  const bloodCounts = new Map<string, number>();
  for (const p of store.data.patients) {
    bloodCounts.set(p.bloodGroup, (bloodCounts.get(p.bloodGroup) ?? 0) + 1);
  }
  const bloodGroupDistribution = [...bloodCounts.entries()]
    .map(([bloodGroup, count]) => ({ bloodGroup, count }))
    .sort((a, b) => b.count - a.count);

  const revenueBilled = Number(
    store.data.bills.reduce((acc, b) => acc + b.totalAmount, 0).toFixed(2)
  );
  const revenueCollected = Number(
    store.data.payments.reduce((acc, p) => acc + p.amount, 0).toFixed(2)
  );
  const inventoryValue = Number(
    store.data.medicines.reduce((acc, m) => acc + m.stockQuantity * m.unitPrice, 0).toFixed(2)
  );

  const summary: ReportSummary = {
    period,
    revenueTrend,
    appointmentTrend,
    patientRegistrations,
    doctorWorkload,
    pharmacyAlerts: store.data.medicines.filter((m) => m.stockQuantity <= m.reorderLevel),
    bloodGroupDistribution,
    totals: {
      patients: store.data.patients.length,
      appointments: store.data.appointments.length,
      revenueBilled,
      revenueCollected,
      outstandingBalance: Number(Math.max(0, revenueBilled - revenueCollected).toFixed(2)),
      inventoryValue,
    },
  };

  res.json(summary);
});

app.get('/api/schema-sql', requireAuth, requireRoles('admin'), (_req, res) => {
  const sqlPath = path.resolve(process.cwd(), 'database.sql');
  if (!fs.existsSync(sqlPath)) {
    res.status(404).json({ error: 'database.sql not found.' });
    return;
  }
  res.setHeader('Content-Type', 'application/sql; charset=utf-8');
  res.setHeader('Content-Disposition', 'attachment; filename="database.sql"');
  res.sendFile(sqlPath);
});

// ========================
// VITE / STATIC SERVING
// ========================
async function startServer() {
  const isProd = process.env.NODE_ENV === 'production';
  if (!isProd) {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`MediCare HMS running on http://localhost:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
