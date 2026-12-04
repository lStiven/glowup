# Despliegue del Frontend en Cloudflare Pages y PWA

Guía para publicar el frontend estático en **Cloudflare Pages** (plan gratuito con ancho de banda y visitas ilimitadas para archivos estáticos, hasta 100 proyectos por cuenta) e instalar la app en el teléfono.

---

## Opción A — Automático con GitHub Actions (Recomendado)

Cada `git push` a `main` o `master` con cambios en `frontend/**` crea el proyecto en Cloudflare Pages (si no existe), compila y despliega automáticamente.

Sigue la guía paso a paso en **[CI/CD automático con GitHub Actions](cicd-github-actions.md)**.

---

## Opción B — Directo desde la terminal con Wrangler

1. Inicia sesión en Cloudflare una vez:
   ```bash
   npx wrangler login
   ```
2. *(Solo la primera vez, si el proyecto aún no existe)* Crea la Page en Cloudflare con el nombre que desees (ej. `glowup`):
   ```bash
   npx wrangler pages project create glowup --production-branch=master
   ```
3. Crea `frontend/.env.production.local` (ignorado por Git; ver [frontend/.env.example](../frontend/.env.example)) con:
   - `VITE_API_URL` = tu `ApiUrl` de AWS SAM sin `/` al final *(déjala vacía para modo demo local)*.
   - `VITE_DEFAULT_COUNTRY_CODE` = indicativo de país para WhatsApp (ej. `57`, `52`, `34`).
   - `VITE_SALON_NAME` = título por defecto de la pantalla de acceso.
4. Compila y despliega:
   ```bash
   just front-deploy glowup
   ```

---

## Opción C — Subida manual desde el Dashboard de Cloudflare

1. Configura `frontend/.env.production.local` (si deseas conectar el backend AWS) y compila localmente:
   ```bash
   just front-build
   ```
2. Entra al [Dashboard de Cloudflare](https://dash.cloudflare.com/) → **Workers & Pages** → **+ Create application** → **Upload your static files**.
3. Asigna el nombre del proyecto (ej. `glowup`) y sube la carpeta `frontend/dist`.

---

## Seguridad recomendada tras el despliegue (CORS)

Una vez tengas tu dominio final de Cloudflare Pages (ej. `https://glowup.pages.dev`), restringe CORS en el backend configurando `AllowedOrigin` con esa URL exacta:
- Con GitHub Actions: actualiza la variable `ALLOWED_ORIGIN` y vuelve a ejecutar **Deploy · Backend**.
- Desde terminal: ejecuta `just back-deploy-guided` (o actualiza `AllowedOrigin` en `backend/samconfig.toml`) y vuelve a desplegar.

---

## Instalar como App en el teléfono (PWA)

1. Abre **Safari** (iPhone) o **Chrome** (Android) y entra a la URL de Cloudflare Pages.
2. Crea tu cuenta o inicia sesión una sola vez (la sesión queda guardada por 365 días).
3. **En iPhone**: toca **Compartir** → **“Añadir a pantalla de inicio”** → **Añadir**.
4. **En Android**: toca el menú **⋮** → **“Instalar aplicación”** o **“Añadir a pantalla de inicio”**.
