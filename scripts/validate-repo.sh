#!/usr/bin/env bash
set -euo pipefail

# Mi Agenda — Validador de seguridad y calidad de codigo
# Modos:
#   --staged    Valida archivos en stage (rapido, usado por pre-commit)
#   --security  Solo escaneo de secretos, archivos sensibles y antipatrones
#   --full      Seguridad + backend (fmt, clippy, test) + frontend (tsc, build)

MODE="${1:---full}"
ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
cd "$ROOT_DIR"

RED='\033[0;31m'
GREEN='\033[0;32m'
YELLOW='\033[1;33m'
NC='\033[0m'

fail() {
  echo -e "${RED}[ERROR]${NC} $1" >&2
  exit 1
}

ok() {
  echo -e "${GREEN}[OK]${NC} $1"
}

warn() {
  echo -e "${YELLOW}[AVISO]${NC} $1"
}

# Collect target files depending on mode and whether this is a git repo
collect_files() {
  if [[ "$MODE" == "--staged" ]] && git rev-parse --is-inside-work-tree >/dev/null 2>&1; then
    git diff --cached --name-only --diff-filter=ACMR
  elif git rev-parse --is-inside-work-tree >/dev/null 2>&1; then
    git ls-files
  else
    find . -maxdepth 4 -type f \
      ! -path '*/node_modules/*' \
      ! -path '*/target/*' \
      ! -path '*/dist/*' \
      ! -path '*/.aws-sam/*' \
      ! -path '*/.git/*' \
      | sed 's|^\./||'
  fi
}

check_sensitive_files() {
  local files=("$@")
  local blocked=()

  for f in "${files[@]}"; do
    [[ -z "$f" ]] && continue
    case "$f" in
      .env|*/.env|.env.*|*/.env.*)
        if [[ "$f" != *.example && "$f" != *.sample ]]; then
          blocked+=("$f")
        fi
        ;;
      backend/samconfig.toml|*.pem|*.key|*.p12|*.pfx|*id_rsa*|*id_ed25519*|*.aws/credentials)
        blocked+=("$f")
        ;;
    esac
  done

  if [[ ${#blocked[@]} -gt 0 ]]; then
    echo -e "${RED}[BLOQUEADO]${NC} Archivos sensibles detectados (no deben subirse al repositorio):" >&2
    printf '  - %s\n' "${blocked[@]}" >&2
    exit 1
  fi
  ok "Sin archivos sensibles (.env, llaves privadas, samconfig.toml)"
}

check_secrets_and_antipatterns() {
  local files=("$@")
  local secret_hits=0
  local code_hits=0

  # Regex patterns for accidental secret leaks
  local secret_regex='(AKIA[0-9A-Z]{16}|ASIA[0-9A-Z]{16}|-----BEGIN (RSA |EC |OPENSSH |DSA )?PRIVATE KEY-----|ghp_[A-Za-z0-9]{36}|github_pat_[A-Za-z0-9_]{22,}|xox[baprs]-[A-Za-z0-9-]{10,}|aws_secret_access_key[[:space:]]*=[[:space:]]*[A-Za-z0-9/+=]{30,})'

  for f in "${files[@]}"; do
    [[ -z "$f" || ! -f "$f" ]] && continue
    # Skip self and binary assets
    [[ "$f" == "scripts/validate-repo.sh" ]] && continue
    case "$f" in
      *.png|*.jpg|*.jpeg|*.ico|*.svg|*.woff2|*.lock|package-lock.json) continue ;;
    esac

    if grep -nE "$secret_regex" "$f" >/dev/null 2>&1; then
      echo -e "${RED}[SECRETO]${NC} Posible credencial o llave privada en: $f" >&2
      grep -nE "$secret_regex" "$f" | head -n 5 >&2
      secret_hits=$((secret_hits + 1))
    fi

    # Frontend antipattern checks
    if [[ "$f" == frontend/src/* && ( "$f" == *.ts || "$f" == *.tsx ) ]]; then
      if grep -nE 'console\.(log|debug)\(|debugger;' "$f" >/dev/null 2>&1; then
        echo -e "${RED}[CALIDAD]${NC} Se encontro console.log/debugger en: $f" >&2
        grep -nE 'console\.(log|debug)\(|debugger;' "$f" >&2
        code_hits=$((code_hits + 1))
      fi
      if grep -nE 'toISOString\(\)\.slice\(0,[[:space:]]*10\)|new Date\("[0-9]{4}-[0-9]{2}-[0-9]{2}"\)' "$f" >/dev/null 2>&1; then
        echo -e "${RED}[TIMEZONE]${NC} Uso inseguro de fechas UTC en: $f (usa src/utils/dates.ts)" >&2
        grep -nE 'toISOString\(\)\.slice\(0,[[:space:]]*10\)|new Date\("[0-9]{4}-[0-9]{2}-[0-9]{2}"\)' "$f" >&2
        code_hits=$((code_hits + 1))
      fi
    fi

    # Backend safety check: avoid logging secrets/tokens/PINs in tracing
    if [[ "$f" == backend/src/*.rs ]]; then
      if grep -nE 'tracing::(info|debug|warn|error)!.*(pin_hash|token_secret|input\.pin|Bearer)' "$f" >/dev/null 2>&1; then
        echo -e "${RED}[SEGURIDAD]${NC} Posible log de secreto/PIN/token en: $f" >&2
        grep -nE 'tracing::(info|debug|warn|error)!.*(pin_hash|token_secret|input\.pin|Bearer)' "$f" >&2
        secret_hits=$((secret_hits + 1))
      fi
    fi
  done

  if [[ $secret_hits -gt 0 ]]; then
    fail "Se detectaron $secret_hits problema(s) de seguridad/secretos."
  fi
  if [[ $code_hits -gt 0 ]]; then
    fail "Se detectaron $code_hits antipatron(es) de calidad en frontend."
  fi
  ok "Escaneo de secretos y antipatrones limpio"
}

run_backend_checks() {
  echo ">> Verificando backend Rust (fmt, clippy, test)..."
  (
    cd backend
    cargo fmt --check
    cargo clippy --all-targets -- -D warnings
    cargo test
  )
  ok "Backend Rust verificado"
}

run_frontend_checks() {
  echo ">> Verificando frontend TypeScript + Vite..."
  (
    cd frontend
    npm run build
    npm test
  )
  ok "Frontend TypeScript + Vite verificado"
}

mapfile -t TARGET_FILES < <(collect_files)

echo "=== Mi Agenda · Validacion ($MODE) ==="
check_sensitive_files "${TARGET_FILES[@]}"
check_secrets_and_antipatterns "${TARGET_FILES[@]}"

if [[ "$MODE" == "--security" ]]; then
  ok "Validacion de seguridad completada"
  exit 0
fi

if [[ "$MODE" == "--staged" ]]; then
  has_backend=false
  has_frontend=false
  for f in "${TARGET_FILES[@]}"; do
    [[ "$f" == backend/* ]] && has_backend=true
    [[ "$f" == frontend/* ]] && has_frontend=true
  done

  if [[ "$has_backend" == true ]]; then
    echo ">> Cambios en backend detectados: verificando formato Rust..."
    (cd backend && cargo fmt --check)
    ok "Formato Rust correcto"
  fi
  if [[ "$has_frontend" == true ]]; then
    echo ">> Cambios en frontend detectados: verificando tipos TypeScript..."
    (cd frontend && npm run typecheck)
    ok "Tipos TypeScript correctos"
  fi
  ok "Pre-commit aprobado"
  exit 0
fi

run_backend_checks
run_frontend_checks
ok "Todas las validaciones de seguridad y calidad pasaron"
