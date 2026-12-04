export type AppointmentStatus = 'pending' | 'completed' | 'cancelled';

export type ViewMode = 'day' | 'week' | 'month';

export type NavTab = 'agenda' | 'clients' | 'income' | 'settings';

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

export interface AuthUser {
  id: string;
  username: string;
  salonName: string;
}

export interface AuthSession {
  token: string;
  expiresAt: string;
  user: AuthUser;
}

export interface RegisterInput {
  username: string;
  pin: string;
  salonName?: string;
}

export interface LoginInput {
  username: string;
  pin: string;
}

export interface SalonApi {
  readonly isDemoMode: boolean;
  register(input: RegisterInput): Promise<AuthSession>;
  login(input: LoginInput): Promise<AuthSession>;
  listAppointments(fromDate: string, toDate: string): Promise<Appointment[]>;
  createAppointment(input: AppointmentInput): Promise<Appointment>;
  updateAppointment(id: string, input: AppointmentInput): Promise<Appointment>;
  updateAppointmentStatus(id: string, status: AppointmentStatus): Promise<Appointment>;
  deleteAppointment(id: string): Promise<void>;
  listClients(): Promise<Client[]>;
  createClient(input: ClientInput): Promise<Client>;
  updateClient(id: string, input: ClientInput): Promise<Client>;
  deleteClient(id: string): Promise<void>;
}
