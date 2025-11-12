const ical = require('node-ical');
const dayjs = require('dayjs');

/**
 * Limpia y normaliza una cadena de texto, eliminando caracteres extraños,
 * saltos de línea de Windows (\r) y espacios múltiples.
 * @param {string} text El texto a limpiar.
 */
function sanitizeText(text) {
  return text.replace(/\r/g, '').replace(/\s+/g, ' ').trim();
}

/**
 * Helper para extraer un valor de la descripción de un evento usando una expresión regular.
 * @param {object} event - El evento del calendario.
 * @param {RegExp} regex - La expresión regular para buscar.
 * @param {any} defaultValue - El valor a devolver si no se encuentra nada.
 * @returns {string|any} - El valor encontrado o el valor por defecto.
 */
function extractFromDescription(event, regex, defaultValue = null) {
  const textToSearch = event.description || '';
  if (!textToSearch) return defaultValue;
  // Usamos el texto sanitizado para la búsqueda
  const match = sanitizeText(textToSearch).match(regex);
  return match ? (match[1] || match[0]).trim() : defaultValue;
}

function extractEmail(event) {
  // Identificar el correo del organizador para excluirlo.
  const organizerEmail = event.organizer ? event.organizer.val.replace('mailto:', '').toLowerCase() : null;

  // 1. Buscar en los asistentes (attendees)
  if (event.attendees && event.attendees.length > 0) {
    // Prioridad 1: Encontrar un asistente que NO sea el organizador.
    const clientAttendee = event.attendees.find(att => att.val && att.val.replace('mailto:', '').toLowerCase() !== organizerEmail);
    if (clientAttendee) return clientAttendee.val.replace('mailto:', '');
  }
  // 2. Buscar en la descripción del evento

  // Prioridad A: Buscar un email completo.
  const fullEmailRegex = /(?:email|correo)[\s:]*([a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,})/ims;
  let email = extractFromDescription(event, fullEmailRegex);
  if (email) return email.replace(/^mailto:/i, '').trim();

  // Prioridad B: Buscar solo un nombre de usuario y completarlo.
  const usernameRegex = /(?:email|correo)[\s:]*([a-zA-Z0-9._-]+)/ims;
  const username = extractFromDescription(event, usernameRegex);
  if (username) {
    // Si el nombre de usuario ya contiene un '@', se devuelve tal cual para evitar errores.
    if (username.includes('@')) return username.trim();
    // Si no, se completa con @gmail.com
    return `${username.trim()}@gmail.com`;
  }

  return null;
}

/**
 * Modificación a listEventsBetween para incluir al organizador en los datos del evento.
 */
async function listEventsBetween(icsUrl, timeMin, timeMax) {
  const data = await ical.async.fromURL(icsUrl);
  const out = [];
  for (const k in data) {
    const ev = data[k];
    if (ev.type !== 'VEVENT') continue;
    const start = ev.start;
    if (!start) continue;
    if (start >= timeMin && start <= timeMax) {
      out.push({ id: ev.uid || ev.summary || start.toISOString(), summary: ev.summary || '', description: ev.description || '', start: start.toISOString(), end: ev.end ? ev.end.toISOString() : null, attendees: ev.attendee || [], organizer: ev.organizer || null });
    }
  }
  return out;
}

function extractAmount(event) {
  const amountStr = extractFromDescription(event, /amount\s*\$?\s*([\d.,]+)/i);
  if (amountStr) {
    return amountStr.replace(/\./g, '').replace(',', '.'); // convertir $50.000 a 50000
  }
  return null;
}

function extractServiceType(event) {
  return extractFromDescription(event, /(?:servicio|tipo):\s*([^\n]+)/i, 'Servicio General');
}

function extractPhone(event) {
  return extractFromDescription(event, /phone[:\s]*(\d+)/i);
}

function extractHasTv(event) {
  if (!event.description && !event.summary) return { hasTv: false, tvPackage: null };
  const text = ((event.description || '') + '\n' + (event.summary || '')).toLowerCase();
  
  // Busca explícitamente el paquete de TV
  const tvPackage = extractFromDescription(event, /(?:televisi[oó]n|tv)[:\s]+(.*?)(?=\n\w+[:\s]|$)/i);
  if (tvPackage) {
    return { hasTv: true, tvPackage: tvPackage.trim() };
  }

  // Si no hay paquete explícito, busca la palabra 'television' en el texto
  const hasTvKeyword = /television|televisión|iptv/.test(text);
  return { hasTv: hasTvKeyword, tvPackage: null };
}

const TECHNOLOGIES = {
  FTTH: {
    type: 'FTTH',
    name: 'Fibra Óptica hasta su Hogar (FTTH)',
    description: 'Conexión directa de fibra óptica hasta el domicilio',
    downloadSpeed: '20 Mbps*',
    usage: 'Navegación web, correo electrónico, redes sociales, y streaming en calidad HD para 1 a 2 usuarios simultáneos.',
    benefit: 'Conexión estable y fiable ideal para el trabajo o estudio remoto ligero.'
  },
  RADIO: {
    type: 'Radio Enlace',
    name: 'Radio Enlace 5.8 GHz',
    description: 'Conexión inalámbrica punto a punto de alta velocidad',
    downloadSpeed: '20 Mbps*',
    usage: 'Navegación web, correo electrónico, redes sociales, y streaming en calidad HD.',
    benefit: 'Ideal para zonas sin cobertura de fibra óptica, manteniendo una conexión estable.'
  }
};

function extractTechnology(event) {
  const techStr = extractFromDescription(event, /tecnologia:\s*([^\n]+)/i, 'ftth');
  const tech = techStr.toLowerCase();
  return (tech.includes('radio') || tech.includes('enlace')) ? TECHNOLOGIES.RADIO : TECHNOLOGIES.FTTH;
}

function extractIdNumber(event) {
  return extractFromDescription(event, /nit[:\s]*([\w-]+)/i) ||
         extractFromDescription(event, /\bcc[:\s]*([\d-]+)/i) ||
         extractFromDescription(event, /documento[:\s]*([\d-]+)/i);
}

function extractClientDetails(event) {
  // FIX: Se ha hecho más robusta la extracción de notas para evitar errores
  // con descripciones vacías o con formato inesperado.
  const descriptionText = event.description || '';
  const notes = descriptionText.replace(/^(?:cliente|phone|amount|servicio|tipo|tecnologia|nit|cc|documento|televisi[oó]n|tv|correo|email)[:\s].*$/gim, '').trim();

  const tvInfo = extractHasTv(event);
  return {
    name: event.summary || 'Cliente',
    idNumber: extractIdNumber(event),
    phone: extractPhone(event),
    email: extractEmail(event),
    amount: extractAmount(event),
    serviceType: extractServiceType(event),
    technology: extractTechnology(event),
    hasTv: tvInfo.hasTv,
    tvPackage: tvInfo.tvPackage,
    notes
  };
}

module.exports = { 
  listEventsBetween,
  extractEmail, 
  extractAmount,
  extractServiceType,
  extractTechnology,
  extractHasTv,
  extractClientDetails
};
