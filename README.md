# Mi Agenda — App de Citas para Salones de Belleza

Aplicación web instalable (PWA) **responsive para móvil (iPhone/Android) y escritorio**, diseñada para que cada estilista gestione sus **citas y clientes** de forma simple y privada, con cuentas independientes y costo operativo mínimo (**~\$0.00 USD/mes**).

<p align="center">
  <img src="docs/media/demo-mi-agenda.gif" alt="Demo de Mi Agenda: entrar, crear una cita y ver la agenda por día, semana, mes y clientes" width="320">
</p>

<p align="center"><sub>Crear una cita en el celular y verla en la agenda (modo demo). Para regenerar el GIF: <code>just demo-gif</code>.</sub></p>

---

## Características principales

- **Multi-usuario con aislamiento estricto**: cada persona crea su cuenta (`usuario` + PIN de 4 a 6 dígitos) y solo puede ver y gestionar sus propias citas y clientes.
- **Sesión de larga duración**: la sesión se mantiene abierta por **365 días** en cada dispositivo.
- **Prevención de solapamientos**: exige al menos **1 hora entre citas activas** (con confirmación explícita si decides permitir un empalme).
- **Diseño adaptable y PWA**: navegación táctil inferior en móvil, panel en columnas en escritorio y tema claro/oscuro personalizable.
- **Stack serverless económico**:
  - **Frontend**: React 19 + TypeScript + Vite 6 + Tailwind CSS v4 + Framer Motion (**Cloudflare Pages**).
  - **Backend**: **Rust** (`provided.al2023`, `arm64`, 128 MB) en **AWS Lambda + API Gateway HTTP API + DynamoDB `PAY_PER_REQUEST`**.

---

## Inicio rápido (modo demo local sin AWS)

1. Abre el proyecto en VS Code y ejecuta **Reopen in Container** (DevContainer con Rust, Node 22, AWS/SAM CLI, Wrangler y `just`).
2. Levanta el frontend en modo demo (`usuario: demo`, `PIN: 1234`):
   ```bash
   just dev
   ```
3. Valida seguridad, tests del backend y compilación del frontend antes de subir cambios:
   ```bash
   just validate
   ```

---

## Documentación y Guías Paso a Paso

Toda la documentación está organizada por tema en la carpeta [`docs/`](docs/):

| Guía | Qué encontrarás aquí |
| :--- | :--- |
| **[1. Arquitectura del Proyecto](docs/arquitectura.md)** | Diagrama general, backend hexagonal en Rust (`handler` / `services` / `repo`), tabla única en DynamoDB, frontend PWA y cómo se guardan los datos en celular y computador. |
| **[2. Desarrollo Local y Calidad](docs/desarrollo-local.md)** | Configuración del DevContainer, instalación manual, comandos `just`, Git hooks (`pre-commit` / `pre-push`), seguridad y actualización de dependencias. |
| **[3. Despliegue del Backend en AWS](docs/despliegue-aws.md)** | Creación del usuario IAM, generación de `TOKEN_SECRET`, despliegue con AWS SAM, cómo obtener tu `ApiUrl` y consulta de logs. |
| **[4. Despliegue del Frontend en Cloudflare Pages](docs/despliegue-cloudflare.md)** | Publicación manual con Wrangler CLI o subida de archivos estáticos, configuración de CORS e instalación como PWA en iPhone y Android. |
| **[5. Despliegue Automático (CI/CD GitHub Actions)](docs/cicd-github-actions.md)** | Guía completa paso a paso para que cada `git push` despliegue automáticamente `frontend/**` en Cloudflare Pages y `backend/**` en AWS SAM, incluyendo cómo crear el `Account API token` y configurar Secrets/Variables en GitHub. |

---

## Estructura rápida del repositorio

```text
./
├── README.md                  # Portada, inicio rápido e índice de documentación
├── AGENTS.md                  # Convenciones de arquitectura y calidad del proyecto
├── justfile                   # Recetas frecuentes (dev, validate, back-build, deploy)
├── docs/                      # Guías paso a paso (arquitectura, local, AWS, Cloudflare, CI/CD)
├── backend/                   # Backend serverless en Rust (AWS SAM + Lambda + DynamoDB)
├── frontend/                  # Frontend PWA en React + TypeScript + Vite
├── scripts/validate-repo.sh   # Validación integral de seguridad, tests y build
├── .githooks/                 # Hooks versionados (pre-commit y pre-push)
└── .github/workflows/         # CI y despliegue automático por carpeta (frontend/backend)
```
