import {
  Appointment,
  AppointmentInput,
  AppointmentStatus,
  AuthSession,
  AuthUser,
  Client,
  ClientInput,
  LoginInput,
  RecoveryRequestResult,
  RecoveryVerifyResult,
  RegisterInput,
  SalonApi,
  ServiceItem,
  ServiceItemInput,
  UpdateEmailInput,
} from '../types';

const TOKEN_STORAGE_KEY = 'mi_agenda_session_token';
const USER_STORAGE_KEY = 'mi_agenda_session_user';

export function getStoredToken(): string | null {
  try {
    return localStorage.getItem(TOKEN_STORAGE_KEY);
  } catch {
    return null;
  }
}

export function getStoredUser(): AuthUser | null {
  try {
    const raw = localStorage.getItem(USER_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<AuthUser>;
    if (
      typeof parsed.id === 'string' &&
      typeof parsed.username === 'string' &&
      typeof parsed.salonName === 'string'
    ) {
      return {
        id: parsed.id,
        username: parsed.username,
        email: typeof parsed.email === 'string' && parsed.email.trim() ? parsed.email.trim() : undefined,
        salonName: parsed.salonName,
      };
    }
    return null;
  } catch {
    return null;
  }
}

export function saveStoredSession(session: { token: string; user: AuthUser } | null): void {
  try {
    if (session) {
      localStorage.setItem(TOKEN_STORAGE_KEY, session.token);
      localStorage.setItem(USER_STORAGE_KEY, JSON.stringify(session.user));
    } else {
      localStorage.removeItem(TOKEN_STORAGE_KEY);
      localStorage.removeItem(USER_STORAGE_KEY);
    }
  } catch {
    // Ignore storage quota / privacy mode errors
  }
}

export class UnauthorizedError extends Error {
  constructor(message = 'Sesión expirada. Inicia sesión nuevamente.') {
    super(message);
    this.name = 'UnauthorizedError';
  }
}

export function createHttpAdapter(baseUrl: string): SalonApi {
  const cleanBase = baseUrl.replace(/\/+$/, '');

  async function request<T>(path: string, init: RequestInit = {}, authRequired = true): Promise<T> {
    const headers: Record<string, string> = {
      'Content-Type': 'application/json',
      ...(init.headers as Record<string, string> | undefined),
    };

    if (authRequired) {
      const token = getStoredToken();
      if (!token) {
        throw new UnauthorizedError();
      }
      headers.Authorization = `Bearer ${token}`;
    }

    const res = await fetch(`${cleanBase}${path}`, {
      ...init,
      headers,
    });

    const payload = (await res.json().catch(() => ({}))) as Record<string, unknown>;

    if (res.status === 401) {
      if (authRequired) {
        saveStoredSession(null);
        throw new UnauthorizedError(
          typeof payload.error === 'string' ? payload.error : 'Sesión inválida o expirada.'
        );
      }
      throw new Error(
        typeof payload.error === 'string'
          ? payload.error
          : 'Credenciales incorrectas. Verifica tus datos e inténtalo de nuevo.'
      );
    }

    if (!res.ok) {
      throw new Error(
        typeof payload.error === 'string' ? payload.error : 'No se pudo completar la operación.'
      );
    }

    return payload as T;
  }

  return {
    isDemoMode: false,

    async register(input: RegisterInput) {
      const data = await request<AuthSession>(
        '/auth/register',
        {
          method: 'POST',
          body: JSON.stringify(input),
        },
        false
      );
      saveStoredSession({ token: data.token, user: data.user });
      return data;
    },

    async login(input: LoginInput) {
      const data = await request<AuthSession>(
        '/auth/login',
        {
          method: 'POST',
          body: JSON.stringify(input),
        },
        false
      );
      saveStoredSession({ token: data.token, user: data.user });
      return data;
    },

    async updateEmail(input: UpdateEmailInput) {
      const data = await request<AuthSession>('/auth/email', {
        method: 'PUT',
        body: JSON.stringify(input),
      });
      saveStoredSession({ token: data.token, user: data.user });
      return data;
    },

    async requestRecovery(email: string) {
      return request<RecoveryRequestResult>(
        '/auth/recovery/request',
        {
          method: 'POST',
          body: JSON.stringify({ email }),
        },
        false
      );
    },

    async verifyRecovery(email: string, code: string) {
      return request<RecoveryVerifyResult>(
        '/auth/recovery/verify',
        {
          method: 'POST',
          body: JSON.stringify({ email, code }),
        },
        false
      );
    },

    async resetRecovery(email: string, resetToken: string, newPin: string) {
      const data = await request<AuthSession>(
        '/auth/recovery/reset',
        {
          method: 'POST',
          body: JSON.stringify({ email, resetToken, newPin }),
        },
        false
      );
      saveStoredSession({ token: data.token, user: data.user });
      return data;
    },

    async listAppointments(fromDate: string, toDate: string) {
      const params = new URLSearchParams({ from: fromDate, to: toDate });
      const data = await request<{ appointments: Appointment[] }>(`/appointments?${params.toString()}`);
      return data.appointments;
    },

    async createAppointment(input: AppointmentInput) {
      const data = await request<{ appointment: Appointment }>('/appointments', {
        method: 'POST',
        body: JSON.stringify(input),
      });
      return data.appointment;
    },

    async updateAppointment(id: string, input: AppointmentInput) {
      const data = await request<{ appointment: Appointment }>(`/appointments/${encodeURIComponent(id)}`, {
        method: 'PUT',
        body: JSON.stringify(input),
      });
      return data.appointment;
    },

    async updateAppointmentStatus(id: string, status: AppointmentStatus) {
      const data = await request<{ appointment: Appointment }>(
        `/appointments/${encodeURIComponent(id)}/status`,
        {
          method: 'PATCH',
          body: JSON.stringify({ status }),
        }
      );
      return data.appointment;
    },

    async deleteAppointment(id: string) {
      await request<{ deleted: boolean }>(`/appointments/${encodeURIComponent(id)}`, {
        method: 'DELETE',
      });
    },

    async listClients() {
      const data = await request<{ clients: Client[] }>('/clients');
      return data.clients;
    },

    async createClient(input: ClientInput) {
      const data = await request<{ client: Client }>('/clients', {
        method: 'POST',
        body: JSON.stringify(input),
      });
      return data.client;
    },

    async updateClient(id: string, input: ClientInput) {
      const data = await request<{ client: Client }>(`/clients/${encodeURIComponent(id)}`, {
        method: 'PUT',
        body: JSON.stringify(input),
      });
      return data.client;
    },

    async deleteClient(id: string) {
      await request<{ deleted: boolean }>(`/clients/${encodeURIComponent(id)}`, {
        method: 'DELETE',
      });
    },

    async listServices() {
      const data = await request<{ services: ServiceItem[] }>('/services');
      return data.services;
    },

    async createService(input: ServiceItemInput) {
      const data = await request<{ service: ServiceItem }>('/services', {
        method: 'POST',
        body: JSON.stringify(input),
      });
      return data.service;
    },

    async updateService(id: string, input: ServiceItemInput) {
      const data = await request<{ service: ServiceItem }>(`/services/${encodeURIComponent(id)}`, {
        method: 'PUT',
        body: JSON.stringify(input),
      });
      return data.service;
    },

    async deleteService(id: string) {
      await request<{ deleted: boolean }>(`/services/${encodeURIComponent(id)}`, {
        method: 'DELETE',
      });
    },
  };
}
