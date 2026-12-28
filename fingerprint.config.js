// Pliki czytane przez wtyczki z dysku nie wchodzą same do fingerprintu: bez tego zmiana w plugins/ocr poszłaby jako OTA,
// a telefon zostałby ze starym kodem natywnym.
module.exports = { extraSources: [{ type: 'dir', filePath: 'plugins/ocr', reasons: ['withReceiptOcr'] }] };
