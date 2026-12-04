# Mi Agenda — App de Citas para Salón de Belleza

Aplicación web instalable en iPhone (PWA) diseñada especialmente para ser **muy fácil de leer y usar**, con estética **Perla, Lavanda Suave y Ciruela**, pensada para estilistas.

- **Frontend**: React + TypeScript + Vite + Tailwind CSS + Framer Motion (despliegue gratuito en **Cloudflare Pages**).
- **Backend**: **Rust** (`provided.al2023`, `arm64`, 128 MB) con AWS SAM + API Gateway HTTP API + DynamoDB On-Demand — **~\$0.00 USD/mes**.

---

## 1. Abrir en DevContainer desde WSL (Recomendado — todo preinstalado)

El proyecto incluye un **DevContainer** ([.devcontainer/devcontainer.json](file:///home/llstiven/projects/citas/.devcontainer/devcontainer.json)) con **Rust, `cargo-lambda` + Zig, Node.js 22, AWS CLI v2, AWS SAM CLI y Wrangler** preinstalados, que además instala automáticamente las dependencias del frontend y descarga los crates de Rust al iniciar.

1. Abre la carpeta `/home/llstiven/projects/citas` en VS Code (conectado a WSL) o en tu editor compatible con DevContainers.
2. Ejecuta **Reopen in Container** (*Volver a abrir en contenedor*).
3. Dentro de la terminal del contenedor ya puedes probar ambos lados al instante:

```bash
# Probar todas las pruebas unitarias del backend en Rust
cd backend
cargo test

# Probar el frontend en modo demo local (PIN: 1234)
cd ../frontend
npm run dev -- --host
```

---

## 2. Crear un usuario IAM en AWS solo para este proyecto

Por seguridad, nunca uses tu usuario raíz (Root) para desplegar. Crea un usuario exclusivo:

1. Entra a la **Consola de AWS** → **IAM** → **Users** → **Create user**.
2. Nombre: `mi-agenda-deployer` (sin acceso a consola web) → **Next**.
3. En **Permissions options** → **Attach policies directly** → selecciona `PowerUserAccess`.
4. Una vez creado el usuario, entra a su perfil → **Add permissions → Create inline policy → JSON** para permitirle crear el rol de ejecución de la Lambda:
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
5. En la pestaña **Security credentials** → **Create access key** → **Command Line Interface (CLI)** → guarda tu **Access Key ID** y **Secret Access Key**.
6. Dentro del DevContainer, configura el perfil aislado (queda persistido en un volumen Docker):
   ```bash
   aws configure --profile mi-agenda
   ```

---

## 3. Desplegar el Backend Rust en AWS (SAM)

Dentro del DevContainer:

```bash
cd backend
sam build
sam deploy --guided --profile mi-agenda
```

Durante `sam deploy --guided` te preguntará:
- **Stack Name**: `mi-agenda-salon`
- **AWS Region**: `us-east-1`
- **Parameter AppPin**: el PIN de 4 dígitos de tu mamá (ej. `2580`)
- **Parameter TokenSecret**: una frase secreta larga y aleatoria
- **Parameter AllowedOrigin**: `*` al principio (luego puedes poner `https://tu-app.pages.dev`)

Al terminar, SAM imprimirá **`ApiUrl`** (ej. `https://abc123.execute-api.us-east-1.amazonaws.com`).

---

## 4. Desplegar el Frontend gratis en Cloudflare Pages

1. Sube el proyecto a GitHub (o usa `npx wrangler pages deploy dist --project-name=mi-agenda-salon` desde `frontend/`).
2. En **Cloudflare Dashboard → Workers & Pages → Create → Pages → Connect to Git**:
   - **Root directory**: `frontend`
   - **Build command**: `npm run build`
   - **Build output directory**: `dist`
   - **Environment variables**:
     - `VITE_API_URL` = tu `ApiUrl` de AWS SAM (sin barra `/` al final)
     - `VITE_DEFAULT_COUNTRY_CODE` = indicativo de país (ej. `57` Colombia, `52` México, `34` España)
     - `VITE_SALON_NAME` = nombre del salón de tu mamá

---

## 5. Instalar como App en el iPhone de tu mamá

1. Abre **Safari** en el iPhone y entra a la URL de Cloudflare Pages.
2. Ingresa el PIN una sola vez (se recuerda automáticamente por 365 días).
3. Toca **Compartir** (cuadro con flecha hacia arriba, abajo en Safari).
4. Elige **“Añadir a pantalla de inicio”** → **Añadir**.
