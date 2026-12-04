# AGENTS.md — Mi Agenda (Salón de Belleza)

## 1. Contexto del Producto y Restricciones Clave

**Mi Agenda** es una aplicación web instalable en iPhone (PWA) creada para que una estilista (usuaria adulta mayor) gestione sus citas y clientas sin fricción, reemplazando las notas sueltas del teléfono.

### Principios de Producto (No Negociables)
- **Simplicidad radical**: cero configuraciones complejas, cero menús ocultos. Toda acción frecuente debe resolverse en 1 o 2 toques.
- **Accesibilidad en iPhone / iOS Safari**:
  - Todo `<input>`, `<textarea>` y `<select>` debe usar al menos `17px` (`text-[17px]`) para evitar el auto-zoom de Safari al enfocar.
  - Todo botón o elemento interactivo debe tener un área táctil mínima de `48px` (`min-h-[48px]`).
  - Horarios mostrados siempre en formato 12h AM/PM en español (`10:00 a. m.`, `2:30 p. m.`), manteniendo `HH:MM` (24h) solo internamente.
  - Acciones destructivas (eliminar cita o clienta) siempre requieren confirmación explícita en 2 pasos en pantalla.
  - Mensajes de UI y errores al usuario en **español claro y cálido**.
- **Identidad visual**: Paleta **Perla (`#FAF8FC`), Lavanda Suave (`#F2EBFA`) y Ciruela (`#5B3272`)** con tipografías `Playfair Display` (títulos) y `Plus Jakarta Sans` (UI/números tabulares).
- **Costo mínimo (`~$0/mes`)**:
  - Frontend estático en **Cloudflare Pages** (ancho de banda gratuito).
  - Backend serverless en **AWS Lambda (`provided.al2023`, `arm64`, 128 MB) + API Gateway HTTP API + DynamoDB `PAY_PER_REQUEST`**.
  - Evitar servicios fijos por hora/mes (NAT Gateway, RDS, EC2, DynamoDB Provisioned, REST API v1).

---

## 2. Mapa del Repositorio

```text
/home/llstiven/projects/citas/
├── AGENTS.md                        # Este documento (reglas y arquitectura)
├── README.md                        # Guía de DevContainer, AWS IAM, SAM y Cloudflare
├── .devcontainer/                   # Entorno Docker reproducible (Rust, cargo-lambda, Node 22, AWS/SAM CLI, Wrangler)
├── backend/
│   ├── Cargo.toml                   # Crate `mi-agenda-backend` (binario `bootstrap`)
│   ├── template.yaml                # Infraestructura AWS SAM (DynamoDB + HTTP API + Lambda)
│   └── src/
│       ├── main.rs                  # Bootstrap del runtime Lambda e inyección de dependencias
│       ├── models.rs                # Entidades de dominio, DTOs, validaciones y AppErro
│       ├── auth.rs                  # Verificación de PIN (SHA-256) y tokens HMAC-SHA256 (365 días)
│       ├── repo.rs                  # Trait `SalonRepository` + `DynamoSalonRepository` (Single-Table)
│       └── handler.rs               # Enrutamiento HTTP, CORS, auth y tests unitarios
└── frontend/
    ├── public/                      # `manifest.webmanifest`, `_redirects` (SPA), íconos PWA
    └── src/
        ├── App.tsx                  # Orquestación principal, tabs, sheets y estado
        ├── context/AuthContext.tsx  # Sesión persistida en `localStorage` y bloqueo por PIN
        ├── types/index.ts           # Tipos TS alineados al contrato JSON del backend
        ├── constants/services.ts    # Catálogo inicial de servicios y franjas horarias rápidas
        ├── utils/
        │   ├── dates.ts             # Utilidades locales de fecha/hora (SIN conversiones UTC)
        │   └── whatsapp.ts          # Generadores `wa.me` y `tel:`
        ├── api/
        │   ├── client.ts            # Selector automático HTTP vs Demo local (`VITE_API_URL`)
        │   ├── httpAdapter.ts       # Adaptador HTTP hacia AWS API Gateway
        │   └── localAdapter.ts      # Adaptador offline/demo en `localStorage`
        └── components/              # Vistas (Day/Week/Month/Clients) y Bottom Sheets
```

---

## 3. Arquitectura y Guía de Escalabilidad

El proyecto debe poder crecer (ej. precios y caja diaria, duración de citas, servicios personalizables, recordatorios programados o múltiples estilistas) **sin reescribir el núcleo**.

### A. Backend Rust (Arquitectura Hexagonal / Ports & Adapters)
- **Separación estricta de responsabilidades**:
  1. `handler` (Transporte HTTP): parsea request, verifica auth, delega y mapea `AppError` a HTTP status + JSON. **Nunca** construye `AttributeValue` ni queries de DynamoDB.
  2. `models` (Dominio y Validación): define structs, invariantes, normalizaciones y errores de negocio.
  3. `repo` (Puerto `SalonRepository` + Adaptador `DynamoSalonRepository`): única capa que conoce DynamoDB.
- **Cuándo introducir una capa `services/`**:
  - Hoy el CRUD es directo (`handler -> repo`). En cuanto una operación coordine múltiples reglas de negocio, múltiples entidades o integraciones externas (ej. cálculo de ingresos, detección de traslapes horarios, notificaciones programadas), extraer un módulo `src/services/<dominio>.rs` que reciba `&dyn SalonRepository` o genérico `R: SalonRepository`.
- **Cuándo dividir `handler.rs`**:
  - Si `handler.rs` supera ~350–400 líneas de lógica de rutas (sin contar `#[cfg(test)]`), dividir en `src/routes/appointments.rs`, `src/routes/clients.rs`, etc.
- **DynamoDB Single-Table (`SalonCitasTable`)**:
  - Claves actuales:
    - Citas: `PK = "APPT"`, `SK = "ID#<id>"`, `GSI1PK = "APPT"`, `GSI1SK = "DATE#<YYYY-MM-DD>#TIME#<HH:MM>#ID#<id>"`.
    - Clientas: `PK = "CLIENT"`, `SK = "ID#<id>"`.
  - **Regla de crecimiento**: nunca usar `Scan`. Toda nueva entidad (ej. `SERVICE`, `PAYMENT`, `SETTINGS`) debe documentar primero sus *Access Patterns* usando `PK`/`SK` y, solo si hace falta un nuevo ordenamiento, reutilizar `GSI1` antes de agregar otro GSI (cada GSI duplica escrituras/almacenamiento).

### B. Frontend React + TypeScript
- **Contrato único (`SalonApi`)**: toda vista o hook consume `api` desde `src/api/client.ts`. Nunca hacer `fetch` directo desde componentes UI ni acoplar pantallas a `localStorage`.
- **Parity entre adaptadores**: cualquier endpoint nuevo en `httpAdapter.ts` debe implementarse también en `localAdapter.ts` para conservar el modo demo funcional.
- **Crecimiento por dominio**: si aparecen nuevos módulos grandes (ej. Finanzas, Catálogo editable, Ajustes), migrar a `src/features/<modulo>/` manteniendo en `src/utils/` solo utilidades puras transversales.
- **Sincronización de Contrato**: `backend/src/models.rs` (`#[serde(rename_all = "camelCase")]`) y `frontend/src/types/index.ts` son la fuente de verdad compartida; cualquier cambio de campo debe reflejarse en ambos lados en el mismo cambio.

---

## 4. Reglas de Código Limpio

### Generales
- **Nombres e idioma**: identificadores de código, tipos, rutas y símbolos en **inglés**; textos visibles al usuario y mensajes de error de negocio en **español**.
- **Funciones pequeñas y salida temprana (*early return*)**: evitar anidamientos profundos; extraer helpers reutilizables en lugar de duplicar lógica entre vistas o endpoints.
- **Cero código muerto**: no dejar variables comentadas, imports sin usar, `console.log` de depuración ni dependencias innecesarias.

### Backend (Rust)
- **Cero `.unwrap()` / `.expect()` en flujo de requests**: todo error potencial debe propagarse con `?` hacia `AppError::{Validation, NotFound, Internal}`. (Solo aceptable en tests o constantes estáticas probadas).
- **Validación en la frontera**: validar fechas (`YYYY-MM-DD`), horas (`HH:MM`), strings vacíos (`.trim()`) y límites antes de tocar el repositorio.
- **Seguridad**:
  - Comparar secretos/PINs siempre en tiempo constante (`subtle::ConstantTimeEq`).
  - Nunca registrar en `tracing` tokens, PINs, secretos ni datos personales completos de clientas.
- **Calidad automática**: el código debe compilar limpio con `cargo fmt --check` y `cargo clippy --all-targets -- -D warnings`.

### Frontend (React + TypeScript)
- **TypeScript estricto**: `strict: true`, prohibido `any` y aserciones `as` inseguras sin validación previa.
- **Trampa crítica de fechas (Timezone Safety)**:
  - **PROHIBIDO** usar `new Date("YYYY-MM-DD")` o `date.toISOString().slice(0, 10)` para lógica de agenda: en zonas horarias negativas (ej. UTC-5) desplaza el día.
  - Usar siempre los helpers locales de `src/utils/dates.ts` (`parseLocalDate`, `formatLocalDateISO`, `addDaysISO`, `addMonthsISO`).
- **Separación Lógica vs Presentación**: cálculos de fechas, formateo de teléfonos/WhatsApp y normalizaciones viven en funciones puras en `src/utils/`, nunca dentro del JSX.

---

## 5. Patrones de Diseño (Pragmatismo Primero)

Aplicar patrones solo cuando resuelvan un problema real de acoplamiento, testabilidad o crecimiento:
1. **Repository + Dependency Injection (`SalonRepository`)**: permite probar toda la lógica HTTP/negocio en memoria (`InMemorySalonRepository`) sin tocar AWS DynamoDB.
2. **Adapter Pattern (`SalonApi` -> `httpAdapter` / `localAdapter`)**: desacopla la UI del backend remoto vs modo demo local.
3. **Single-Table Design (DynamoDB)**: agrupa entidades heterogéneas en una sola tabla con costo mínimo y consultas cronológicas `O(log N)` por rango en `GSI1`.
4. **Presentational Sheets + Controlled Callbacks**: los modales/sheets reciben estado e invocan callbacks asíncronos; la fuente de verdad de datos permanece centralizada en la capa contenedora o hooks de dominio.

> **Regla anti-sobreingeniería**: NO crear fábricas abstractas, stores globales complejos (Redux) ni jerarquías de traits innecesarias para features simples mientras React state/context + módulos puros resuelvan el problema con claridad.

---

## 6. Estándar de Testing (Alto Valor, Casos Borde — Cero Tests Inservibles)

**Regla de oro**: cada nueva funcionalidad o corrección de bug debe incluir pruebas automatizadas enfocadas en **reglas de negocio, invariantes y casos borde reales**.

### Qué SÍ se debe probar siempre
- **Autorización y seguridad**: rutas protegidas sin token, token manipulado/malformado, token expirado, PIN incorrecto vs correcto.
- **Validación y límites de entrada**: strings vacíos o solo espacios, JSON malformado, fechas imposibles (`2026-02-30`, `2025-02-29` vs bisiesto `2024-02-29`), horas fuera de rango (`25:00`, `12:60`), lista de servicios vacía.
- **Transiciones y estado**: reagendar cita a otro día/hora y verificar que entra/sale correctamente del filtro por rango; cambios de estado (`pending` → `completed` → `pending`); operaciones sobre IDs inexistentes (`404`).
- **Normalización y deduplicación**: nombres con/sin tildes y mayúsculas (`María José` vs `Maria Jose`), espacios múltiples, teléfonos con formatos variados (`+57 300...`, `300 123 4567`, menos de 7 dígitos).
- **Lógica temporal en frontend** (`dates.ts`, `whatsapp.ts`): cambio de mes (`31 ene + 1 mes -> 28/29 feb`), cambio de año (`31 dic -> 1 ene`), semanas cruzando mes/año, formato `00:00` (`12:00 a. m.`) y `12:00` (`12:00 p. m.`).
- **Tests de regresión**: todo bug corregido debe quedar cubierto por un test que reproduzca exactamente la falla original.

### Qué NO hacer (Tests Inservibles Prohibidos)
- Prohibido escribir tests que solo prueben trivialidades (`1 == 1`, getters simples sin lógica, o que un enum serializa su propio nombre sin invariante detrás).
- Prohibido duplicar tests idénticos variando solo un nombre de ejemplo sin cambiar el caso borde.
- Prohibido probar implementación interna frágil (ej. clases CSS exactas de Tailwind o cantidad de nodos DOM decorativos) en lugar del comportamiento observable.
- Prohibido hacer mocks que reimplementen la misma lógica que se pretende probar; en Rust usar `InMemorySalonRepository` sobre `route_request` para probar flujo real extremo a extremo del handler.

---

## 7. Flujo de Verificación Obligatorio (DevContainer)

Todo cambio en el proyecto debe verificarse dentro del DevContainer (`mi-agenda-devcontainer`, en `/home/llstiven/projects/citas`) antes de darse por terminado:

- **Backend (Rust)**:
  ```bash
  cd /workspace/backend
  cargo fmt --check
  cargo clippy --all-targets -- -D warnings
  cargo test
  ```
  Si se modificaron dependencias en `Cargo.toml`, `template.yaml` o configuración de runtime, verificar también la compilación ARM64:
  ```bash
  cargo lambda build --release --arm64
  ```
- **Frontend (TypeScript + Vite)**:
  ```bash
  cd /workspace/frontend
  npm run build   # Ejecuta `tsc --noEmit && vite build`
  ```
  *(Si se agregan tests unitarios de utilidades en `frontend/src/utils/`, ejecutarlos también con Vitest o `node --test` en el mismo paso de verificación).*
