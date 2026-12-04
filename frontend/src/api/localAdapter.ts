import {
  Appointment,
  AppointmentInput,
  AppointmentStatus,
  AuthUser,
  Client,
  ClientInput,
  LoginInput,
  RegisterInput,
  SalonApi,
  ServiceItem,
  ServiceItemInput,
  UpdateEmailInput,
} from '../types';
import {
  addDaysISO,
  findConflictingAppointment,
  formatConflictMessage,
  getTodayISO,
} from '../utils/dates';
import { MAX_PRICE_COP, normalizeServiceName } from '../utils/pricing';
import { getStoredUser, saveStoredSession, UnauthorizedError } from './httpAdapter';

const DATA_STORAGE_KEY = 'mi_agenda_demo_multi_v2';
const DEMO_USER_ID = 'demo-user-1';
const DEMO_USERNAME = 'demo';
const DEMO_EMAIL = 'demo@miagenda.local';
const DEMO_PIN = '1234';
const RECOVERY_CODE_TTL_MS = 15 * 60 * 1000;
const RESET_TOKEN_TTL_MS = 10 * 60 * 1000;
const RESEND_COOLDOWN_MS = 60 * 1000;
const MAX_RECOVERY_ATTEMPTS = 5;
const GENERIC_LOGIN_ERROR = 'Credenciales incorrectas. Verifica tus datos e inténtalo de nuevo.';
const GENERIC_RECOVERY_REQUEST_MSG =
  'Si ese correo está asociado a una cuenta, te enviamos un código de 6 dígitos. Revisa tu bandeja de entrada o correo no deseado.';

interface StoredLocalUser extends AuthUser {
  pin: string;
}

interface LocalRecoveryChallenge {
  email: string;
  userId: string;
  username: string;
  code: string;
  resetNonce?: string;
  attempts: number;
  createdAtMs: number;
  expiresAtMs: number;
}

interface UserStore {
  appointments: Appointment[];
  clients: Client[];
  services?: ServiceItem[];
}

interface MultiUserLocalStore {
  users: StoredLocalUser[];
  dataByUser: Record<string, UserStore>;
  recoveryChallenges?: Record<string, LocalRecoveryChallenge>;
}

function normalizeName(name: string): string {
  return name
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/\s+/g, ' ')
    .trim();
}

function normalizePhone(phone: string): string {
  return phone.replace(/\D/g, '');
}

function normalizeUsername(username: string): string {
  return username.trim().toLowerCase();
}

function normalizeEmail(email: string): string {
  return email.trim().toLowerCase();
}

function validateEmail(raw: string): string {
  const email = normalizeEmail(raw);
  if (
    email.length < 5 ||
    email.length > 254 ||
    !/^[^\s@]+@[^\s@]+\.[a-z]{2,}$/i.test(email) ||
    email.includes('..')
  ) {
    throw new Error('Ingresa un correo electrónico válido.');
  }
  const [local] = email.split('@');
  if (!local || local.startsWith('.') || local.endsWith('.')) {
    throw new Error('Ingresa un correo electrónico válido.');
  }
  return email;
}

function validateUsername(raw: string): string {
  const username = normalizeUsername(raw);
  if (username.length < 3 || username.length > 30) {
    throw new Error('El nombre de usuario debe tener entre 3 y 30 caracteres.');
  }
  if (!/^[a-z0-9._-]+$/.test(username)) {
    throw new Error(
      'El nombre de usuario solo puede usar letras, números, punto, guion o guion bajo.'
    );
  }
  return username;
}

function validatePin(raw: string): string {
  const pin = raw.trim();
  if (!/^\d{4,6}$/.test(pin)) {
    throw new Error('El PIN debe tener entre 4 y 6 dígitos numéricos.');
  }
  return pin;
}

function createId(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return `id-${Date.now()}-${Math.random().toString(36).slice(2, 9)}`;
}

function seedDemoUserData(): UserStore {
  const today = getTodayISO();
  const tomorrow = addDaysISO(today, 1);
  const inTwoDays = addDaysISO(today, 2);
  const inFourDays = addDaysISO(today, 4);
  const nextWeek = addDaysISO(today, 7);
  const now = new Date().toISOString();

  const clients: Client[] = [
    {
      id: 'c-1',
      name: 'Doña Carmen Restrepo',
      phone: '3104567890',
      notes: 'Prefiere tinte 7.1 sin amoníaco y agua tibia.',
      visitCount: 8,
      lastVisitDate: today,
      lastServices: ['Tinte / Color', 'Cepillado'],
      createdAt: now,
      updatedAt: now,
    },
    {
      id: 'c-2',
      name: 'Lucía Fernández',
      phone: '3159876543',
      notes: 'Corte en capas suaves, flequillo largo.',
      visitCount: 5,
      lastVisitDate: today,
      lastServices: ['Corte', 'Cepillado'],
      createdAt: now,
      updatedAt: now,
    },
    {
      id: 'c-3',
      name: 'Valeria Gómez',
      phone: '3002345678',
      notes: 'Evento el fin de semana — recogido clásico.',
      visitCount: 4,
      lastVisitDate: tomorrow,
      lastServices: ['Peinado', 'Manicure'],
      createdAt: now,
      updatedAt: now,
    },
    {
      id: 'c-4',
      name: 'Martha Isabel Ruiz',
      phone: '3127654321',
      notes: 'Sensible al calor del secador, usar protector.',
      visitCount: 6,
      lastVisitDate: inTwoDays,
      lastServices: ['Keratina / Tratamiento'],
      createdAt: now,
      updatedAt: now,
    },
    {
      id: 'c-5',
      name: 'Sofía Martínez',
      phone: '3205551234',
      notes: 'Tono rosa pastel en uñas.',
      visitCount: 3,
      lastVisitDate: inFourDays,
      lastServices: ['Manicure', 'Pedicure', 'Cejas / Pestañas'],
      createdAt: now,
      updatedAt: now,
    },
  ];

  const appointments: Appointment[] = [
    {
      id: 'a-1',
      clientId: 'c-2',
      clientName: 'Lucía Fernández',
      clientPhone: '3159876543',
      date: today,
      time: '09:30',
      services: ['Corte', 'Cepillado'],
      notes: 'Solo despuntar las puntas y dar volumen.',
      status: 'completed',
      createdAt: now,
      updatedAt: now,
    },
    {
      id: 'a-2',
      clientId: 'c-1',
      clientName: 'Doña Carmen Restrepo',
      clientPhone: '3104567890',
      date: today,
      time: '14:00',
      services: ['Tinte / Color', 'Cepillado'],
      notes: 'Retoque de raíz tono 7.1 sin amoníaco.',
      status: 'pending',
      createdAt: now,
      updatedAt: now,
    },
    {
      id: 'a-3',
      clientId: 'c-5',
      clientName: 'Sofía Martínez',
      clientPhone: '3205551234',
      date: today,
      time: '16:30',
      services: ['Cejas / Pestañas'],
      notes: 'Diseño de cejas natural con pinza.',
      status: 'pending',
      createdAt: now,
      updatedAt: now,
    },
    {
      id: 'a-4',
      clientId: 'c-3',
      clientName: 'Valeria Gómez',
      clientPhone: '3002345678',
      date: tomorrow,
      time: '10:30',
      services: ['Peinado', 'Manicure'],
      notes: 'Tiene matrimonio a las 4:00 PM.',
      status: 'pending',
      createdAt: now,
      updatedAt: now,
    },
    {
      id: 'a-5',
      clientId: 'c-4',
      clientName: 'Martha Isabel Ruiz',
      clientPhone: '3127654321',
      date: inTwoDays,
      time: '11:00',
      services: ['Keratina / Tratamiento'],
      notes: 'Hidratación profunda de medios a puntas.',
      status: 'pending',
      createdAt: now,
      updatedAt: now,
    },
    {
      id: 'a-6',
      clientId: 'c-5',
      clientName: 'Sofía Martínez',
      clientPhone: '3205551234',
      date: inFourDays,
      time: '15:00',
      services: ['Manicure', 'Pedicure'],
      notes: 'Esmaltado semipermanente tono lavanda suave.',
      status: 'pending',
      createdAt: now,
      updatedAt: now,
    },
    {
      id: 'a-7',
      clientId: 'c-1',
      clientName: 'Doña Carmen Restrepo',
      clientPhone: '3104567890',
      date: nextWeek,
      time: '09:00',
      services: ['Cepillado'],
      notes: 'Cepillado semanal antes de almuerzo familiar.',
      status: 'pending',
      createdAt: now,
      updatedAt: now,
    },
  ];

  return { appointments, clients };
}

function seedMultiStore(): MultiUserLocalStore {
  return {
    users: [
      {
        id: DEMO_USER_ID,
        username: DEMO_USERNAME,
        email: DEMO_EMAIL,
        salonName: (import.meta.env.VITE_SALON_NAME || 'Mi Agenda').trim(),
        pin: DEMO_PIN,
      },
    ],
    dataByUser: {
      [DEMO_USER_ID]: seedDemoUserData(),
    },
    recoveryChallenges: {},
  };
}

function readMultiStore(): MultiUserLocalStore {
  try {
    const raw = localStorage.getItem(DATA_STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<MultiUserLocalStore>;
      if (Array.isArray(parsed.users) && parsed.dataByUser && typeof parsed.dataByUser === 'object') {
        const users = parsed.users.map((u) =>
          u.id === DEMO_USER_ID && !u.email ? { ...u, email: DEMO_EMAIL } : u
        );
        return {
          users,
          dataByUser: parsed.dataByUser,
          recoveryChallenges:
            parsed.recoveryChallenges && typeof parsed.recoveryChallenges === 'object'
              ? parsed.recoveryChallenges
              : {},
        };
      }
    }
  } catch {
    // Fallback to initial seed
  }
  const seeded = seedMultiStore();
  writeMultiStore(seeded);
  return seeded;
}

function writeMultiStore(store: MultiUserLocalStore): void {
  try {
    localStorage.setItem(DATA_STORAGE_KEY, JSON.stringify(store));
  } catch {
    // Ignore storage errors
  }
}

function requireActiveUserId(): string {
  const user = getStoredUser();
  if (!user) {
    throw new UnauthorizedError();
  }
  return user.id;
}

function getUserStore(multi: MultiUserLocalStore, userId: string): UserStore {
  if (!multi.dataByUser[userId]) {
    multi.dataByUser[userId] = { appointments: [], clients: [] };
  }
  return multi.dataByUser[userId];
}

function validateServiceInput(input: ServiceItemInput): ServiceItemInput {
  const name = input.name.trim().split(/\s+/).filter(Boolean).join(' ');
  if (!name) throw new Error('Escribe el nombre del servicio.');
  if (name.includes(',')) throw new Error('El nombre del servicio no puede llevar comas.');
  if (name.length > 60) throw new Error('El nombre del servicio no puede superar 60 caracteres.');
  if (!Number.isFinite(input.price) || input.price < 0 || input.price > MAX_PRICE_COP) {
    throw new Error('El precio indicado no es válido. Revisa el valor.');
  }
  return { name, price: Math.round(input.price) };
}

function ensureUniqueServiceName(services: ServiceItem[], name: string, ignoreId?: string): void {
  const wanted = normalizeServiceName(name);
  if (services.some((s) => s.id !== ignoreId && normalizeServiceName(s.name) === wanted)) {
    throw new Error('Ya tienes un servicio con ese nombre.');
  }
}

function upsertClient(
  store: UserStore,
  name: string,
  phone: string,
  visitDate: string,
  services: string[],
  incrementVisit: boolean
): Client {
  const normName = normalizeName(name);
  const normPhone = normalizePhone(phone);
  const now = new Date().toISOString();

  const existing = store.clients.find((c) => {
    const cPhone = normalizePhone(c.phone);
    if (normPhone.length >= 7 && cPhone.length >= 7 && cPhone === normPhone) return true;
    return normalizeName(c.name) === normName;
  });

  if (existing) {
    existing.name = name || existing.name;
    existing.phone = phone || existing.phone;
    existing.visitCount = incrementVisit ? existing.visitCount + 1 : Math.max(existing.visitCount, 1);
    if (!existing.lastVisitDate || visitDate >= existing.lastVisitDate) {
      existing.lastVisitDate = visitDate;
      existing.lastServices = services;
    }
    existing.updatedAt = now;
    return existing;
  }

  const created: Client = {
    id: createId(),
    name,
    phone,
    notes: '',
    visitCount: 1,
    lastVisitDate: visitDate,
    lastServices: services,
    createdAt: now,
    updatedAt: now,
  };
  store.clients.push(created);
  return created;
}

export function createLocalAdapter(): SalonApi {
  return {
    isDemoMode: true,

    async register(input: RegisterInput) {
      const username = validateUsername(input.username);
      const email = validateEmail(input.email);
      const pin = validatePin(input.pin);
      const trimmedSalon = (input.salonName ?? '').trim();
      const salonName = trimmedSalon || 'Mi Agenda';
      if (salonName.length > 60) {
        throw new Error('El nombre del salón no puede superar los 60 caracteres.');
      }

      const multi = readMultiStore();
      if (multi.users.some((u) => u.username === username || u.email === email)) {
        throw new Error(
          'Ese usuario o correo ya está registrado. Prueba con otro o recupera tu cuenta.'
        );
      }

      const newUser: StoredLocalUser = {
        id: createId(),
        username,
        email,
        salonName,
        pin,
      };
      multi.users.push(newUser);
      multi.dataByUser[newUser.id] = { appointments: [], clients: [] };
      writeMultiStore(multi);

      const publicUser: AuthUser = {
        id: newUser.id,
        username: newUser.username,
        email: newUser.email,
        salonName: newUser.salonName,
      };
      const token = `demo-token-${newUser.id}-${Date.now()}`;
      const expiresAt = new Date(Date.now() + 365 * 24 * 60 * 60 * 1000).toISOString();
      saveStoredSession({ token, user: publicUser });
      return { token, expiresAt, user: publicUser };
    },

    async login(input: LoginInput) {
      const identifier = input.identifier.trim().toLowerCase();
      const pin = input.pin.trim();
      if (!identifier || !pin) {
        throw new Error('Ingresa tu usuario o correo y tu PIN.');
      }

      const multi = readMultiStore();
      const matched = multi.users.find((u) =>
        identifier.includes('@')
          ? u.email === identifier && u.pin === pin
          : u.username === identifier && u.pin === pin
      );
      if (!matched) {
        throw new Error(GENERIC_LOGIN_ERROR);
      }

      const publicUser: AuthUser = {
        id: matched.id,
        username: matched.username,
        email: matched.email,
        salonName: matched.salonName,
      };
      const token = `demo-token-${matched.id}-${Date.now()}`;
      const expiresAt = new Date(Date.now() + 365 * 24 * 60 * 60 * 1000).toISOString();
      saveStoredSession({ token, user: publicUser });
      return { token, expiresAt, user: publicUser };
    },

    async updateEmail(input: UpdateEmailInput) {
      const userId = requireActiveUserId();
      const email = validateEmail(input.email);
      const currentPin = input.currentPin.trim();
      if (!currentPin) {
        throw new Error('Ingresa tu PIN actual para confirmar el cambio.');
      }

      const multi = readMultiStore();
      const idx = multi.users.findIndex((u) => u.id === userId);
      if (idx === -1) {
        throw new UnauthorizedError();
      }
      if (multi.users[idx].pin !== currentPin) {
        throw new Error('El PIN actual no es correcto.');
      }
      if (multi.users.some((u) => u.id !== userId && u.email === email)) {
        throw new Error(
          'No fue posible asociar ese correo. Verifica que no esté en uso en otra cuenta.'
        );
      }

      multi.users[idx] = { ...multi.users[idx], email };
      writeMultiStore(multi);

      const updated = multi.users[idx];
      const publicUser: AuthUser = {
        id: updated.id,
        username: updated.username,
        email: updated.email,
        salonName: updated.salonName,
      };
      const token = `demo-token-${updated.id}-${Date.now()}`;
      const expiresAt = new Date(Date.now() + 365 * 24 * 60 * 60 * 1000).toISOString();
      saveStoredSession({ token, user: publicUser });
      return { token, expiresAt, user: publicUser };
    },

    async requestRecovery(rawEmail: string) {
      const email = validateEmail(rawEmail);
      const multi = readMultiStore();
      const matched = multi.users.find((u) => u.email === email);
      if (!matched) {
        return { message: GENERIC_RECOVERY_REQUEST_MSG };
      }

      const challenges = multi.recoveryChallenges ?? {};
      const nowMs = Date.now();
      const existing = challenges[email];
      if (existing && nowMs - existing.createdAtMs < RESEND_COOLDOWN_MS && existing.expiresAtMs > nowMs) {
        return {
          message: GENERIC_RECOVERY_REQUEST_MSG,
          demoCode: existing.code || undefined,
        };
      }

      const code = String(Math.floor(100000 + Math.random() * 900000));
      challenges[email] = {
        email,
        userId: matched.id,
        username: matched.username,
        code,
        attempts: 0,
        createdAtMs: nowMs,
        expiresAtMs: nowMs + RECOVERY_CODE_TTL_MS,
      };
      multi.recoveryChallenges = challenges;
      writeMultiStore(multi);

      return {
        message: GENERIC_RECOVERY_REQUEST_MSG,
        demoCode: code,
      };
    },

    async verifyRecovery(rawEmail: string, rawCode: string) {
      const email = validateEmail(rawEmail);
      const code = rawCode.trim();
      if (!/^\d{6}$/.test(code)) {
        throw new Error('Ingresa el código de 6 dígitos que enviamos a tu correo.');
      }

      const multi = readMultiStore();
      const challenges = multi.recoveryChallenges ?? {};
      const challenge = challenges[email];
      const nowMs = Date.now();
      const invalidMsg = 'El código es inválido o expiró. Solicita uno nuevo.';

      if (!challenge || nowMs > challenge.expiresAtMs || challenge.attempts >= MAX_RECOVERY_ATTEMPTS || !challenge.code) {
        throw new Error(invalidMsg);
      }

      if (challenge.code !== code) {
        challenge.attempts += 1;
        if (challenge.attempts >= MAX_RECOVERY_ATTEMPTS) {
          delete challenges[email];
        } else {
          challenges[email] = challenge;
        }
        multi.recoveryChallenges = challenges;
        writeMultiStore(multi);
        throw new Error(invalidMsg);
      }

      const resetNonce = createId();
      challenges[email] = {
        ...challenge,
        code: '',
        resetNonce,
        expiresAtMs: nowMs + RESET_TOKEN_TTL_MS,
      };
      multi.recoveryChallenges = challenges;
      writeMultiStore(multi);

      return { resetToken: resetNonce, username: challenge.username };
    },

    async resetRecovery(rawEmail: string, resetToken: string, rawNewPin: string) {
      const email = validateEmail(rawEmail);
      const token = resetToken.trim();
      const newPin = validatePin(rawNewPin);
      const expiredMsg = 'Tu sesión de recuperación expiró. Solicita un nuevo código.';

      const multi = readMultiStore();
      const challenges = multi.recoveryChallenges ?? {};
      const challenge = challenges[email];
      const nowMs = Date.now();

      if (!token || !challenge || nowMs > challenge.expiresAtMs || challenge.resetNonce !== token) {
        throw new Error(expiredMsg);
      }

      const idx = multi.users.findIndex((u) => u.id === challenge.userId);
      if (idx === -1) {
        throw new Error(expiredMsg);
      }

      multi.users[idx] = { ...multi.users[idx], pin: newPin };
      delete challenges[email];
      multi.recoveryChallenges = challenges;
      writeMultiStore(multi);

      const updated = multi.users[idx];
      const publicUser: AuthUser = {
        id: updated.id,
        username: updated.username,
        email: updated.email,
        salonName: updated.salonName,
      };
      const sessionToken = `demo-token-${updated.id}-${Date.now()}`;
      const expiresAt = new Date(Date.now() + 365 * 24 * 60 * 60 * 1000).toISOString();
      saveStoredSession({ token: sessionToken, user: publicUser });
      return { token: sessionToken, expiresAt, user: publicUser };
    },

    async listAppointments(fromDate: string, toDate: string) {
      const userId = requireActiveUserId();
      const multi = readMultiStore();
      const store = getUserStore(multi, userId);
      return store.appointments
        .filter((a) => a.date >= fromDate && a.date <= toDate)
        .sort((a, b) => `${a.date}T${a.time}`.localeCompare(`${b.date}T${b.time}`));
    },

    async createAppointment(input: AppointmentInput) {
      const userId = requireActiveUserId();
      const multi = readMultiStore();
      const store = getUserStore(multi, userId);
      const status = input.status ?? 'pending';
      if (!input.allowOverlap && status !== 'cancelled') {
        const conflict = findConflictingAppointment(store.appointments, input.date, input.time);
        if (conflict) {
          throw new Error(formatConflictMessage(conflict));
        }
      }
      const now = new Date().toISOString();
      const client = upsertClient(
        store,
        input.clientName.trim(),
        (input.clientPhone ?? '').trim(),
        input.date,
        input.services,
        true
      );
      const appt: Appointment = {
        id: createId(),
        clientId: client.id,
        clientName: input.clientName.trim(),
        clientPhone: (input.clientPhone ?? '').trim(),
        date: input.date,
        time: input.time,
        services: input.services,
        duration: input.duration?.trim() || undefined,
        price: typeof input.price === 'number' && input.price >= 0 ? input.price : undefined,
        notes: (input.notes ?? '').trim(),
        status,
        createdAt: now,
        updatedAt: now,
      };
      store.appointments.push(appt);
      writeMultiStore(multi);
      return appt;
    },

    async updateAppointment(id: string, input: AppointmentInput) {
      const userId = requireActiveUserId();
      const multi = readMultiStore();
      const store = getUserStore(multi, userId);
      const idx = store.appointments.findIndex((a) => a.id === id);
      if (idx === -1) {
        throw new Error('No se encontró la cita.');
      }
      const nextStatus = input.status ?? store.appointments[idx].status;
      if (!input.allowOverlap && nextStatus !== 'cancelled') {
        const conflict = findConflictingAppointment(store.appointments, input.date, input.time, id);
        if (conflict) {
          throw new Error(formatConflictMessage(conflict));
        }
      }
      const client = upsertClient(
        store,
        input.clientName.trim(),
        (input.clientPhone ?? '').trim(),
        input.date,
        input.services,
        false
      );
      const updated: Appointment = {
        ...store.appointments[idx],
        clientId: client.id,
        clientName: input.clientName.trim(),
        clientPhone: (input.clientPhone ?? '').trim(),
        date: input.date,
        time: input.time,
        services: input.services,
        duration: input.duration?.trim() || undefined,
        price: typeof input.price === 'number' && input.price >= 0 ? input.price : undefined,
        notes: (input.notes ?? '').trim(),
        status: nextStatus,
        updatedAt: new Date().toISOString(),
      };
      store.appointments[idx] = updated;
      writeMultiStore(multi);
      return updated;
    },

    async updateAppointmentStatus(id: string, status: AppointmentStatus) {
      const userId = requireActiveUserId();
      const multi = readMultiStore();
      const store = getUserStore(multi, userId);
      const idx = store.appointments.findIndex((a) => a.id === id);
      if (idx === -1) {
        throw new Error('No se encontró la cita.');
      }
      const current = store.appointments[idx];
      if (current.status === 'cancelled' && status !== 'cancelled') {
        const conflict = findConflictingAppointment(
          store.appointments,
          current.date,
          current.time,
          id
        );
        if (conflict) {
          throw new Error(formatConflictMessage(conflict));
        }
      }
      store.appointments[idx] = {
        ...current,
        status,
        updatedAt: new Date().toISOString(),
      };
      writeMultiStore(multi);
      return store.appointments[idx];
    },

    async deleteAppointment(id: string) {
      const userId = requireActiveUserId();
      const multi = readMultiStore();
      const store = getUserStore(multi, userId);
      store.appointments = store.appointments.filter((a) => a.id !== id);
      writeMultiStore(multi);
    },

    async listClients() {
      const userId = requireActiveUserId();
      const multi = readMultiStore();
      const store = getUserStore(multi, userId);
      return [...store.clients].sort((a, b) => {
        if (b.visitCount !== a.visitCount) return b.visitCount - a.visitCount;
        return a.name.localeCompare(b.name, 'es');
      });
    },

    async createClient(input: ClientInput) {
      const userId = requireActiveUserId();
      const multi = readMultiStore();
      const store = getUserStore(multi, userId);
      const now = new Date().toISOString();
      const client: Client = {
        id: createId(),
        name: input.name.trim(),
        phone: (input.phone ?? '').trim(),
        notes: (input.notes ?? '').trim(),
        visitCount: 0,
        createdAt: now,
        updatedAt: now,
      };
      store.clients.push(client);
      writeMultiStore(multi);
      return client;
    },

    async updateClient(id: string, input: ClientInput) {
      const userId = requireActiveUserId();
      const multi = readMultiStore();
      const store = getUserStore(multi, userId);
      const idx = store.clients.findIndex((c) => c.id === id);
      if (idx === -1) {
        throw new Error('No se encontró el cliente.');
      }
      store.clients[idx] = {
        ...store.clients[idx],
        name: input.name.trim(),
        phone: (input.phone ?? '').trim(),
        notes: (input.notes ?? '').trim(),
        updatedAt: new Date().toISOString(),
      };
      writeMultiStore(multi);
      return store.clients[idx];
    },

    async deleteClient(id: string) {
      const userId = requireActiveUserId();
      const multi = readMultiStore();
      const store = getUserStore(multi, userId);
      store.clients = store.clients.filter((c) => c.id !== id);
      writeMultiStore(multi);
    },

    async listServices() {
      const userId = requireActiveUserId();
      const store = getUserStore(readMultiStore(), userId);
      return [...(store.services ?? [])].sort((a, b) => a.name.localeCompare(b.name, 'es'));
    },

    async createService(input: ServiceItemInput) {
      const userId = requireActiveUserId();
      const valid = validateServiceInput(input);
      const multi = readMultiStore();
      const store = getUserStore(multi, userId);
      const services = store.services ?? [];
      ensureUniqueServiceName(services, valid.name);
      const now = new Date().toISOString();
      const service: ServiceItem = { id: createId(), ...valid, createdAt: now, updatedAt: now };
      store.services = [...services, service];
      writeMultiStore(multi);
      return service;
    },

    async updateService(id: string, input: ServiceItemInput) {
      const userId = requireActiveUserId();
      const valid = validateServiceInput(input);
      const multi = readMultiStore();
      const store = getUserStore(multi, userId);
      const services = store.services ?? [];
      const existing = services.find((s) => s.id === id);
      if (!existing) throw new Error('No se encontró el servicio solicitado.');
      ensureUniqueServiceName(services, valid.name, id);
      const updated: ServiceItem = { ...existing, ...valid, updatedAt: new Date().toISOString() };
      store.services = services.map((s) => (s.id === id ? updated : s));
      writeMultiStore(multi);
      return updated;
    },

    async deleteService(id: string) {
      const userId = requireActiveUserId();
      const multi = readMultiStore();
      const store = getUserStore(multi, userId);
      store.services = (store.services ?? []).filter((s) => s.id !== id);
      writeMultiStore(multi);
    },
  };
}
