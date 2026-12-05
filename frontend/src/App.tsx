import { useCallback, useEffect, useMemo, useState } from 'react';
import { AnimatePresence, motion, MotionConfig } from 'framer-motion';
import {
  CalendarDays,
  Plus,
  Scissors,
  Search,
  Settings,
  Sparkles,
  Users,
  Wallet,
  WifiOff,
  X,
} from 'lucide-react';
import { api } from './api/client';
import { UnauthorizedError } from './api/httpAdapter';
import { AppointmentCard } from './components/AppointmentCard';
import { AppointmentDetailSheet } from './components/AppointmentDetailSheet';
import { AppointmentFormSheet } from './components/AppointmentFormSheet';
import { BottomNav } from './components/BottomNav';
import { ClientsView } from './components/ClientsView';
import { DayView } from './components/DayView';
import { IncomeView } from './components/IncomeView';
import { InstallGuideModal } from './components/InstallGuideModal';
import { MonthView } from './components/MonthView';
import { PinLockScreen } from './components/PinLockScreen';
import { SegmentedControl } from './components/SegmentedControl';
import { ServicesCatalog } from './components/ServicesCatalog';
import { SettingsView } from './components/SettingsView';
import { WeekView } from './components/WeekView';
import { AuthProvider, useAuth } from './context/AuthContext';
import { HighlightContext } from './context/HighlightContext';
import { ThemeProvider, useTheme } from './context/ThemeContext';
import {
  Appointment,
  AppointmentInput,
  AppointmentStatus,
  Client,
  ClientInput,
  NavTab,
  ServiceItem,
  ServiceItemInput,
  UpdateEmailInput,
  ViewMode,
} from './types';
import { addDaysISO, addMonthsISO, formatLongDateES, getTodayISO } from './utils/dates';
import { EASE_FLUID, SPRING_PILL } from './utils/motion';

const HIGHLIGHT_MS = 2600;

function normalizeSearch(s: string): string {
  return s
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim();
}

function AgendaShell() {
  const { user, isAuthenticated, isDemoMode, login, register, updateEmail, resetRecovery, logout } =
    useAuth();
  const { salonNameOverride } = useTheme();

  const [activeTab, setActiveTab] = useState<NavTab>('agenda');
  const [viewMode, setViewMode] = useState<ViewMode>('day');
  const [selectedDate, setSelectedDate] = useState<string>(() => getTodayISO());

  const [appointments, setAppointments] = useState<Appointment[]>([]);
  const [clients, setClients] = useState<Client[]>([]);
  const [services, setServices] = useState<ServiceItem[]>([]);
  const [loadingData, setLoadingData] = useState(false);

  const [selectedAppointmentId, setSelectedAppointmentId] = useState<string | null>(null);
  const [formOpen, setFormOpen] = useState(false);
  const [editingAppointment, setEditingAppointment] = useState<Appointment | null>(null);
  const [formDefaultDate, setFormDefaultDate] = useState<string>(() => getTodayISO());
  const [prefillClient, setPrefillClient] = useState<Client | null>(null);
  const [prefillService, setPrefillService] = useState<string | undefined>(undefined);

  const [searchOpen, setSearchOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [guideOpen, setGuideOpen] = useState(false);
  const [isOffline, setIsOffline] = useState<boolean>(() =>
    typeof navigator !== 'undefined' ? !navigator.onLine : false
  );
  const [isDesktop, setIsDesktop] = useState<boolean>(() =>
    typeof window !== 'undefined' && window.matchMedia
      ? window.matchMedia('(min-width: 1024px)').matches
      : false
  );

  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [highlightedId, setHighlightedId] = useState<string | null>(null);

  const accountSalonName = (user?.salonName || import.meta.env.VITE_SALON_NAME || 'Mi Agenda').trim();
  const displaySalonName = (salonNameOverride || accountSalonName).trim() || 'Mi Agenda';

  useEffect(() => {
    if (typeof window === 'undefined' || !window.matchMedia) return;
    const mq = window.matchMedia('(min-width: 1024px)');
    const onChange = (e: MediaQueryListEvent) => setIsDesktop(e.matches);
    setIsDesktop(mq.matches);
    mq.addEventListener('change', onChange);
    return () => mq.removeEventListener('change', onChange);
  }, []);

  useEffect(() => {
    const goOffline = () => setIsOffline(true);
    const goOnline = () => setIsOffline(false);
    window.addEventListener('offline', goOffline);
    window.addEventListener('online', goOnline);
    return () => {
      window.removeEventListener('offline', goOffline);
      window.removeEventListener('online', goOnline);
    };
  }, []);

  const handleLogout = useCallback(() => {
    setAppointments([]);
    setClients([]);
    setServices([]);
    setSelectedAppointmentId(null);
    setFormOpen(false);
    logout();
  }, [logout]);

  useEffect(() => {
    if (!highlightedId) return;
    const timer = window.setTimeout(() => setHighlightedId(null), HIGHLIGHT_MS);
    return () => window.clearTimeout(timer);
  }, [highlightedId]);

  const showError = useCallback((message: string) => setErrorMessage(message), []);

  const rangeBounds = useMemo(() => {
    const today = getTodayISO();
    const selFrom = addMonthsISO(selectedDate, -2);
    const selTo = addMonthsISO(selectedDate, 3);
    const curFrom = addMonthsISO(today, -1);
    const curTo = addMonthsISO(today, 1);
    return {
      from: selFrom < curFrom ? selFrom : curFrom,
      to: selTo > curTo ? selTo : curTo,
    };
  }, [selectedDate]);

  const loadAll = useCallback(async () => {
    if (!isAuthenticated) return;
    setLoadingData(true);
    try {
      const [appts, clientList, serviceList] = await Promise.all([
        api.listAppointments(rangeBounds.from, rangeBounds.to),
        api.listClients(),
        api.listServices().catch((err: unknown) => {
          if (err instanceof UnauthorizedError) throw err;
          return [] as ServiceItem[];
        }),
      ]);
      setAppointments(appts);
      setClients(clientList);
      setServices(serviceList);
      setErrorMessage(null);
    } catch (err) {
      if (err instanceof UnauthorizedError) {
        handleLogout();
      } else {
        showError('No se pudieron cargar las citas. Revisa tu conexión e inténtalo de nuevo.');
      }
    } finally {
      setLoadingData(false);
    }
  }, [isAuthenticated, rangeBounds.from, rangeBounds.to, handleLogout, showError]);

  useEffect(() => {
    void loadAll();
  }, [loadAll]);

  const selectedAppointment = useMemo(
    () =>
      appointments.find((a) => a.id === selectedAppointmentId && a.status !== 'cancelled') ?? null,
    [appointments, selectedAppointmentId]
  );

  const searchResults = useMemo(() => {
    const q = normalizeSearch(searchQuery);
    if (!q) return [];
    return appointments
      .filter((a) => {
        if (a.status === 'cancelled') return false;
        return (
          normalizeSearch(a.clientName).includes(q) ||
          normalizeSearch(a.services.join(' ')).includes(q)
        );
      })
      .sort((a, b) => `${a.date}T${a.time}`.localeCompare(`${b.date}T${b.time}`));
  }, [appointments, searchQuery]);

  const openCreateForm = (dateForForm: string, client?: Client, service?: string) => {
    setEditingAppointment(null);
    setPrefillClient(client ?? null);
    setPrefillService(service);
    setFormDefaultDate(dateForForm);
    setFormOpen(true);
  };

  const openEditForm = (appointment: Appointment) => {
    setEditingAppointment(appointment);
    setPrefillClient(null);
    setPrefillService(undefined);
    setFormDefaultDate(appointment.date);
    setFormOpen(true);
  };

  const handleRebook = (appointment: Appointment) => {
    const matchedClient =
      clients.find((c) => c.id === appointment.clientId) ?? {
        id: appointment.clientId ?? '',
        name: appointment.clientName,
        phone: appointment.clientPhone,
        notes: '',
        visitCount: 1,
        createdAt: '',
        updatedAt: '',
      };
    setSelectedAppointmentId(null);
    openCreateForm(
      addDaysISO(appointment.date, 7),
      matchedClient,
      appointment.services.join(', ')
    );
  };

  const handleSaveAppointment = async (input: AppointmentInput, existingId?: string) => {
    try {
      const saved = existingId
        ? await api.updateAppointment(existingId, input)
        : await api.createAppointment(input);
      setHighlightedId(saved.id);
      setSelectedDate(input.date);
      void loadAll();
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
      await loadAll();
    } catch (err) {
      if (err instanceof UnauthorizedError) {
        handleLogout();
      } else {
        showError('No se pudo actualizar el estado de la cita.');
      }
    }
  };

  const handleCancelAppointment = async (appointment: Appointment) => {
    try {
      await api.updateAppointmentStatus(appointment.id, 'cancelled');
      setSelectedAppointmentId(null);
      await loadAll();
    } catch (err) {
      if (err instanceof UnauthorizedError) {
        handleLogout();
      } else {
        showError('No se pudo cancelar la cita.');
      }
    }
  };

  const handleCreateClient = async (input: ClientInput) => {
    try {
      const created = await api.createClient(input);
      setHighlightedId(created.id);
      await loadAll();
    } catch (err) {
      if (err instanceof UnauthorizedError) {
        handleLogout();
      } else {
        showError('No se pudo guardar el cliente.');
      }
    }
  };

  const handleDeleteClient = async (id: string) => {
    try {
      await api.deleteClient(id);
      await loadAll();
    } catch (err) {
      if (err instanceof UnauthorizedError) {
        handleLogout();
      } else {
        showError('No se pudo eliminar el cliente.');
      }
    }
  };

  const handleSaveService = async (input: ServiceItemInput, id?: string) => {
    try {
      const saved = id
        ? await api.updateService(id, input)
        : await api.createService(input);
      setHighlightedId(saved.id);
      await loadAll();
    } catch (err) {
      if (err instanceof UnauthorizedError) {
        handleLogout();
      }
      throw err;
    }
  };

  const handleDeleteService = async (id: string) => {
    try {
      await api.deleteService(id);
      await loadAll();
    } catch (err) {
      if (err instanceof UnauthorizedError) {
        handleLogout();
      }
      throw err;
    }
  };

  const handleUpdateEmail = async (input: UpdateEmailInput) => {
    try {
      await updateEmail(input);
    } catch (err) {
      if (err instanceof UnauthorizedError) {
        handleLogout();
      }
      throw err;
    }
  };

  const renderMainSection = () => {
    if (!user) return null;

    if (activeTab === 'clients') {
      return (
        <ClientsView
          clients={clients}
          appointments={appointments}
          onCreateClient={handleCreateClient}
          onDeleteClient={handleDeleteClient}
          onBookForClient={(client) => {
            setActiveTab('agenda');
            openCreateForm(selectedDate, client);
          }}
        />
      );
    }

    if (activeTab === 'services') {
      return (
        <ServicesCatalog
          services={services}
          onSave={handleSaveService}
          onDelete={handleDeleteService}
        />
      );
    }

    if (activeTab === 'income') {
      return (
        <IncomeView
          appointments={appointments}
          onSelectAppointment={(appt) => setSelectedAppointmentId(appt.id)}
        />
      );
    }

    if (activeTab === 'settings') {
      return (
        <SettingsView
          accountSalonName={accountSalonName}
          username={user.username}
          email={user.email}
          isDemoMode={isDemoMode}
          onUpdateEmail={handleUpdateEmail}
          onOpenInstallGuide={() => setGuideOpen(true)}
          onLogout={handleLogout}
        />
      );
    }

    // Agenda tab
    if (searchOpen) {
      return (
        <div className="space-y-4">
          <div className="flex items-center gap-2">
            <input
              type="search"
              autoFocus
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Buscar por nombre o trabajo..."
              className="g-input flex-1 rounded-[14px] px-4"
            />
            <button
              type="button"
              onClick={() => {
                setSearchOpen(false);
                setSearchQuery('');
              }}
              className="g-btn-secondary px-4 rounded-[14px] text-[15px] cursor-pointer"
            >
              Cerrar
            </button>
          </div>

          {searchQuery.trim() ? (
            searchResults.length > 0 ? (
              <div className="space-y-3">
                {searchResults.map((appt) => (
                  <div key={appt.id} className="space-y-1">
                    <div
                      className="text-[13px] font-semibold px-1"
                      style={{ color: 'var(--text-muted)' }}
                    >
                      {formatLongDateES(appt.date)}
                    </div>
                    <AppointmentCard
                      appointment={appt}
                      selected={selectedAppointmentId === appt.id}
                      onSelect={(a) => setSelectedAppointmentId(a.id)}
                    />
                  </div>
                ))}
              </div>
            ) : (
              <div
                className="g-card g-card-soft rounded-[20px] p-6 text-center text-[15px]"
                style={{ color: 'var(--text-secondary)' }}
              >
                No encontramos citas con «{searchQuery}».
              </div>
            )
          ) : (
            <p className="text-[15px] text-center py-6" style={{ color: 'var(--text-muted)' }}>
              Escribe el nombre de un cliente o un servicio.
            </p>
          )}
        </div>
      );
    }

    const effectiveViewMode = isDesktop && viewMode === 'month' ? 'day' : viewMode;

    return (
      <div className="space-y-4">
        <div className="lg:hidden">
          <SegmentedControl value={viewMode} onChange={setViewMode} />
        </div>
        <div className="hidden lg:block">
          <SegmentedControl
            value={effectiveViewMode}
            onChange={setViewMode}
            hideMonth
          />
        </div>

        {effectiveViewMode === 'day' && (
          <DayView
            selectedDate={selectedDate}
            appointments={appointments}
            selectedAppointmentId={selectedAppointmentId}
            loading={loadingData}
            onChangeDate={setSelectedDate}
            onSelectAppointment={(a) => setSelectedAppointmentId(a.id)}
            onCreateAppointment={(d) => openCreateForm(d)}
          />
        )}

        {effectiveViewMode === 'week' && (
          <WeekView
            selectedDate={selectedDate}
            appointments={appointments}
            selectedAppointmentId={selectedAppointmentId}
            onChangeDate={setSelectedDate}
            onSelectAppointment={(a) => setSelectedAppointmentId(a.id)}
            onOpenDay={(d) => {
              setSelectedDate(d);
              setViewMode('day');
            }}
          />
        )}

        {effectiveViewMode === 'month' && (
          <MonthView
            selectedDate={selectedDate}
            appointments={appointments}
            selectedAppointmentId={selectedAppointmentId}
            onChangeDate={setSelectedDate}
            onSelectAppointment={(a) => setSelectedAppointmentId(a.id)}
          />
        )}
      </div>
    );
  };

  return (
    <AnimatePresence mode="wait">
      {!isAuthenticated || !user ? (
        <motion.div
          key="auth"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.22, ease: EASE_FLUID }}
        >
          <PinLockScreen
            isDemoMode={isDemoMode}
            onLogin={login}
            onRegister={register}
            onResetRecovery={resetRecovery}
          />
        </motion.div>
      ) : (
        <motion.div
          key="app"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.22, ease: EASE_FLUID }}
          className="h-dvh flex flex-col overflow-hidden"
          style={{ backgroundColor: 'var(--bg-canvas)', color: 'var(--text-primary)' }}
        >
      {/* Offline banner */}
      {isOffline && (
        <div
          role="status"
          className="shrink-0 px-4 py-2 text-[13px] font-semibold flex items-center justify-center gap-2 border-b"
          style={{
            backgroundColor: 'var(--warning-bg)',
            color: 'var(--warning-text)',
            borderColor: 'var(--warning-border)',
          }}
        >
          <WifiOff className="w-4 h-4 shrink-0" />
          <span>Sin internet · Tus cambios se sincronizarán al volver la conexión</span>
        </div>
      )}

      {/* Mobile Header */}
      <header
        className="lg:hidden shrink-0 px-4 py-3 safe-top flex items-center justify-between gap-2 border-b"
        style={{
          backgroundColor: 'var(--bg-surface)',
          borderColor: 'var(--border-subtle)',
        }}
      >
        <div className="min-w-0">
          <div
            className="text-[11px] font-bold uppercase tracking-wider flex items-center gap-1"
            style={{ color: 'var(--accent)' }}
          >
            <Sparkles className="w-3 h-3" />
            <span>GlowUp</span>
          </div>
          <h1 className="font-display text-[20px] font-semibold leading-tight truncate">
            {displaySalonName}
          </h1>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          {activeTab === 'agenda' && (
            <button
              type="button"
              aria-label="Buscar citas"
              onClick={() => setSearchOpen((prev) => !prev)}
              className="w-12 h-12 rounded-full flex items-center justify-center cursor-pointer transition-all duration-200 hover:scale-105 active:scale-95"
              style={{
                backgroundColor: searchOpen ? 'var(--accent-soft)' : 'var(--bg-subtle)',
                color: searchOpen ? 'var(--accent)' : 'var(--text-primary)',
              }}
            >
              {searchOpen ? <X className="w-5 h-5" /> : <Search className="w-5 h-5" />}
            </button>
          )}
          <button
            type="button"
            aria-label="Configuración"
            onClick={() => setActiveTab(activeTab === 'settings' ? 'agenda' : 'settings')}
            className="w-12 h-12 rounded-full flex items-center justify-center cursor-pointer transition-all duration-200 hover:scale-105 active:scale-95"
            style={{
              backgroundColor: activeTab === 'settings' ? 'var(--accent-soft)' : 'var(--bg-subtle)',
              color: activeTab === 'settings' ? 'var(--accent)' : 'var(--text-primary)',
            }}
          >
            <Settings className="w-5 h-5" />
          </button>
        </div>
      </header>

      {/* Main Responsive Container */}
      <div className="flex-1 min-h-0 flex overflow-hidden">
        {/* Desktop Left Sidebar */}
        <aside
          className="hidden lg:flex w-[250px] shrink-0 p-4 flex-col justify-between border-r"
          style={{
            backgroundColor: 'var(--bg-surface)',
            borderColor: 'var(--border-subtle)',
          }}
        >
          <div className="space-y-5">
            <div className="px-2">
              <div
                className="inline-flex items-center gap-1.5 text-[12px] font-bold uppercase tracking-wider"
                style={{ color: 'var(--accent)' }}
              >
                <Sparkles className="w-3.5 h-3.5" />
                <span>GlowUp</span>
              </div>
              <div className="font-display text-[21px] font-semibold leading-tight mt-0.5 truncate">
                {displaySalonName}
              </div>
            </div>

            <button
              type="button"
              onClick={() => openCreateForm(selectedDate)}
              className="g-btn-primary w-full rounded-[14px] flex items-center justify-center gap-2 text-[16px] cursor-pointer"
            >
              <Plus className="w-5 h-5" />
              <span>Nueva cita</span>
            </button>

            <nav aria-label="Menú principal" className="space-y-1.5">
              {(
                [
                  ['agenda', 'Agenda', CalendarDays],
                  ['clients', 'Clientes', Users],
                  ['services', 'Servicios', Scissors],
                  ['income', 'Ingresos', Wallet],
                ] as const
              ).map(([id, label, Icon]) => {
                const active = activeTab === id;
                return (
                  <button
                    key={id}
                    type="button"
                    onClick={() => {
                      setActiveTab(id);
                      setSearchOpen(false);
                    }}
                    className={`relative z-10 w-full min-h-[48px] px-3.5 rounded-[14px] flex items-center gap-3 text-[16px] font-semibold cursor-pointer transition-colors duration-200 ${
                      !active ? 'hover:bg-[var(--bg-subtle)]' : ''
                    }`}
                    style={{
                      color: active ? 'var(--accent)' : 'var(--text-secondary)',
                    }}
                  >
                    {active && (
                      <motion.span
                        layoutId="desktop-sidebar-nav"
                        transition={SPRING_PILL}
                        className="absolute inset-0 rounded-[14px] -z-10"
                        style={{ backgroundColor: 'var(--accent-soft)' }}
                      />
                    )}
                    <Icon className="w-5 h-5 shrink-0" />
                    <span>{label}</span>
                  </button>
                );
              })}
            </nav>
          </div>

          <button
            type="button"
            onClick={() => setActiveTab('settings')}
            className={`relative z-10 w-full min-h-[48px] px-3.5 rounded-[14px] flex items-center gap-3 text-[15px] font-semibold cursor-pointer transition-colors duration-200 ${
              activeTab !== 'settings' ? 'hover:bg-[var(--bg-subtle)]' : ''
            }`}
            style={{
              color: activeTab === 'settings' ? 'var(--accent)' : 'var(--text-secondary)',
            }}
          >
            {activeTab === 'settings' && (
              <motion.span
                layoutId="desktop-sidebar-nav"
                transition={SPRING_PILL}
                className="absolute inset-0 rounded-[14px] -z-10"
                style={{ backgroundColor: 'var(--accent-soft)' }}
              />
            )}
            <Settings className="w-5 h-5 shrink-0" />
            <span>Configuración</span>
          </button>
        </aside>

        {/* Center Scrollable Content */}
        <main className="flex-1 min-h-0 overflow-y-auto p-4 lg:p-6">
          <div className="max-w-[660px] mx-auto space-y-4">
            <div className="hidden lg:flex items-center justify-between">
              <h2 className="font-display text-[24px] font-semibold">
                {activeTab === 'agenda'
                  ? 'Agenda'
                  : activeTab === 'clients'
                    ? 'Clientes'
                    : activeTab === 'services'
                      ? 'Servicios y precios'
                      : activeTab === 'income'
                        ? 'Ingresos'
                        : 'Configuración'}
              </h2>
              {activeTab === 'agenda' && (
                <button
                  type="button"
                  onClick={() => setSearchOpen((prev) => !prev)}
                  className="g-btn-secondary px-4 rounded-[12px] inline-flex items-center gap-2 text-[14px] cursor-pointer"
                >
                  <Search className="w-4 h-4" />
                  <span>{searchOpen ? 'Cerrar búsqueda' : 'Buscar'}</span>
                </button>
              )}
            </div>

            {errorMessage && (
              <div
                role="alert"
                className="mb-4 rounded-[14px] p-3 flex items-center justify-between gap-3 text-[14px] font-medium"
                style={{ backgroundColor: 'var(--danger-bg)', color: 'var(--danger-text)' }}
              >
                <span>{errorMessage}</span>
                <button
                  type="button"
                  onClick={() => setErrorMessage(null)}
                  className="min-h-[48px] px-3 font-bold shrink-0 cursor-pointer"
                >
                  Cerrar
                </button>
              </div>
            )}

            <motion.div
              key={`${activeTab}-${searchOpen ? 'search' : 'view'}`}
              initial={{ opacity: 0, y: 6 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.2, ease: EASE_FLUID }}
            >
              <HighlightContext.Provider value={highlightedId}>
                {renderMainSection()}
              </HighlightContext.Provider>
            </motion.div>
          </div>
        </main>

        {/* Desktop Right Contextual Panel (Calendar or Appointment Detail) */}
        <aside
          className="hidden lg:block w-[350px] shrink-0 p-5 border-l overflow-y-auto"
          style={{
            backgroundColor: 'var(--bg-canvas)',
            borderColor: 'var(--border-subtle)',
          }}
        >
          {selectedAppointment ? (
            <AppointmentDetailSheet
              appointment={selectedAppointment}
              inline
              onClose={() => setSelectedAppointmentId(null)}
              onEdit={openEditForm}
              onRebook={handleRebook}
              onStatusChange={handleStatusChange}
              onCancelAppointment={handleCancelAppointment}
            />
          ) : (
            <MonthView
              selectedDate={selectedDate}
              appointments={appointments}
              selectedAppointmentId={selectedAppointmentId}
              compact
              onChangeDate={(d) => {
                setSelectedDate(d);
                if (activeTab !== 'agenda') setActiveTab('agenda');
              }}
              onSelectAppointment={(a) => setSelectedAppointmentId(a.id)}
            />
          )}
        </aside>
      </div>

      {/* Mobile Dedicated Non-Overlapping CTA Bar (+ Nueva cita) */}
      {activeTab === 'agenda' && !searchOpen && (
        <div
          className="lg:hidden shrink-0 px-4 py-2.5 border-t"
          style={{
            backgroundColor: 'var(--bg-canvas)',
            borderColor: 'var(--border-subtle)',
          }}
        >
          <button
            type="button"
            onClick={() => openCreateForm(selectedDate)}
            className="g-btn-primary w-full rounded-[14px] flex items-center justify-center gap-2 text-[16px] cursor-pointer active:scale-[0.99]"
          >
            <Plus className="w-5 h-5" />
            <span>Nueva cita</span>
          </button>
        </div>
      )}

      {/* Mobile Bottom Nav (4 tabs) */}
      <BottomNav
        activeTab={activeTab}
        onChangeTab={(tab) => {
          setActiveTab(tab);
          setSearchOpen(false);
        }}
      />

      {/* Mobile Appointment Detail Bottom Sheet */}
      <AppointmentDetailSheet
        appointment={selectedAppointment}
        onClose={() => setSelectedAppointmentId(null)}
        onEdit={openEditForm}
        onRebook={handleRebook}
        onStatusChange={handleStatusChange}
        onCancelAppointment={handleCancelAppointment}
      />

      {/* Create / Edit Appointment Modal/Sheet */}
      <AppointmentFormSheet
        open={formOpen}
        defaultDate={formDefaultDate}
        editingAppointment={editingAppointment}
        prefillClient={prefillClient}
        prefillService={prefillService}
        clients={clients}
        services={services}
        onSaveService={handleSaveService}
        existingAppointments={appointments}
        onClose={() => setFormOpen(false)}
        onSave={handleSaveAppointment}
      />

      {/* Install Guide Modal */}
      <InstallGuideModal
        open={guideOpen}
        isDemoMode={isDemoMode}
        username={user.username}
        onClose={() => setGuideOpen(false)}
        onLogout={handleLogout}
      />
        </motion.div>
      )}
    </AnimatePresence>
  );
}

export default function App() {
  return (
    <MotionConfig reducedMotion="user">
      <ThemeProvider>
        <AuthProvider>
          <AgendaShell />
        </AuthProvider>
      </ThemeProvider>
    </MotionConfig>
  );
}
