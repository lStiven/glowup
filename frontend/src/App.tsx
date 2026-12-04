import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { CalendarDays, Plus, Smartphone, Sparkles, Users } from 'lucide-react';
import { api } from './api/client';
import { UnauthorizedError } from './api/httpAdapter';
import { AppointmentDetailSheet } from './components/AppointmentDetailSheet';
import { AppointmentFormSheet } from './components/AppointmentFormSheet';
import { BottomNav } from './components/BottomNav';
import { ClientsView } from './components/ClientsView';
import { DayView } from './components/DayView';
import { InstallGuideModal } from './components/InstallGuideModal';
import { MonthView } from './components/MonthView';
import { PinLockScreen } from './components/PinLockScreen';
import { SegmentedControl } from './components/SegmentedControl';
import { Toast } from './components/Toast';
import { WeekView } from './components/WeekView';
import { AuthProvider, useAuth } from './context/AuthContext';
import {
  Appointment,
  AppointmentInput,
  AppointmentStatus,
  Client,
  ClientInput,
  NavTab,
  ViewMode,
} from './types';
import { addMonthsISO, getTodayISO } from './utils/dates';

function AgendaShell() {
  const { user, isAuthenticated, isDemoMode, login, register, logout } = useAuth();
  const [activeTab, setActiveTab] = useState<NavTab>('agenda');
  const [viewMode, setViewMode] = useState<ViewMode>('day');
  const [selectedDate, setSelectedDate] = useState<string>(() => getTodayISO());

  const [appointments, setAppointments] = useState<Appointment[]>([]);
  const [clients, setClients] = useState<Client[]>([]);
  const [loadingData, setLoadingData] = useState(false);

  const [selectedAppointment, setSelectedAppointment] = useState<Appointment | null>(null);
  const [formOpen, setFormOpen] = useState(false);
  const [editingAppointment, setEditingAppointment] = useState<Appointment | null>(null);
  const [formDefaultDate, setFormDefaultDate] = useState<string>(() => getTodayISO());
  const [prefillClient, setPrefillClient] = useState<Client | null>(null);
  const [guideOpen, setGuideOpen] = useState(false);
  const [toast, setToast] = useState<string | null>(null);
  const toastTimerRef = useRef<number | null>(null);

  const salonName = (user?.salonName || import.meta.env.VITE_SALON_NAME || 'Mi Agenda').trim();

  const handleLogout = useCallback(() => {
    setAppointments([]);
    setClients([]);
    setSelectedAppointment(null);
    setFormOpen(false);
    logout();
  }, [logout]);

  const showToast = useCallback((msg: string) => {
    setToast(msg);
    if (toastTimerRef.current) window.clearTimeout(toastTimerRef.current);
    toastTimerRef.current = window.setTimeout(() => setToast(null), 2600);
  }, []);

  const rangeBounds = useMemo(() => {
    // Load 2 months before and 3 months after selectedDate so switching day/week/month feels instant
    return {
      from: addMonthsISO(selectedDate, -2),
      to: addMonthsISO(selectedDate, 3),
    };
  }, [selectedDate]);

  const loadAll = useCallback(async () => {
    if (!isAuthenticated) return;
    setLoadingData(true);
    try {
      const [appts, clientList] = await Promise.all([
        api.listAppointments(rangeBounds.from, rangeBounds.to),
        api.listClients(),
      ]);
      setAppointments(appts);
      setClients(clientList);
    } catch (err) {
      if (err instanceof UnauthorizedError) {
        handleLogout();
      } else {
        showToast('No se pudieron cargar las citas');
      }
    } finally {
      setLoadingData(false);
    }
  }, [isAuthenticated, rangeBounds.from, rangeBounds.to, handleLogout, showToast]);

  useEffect(() => {
    void loadAll();
  }, [loadAll]);

  const openCreateForm = (dateForForm: string, client?: Client) => {
    setEditingAppointment(null);
    setPrefillClient(client ?? null);
    setFormDefaultDate(dateForForm);
    setFormOpen(true);
  };

  const openEditForm = (appointment: Appointment) => {
    setEditingAppointment(appointment);
    setPrefillClient(null);
    setFormDefaultDate(appointment.date);
    setFormOpen(true);
  };

  const handleSaveAppointment = async (input: AppointmentInput, existingId?: string) => {
    try {
      if (existingId) {
        await api.updateAppointment(existingId, input);
        showToast('Cita actualizada');
      } else {
        await api.createAppointment(input);
        showToast('Cita guardada');
      }
      setSelectedDate(input.date);
      await loadAll();
    } catch (err) {
      if (err instanceof UnauthorizedError) {
        handleLogout();
      }
      throw err;
    }
  };

  const handleStatusChange = async (id: string, status: AppointmentStatus) => {
    try {
      await api.updateAppointmentStatus(id, status);
      showToast(status === 'completed' ? 'Cita marcada como lista' : 'Cita reactivada');
      await loadAll();
    } catch (err) {
      if (err instanceof UnauthorizedError) {
        handleLogout();
      } else {
        showToast('Error al actualizar el estado');
      }
    }
  };

  const handleDeleteAppointment = async (id: string) => {
    try {
      await api.deleteAppointment(id);
      showToast('Cita eliminada');
      await loadAll();
    } catch (err) {
      if (err instanceof UnauthorizedError) {
        handleLogout();
      } else {
        showToast('No se pudo eliminar la cita');
      }
    }
  };

  const handleCreateClient = async (input: ClientInput) => {
    try {
      await api.createClient(input);
      showToast('Clienta guardada');
      await loadAll();
    } catch (err) {
      if (err instanceof UnauthorizedError) {
        handleLogout();
      } else {
        showToast('No se pudo guardar la clienta');
      }
    }
  };

  const handleDeleteClient = async (id: string) => {
    try {
      await api.deleteClient(id);
      showToast('Clienta eliminada');
      await loadAll();
    } catch (err) {
      if (err instanceof UnauthorizedError) {
        handleLogout();
      } else {
        showToast('No se pudo eliminar la clienta');
      }
    }
  };

  if (!isAuthenticated || !user) {
    return (
      <PinLockScreen
        isDemoMode={isDemoMode}
        onLogin={login}
        onRegister={register}
      />
    );
  }

  return (
    <div className="min-h-dvh pb-28 lg:pb-12">
      <Toast message={toast} />

      {/* Top header */}
      <header className="sticky top-0 z-30 bg-[#FAF8FC]/88 backdrop-blur-lg border-b border-[#EAE1F5]/70 safe-top">
        <div className="max-w-md md:max-w-3xl lg:max-w-6xl mx-auto px-4 md:px-6 pt-2.5 pb-3 space-y-3">
          <div className="flex items-center justify-between gap-3">
            <div className="flex items-center gap-2.5 min-w-0">
              <div className="w-10 h-10 rounded-2xl bg-[#F2EBFA] border border-[#DFD2F2] text-[#5B3272] flex items-center justify-center shrink-0">
                <Sparkles className="w-5 h-5" />
              </div>
              <div className="min-w-0">
                <h1 className="font-display text-[22px] font-semibold text-[#24172D] leading-tight truncate">
                  {salonName}
                </h1>
                <p className="text-[12px] font-medium text-[#665574] truncate">
                  @{user.username} · {isDemoMode ? 'Modo demo' : 'En la nube'}
                  {loadingData ? ' · Actualizando...' : ''}
                </p>
              </div>
            </div>

            {/* Desktop inline navigation */}
            <nav
              aria-label="Navegación de escritorio"
              className="hidden lg:flex items-center gap-2"
            >
              <button
                type="button"
                onClick={() => setActiveTab('agenda')}
                className={`min-h-[44px] px-4 rounded-2xl font-bold text-[14px] inline-flex items-center gap-2 cursor-pointer transition-colors ${
                  activeTab === 'agenda'
                    ? 'bg-[#F2EBFA] text-[#5B3272] border border-[#DFD2F2]'
                    : 'text-[#665574] hover:bg-white border border-transparent'
                }`}
              >
                <CalendarDays className="w-4 h-4" />
                Agenda
              </button>
              <button
                type="button"
                onClick={() => setActiveTab('clients')}
                className={`min-h-[44px] px-4 rounded-2xl font-bold text-[14px] inline-flex items-center gap-2 cursor-pointer transition-colors ${
                  activeTab === 'clients'
                    ? 'bg-[#F2EBFA] text-[#5B3272] border border-[#DFD2F2]'
                    : 'text-[#665574] hover:bg-white border border-transparent'
                }`}
              >
                <Users className="w-4 h-4" />
                Clientas
              </button>
              <button
                type="button"
                onClick={() => openCreateForm(selectedDate)}
                className="min-h-[44px] px-5 rounded-2xl bg-[#5B3272] hover:bg-[#452459] text-white font-bold text-[14px] shadow-pearl inline-flex items-center gap-1.5 cursor-pointer transition-colors ml-1"
              >
                <Plus className="w-4 h-4" strokeWidth={2.5} />
                Nueva cita
              </button>
            </nav>

            <button
              type="button"
              onClick={() => setGuideOpen(true)}
              aria-label="Cómo instalar en iPhone y opciones"
              className="w-11 h-11 rounded-2xl bg-white border border-[#EAE1F5] text-[#5B3272] shadow-pearl flex items-center justify-center shrink-0 cursor-pointer active:scale-95 transition-transform"
            >
              <Smartphone className="w-5 h-5" />
            </button>
          </div>

          {activeTab === 'agenda' && (
            <div className="md:max-w-sm">
              <SegmentedControl value={viewMode} onChange={setViewMode} />
            </div>
          )}
        </div>
      </header>

      {/* Main content */}
      <main className="max-w-md md:max-w-3xl lg:max-w-6xl mx-auto px-4 md:px-6 pt-4 md:pt-6">
        <AnimatePresence mode="wait">
          {activeTab === 'agenda' ? (
            <motion.div
              key={`agenda-${viewMode}`}
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -6 }}
              transition={{ duration: 0.2 }}
            >
              {viewMode === 'day' && (
                <DayView
                  selectedDate={selectedDate}
                  onSelectDate={setSelectedDate}
                  appointments={appointments}
                  onSelectAppointment={setSelectedAppointment}
                  onQuickCreate={(d) => openCreateForm(d)}
                />
              )}
              {viewMode === 'week' && (
                <WeekView
                  selectedDate={selectedDate}
                  onSelectDate={(d) => {
                    setSelectedDate(d);
                  }}
                  appointments={appointments}
                  onSelectAppointment={setSelectedAppointment}
                  onQuickCreate={(d) => openCreateForm(d)}
                />
              )}
              {viewMode === 'month' && (
                <MonthView
                  selectedDate={selectedDate}
                  onSelectDate={setSelectedDate}
                  appointments={appointments}
                  onSelectAppointment={setSelectedAppointment}
                  onQuickCreate={(d) => openCreateForm(d)}
                />
              )}
            </motion.div>
          ) : (
            <motion.div
              key="clients-tab"
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -6 }}
              transition={{ duration: 0.2 }}
            >
              <ClientsView
                clients={clients}
                onBookForClient={(client) => {
                  setActiveTab('agenda');
                  openCreateForm(selectedDate, client);
                }}
                onCreateClient={handleCreateClient}
                onDeleteClient={handleDeleteClient}
              />
            </motion.div>
          )}
        </AnimatePresence>
      </main>

      {/* Bottom Navigation */}
      <BottomNav
        activeTab={activeTab}
        onSelectTab={setActiveTab}
        onNewAppointment={() => openCreateForm(selectedDate)}
      />

      {/* Detail Sheet */}
      <AppointmentDetailSheet
        appointment={selectedAppointment}
        onClose={() => setSelectedAppointment(null)}
        onEdit={openEditForm}
        onStatusChange={handleStatusChange}
        onDelete={handleDeleteAppointment}
      />

      {/* Create / Edit Form Sheet */}
      <AppointmentFormSheet
        open={formOpen}
        initialAppointment={editingAppointment}
        defaultDate={formDefaultDate}
        prefillClient={prefillClient}
        appointments={appointments}
        clients={clients}
        onClose={() => setFormOpen(false)}
        onSave={handleSaveAppointment}
      />

      {/* iPhone Install Guide & Session Modal */}
      <InstallGuideModal
        open={guideOpen}
        isDemoMode={isDemoMode}
        username={user.username}
        onClose={() => setGuideOpen(false)}
        onLogout={handleLogout}
      />
    </div>
  );
}

export default function App() {
  return (
    <AuthProvider>
      <AgendaShell />
    </AuthProvider>
  );
}
