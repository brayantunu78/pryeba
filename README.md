# Gmail Payment Reminder (Node.js)

Aplicación que automatiza recordatorios de pago vía Gmail y Google Calendar.

Resumen:
- Lee eventos de un calendario de Google.
- Genera factura en PDF para el evento/cliente.
- Envía recordatorios por correo (con la factura PDF adjunta) 3 días antes, en la fecha y 1 día después.
- Registra envíos en una base SQLite.

Estructura recomendada:

- src/
  - index.js               # Orquestador
  - googleCalendar.js      # Lógica para Google Calendar (ICS)
  - gmail.js               # Lógica de envío de correos (Nodemailer)
  - invoice.js             # Generación de PDFs (pdfkit)
  - scheduler.js           # Lógica de programación y reglas de recordatorio
  - db.js                  # Registro en SQLite
 - package.json
 - Dockerfile
 - .env.example
 - outbox/                 # Directorio para PDFs generados

Requisitos:
- Node.js >= 18
- Librerías: ver `requirements.txt`

Configuración (resumen):
1. Obtener la URL pública ICS del calendario: Google Calendar > Settings > Integrate calendar > Public address in iCal format.
2. Establecer variables en `.env` (usa `.env.example` como plantilla).
3. Configurar OAuth2 para Gmail para obtener `GMAIL_CLIENT_ID`, `GMAIL_CLIENT_SECRET`, y `GMAIL_REFRESH_TOKEN`. Es más seguro que usar usuario y contraseña directamente.

   - `GMAIL_USER`: Tu dirección de correo de Gmail.
   - `GMAIL_CLIENT_ID`, `GMAIL_CLIENT_SECRET`, `GMAIL_REFRESH_TOKEN`: Credenciales de OAuth2.
Ejemplo de uso (modo local):

1. Instala dependencias:

```bash
npm install
```

2. Crea `.env` a partir de `.env.example` y añade `GOOGLE_CALENDAR_PUBLIC_ICS_URL`.
3. Ejecuta:

```bash
npm start
```

Despliegue con Docker:

```bash
# construir imagen
docker build -t whatsapp-reminder:latest .
# ejecutar
docker run --env-file .env whatsapp-reminder:latest
```

Notas y supuestos:
- Este proyecto asume que la información de contacto del cliente (teléfono) y el monto se encuentran en la descripción del evento o en los attendees; el código incluye heurística para extraerlos.
-- Para enviar archivos PDF como adjunto en WhatsApp con la API, se sube el archivo a la API de media y luego se envía un mensaje de documento. Alternativamente, si no usas la API, revisa `./outbox/invoices/` y usa los enlaces `wa.me` generados para enviar el mensaje manualmente.

Siguientes pasos recomendados:
- Compartir un calendario con el Service Account o usar OAuth si se requiere acceso a calendarios de usuarios.
- Añadir manejo de reintentos y circuit-breaker para la API de Meta.
- Mejorar parser de eventos si su formato difiere.
