#!/usr/bin/env bash
set -euo pipefail

echo ">> Instalando dependencias del frontend (React + Vite + Tailwind)..."
cd /workspaces/citas/frontend 2>/dev/null || cd "$(pwd)/frontend"
npm install

echo ">> Descargando crates del backend (Rust + AWS SDK + Lambda)..."
cd ../backend
cargo fetch

cd ..
chmod +x scripts/validate-repo.sh .githooks/pre-commit .githooks/pre-push 2>/dev/null || true
if [ -d .git ]; then
  git config core.hooksPath .githooks
fi

echo ""
echo "=========================================================="
echo "  Entorno Mi Agenda listo"
echo "  - Ver todos los comandos: just"
echo "  - Probar backend Rust:    just back-test"
echo "  - Probar frontend demo:   just front-dev"
echo "  - Desplegar AWS SAM:      just back-deploy-guided"
echo "=========================================================="
