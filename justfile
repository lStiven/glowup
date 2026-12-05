# Mi Agenda — Comandos frecuentes del proyecto
# Ejecuta `just` o `just --list` para ver todas las recetas disponibles.

set shell := ["bash", "-euo", "pipefail", "-c"]

aws_profile := env_var_or_default("AWS_PROFILE", "mi-agenda")
sam_stack := env_var_or_default("SAM_STACK", "mi-agenda-salon")
cf_project := env_var_or_default("CF_PROJECT", "mi-agenda-salon")

# Muestra la lista de comandos disponibles
default:
    @just --list --unsorted

# ==============================================================================
# General
# ==============================================================================

# Instala dependencias del frontend y descarga crates del backend
install:
    cd frontend && npm install
    cd backend && cargo fetch

# Ejecuta toda la verificacion obligatoria (backend + frontend)
check: back-check front-build

# Ejecuta escaneo de secretos, archivos sensibles y antipatrones
security:
    bash scripts/validate-repo.sh --security

# Validacion completa previa a subir al repositorio (seguridad + calidad + tests + build)
validate:
    bash scripts/validate-repo.sh --full

# Activa los Git hooks versionados (.githooks/pre-commit y pre-push)
hooks-install:
    chmod +x .githooks/pre-commit .githooks/pre-push scripts/validate-repo.sh
    git config core.hooksPath .githooks
    @echo "Git hooks activados (.githooks/pre-commit y .githooks/pre-push)"

# Alias rapido para levantar el frontend en modo demo local (PIN: 1234)
dev: front-dev

# Limpia artefactos de compilacion (dist, target, .aws-sam)
clean:
    rm -rf frontend/dist backend/target backend/.aws-sam

# ==============================================================================
# Frontend (React + TypeScript + Vite + Cloudflare Pages)
# ==============================================================================

# Levanta el servidor local de Vite (modo demo sin AWS, PIN: 1234, puerto 5173)
front-dev:
    cd frontend && npm run dev -- --host

# Verifica tipos de TypeScript sin generar build
front-typecheck:
    cd frontend && npm run typecheck

# Compila el frontend para produccion (tsc + vite build)
front-build:
    cd frontend && npm run build

# Graba el GIF demo (login, crear cita y vistas) en docs/media/demo-mi-agenda.gif
demo-gif:
    #!/usr/bin/env bash
    set -euo pipefail
    cd scripts/demo-gif
    npm install --no-audit --no-fund
    npx playwright install chromium
    (cd ../../frontend && exec env VITE_API_URL= node node_modules/vite/bin/vite.js --port 5199 --strictPort >/dev/null 2>&1) &
    vite_pid=$!
    trap 'kill "$vite_pid" 2>/dev/null || true' EXIT
    for _ in $(seq 1 30); do curl -sf -o /dev/null http://localhost:5199/ && break; sleep 1; done
    APP_URL=http://localhost:5199/ npm run -s record

# Compila y previsualiza el build de produccion localmente
front-preview: front-build
    cd frontend && npm run preview -- --host

# Despliega el frontend en Cloudflare Pages con Wrangler
front-deploy project=cf_project: front-build
    cd frontend && npx wrangler pages deploy dist --project-name={{project}}

# ==============================================================================
# Backend (Rust + AWS Lambda + SAM)
# ==============================================================================

# Formatea el codigo Rust automaticamente
back-fmt:
    cd backend && cargo fmt

# Verifica formato Rust sin modificar archivos
back-fmt-check:
    cd backend && cargo fmt --check

# Ejecuta Clippy con warnings como errores
back-lint:
    cd backend && cargo clippy --all-targets -- -D warnings

# Ejecuta todas las pruebas unitarias y de integracion en memoria
back-test:
    cd backend && cargo test

# Ejecuta formato, Clippy y tests del backend
back-check: back-fmt-check back-lint back-test

# Compila el binario de Lambda para ARM64 (release)
back-build:
    cd backend && cargo lambda build --release --arm64

# Ejecuta la Lambda localmente en el puerto 9000 (requiere TABLE_NAME y DynamoDB/Local)
back-watch:
    cd backend && cargo lambda watch

# Construye el paquete SAM del backend
back-sam-build:
    cd backend && sam build

# Primer despliegue guiado del backend en AWS SAM
back-deploy-guided profile=aws_profile: back-sam-build
    cd backend && sam deploy --guided --profile {{profile}}

# Despliegue rapido del backend en AWS SAM (usa samconfig.toml)
back-deploy profile=aws_profile: back-sam-build
    cd backend && sam deploy --profile {{profile}}

# Muestra logs en tiempo real de la Lambda en AWS
back-logs stack=sam_stack profile=aws_profile:
    cd backend && sam logs --stack-name {{stack}} --profile {{profile}} --tail

# ==============================================================================
# AWS
# ==============================================================================

# Configura las credenciales del perfil AWS del proyecto
aws-configure profile=aws_profile:
    aws configure --profile {{profile}}
