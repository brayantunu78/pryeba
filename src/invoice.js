const PDFDocument = require('pdfkit');
const fs = require('fs');
const path = require('path');

const COLORS = {
  // Paleta revisada: mejor contraste y tonos más neutros para impresión PDF
  primary: '#0B5FFF',     // Azul principal (más vivo, buen contraste)
  secondary: '#374151',   // Gris oscuro para subtítulos
  light: '#F8FAFC',       // Fondo claro sutil
  text: '#0f172a',        // Texto principal (oscuro)
  accent: '#06B6D4',      // Acento / llamada a la acción (cian)
  success: '#059669',     // Verde para totales / estados positivos
  border: '#E6EEF8'       // Líneas suaves
};

function drawLine(doc, y, color = COLORS.border) {
  doc
    .strokeColor(color)
    .lineWidth(1)
    .moveTo(50, y)
    .lineTo(550, y)
    .stroke();
}

function generateInvoicePdf({
  invoiceId,
  clientName,
  clientId,
  clientPhone = null,
  clientHasTv = false,
  clientTvPackage = null,
  billingMonth = null,
  nextInvoiceDate = null,
  paymentDeadline = null,
  amount,
  dueDate,
  serviceType = 'Servicio de Internet',
  technology = null,
  notes = '',
  outputDir = './outbox/invoices'
}) {
  fs.mkdirSync(outputDir, { recursive: true });
  
  // Crear un nombre de archivo más descriptivo y seguro
  const safeClientName = (clientName || 'cliente').replace(/[\s\W]+/g, '_');
  const safeBillingMonth = (billingMonth || '').replace(/[\s\W]+/g, '_');
  const filename = `Factura_${safeClientName}_${safeBillingMonth}.pdf`;
  const filePath = path.join(outputDir, filename);

  const doc = new PDFDocument({
    size: 'FOLIO', // Cambiado de 'A4' a 'FOLIO' (tamaño Oficio)
    margins: { top: 5, bottom: 40, left: 50, right: 50 }
  });

  const stream = fs.createWriteStream(filePath);
  doc.pipe(stream);

  // ===== ENCABEZADO =====
  doc.rect(0, 0, doc.page.width, 110).fill(COLORS.light);
  const logoPath = path.join(__dirname, '../assets/logo.png');
  if (fs.existsSync(logoPath)) {
    doc.image(logoPath, 50, 10, { width: 120 });
  }

  doc
    .fillColor(COLORS.primary)
    .fontSize(20)
    .text(process.env.COMPANY_NAME || 'Mi Empresa ISP', 350, 40, { align: 'right' })
    .fontSize(10)
    .fillColor(COLORS.secondary)
    .text(process.env.COMPANY_ADDRESS || 'Dirección Empresa', 350, 65, { align: 'right' })
    .text(process.env.COMPANY_PHONE || 'Tel: 000 000 0000', 350, 80, { align: 'right' })
    .text(process.env.COMPANY_EMAIL || 'correo@empresa.com', 350, 95, { align: 'right' });

  // ===== TÍTULO FACTURA =====
  doc
    .moveDown(2)
    .fontSize(26)
    .fillColor(COLORS.primary)
    .text('FACTURA', 50)
    .fontSize(12)
    .fillColor(COLORS.secondary)
    .text(`Fecha de vencimiento: ${dueDate}`, 50, doc.y + 5);

  // Información adicional de facturación
  const billMonthLabelY = doc.y + 5;
  const billMonthValue = billingMonth || (dueDate ? (() => {
    try {
      const d = new Date(dueDate);
      return d.toLocaleString('es-ES', { month: 'long', year: 'numeric' });
    } catch (e) {
      return '';
    }
  })() : '');

  doc
    .fontSize(10)
    .fillColor(COLORS.secondary)
    .text(`Mes factura: ${billMonthValue || 'N/A'}`, 50, billMonthLabelY)
    .text(`Fecha límite de pago: ${paymentDeadline || dueDate || 'N/A'}`, 50, billMonthLabelY + 12)
    .text(`Próxima entrega: ${nextInvoiceDate || 'N/A'}`, 50, billMonthLabelY + 24);

  // ===== INFORMACIÓN DEL CLIENTE =====
  const clientInfoStartY = doc.y + 10;
  doc
    .rect(40, clientInfoStartY, 520, 65)
    .fill(COLORS.light);

  doc
    .fillColor(COLORS.primary)
    .fontSize(12)
    .text('Información del Cliente', 50, clientInfoStartY + 10);
  // drawLine(doc, doc.y + 2, COLORS.primary); // No es necesario con el fondo

  // Detalles: nombre completo, identificación y teléfono
  const clientInfoY = doc.y + 6;
  doc
    .fontSize(11)
    .fillColor(COLORS.text)
    .text(`Nombre completo: ${clientName || 'N/A'}`, 60, clientInfoY);

  doc
    .fontSize(10)
    .fillColor(COLORS.secondary)
    .text(`Identificación: ${clientId || 'N/A'}`, 60, clientInfoY + 16)
    .text(`Teléfono: ${clientPhone || 'N/A'}`, 60, clientInfoY + 32);

  // ===== DETALLES DEL SERVICIO ===== (Ajuste de posición)
  doc.moveDown(1);
  doc
    .fillColor(COLORS.primary)
    .fontSize(12)
    .text('Detalles del Plan Contratado', 50);
  drawLine(doc, doc.y + 2, COLORS.primary);
  

  // Tabla de detalles del servicio
  const tableY = doc.y + 10;
  const col1 = 60;
  const col2 = 200;
  
  // Función helper para agregar fila a la tabla
  function addTableRow(label, value, y, bold = false) {
    doc
      .fillColor(COLORS.secondary)
      .fontSize(10)
      .text(label, col1, y);
    
    doc
      .fillColor(bold ? COLORS.primary : COLORS.text)
      .fontSize(bold ? 11 : 10)
      .text(value, col2, y, { width: 340 });
    
    return doc.y;
  }

  let currentY = tableY;
  
  // Plan y Tecnología
  // Lógica para simplificar el nombre del plan
  let simplePlanName = 'Internet'; // Por defecto es internet
  if (clientHasTv) {
    // Si el servicio principal no es de internet, es solo TV
    if (!serviceType || serviceType.toLowerCase().includes('general')) {
      simplePlanName = 'Televisión';
    } else { // Si tiene servicio de internet y además TV
      simplePlanName = 'Internet y Televisión';
    }
  }
  currentY = addTableRow('Plan Contratado:', simplePlanName, currentY, true);
  currentY = addTableRow('Tecnología:', technology?.name || 'Fibra Óptica hasta su Hogar (FTTH)', currentY + 3);
  
  // Velocidad y descripción
  currentY = addTableRow('Velocidad de Bajada:', technology?.downloadSpeed || '20 Mbps*', currentY + 3);
  currentY = addTableRow('Descripción:', technology?.description || 'Conexión directa de fibra óptica hasta el domicilio', currentY + 3);
  
  // Uso recomendado
  currentY = addTableRow('Uso Recomendado:', technology?.usage || 'Navegación web, correo electrónico, redes sociales, y streaming en calidad HD.', currentY + 3);
  
  // Beneficio clave
  currentY = addTableRow('Beneficio Clave:', technology?.benefit || 'Conexión estable y fiable ideal para el trabajo o estudio remoto.', currentY + 3);





  // Notas al pie
  currentY += 15;
  doc
    .fontSize(8)
    .fillColor(COLORS.secondary)
    .text('* La velocidad puede variar según las condiciones de la red y la cantidad de dispositivos conectados.', col1, currentY)
    .moveDown(0.3)
    .text('** Sujeto a cobertura y disponibilidad técnica en la zona.');

  // ===== TABLA DE PAGO =====
  doc.moveDown(1);
  doc
    .fillColor(COLORS.primary)
    .fontSize(12)
    .text('Resumen de Factura', 50);
  drawLine(doc, doc.y + 2, COLORS.primary);

  // Encabezado tabla
  const startY = doc.y + 10;
  doc
    .fontSize(10)
    .fillColor(COLORS.secondary)
    .text('Descripción', 60, startY)
    .text('Monto', 460, startY);

  drawLine(doc, startY + 15);

  // Fila
  doc
    .fillColor(COLORS.text)
    .fontSize(11) 
    // Usar directamente el nombre simple del plan para la descripción del resumen.
    .text(simplePlanName, 60, startY + 25, { width: 380 })
    .text(`$${Number(amount).toLocaleString('es-CO')}`, 460, startY + 25);

  drawLine(doc, startY + 45);

  // Total
  doc
    .fontSize(12)
    .fillColor(COLORS.success)
    .text('TOTAL A PAGAR:', 340, startY + 65)
    .fontSize(18)
    .fillColor(COLORS.success)
    .text(`$${Number(amount).toLocaleString('es-CO')}`, 440, startY + 60);

  // ===== MÉTODO DE PAGO =====
  doc.moveDown(1.5);
  doc
    .fillColor(COLORS.primary)
    .fontSize(12)
    .text('Método de Pago', 50);
  drawLine(doc, doc.y + 2, COLORS.primary);

  const bankY = doc.y + 10;
  doc
    .fillColor(COLORS.text)
    .fontSize(10)
    .text(`Banco: ${process.env.COMPANY_BANK || 'Bancolombia'}`, 60, bankY)
    .text(`Tipo de cuenta: ${process.env.COMPANY_BANK_TYPE || 'Ahorros'}`, 60, bankY + 15)
    .text(`Número: ${process.env.COMPANY_BANK_ACCOUNT || '000-000000-00'}`, 60, bankY + 30)
    .text(`Titular: ${process.env.COMPANY_BANK_BENEFICIARY || process.env.COMPANY_NAME || 'Mi Empresa ISP'}`, 60, bankY + 45)
    .moveDown(1.5)
    .fillColor(COLORS.accent)
    .fontSize(9)
    .text('Una vez realizado el pago, por favor envíe el comprobante a nuestro WhatsApp o correo electrónico para confirmar su transacción.', 60, doc.y, {
      width: 480,
      align: 'left'
    });

  // ===== PIE DE PÁGINA =====
  const footerY = doc.page.height - 80;
  drawLine(doc, footerY, COLORS.primary);

  doc
    .fontSize(9)
    .fillColor(COLORS.secondary)
    .text('Gracias por seguir confiando en FibraSpeed.', 0, footerY + 10, { align: 'center' })
    .text('Trabajamos cada día para ofrecerle la mejor conexión posible.', 0, footerY + 22, { align: 'center' });

  doc.end();

  return new Promise((resolve, reject) => {
    stream.on('finish', () => resolve(filePath));
    stream.on('error', reject);
  });
}

module.exports = { generateInvoicePdf };
