# Desarrollo Local, Calidad y Mantenimiento

Guía para levantar el proyecto en tu máquina, ejecutar pruebas y mantener la calidad del código antes de subir cambios.

---

## 1. Entorno recomendado (DevContainer + `just`)

El repositorio incluye un **DevContainer** ([.devcontainer/devcontainer.json](../.devcontainer/devcontainer.json)) con todas las herramientas preinstaladas: **Rust, `cargo-lambda` + Zig, Node.js 22, AWS CLI v2, AWS SAM CLI, Wrangler y `just`**.

Al abrir el contenedor, `.devcontainer/post-create.sh` instala automáticamente las dependencias del frontend (`npm install`), descarga los crates de Rust (`cargo fetch`) y configura los Git hooks si el repositorio está inicializado.

1. Abre la carpeta del proyecto en VS Code (o editor compatible con DevContainers).
2. Ejecuta **Reopen in Container** (*Volver a abrir en contenedor*).
3. Lista todas las recetas disponibles con:
   ```bash
   just
   ```

### Instalación manual (si no usas DevContainer)
Requiere **Node.js 22+**, **Rust (stable)** con `rustfmt` y `clippy`, **`just`** y, para desplegar en AWS, **AWS CLI v2**, **AWS SAM CLI**, **Zig** y **`cargo-lambda`**.

```bash
just install
```

---

## 2. Comandos frecuentes

```bash
# Levantar frontend en modo demo local sin AWS (usuario: demo, PIN: 1234)
just dev

# Ejecutar pruebas unitarias y de integración en Rust (en memoria, sin AWS)
just back-test

# Verificación rápida (backend + frontend)
just check

# Validación completa previa a subir cambios (seguridad + fmt + clippy + tests + build)
just validate

# Compilar binario Rust ARM64 para AWS Lambda (release)
just back-build

# Limpiar artefactos de compilación (dist, target, .aws-sam)
just clean

# Regenerar el GIF demo del README (docs/media/demo-mi-agenda.gif) tras cambios de UI
just demo-gif
```

---

## 3. Calidad, Seguridad y Git Hooks

El repositorio incluye validación automática local ([scripts/validate-repo.sh](../scripts/validate-repo.sh)) y en GitHub Actions ([.github/workflows/ci.yml](../.github/workflows/ci.yml)):

```bash
# Activar los Git hooks versionados (.githooks/pre-commit y .githooks/pre-push)
just hooks-install

# Solo escaneo de secretos, archivos sensibles y antipatrones
just security

# Validación completa antes de subir cambios o desplegar
just validate
```

- **`pre-commit`**: bloquea archivos sensibles (`.env`, `samconfig.toml`, llaves privadas), detecta credenciales o antipatrones (`console.log`, fechas UTC inseguras, logs de secretos) y valida formato Rust / tipos TypeScript en los archivos modificados.
- **`pre-push`**: ejecuta `just validate` completo antes de subir al remoto.

---

## 4. Mantenimiento y actualización de dependencias

- **Ver logs en vivo de la Lambda en AWS**:
  ```bash
  just back-logs
  ```
- **Actualizar dependencias**:
  ```bash
  # Frontend
  cd frontend && npm update && npm audit --omit=dev

  # Backend
  cd backend && cargo update
  ```
  Después de actualizar, verifica siempre que todo compila y pasa pruebas:
  ```bash
  just validate
  just back-build
  ```
