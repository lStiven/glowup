# Despliegue del Backend en AWS (IAM + SAM + Lambda Rust)

Guía paso a paso para crear el usuario IAM, desplegar el backend serverless en AWS (Lambda ARM64 + API Gateway HTTP API + DynamoDB) y obtener tu URL pública `ApiUrl`.

---

## Paso 1 — Configurar usuario AWS IAM (solo una vez)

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
5. En **Security credentials** → **Create access key** → **Command Line Interface (CLI)** → guarda tu **`AWS_ACCESS_KEY_ID`** y **`AWS_SECRET_ACCESS_KEY`**.
6. *(Si vas a desplegar desde el DevContainer)* Configura el perfil local aislado (persistido en volumen Docker):
   ```bash
   just aws-configure
   ```

---

## Paso 2 — Generar `TOKEN_SECRET`

Genera una cadena secreta larga y aleatoria para firmar los tokens de sesión HMAC-SHA256 (vigencia de 365 días):

```bash
openssl rand -hex 32
```

> Guarda este valor de forma segura. Nunca lo subas al repositorio.

---

## Paso 3 — Desplegar el backend con AWS SAM

> Si prefieres que GitHub Actions haga este despliegue automáticamente al hacer `push`, salta a [CI/CD automático con GitHub Actions](cicd-github-actions.md).

### Primer despliegue guiado desde terminal
```bash
just back-deploy-guided
```

Durante `sam deploy --guided` te pedirá:
- **Stack Name**: `mi-agenda-salon`
- **AWS Region**: `us-east-1`
- **Parameter TokenSecret**: pega el secreto generado en el Paso 2.
- **Parameter AllowedOrigin**: `*` al principio; luego actualízalo a tu URL exacta de Cloudflare Pages (ej. `https://glowup.pages.dev`).
- **Parameter GmailUser**: tu dirección de Gmail (ej. `tucorreo@gmail.com`), que enviará los códigos de 6 dígitos de recuperación de cuenta.
- **Parameter GmailAppPassword**: la *contraseña de aplicación* de 16 caracteres de esa cuenta (ver abajo). Si dejas alguno vacío, la app funciona pero la recuperación por correo responderá error al intentar enviar.

### Cómo crear la contraseña de aplicación de Gmail (sin dominio propio, `$0`)
Los correos se envían por SMTP de Gmail (`smtp.gmail.com:465`), por lo que no se necesita Amazon SES ni dominio propio.
1. Activa la **verificación en 2 pasos** en tu cuenta de Google (<https://myaccount.google.com/security>).
2. Entra a <https://myaccount.google.com/apppasswords>, crea una contraseña de aplicación llamada `Mi Agenda` y copia los 16 caracteres (los espacios se ignoran).
3. Pásala como `GmailAppPassword`. En GitHub Actions guárdala como **secret** `GMAIL_APP_PASSWORD` (y `GMAIL_USER` también como secret). Nunca la subas a Git.
4. Límite: Gmail permite ~500 correos por día en cuentas gratuitas, más que suficiente para códigos de recuperación. Si revocas la contraseña en Google, la recuperación dejará de funcionar hasta crear otra.

*(Puedes usar [backend/samconfig.toml.example](../backend/samconfig.toml.example) como referencia; nunca subas `backend/samconfig.toml` a Git).*

### Despliegues posteriores desde terminal
```bash
just validate
just back-deploy
```

---

## Paso 4 — Obtener tu `ApiUrl` (URL pública del API Gateway)

Puedes consultar la URL pública en cualquier momento de cualquiera de estas 3 formas:

1. **Desde la terminal (AWS CLI en el DevContainer)**:
   ```bash
   aws cloudformation describe-stacks \
     --stack-name mi-agenda-salon \
     --region us-east-1 \
     --profile mi-agenda \
     --query "Stacks[0].Outputs[?OutputKey=='ApiUrl'].OutputValue" \
     --output text
   ```
   *(Cambia `mi-agenda-salon` o `us-east-1` si usaste otro nombre de stack o región).*
2. **Desde la Consola web de AWS**:
   - Entra a **CloudFormation** → **Stacks** → `mi-agenda-salon` → pestaña **Outputs** → copia el valor de **`ApiUrl`** *(también aparece en **API Gateway** → `mi-agenda-salon` → **Invoke URL**)*.
3. **Desde GitHub Actions** *(si desplegaste con CI/CD)*:
   - Entra a **Actions** → última ejecución de **Deploy · Backend (AWS SAM + Lambda ARM64)** → paso **Desplegar stack en AWS** → sección **Outputs** → **`ApiUrl`**.

### Verificación rápida
Abre `<ApiUrl>/health` en el navegador (o con `curl`): debe responder `{"ok":true}`. Al guardarla en `VITE_API_URL`, cópiala **sin `/` al final**.

---

## Logs en tiempo real

```bash
just back-logs
```
