const sqlite3 = require('sqlite3');
const { open } = require('sqlite');

async function init(dbPath = process.env.DB_PATH || './reminders.sqlite') {
  const db = await open({ filename: dbPath, driver: sqlite3.Database });
  await db.exec(`CREATE TABLE IF NOT EXISTS reminders (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    event_id TEXT,
    calendar_id TEXT,
    phone TEXT,
    reminder_type TEXT,
    scheduled_for TEXT,
    sent_at TEXT,
    status TEXT,
    response TEXT
  )`);
  return db;
}

async function recordSent(db, { eventId, calendarId, phone, reminderType, scheduledFor, sentAt, status, response }) {
  await db.run('INSERT INTO reminders (event_id, calendar_id, phone, reminder_type, scheduled_for, sent_at, status, response) VALUES (?, ?, ?, ?, ?, ?, ?, ?)',
    [eventId, calendarId, phone, reminderType, scheduledFor, sentAt, status, response || '']);
}

async function wasSent(db, eventId, reminderType) {
  const row = await db.get('SELECT COUNT(1) as cnt FROM reminders WHERE event_id = ? AND reminder_type = ?', [eventId, reminderType]);
  return row && row.cnt > 0;
}

module.exports = { init, recordSent, wasSent };
