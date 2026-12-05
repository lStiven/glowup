export type AppointmentStatus = 'pending' | 'completed' | 'cancelled';

export type ViewMode = 'day' | 'week' | 'month';

export type NavTab = 'agenda' | 'clients' | 'services' | 'income' | 'settings';

export type ThemeMode = 'light' | 'dark' | 'system';

export type AccentPreset = 'ciruela' | 'rosa' | 'lavanda' | 'salvia' | 'terracota';

export interface Appointment {
  id: string;
  clientId?: string;
  clientName: string;
  clientPhone: string;
  date: string; // YYYY-MM-DD
  time: string; // HH:MM (24h)
  services: string[];
  duration?: string;
  price?: number;
  notes: string;
  status: AppointmentStatus;
  createdAt: string;
  updatedAt: string;
}

export interface AppointmentInput {
  clientName: string;
  clientPhone?: string;
  date: string;
  time: string;
  services: string[];
  duration?: string;
  price?: number;
  notes?: string;
  status?: AppointmentStatus;
  allowOverlap?: boolean;
}

export interface Client {
  id: string;
  name: string;
  phone: string;
  notes: string;
  visitCount: number;
  lastVisitDate?: string;
  lastServices?: string[];
  createdAt: string;
  updatedAt: string;
}

export interface ClientInput {
  name: string;
  phone?: string;
  notes?: string;
}

export interface ServiceItem {
  id: string;
  name: string;
  price: number; // COP, whole pesos
  createdAt: string;
  updatedAt: string;
}

export interface ServiceItemInput {
  name: string;
  price: number;
}

export interface AuthUser {
  id: string;
  username: string;
  email?: string;
  salonName: string;
}

export interface AuthSession {
  token: string;
  expiresAt: string;
  user: AuthUser;
}

export interface RegisterInput {
  username: string;
  email: string;
  pin: string;
  salonName?: string;
}

export interface LoginInput {
  identifier: string;
  pin: string;
}

export interface UpdateEmailInput {
  email: string;
  currentPin: string;
}

export interface RecoveryRequestResult {
  message: string;
  demoCode?: string;
}

export interface RecoveryVerifyResult {
  resetToken: string;
  username: string;
}

export interface SalonApi {
  readonly isDemoMode: boolean;
  register(input: RegisterInput): Promise<AuthSession>;
  login(input: LoginInput): Promise<AuthSession>;
  updateEmail(input: UpdateEmailInput): Promise<AuthSession>;
  requestRecovery(email: string): Promise<RecoveryRequestResult>;
  verifyRecovery(email: string, code: string): Promise<RecoveryVerifyResult>;
  resetRecovery(email: string, resetToken: string, newPin: string): Promise<AuthSession>;
  listAppointments(fromDate: string, toDate: string): Promise<Appointment[]>;
  createAppointment(input: AppointmentInput): Promise<Appointment>;
  updateAppointment(id: string, input: AppointmentInput): Promise<Appointment>;
  updateAppointmentStatus(id: string, status: AppointmentStatus): Promise<Appointment>;
  deleteAppointment(id: string): Promise<void>;
  listClients(): Promise<Client[]>;
  createClient(input: ClientInput): Promise<Client>;
  updateClient(id: string, input: ClientInput): Promise<Client>;
  deleteClient(id: string): Promise<void>;
  listServices(): Promise<ServiceItem[]>;
  createService(input: ServiceItemInput): Promise<ServiceItem>;
  updateService(id: string, input: ServiceItemInput): Promise<ServiceItem>;
  deleteService(id: string): Promise<void>;
}
