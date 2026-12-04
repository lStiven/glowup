# Mi Agenda — App de Citas para Salones de Belleza

Aplicación web instalable (PWA) **responsive para móvil (iPhone/Android) y escritorio**, diseñada para que cada estilista gestione sus **citas y clientas** de forma simple y privada, con estética **Perla, Lavanda Suave y Ciruela**.

### Características principales
- **Multi-usuario con aislamiento estricto**: cada estilista crea su propia cuenta (`usuario` + PIN numérico de 4 a 6 dígitos) y **solo puede ver y gestionar sus propias citas y clientas**.
- **Sesión de larga duración**: la sesión se recuerda automáticamente por **365 días** para evitar tener que iniciar sesión cada día.
- **Prevención interactiva de solapamientos**: exige al menos **1 hora entre citas activas**, marca horarios ocupados en tiempo real y sugiere el siguiente espacio disponible en 1 toque.
- **Diseño adaptable**: navegación táctil inferior en móvil y barra superior con vistas en columnas en escritorio.
- **Costo mínimo (~\$0.00 USD/mes)**:
  - **Frontend**: React + TypeScript + Vite + Tailwind CSS + Framer Motion (despliegue gratuito en **Cloudflare Pages**).
  - **Backend**: **Rust** (`provided.al2023`, `arm64`, 128 MB) con AWS SAM + API Gateway HTTP API + DynamoDB On-Demand (`PAY_PER_REQUEST`).

---

## 1. Entorno de Desarrollo (DevContainer + `just`)

El proyecto incluye un **DevContainer** ([.devcontainer/devcontainer.json](.devcontainer/devcontainer.json)) con **Rust, `cargo-lambda` + Zig, Node.js 22, AWS CLI v2, AWS SAM CLI, Wrangler y `just`** preinstalados. Al abrir el contenedor, `.devcontainer/post-create.sh` instala automáticamente las dependencias del frontend (`npm install`), descarga los crates de Rust (`cargo fetch`) y configura los Git hooks si el repositorio está inicializado.

1. Abre la carpeta del proyecto en VS Code (o tu editor compatible con DevContainers).
2. Ejecuta **Reopen in Container** (*Volver a abrir en contenedor*).
3. Ejecuta `just` en la terminal para ver todos los comandos disponibles:

```bash
# Ver todas las recetas disponibles
just

# Levantar frontend en modo demo local sin AWS (usuario: demo, PIN: 1234)
just dev

# Ejecutar pruebas unitarias y de aislamiento del backend en Rust
just back-test

# Validacion completa (seguridad + formato + Clippy + tests + build)
just validate
```

### Instalación manual de dependencias (si no usas DevContainer)
Requiere **Node.js 22+**, **Rust (stable)** con `rustfmt` y `clippy`, **`just`** y, para desplegar en AWS, **AWS CLI v2**, **AWS SAM CLI** y **`cargo-lambda`**.

```bash
just install
```

---

## 2. Calidad, Seguridad y Git Hooks

El repositorio incluye validación automática local y en GitHub Actions ([.github/workflows/ci.yml](.github/workflows/ci.yml)):

```bash
# Activar los Git hooks versionados (.githooks/pre-commit y .githooks/pre-push)
just hooks-install

# Solo escaneo de secretos, archivos sensibles y antipatrones
just security

# Validacion completa antes de subir cambios o desplegar
just validate
```

- **`pre-commit`**: bloquea archivos sensibles (`.env`, `samconfig.toml`, llaves privadas), detecta credenciales o antipatrones y valida formato Rust / tipos TypeScript en los archivos modificados.
- **`pre-push`**: ejecuta `just validate` completo antes de subir al remoto.

---

## 3. Configurar AWS IAM (solo una vez)

Por seguridad, nunca uses tu usuario raíz (Root) para desplegar. Crea un usuario exclusivo:

1. Entra a la **Consola de AWS** → **IAM** → **Users** → **Create user**.
2. Nombre: `mi-agenda-deployer` (sin acceso a consola web) → **Next**.
3. En **Permissions options** → **Attach policies directly** → selecciona `PowerUserAccess`.
4. Entra al perfil del usuario → **Add permissions → Create inline policy → JSON** para permitirle crear el rol de ejecución de la Lambda:
   ```json
   {
     "Version": "2012-10-17",
     "Statement": [
       {
         "Effect": "Allow",
         "Action": [
           "iam:CreateRole",
           "iam:DeleteRole",
           "iam:GetRole",
           "iam:PassRole",
           "iam:AttachRolePolicy",
           "iam:DetachRolePolicy",
           "iam:PutRolePolicy",
           "iam:DeleteRolePolicy",
           "iam:TagRole"
         ],
         "Resource": "arn:aws:iam::*:role/mi-agenda-salon-*"
       }
     ]
   }
   ```
5. En **Security credentials** → **Create access key** → **Command Line Interface (CLI)** → guarda tu **Access Key ID** y **Secret Access Key**.
6. Dentro del DevContainer, configura el perfil aislado (persistido en volumen Docker):
   ```bash
   just aws-configure
   ```

---

## 4. Desplegar el Backend Rust en AWS (SAM)

Primer despliegue guiado:

```bash
just back-deploy-guided
```

Durante `sam deploy --guided` te pedirá:
- **Stack Name**: `mi-agenda-salon`
- **AWS Region**: `us-east-1`
- **Parameter TokenSecret**: una frase secreta larga y aleatoria (para firmar las sesiones HMAC-SHA256 de 365 días).
- **Parameter AllowedOrigin**: `*` al principio; luego actualízalo a tu URL exacta de Cloudflare Pages (ej. `https://tu-app.pages.dev`).

*(También puedes revisar [backend/samconfig.toml.example](backend/samconfig.toml.example) como referencia; nunca subas `backend/samconfig.toml` al repositorio).*

Al finalizar, SAM imprimirá **`ApiUrl`** (ej. `https://abc123.execute-api.us-east-1.amazonaws.com`).

---

## 5. Desplegar el Frontend gratis en Cloudflare Pages

### Opción A — Automático desde GitHub (Recomendado)
1. Sube este repositorio a GitHub.
2. En **Cloudflare Dashboard → Workers & Pages → Create → Pages → Connect to Git**, conecta tu repositorio y configura:
   - **Production branch**: `main`
   - **Root directory**: `frontend`
   - **Build command**: `npm run build`
   - **Build output directory**: `dist`
   - **Environment variables (Production)**:
     - `VITE_API_URL` = tu `ApiUrl` de AWS SAM sin `/` al final *(déjala vacía para usar el modo demo local)*.
     - `VITE_DEFAULT_COUNTRY_CODE` = indicativo de país para WhatsApp (ej. `57` Colombia, `52` México, `34` España).
     - `VITE_SALON_NAME` = título por defecto de la pantalla de acceso (cada usuario puede definir el nombre de su salón al registrarse).
3. Cada `git push` a `main` desplegará automáticamente una nueva versión.

### Opción B — Directo desde la terminal con Wrangler
1. Inicia sesión en Cloudflare una vez:
   ```bash
   npx wrangler login
   ```
2. Crea `frontend/.env.production.local` (ignorado por Git; ver [frontend/.env.example](frontend/.env.example)) con `VITE_API_URL`, `VITE_DEFAULT_COUNTRY_CODE` y `VITE_SALON_NAME`.
3. Despliega:
   ```bash
   just front-deploy
   ```

> **Seguridad recomendada tras el despliegue**: una vez tengas tu dominio final (`https://tu-app.pages.dev`), vuelve a ejecutar `just back-deploy-guided` (o actualiza `AllowedOrigin` en `backend/samconfig.toml`) para restringir CORS únicamente a esa URL.

---

## 6. Actualizaciones y Mantenimiento

- **Actualizar el backend en AWS**:
  ```bash
  just validate
  just back-deploy
  ```
- **Actualizar el frontend**:
  - Con GitHub conectado a Cloudflare Pages: solo haz `git push` a `main`.
  - Con Wrangler: ejecuta `just front-deploy`.
- **Ver logs en vivo de la Lambda**:
  ```bash
  just back-logs
  ```
- **Actualizar dependencias**:
  - Frontend: `cd frontend && npm update && npm audit --omit=dev`
  - Backend: `cd backend && cargo update`
  - Luego ejecuta `just validate` y `just back-build` para verificar que todo compile y pase los tests.

---

## 7. Instalar como App en el teléfono (PWA)

1. Abre **Safari** (iPhone) o **Chrome** (Android) y entra a la URL de Cloudflare Pages.
2. Crea tu cuenta o inicia sesión una sola vez (la sesión queda guardada por 365 días).
3. En iPhone: toca **Compartir** → **“Añadir a pantalla de inicio”** → **Añadir**.
4. En Android: toca el menú **⋮** → **“Instalar aplicación”** o **“Añadir a pantalla de inicio”**.
