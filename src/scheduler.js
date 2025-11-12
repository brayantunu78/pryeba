const dayjs = require('dayjs');
const utc = require('dayjs/plugin/utc');
const timezone = require('dayjs/plugin/timezone');
const path = require('path');
const cron = require('node-cron');
const googleCalendar = require('./googleCalendar');
const invoice = require('./invoice');
const gmail = require('./gmail');
const dbModule = require('./db');

dayjs.extend(utc);
dayjs.extend(timezone);

// Ahora puedes definir varios días, separados por comas. Ej: "3,1"
const REMINDER_DAYS_BEFORE = (process.env.REMINDER_DAYS_BEFORE || '3')
  .split(',').map(d => parseInt(d.trim(), 10));
const REMINDER_DAYS_AFTER = parseInt(process.env.REMINDER_DAYS_AFTER || '1', 10);
const TIMEZONE = process.env.TIMEZONE || 'UTC';
const EMAIL_SUBJECT_TEMPLATE = process.env.EMAIL_SUBJECT_TEMPLATE || "Recordatorio de Pago: Factura para {name}";
const EMAIL_BODY_TEMPLATE = process.env.EMAIL_BODY_TEMPLATE || "<p>Hola {name},</p><p>Este es un recordatorio de que tu pago de <strong>{amount}</strong> vence el <strong>{due_date}</strong>.</p><p>Adjuntamos la factura correspondiente.</p>";

/**
 * Procesa un único evento del calendario, decide si enviar un recordatorio y actúa.
 * @param {object} ev El evento del calendario.
 * @param {object} db La instancia de la base de datos.
 * @param {dayjs.Dayjs} now El momento actual.
 */
async function processEvent(ev, db, now) {
  const { id: evId, summary, start: startRaw } = ev;
  // Forzar la interpretación de la fecha en la zona horaria local.
  // Esto es crucial para eventos de "todo el día", que a menudo vienen en formato YYYY-MM-DD
  // y dayjs los interpreta por defecto como UTC, causando desajustes.
  const eventDate = dayjs(startRaw, { timeZone: TIMEZONE }).tz(TIMEZONE);
  const deltaDays = eventDate.startOf('day').diff(now.startOf('day'), 'day');

  console.log(`\n- Procesando evento: "${summary}" (ID: ${evId})`);
  console.log(`  - Fecha del evento: ${eventDate.format('YYYY-MM-DD')} | Días de diferencia: ${deltaDays}`);

  const reminderTypes = getReminderTypes(deltaDays);
  if (reminderTypes.length === 0) {
    console.log('  - 🤷 No coincide con ninguna fecha de recordatorio. Omitiendo.');
    return;
  }

  console.log(`  - 🎯 Coincide con recordatorios: ${reminderTypes.join(', ')}`);

  const clientDetails = googleCalendar.extractClientDetails(ev);
  if (!clientDetails.email) {
    console.log(`  - ⚠️  No se encontró email para "${summary}". Omitiendo.`);
    return;
  }

  for (const rtype of reminderTypes) {
    if (await dbModule.wasSent(db, evId, rtype)) {
      console.log(`  - ⏩ Recordatorio '${rtype}' ya fue enviado. Omitiendo.`);
      continue;
    }

    try {
      const pdfPath = await generateEventInvoice(ev, clientDetails);
      console.log(`  - 📄 Factura generada en: ${pdfPath}`);

      const subject = createEmailSubject(clientDetails);
      const htmlBody = createEmailBody(clientDetails, eventDate);
      const pdfFilename = path.basename(pdfPath);

      console.log(`  - 📧 Enviando correo a ${clientDetails.email}...`);
      const result = await gmail.sendReminderEmail({
        to: clientDetails.email,
        subject,
        htmlBody,
        pdfPath,
        pdfFilename,
      });

      await dbModule.recordSent(db, { eventId: evId, calendarId: process.env.GOOGLE_CALENDAR_PUBLIC_ICS_URL, phone: clientDetails.email, reminderType: rtype, scheduledFor: now.toISOString(), sentAt: new Date().toISOString(), status: 'sent', response: JSON.stringify(result) });
      console.log(`  - ✅ Recordatorio '${rtype}' enviado a ${clientDetails.email} y registrado en la base de datos.`);
    } catch (err) {
      console.error(`  - ❌ Error procesando recordatorio '${rtype}' para ${evId}:`, err);
      await dbModule.recordSent(db, { eventId: evId, calendarId: process.env.GOOGLE_CALENDAR_PUBLIC_ICS_URL, phone: clientDetails.email, reminderType: rtype, scheduledFor: now.toISOString(), sentAt: new Date().toISOString(), status: 'error', response: String(err) });
    }
  }
}

async function runOnce(db, calendarUrl) {
  const now = dayjs().tz(TIMEZONE);
  console.log(`\n[${now.format('YYYY-MM-DD HH:mm:ss')}] 🔄 Ejecutando revisión (Fecha base: ${now.format('YYYY-MM-DD')}, Zona: ${TIMEZONE})`);
  const maxDaysBefore = Math.max(...REMINDER_DAYS_BEFORE);
  const start = now.subtract(maxDaysBefore + 1, 'day').startOf('day').toDate();
  const end = now.add(Math.max(REMINDER_DAYS_AFTER, 0) + 1, 'day').endOf('day').toDate();

  console.log(`🔎 Buscando eventos entre ${dayjs(start).format('YYYY-MM-DD')} y ${dayjs(end).format('YYYY-MM-DD')}`);
  const events = await googleCalendar.listEventsBetween(calendarUrl, start, end);
  console.log(`🗓️  Encontrados ${events.length} eventos en el calendario.`);

  if (events.length === 0) return;

  for (const ev of events) {
    await processEvent(ev, db, now);
  }
}

function getReminderTypes(deltaDays) {
  const types = [];
  if (deltaDays === -REMINDER_DAYS_AFTER) types.push(`after_${REMINDER_DAYS_AFTER}_days`);
  if (deltaDays === 0) types.push('due_today');
  if (REMINDER_DAYS_BEFORE.includes(deltaDays)) types.push(`before_${deltaDays}_days`);
  return types;
}

async function generateEventInvoice(event, clientDetails) {
  const eventDate = dayjs(event.start).tz(TIMEZONE);
  const dueDateStr = eventDate.format('YYYY-MM-DD HH:mm');
  return invoice.generateInvoicePdf({
    invoiceId: event.id,
    clientName: clientDetails.name,
    clientId: clientDetails.idNumber,
    clientPhone: clientDetails.phone, // Corregido: Asegura que el teléfono se pase correctamente.
    clientHasTv: clientDetails.hasTv,
    clientTvPackage: clientDetails.tvPackage,
    billingMonth: eventDate.format('MMMM YYYY'),
    nextInvoiceDate: eventDate.add(1, 'month').format('YYYY-MM-DD HH:mm'),
    paymentDeadline: dueDateStr,
    amount: clientDetails.amount,
    dueDate: dueDateStr,
    serviceType: clientDetails.serviceType,
    technology: clientDetails.technology,
    notes: clientDetails.notes,
  });
}

function createEmailSubject(clientDetails) {
  return EMAIL_SUBJECT_TEMPLATE
    .replace('{name}', clientDetails.name || 'Cliente');
}

function createEmailBody(clientDetails, eventDate) {
  const dueDateStr = eventDate.format('YYYY-MM-DD HH:mm');
  return EMAIL_BODY_TEMPLATE
    .replace('{name}', clientDetails.name || 'Cliente')
    .replace('{amount}', clientDetails.amount || 'N/A')
    .replace('{due_date}', dueDateStr);
}

async function start(calendarUrl, cronExpr) {
  const db = await dbModule.init(process.env.DB_PATH);
  // run once now
  await runOnce(db, calendarUrl);
  // schedule
  const expr = cronExpr || (process.env.SCHEDULER_CRON || '* * * * *');
  console.log('Programando con cron:', expr);
  cron.schedule(expr, () => {
    runOnce(db, calendarUrl).catch(console.error);
  }, { timezone: process.env.TIMEZONE || 'UTC' });
}

module.exports = { start };
