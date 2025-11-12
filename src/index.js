// Orquestador principal (Node.js)
const path = require('path');
// Cargar .env desde la raíz del proyecto (one level up desde src/)
require('dotenv').config({ path: path.resolve(__dirname, '..', '.env') });
const scheduler = require('./scheduler');
const gmail = require('./gmail');

const CALENDAR_URL = process.env.GOOGLE_CALENDAR_PUBLIC_ICS_URL;
const CRON = process.env.SCHEDULER_CRON || '* * * * *'; // cada minuto por defecto

if (!CALENDAR_URL) {
  console.error('ERROR: configura GOOGLE_CALENDAR_PUBLIC_ICS_URL en .env');
  process.exit(1);
}

async function main() {
  console.log('🚀 Iniciando Recordatorios de Pago por Gmail...');
  
  const gmailClient = await gmail.initialize();
  if (gmailClient) {
    console.log('Usando calendario ICS:', CALENDAR_URL);
    scheduler.start(CALENDAR_URL, CRON).catch(err => console.error('Error en scheduler:', err));
  }
}

main();
