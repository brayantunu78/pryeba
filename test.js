// Script de prueba para validar el funcionamiento del sistema
require('dotenv').config();
const dayjs = require('dayjs');
const path = require('path');
const googleCalendar = require('./src/googleCalendar');
const invoice = require('./src/invoice');
const gmail = require('./src/gmail');

// Evento de prueba (simula un evento del calendario)
const testEvent = {
  id: 'test-001',
  summary: 'Prueba de Facturación',
  description: `Cliente: Juan Pérez\nemail: juan.perez.test@example.com\namount: $50.000\nservicio: Plan Fibraspeed 20 Megas\ntecnologia: ftth\nnit: 900123456-7\nNotas: Plan de internet de alta velocidad.`,
  start: new Date(),
  end: new Date(Date.now() + 24 * 60 * 60 * 1000), // mañana
};

async function runTest() {
  console.log('🧪 Iniciando pruebas del sistema...\n');

  // 1. Probar extracción de datos
  console.log('1️⃣ Probando extracción de datos del evento:');
  const email = googleCalendar.extractEmail(testEvent);
  const amount = googleCalendar.extractAmount(testEvent);
  console.log('📧 Email extraído:', email);
  console.log('💰 Monto extraído:', amount);
  console.log();

  // 2. Probar generación de PDF
  console.log('2️⃣ Generando PDF de prueba:');
  let pdfPath;
  try {
    const clientDetails = googleCalendar.extractClientDetails(testEvent);
    pdfPath = await invoice.generateInvoicePdf({
      invoiceId: testEvent.id,
      clientName: clientDetails.name,
      clientId: clientDetails.idNumber,
      clientPhone: clientDetails.phone,
      billingMonth: dayjs().format('MMMM YYYY'),
      nextInvoiceDate: dayjs().add(1, 'month').format('YYYY-MM-DD'),
      paymentDeadline: dayjs().add(7, 'day').format('YYYY-MM-DD'),
      amount: clientDetails.amount || '0',
      dueDate: dayjs().format('YYYY-MM-DD'),
      serviceType: clientDetails.serviceType,
      technology: clientDetails.technology,
      notes: clientDetails.notes
    });
    console.log('📄 PDF generado en:', pdfPath);
    console.log();
  } catch (e) {
    console.error('❌ Error generando PDF:', e);
    return;
  }

  // 3. Probar envío de correo
  console.log('3️⃣ Probando envío de correo:');
  if (email && pdfPath) {
    const gmailClient = await gmail.initialize();
    if (!gmailClient) {
      console.log('⚠️ No se pudo inicializar el cliente de Gmail. Omitiendo prueba de envío.');
      return;
    }
    try {
      const result = await gmail.sendReminderEmail({
        to: email,
        subject: 'Correo de Prueba - Recordatorio de Pago',
        htmlBody: `<p>Hola, este es un correo de prueba. Tienes un pago pendiente de <strong>$${amount}</strong>.</p>`,
        pdfPath: pdfPath,
        pdfFilename: path.basename(pdfPath),
      });
      console.log('📨 Correo de prueba enviado. Message ID:', result.messageId);
    } catch (e) {
      console.error('❌ Error enviando correo de prueba:', e);
    }
  } else {
    console.log('⚠️ No se pudo enviar correo (falta email o PDF)');
  }
}

// Si hay una URL de calendario, probar también la lectura real
async function testCalendarIfConfigured() {
  const calendarUrl = process.env.GOOGLE_CALENDAR_PUBLIC_ICS_URL;
  if (!calendarUrl) {
    return console.log('\n⚠️ GOOGLE_CALENDAR_PUBLIC_ICS_URL no configurada, omitiendo prueba de calendario');
  }

  console.log('\n4️⃣ Probando lectura del calendario:');
  try {
    const now = new Date();
    const events = await googleCalendar.listEventsBetween(
      calendarUrl,
      new Date(now.getTime() - 7 * 24 * 60 * 60 * 1000), // 7 días atrás
      new Date(now.getTime() + 7 * 24 * 60 * 60 * 1000)  // 7 días adelante
    );
    console.log(`📅 Encontrados ${events.length} eventos en el rango`);
    if (events.length > 0) {
      console.log('\nPrimer evento encontrado:');
      console.log('- Título:', events[0].summary);
      console.log('- Fecha:', events[0].start);
      console.log('--- Descripción Completa (RAW) ---');
      console.log(events[0].description);
      console.log('------------------------------------');
      console.log('- Email:', googleCalendar.extractEmail(events[0]) || 'No encontrado');
      console.log('- Monto:', googleCalendar.extractAmount(events[0]) || 'No encontrado');
    }
  } catch (e) {
    console.error('❌ Error leyendo calendario:', e);
  }
}

runTest()
  .then(() => testCalendarIfConfigured())
  .then(() => console.log('\n✅ Pruebas completadas'))
  .catch(err => {
    console.error('\n❌ Error en las pruebas:', err);
    process.exit(1);
  });