# Arquitectura de Mi Agenda

**Mi Agenda** sigue una arquitectura **serverless full-stack de costo mínimo (~\$0/mes)** con aislamiento estricto **multi-tenant**, diseñada para escalar en funcionalidades sin reescribir el núcleo.

---

## 1. Vista general e infraestructura

```text
Usuario (PWA móvil / escritorio)
  │
  ├──► Cloudflare Pages (HTML/JS/CSS estáticos + SPA _redirects)
  │       │
  │       ├── Si existe VITE_API_URL ──► HTTP Adapter (Bearer token)
  │       └── Sin VITE_API_URL       ──► Local Adapter (modo demo en localStorage)
  │
  └──► AWS API Gateway (HTTP API v2 + CORS)
          │
          ▼
       AWS Lambda (Rust `bootstrap`, arm64, provided.al2023, 128 MB)
          │
          ▼
       Amazon DynamoDB (`SalonCitasTable`, PAY_PER_REQUEST, Single-Table + GSI1)
```

Toda la infraestructura AWS está definida como código en [backend/template.yaml](../backend/template.yaml), evitando recursos con costo fijo por hora (como RDS, NAT Gateway o EC2).

---

## 2. Backend en Rust (Arquitectura Hexagonal / Ports & Adapters)

El crate `mi-agenda-backend` ([backend/Cargo.toml](../backend/Cargo.toml)) separa transporte HTTP, reglas de negocio, dominio y persistencia:

| Módulo | Responsabilidad |
| :--- | :--- |
| [backend/src/lib.rs](../backend/src/lib.rs) | Expone los módulos públicos para el binario `bootstrap` y los tests de integración. |
| [backend/src/main.rs](../backend/src/main.rs) | Bootstrap del runtime Lambda (`lambda_http`), carga de variables de entorno e inyección de dependencias. |
| [backend/src/handler/](../backend/src/handler/mod.rs) | Transporte HTTP (`route_request`), CORS, extracción de `Bearer` token, despacho de rutas y mapeo de `AppError` a HTTP (`400/401/404/409/500`). |
| [backend/src/services/](../backend/src/services/mod.rs) | Lógica de negocio (`SalonService<R: SalonRepository>`): regla de 1 hora entre citas activas (`allowOverlap`), *upsert*/deduplicación de clientes, ordenamiento y validación de existencia (`404`). |
| [backend/src/models.rs](../backend/src/models.rs) | Entidades (`Appointment`, `Client`, `UserAccount`, `PublicUser`), DTOs en `camelCase`, validaciones de fecha/hora/PIN y `AppError`. |
| [backend/src/auth.rs](../backend/src/auth.rs) | Hash de PIN con **PBKDF2-HMAC-SHA256** (60 000 iteraciones + salt aleatorio de 128 bits, comparación en tiempo constante con `subtle::ConstantTimeEq`) y tokens stateless **HMAC-SHA256** con vigencia de 365 días. |
| [backend/src/mailer.rs](../backend/src/mailer.rs) | Puerto `EmailSender` y adaptador `GmailEmailSender` (SMTP de Gmail con contraseña de aplicación, vía `lettre`) para enviar los códigos de recuperación de cuenta. |
| [backend/src/repo.rs](../backend/src/repo.rs) | Puerto `SalonRepository` (CRUD puro) y adaptador `DynamoSalonRepository` (única capa que conoce DynamoDB). |

### Tests de integración por dominio (`backend/tests/`)
Al depender del trait `SalonRepository`, los tests ejecutan el flujo real `handler -> services -> InMemorySalonRepository` sin tocar AWS y sin duplicar reglas de negocio:
- [backend/tests/common/mod.rs](../backend/tests/common/mod.rs): repositorio CRUD en memoria y helper `TestApp`.
- [backend/tests/auth.rs](../backend/tests/auth.rs): `/health`, registro, login y validación/expiración de tokens.
- [backend/tests/appointments.rs](../backend/tests/appointments.rs): ciclo de vida de citas, deduplicación de clientes, solapamiento de 1 hora y `allowOverlap`.
- [backend/tests/isolation.rs](../backend/tests/isolation.rs): aislamiento estricto multi-usuario.

---

## 3. Base de datos (DynamoDB Single-Table Multi-Tenant)

Toda la aplicación utiliza **una sola tabla** (`SalonCitasTable`, `PAY_PER_REQUEST`) sin operaciones `Scan`. El aislamiento entre usuarios se aplica en la clave de partición (`PK`) con el `user_id` extraído del token firmado:

| Entidad (`entityType`) | `PK` | `SK` | Índice `GSI1` |
| :--- | :--- | :--- | :--- |
| **`USER`** | `USER` | `USERNAME#<usuario>` | — *(escritura atómica con `attribute_not_exists(PK)`)* |
| **`APPOINTMENT`** | `USER#<user_id>#APPT` | `ID#<id>` | `GSI1PK`: `USER#<user_id>#APPT`<br>`GSI1SK`: `DATE#<YYYY-MM-DD>#TIME#<HH:MM>#ID#<id>` |
| **`CLIENT`** | `USER#<user_id>#CLIENT` | `ID#<id>` | — |
| **`SERVICE`** | `USER#<user_id>#SERVICE` | `ID#<id>` | — *(catálogo de servicios y tarifas en COP, propio de cada usuario)* |

- **`GSI1`** permite consultar citas por rango de fechas en orden cronológico (`Query` con `BETWEEN`).
- Para agregar nuevas entidades por usuario en el futuro (gastos, bloqueos), basta con usar nuevos prefijos `USER#<user_id>#<ENTIDAD>` reutilizando `GSI1` cuando requieran orden por fecha.

---

## 4. Frontend PWA (React 19 + TypeScript + Adapter Pattern)

- **Contrato único (`SalonApi`)**: [frontend/src/types/index.ts](../frontend/src/types/index.ts) refleja 1:1 el JSON `camelCase` de [backend/src/models.rs](../backend/src/models.rs).
- **Selección automática de adaptador** ([frontend/src/api/client.ts](../frontend/src/api/client.ts)):
  - [httpAdapter.ts](../frontend/src/api/httpAdapter.ts): consume AWS API Gateway cuando `VITE_API_URL` está configurada.
  - [localAdapter.ts](../frontend/src/api/localAdapter.ts): implementa el mismo contrato en `localStorage` para desarrollo y modo demo sin AWS.
- **Contextos y vistas**:
  - [AuthContext.tsx](../frontend/src/context/AuthContext.tsx): sesión persistida (365 días).
  - [ThemeContext.tsx](../frontend/src/context/ThemeContext.tsx): tema (`light` / `dark` / `system`), acento de color y nombre local del salón.
  - [App.tsx](../frontend/src/App.tsx): orquestador principal que coordina vistas (`DayView`, `WeekView`, `MonthView`, `ClientsView`, `IncomeView`, `SettingsView`) y modales/sheets (`AppointmentFormSheet`, `AppointmentDetailSheet`).
- **Utilidades puras**:
  - [dates.ts](../frontend/src/utils/dates.ts): manejo de fechas en hora local sin conversiones UTC para evitar desfases de día.
  - [whatsapp.ts](../frontend/src/utils/whatsapp.ts): enlaces `wa.me` y `tel:`.
  - [pricing.ts](../frontend/src/utils/pricing.ts): formato COP, suma de tarifas sugeridas del catálogo y búsqueda de servicios sin tildes ni mayúsculas.

---

## 5. Cómo se guarda la información (celular y computador)

| Dato | En producción (con `VITE_API_URL`) | En modo demo (sin `VITE_API_URL`) | ¿Sincroniza entre dispositivos? |
| :--- | :--- | :--- | :---: |
| **Cuenta, citas y clientes** | Amazon DynamoDB (nube AWS) | `localStorage` (`mi_agenda_demo_multi_v2`) | **Sí** en producción / **No** en demo |
| **Sesión activa (token 365 días)** | `localStorage` del navegador | `localStorage` del navegador | **No** (independiente por dispositivo) |
| **Tema, acento y nombre local** | `localStorage` del navegador | `localStorage` del navegador | **No** (preferencia por dispositivo) |

> En producción, la app detecta pérdida de conexión (`navigator.onLine`), pero no cuenta con cola de escritura offline: requiere internet para leer o guardar cambios en DynamoDB.
