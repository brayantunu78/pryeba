const nodemailer = require('nodemailer');

// Variables de entorno para Gmail con Contraseña de Aplicación
const {
  GMAIL_USER,
  GMAIL_APP_PASSWORD,
} = process.env;

let transporter;

/**
 * Inicializa y configura el transporter de Nodemailer usando usuario y contraseña de aplicación.
 */
async function initialize() {
  if (!GMAIL_USER || !GMAIL_APP_PASSWORD) {
    console.warn('⚠️  Advertencia: Faltan credenciales de Gmail (GMAIL_USER, GMAIL_APP_PASSWORD). Los correos no se enviarán.');
    transporter = null;
    return null;
  }
  
  try {
    transporter = nodemailer.createTransport({
      host: 'smtp.gmail.com',
      port: 465,
      secure: true, // true para 465
      auth: {
        user: GMAIL_USER,
        pass: GMAIL_APP_PASSWORD,
      },
    });

    // Verificar la conexión
    await transporter.verify();
    console.log('✅ Servidor de Gmail listo para enviar correos.');
    return transporter;
  } catch (error) {
    console.error('❌ Error al inicializar el transporter de Gmail:', error);
    transporter = null; // Desactivar el envío si hay error
    return null;
  }
}

/**
 * Envía un correo electrónico de recordatorio.
 * @param {string} to - Dirección de correo del destinatario.
 * @param {string} subject - Asunto del correo.
 * @param {string} htmlBody - Cuerpo del correo en formato HTML.
 * @param {string} pdfPath - Ruta al archivo PDF para adjuntar.
 * @param {string} pdfFilename - Nombre del archivo PDF adjunto.
 */
async function sendReminderEmail({ to, subject, htmlBody, pdfPath, pdfFilename }) {
  if (!transporter) {
    throw new Error('El transporter de Nodemailer no está inicializado. No se puede enviar el correo.');
  }

  return transporter.sendMail({ from: `"Recordatorios de Pago" <${GMAIL_USER}>`, to, subject, html: htmlBody, attachments: [{ filename: pdfFilename, path: pdfPath, contentType: 'application/pdf' }] });
}

module.exports = { initialize, sendReminderEmail };