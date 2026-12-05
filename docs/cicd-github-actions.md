# Despliegue Automático (CI/CD con GitHub Actions)

Guía paso a paso para que cada `git push` a `main` o `master` despliegue automáticamente solo la parte que cambió:

- **Cambios en el código del frontend** (`frontend/**`, excepto `*.test.ts(x)`, `*.md` y `.env.example`) → ejecuta [.github/workflows/deploy-frontend.yml](../.github/workflows/deploy-frontend.yml): valida secretos/antipatrones, compila React + TypeScript, crea la Page si no existe y despliega en **Cloudflare Pages**.
- **Cambios en el código o la infraestructura del backend** (`backend/src/**`, `Cargo.toml`, `Cargo.lock`, `template.yaml`) → ejecuta [.github/workflows/deploy-backend.yml](../.github/workflows/deploy-backend.yml): valida `cargo fmt`, `clippy`, `cargo test`, compila Lambda `arm64` con Zig + `cargo-lambda` y despliega en **AWS SAM**.
- **Cambios en ambas partes** → despliega ambos en paralelo.
- **Cambios que no son código desplegable** (`README.md`, `docs/`, GIF/imágenes de documentación, `AGENTS.md`, `scripts/`, `.devcontainer/`, solo tests) → **no despliega nada**.
- **CI** ([.github/workflows/ci.yml](../.github/workflows/ci.yml)) siempre corre el escaneo de secretos (es rápido y también protege la documentación), pero los jobs de Rust y de frontend solo corren si cambió código de esa parte (o el propio `ci.yml`). Los jobs omitidos cuentan como exitosos, así que no bloquean PRs aunque CI sea un check obligatorio.
- Ambos workflows también pueden ejecutarse manualmente en cualquier momento desde **GitHub → Actions → Run workflow**.

---

## Paso 1 — Obtener credenciales de Cloudflare (solo una vez)

1. **Obtener tu `CLOUDFLARE_ACCOUNT_ID`**:
   - Entra al [Dashboard de Cloudflare](https://dash.cloudflare.com/) → menú lateral **Workers & Pages**.
   - En el panel derecho (**Account details**), copia el valor de **Account ID**.
2. **Crear tu `CLOUDFLARE_API_TOKEN`**:
   - En el menú de configuración de Cloudflare, ve a **Account settings** → **Account API tokens** → **Create Token** *(alternativa: **User settings** → **API credentials** → **API Tokens**, o directo en `https://dash.cloudflare.com/profile/api-tokens`)*.
   - Configura estos campos exactos:
     - **Token name**: `glowup` (o `mi-agenda-pages-deploy`).
     - **Permission policies**: haz clic en **`+ Start from scratch` (`Custom`)** y agrega el permiso **Account → Cloudflare Pages → Edit** *(si aparece como `Pages Write`, elige ese)*.
     - **Token expiration**: deja **`No expiration`** *(o `1 year` si prefieres rotarlo anualmente)*.
     - **Client IP address filtering**: déjalo **vacío** *(GitHub Actions usa IPs dinámicas; filtrar por IP bloquearía los despliegues)*.
     - **Account Resources** *(solo si creas User API token)*: **Include → Specific account** → selecciona tu cuenta.
   - Haz clic en **Continue to summary** → **Create Token** y copia el token generado inmediatamente *(solo se muestra una vez)*.

---

## Paso 2 — Obtener credenciales de AWS y secreto de sesión (solo una vez)

1. Si aún no tienes tu usuario IAM de despliegue, sigue el **Paso 1** de [Despliegue del Backend en AWS](despliegue-aws.md) para obtener **`AWS_ACCESS_KEY_ID`** y **`AWS_SECRET_ACCESS_KEY`**.
2. Genera tu secreto **`TOKEN_SECRET`**:
   ```bash
   openssl rand -hex 32
   ```

---

## Paso 3 — Configurar Environment `prod` (Secrets y Variables) en GitHub

Ve a tu repositorio en GitHub → **Settings** → **Environments** → **New environment** → crea el ambiente **`prod`** (ambos workflows usan `environment: prod` para aislar credenciales de producción).

Dentro de **Settings → Environments → `prod`** (o en **Settings → Secrets and variables → Actions** filtrando por el environment `prod`):

### 3.1 `Environment secrets` → `Add environment secret`
Crea estos **8 secretos**:

| Nombre | Qué pegar | Usado por |
| :--- | :--- | :--- |
| `CLOUDFLARE_API_TOKEN` | El API Token creado en el Paso 1 | Frontend |
| `CLOUDFLARE_ACCOUNT_ID` | Tu Account ID de Cloudflare del Paso 1 | Frontend |
| `VITE_API_URL` | URL pública del API Gateway sin `/` al final *(ver Paso 4; si se omite queda en modo demo local)* | Frontend |
| `AWS_ACCESS_KEY_ID` | Access Key ID del usuario IAM `mi-agenda-deployer` | Backend |
| `AWS_SECRET_ACCESS_KEY` | Secret Access Key del usuario IAM `mi-agenda-deployer` | Backend |
| `TOKEN_SECRET` | La cadena aleatoria generada con `openssl rand -hex 32` | Backend |
| `GMAIL_USER` | Dirección de Gmail que envía los códigos de recuperación (ej. `tucorreo@gmail.com`) | Backend |
| `GMAIL_APP_PASSWORD` | Contraseña de aplicación de Google de 16 caracteres ([cómo crearla](despliegue-aws.md#cómo-crear-la-contraseña-de-aplicación-de-gmail-sin-dominio-propio-0)) | Backend |

### 3.2 `Environment variables` → `Add environment variable`
Crea las variables que quieras personalizar *(si las omites, usan el valor por defecto)*:

| Nombre | Valor / Ejemplo | Por defecto si se omite |
| :--- | :--- | :--- |
| `CF_PAGES_PROJECT` | Nombre del proyecto en Cloudflare Pages (ej. `glowup`) | `glowup` |
| `VITE_DEFAULT_COUNTRY_CODE` | Indicativo de país para enlaces de WhatsApp (ej. `57`, `52`, `34`) | `57` |
| `VITE_SALON_NAME` | Título por defecto en la pantalla de acceso | `Mi Agenda` |
| `AWS_REGION` | Región de AWS donde se despliega el backend | `us-east-1` |
| `SAM_STACK_NAME` | Nombre del stack en CloudFormation / AWS SAM | `mi-agenda-salon` |
| `ALLOWED_ORIGIN` | URL final de producción en Cloudflare Pages (ej. `https://glowup.pages.dev`) | `*` |

---

## Paso 4 — Primer despliegue completo (orden recomendado)

1. **Desplegar primero el backend en AWS**:
   - En GitHub, ve a **Actions** → **Deploy · Backend (AWS SAM + Lambda ARM64)** → **Run workflow** *(si ya desplegaste el backend antes, puedes saltar a consultar `ApiUrl` en [Despliegue en AWS](despliegue-aws.md#paso-4--obtener-tu-apiurl-url-pública-del-api-gateway))*.
   - Al terminar en verde, abre el paso **Desplegar stack en AWS** y copia la salida **`ApiUrl`** (ej. `https://abc123.execute-api.us-east-1.amazonaws.com`).
2. **Guardar `VITE_API_URL` en Environment secrets (`prod`)**:
   - Ve a **Settings → Environments → `prod` → Add environment secret**.
   - Nombre: `VITE_API_URL` — Valor: pega la **`ApiUrl`** sin `/` al final.
3. **Crear y desplegar el frontend en Cloudflare Pages (automático)**:
   - **No necesitas crear la Page manualmente en Cloudflare**: el workflow la crea automáticamente la primera vez con el nombre de `CF_PAGES_PROJECT` (por defecto `glowup`).
   - Ve a **Actions** → **Deploy · Frontend (Cloudflare Pages)** → **Run workflow**.
   - Al terminar en verde, abre el paso **Desplegar en Cloudflare Pages** y copia tu URL pública (ej. `https://glowup.pages.dev`).
4. **Restringir CORS en producción (recomendado)**:
   - Ve a **Settings → Environments → `prod` → Add environment variable**.
   - Nombre: `ALLOWED_ORIGIN` — Valor: tu URL exacta de Cloudflare Pages (ej. `https://glowup.pages.dev`, sin `/` al final).
   - Vuelve a ejecutar **Actions → Deploy · Backend (AWS SAM + Lambda ARM64) → Run workflow**.

---

## Paso 5 — Uso diario (flujo automático)

1. Verifica localmente antes de subir (o deja que el hook `pre-push` lo haga):
   ```bash
   just validate
   ```
2. Haz `commit` y `push` a `main` o `master`:
   ```bash
   git add .
   git commit -m "tu mensaje de cambio"
   git push
   ```
3. GitHub Actions desplegará únicamente la parte modificada (`frontend/**`, `backend/**` o ambas).
