/**
 * ============================================================================
 * BELIBOSS APOTEK — GOOGLE APPS SCRIPT ENGINE (Code.gs)
 * Sistem Perhitungan, Usulan Pengadaan (e-SP), Komparasi PBF, Master SKU,
 * Defekta, Usulan Outlet, dan Riwayat Pembelian Berbasis Google Sheets
 * ============================================================================
 * Fitur Penalaran Terpadu:
 * 1. Pemisahan Nama Obat & Bentuk Sediaan/Kemasan (Tablet vs Sirup vs Salep).
 * 2. Penalaran Riwayat Harga, Tanggal Beli, & PBF Terakhir STRICTLY < Hari Ini
 *    (tanggal kalender lokal) dan HANYA dari sheet Riwayat_Pembelian.
 * 3. Jika belum ada riwayat sebelum hari ini -> otomatis kosong ('-' / Barang Baru).
 * 4. Simpan transaksi hari ini ke Riwayat_Pembelian tetap mempertahankan riwayat
 *    pembelian sebelumnya (< hari ini) pada lembar Perhitungan/Usulan aktif.
 * 5. Mendukung Web App (Index.html), Menu Spreadsheet, Custom Formulas,
 *    serta Webhook JSON (doGet / doPost) untuk sinkronisasi dengan aplikasi web.
 * ============================================================================
 */

const SHEET_NAMES = {
  REGULER: 'Perhitungan_Reguler',
  PREKURSOR: 'Perhitungan_Prekursor',
  OOT: 'Perhitungan_OOT',
  RETUR: 'Perhitungan_Retur',
  MASTER: 'Master_Obat',
  PRICELIST: 'Pricelist_PBF',
  HISTORY: 'Riwayat_Pembelian',
  DEFEKTA: 'Defekta',
  USULAN_OBAT: 'Usulan_Obat',
  SUPPLIERS: 'PBF_Supplier',
  SETTINGS: 'Pengaturan',
};

const CATEGORY_TO_SHEET = {
  reguler: SHEET_NAMES.REGULER,
  prekursor: SHEET_NAMES.PREKURSOR,
  oot: SHEET_NAMES.OOT,
  retur: SHEET_NAMES.RETUR,
};

const CALC_HEADERS = [
  'ID', 'SKU', 'Nama Obat', 'Bentuk Sediaan', 'Kemasan / Satuan', 'Pabrik',
  'HNA', 'Diskon (%)', 'PPN 11%', 'HPP / Harga Jadi', 'Minta', 'Beli',
  'PBF Order', 'History Harga (< Hari Ini)', 'Tgl Beli Terakhir', 'PBF Terakhir',
  'Stok', 'Catatan', 'Barang Baru', 'Override Hist Harga', 'Override Tgl', 'Override PBF'
];

const MASTER_HEADERS = [
  'ID', 'SKU', 'Nama Obat', 'Kategori', 'Bentuk Sediaan', 'Kemasan', 'Satuan',
  'Pabrik', 'PBF Utama', 'HNA', 'PPN 11%', 'History Harga', 'Tanggal', 'Stok', 'Min Stok', 'No Izin Edar'
];

const PRICELIST_HEADERS = [
  'ID', 'SKU', 'Nama Obat', 'PBF / Distributor', 'HNA', 'Diskon (%)', 'PPN 11%',
  'HPP Bersih', 'Stok PBF', 'Tgl Update', 'Kontak PBF', 'Catatan'
];

const HISTORY_HEADERS = [
  'ID', 'Tanggal', 'No SP', 'Kategori', 'SKU', 'Nama Obat', 'Satuan',
  'Bentuk Sediaan', 'PBF / Distributor', 'HNA', 'Diskon (%)', 'HPP', 'Qty', 'Total', 'Catatan'
];

const DEFEKTA_HEADERS = [
  'ID', 'SKU', 'Nama Obat', 'Kategori', 'Stok', 'Min Stok', 'Satuan',
  'Pabrik', 'PBF', 'HNA', 'Diskon (%)', 'HPP', 'Jumlah Usul', 'Prioritas', 'Status', 'Tgl Dicatat', 'Catatan'
];

const USULAN_OBAT_HEADERS = [
  'ID', 'Tanggal', 'Apotek / Outlet Peminta', 'Nama Obat', 'Jumlah', 'Satuan',
  'Kategori', 'Prioritas', 'Status', 'Pemohon', 'Pabrik', 'PBF', 'Perkiraan HNA', 'Catatan'
];

const SUPPLIER_HEADERS = [
  'ID', 'Kode PBF', 'Nama PBF', 'Alamat', 'Nama Sales', 'Kontak Sales',
  'Tempo (Hari)', 'Min Order', 'Diskon COD (%)', 'Catatan'
];

const SETTINGS_HEADERS = ['Key', 'Value'];

// ============================================================================
// 1. MENU SPREADSHEET & WEB APP ENTRYPOINT (doGet / doPost)
// ============================================================================

function onOpen() {
  try {
    SpreadsheetApp.getUi()
      .createMenu('🏥 Beliboss Apotek')
      .addItem('🚀 Inisialisasi / Rapikan Semua Sheet', 'initializeSheets')
      .addItem('🔄 Sinkronkan Riwayat (< Hari Ini) ke Perhitungan', 'syncAllCalculationSheetsHistory')
      .addItem('⚡ Pilih PBF Termurah Otomatis (Sheet Aktif)', 'applyBestPricesToActiveSheet')
      .addSeparator()
      .addItem('ℹ️ Info URL Web App', 'showWebAppDeploymentInfo_')
      .addToUi();
  } catch (err) {
    Logger.log('onOpen error: ' + err);
  }
}

function doGet(e) {
  var action = e && e.parameter ? e.parameter.action : '';
  if (action === 'exportState') {
    var state = getAppState();
    return ContentService
      .createTextOutput(JSON.stringify({ success: true, data: state, timestamp: new Date().toISOString() }))
      .setMimeType(ContentService.MimeType.JSON);
  }

  return HtmlService
    .createTemplateFromFile('Index')
    .evaluate()
    .setTitle('Beliboss Apotek — Sistem Pengadaan & e-SP')
    .setXFrameOptionsMode(HtmlService.XFrameOptionsMode.ALLOWALL)
    .addMetaTag('viewport', 'width=device-width, initial-scale=1');
}

function doPost(e) {
  try {
    var raw = e && e.postData && e.postData.contents ? e.postData.contents : '{}';
    var payload = JSON.parse(raw);
    var action = payload.action || 'syncAll';

    if (action === 'syncAll' && payload.stateData) {
      saveAllAppState(payload.stateData);
      return ContentService
        .createTextOutput(JSON.stringify({
          success: true,
          message: 'Database berhasil disinkronkan ke Google Sheets.',
          today: getLocalTodayIso_(),
        }))
        .setMimeType(ContentService.MimeType.JSON);
    }

    if (action === 'getState') {
      return ContentService
        .createTextOutput(JSON.stringify({ success: true, data: getAppState() }))
        .setMimeType(ContentService.MimeType.JSON);
    }

    return ContentService
      .createTextOutput(JSON.stringify({ success: false, error: 'Aksi tidak dikenali.' }))
      .setMimeType(ContentService.MimeType.JSON);
  } catch (err) {
    return ContentService
      .createTextOutput(JSON.stringify({ success: false, error: String(err) }))
      .setMimeType(ContentService.MimeType.JSON);
  }
}

function showWebAppDeploymentInfo_() {
  var url = ScriptApp.getService().getUrl();
  var ui = SpreadsheetApp.getUi();
  if (url) {
    ui.alert('URL Web App Beliboss', 'Web App aktif di:\n' + url + '\n\nAnda juga dapat menyalin URL ini ke menu Sinkronisasi Google Sheets di aplikasi.', ui.ButtonSet.OK);
  } else {
    ui.alert('Belum Di-deploy sebagai Web App', 'Klik menu Deploy (Terapkan) -> New Deployment (Deployment Baru) -> Web App -> Execute as: Me -> Who has access: Anyone.', ui.ButtonSet.OK);
  }
}

// ============================================================================
// 2. INISIALISASI SHEET GOOGLE SPREADSHEET
// ============================================================================

function initializeSheets() {
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  ensureSheetWithHeaders_(ss, SHEET_NAMES.REGULER, CALC_HEADERS, '#312e81');
  ensureSheetWithHeaders_(ss, SHEET_NAMES.PREKURSOR, CALC_HEADERS, '#78350f');
  ensureSheetWithHeaders_(ss, SHEET_NAMES.OOT, CALC_HEADERS, '#881337');
  ensureSheetWithHeaders_(ss, SHEET_NAMES.RETUR, CALC_HEADERS, '#7c2d12');
  ensureSheetWithHeaders_(ss, SHEET_NAMES.MASTER, MASTER_HEADERS, '#1e3a8a');
  ensureSheetWithHeaders_(ss, SHEET_NAMES.PRICELIST, PRICELIST_HEADERS, '#581c87');
  ensureSheetWithHeaders_(ss, SHEET_NAMES.HISTORY, HISTORY_HEADERS, '#0c4a6e');
  ensureSheetWithHeaders_(ss, SHEET_NAMES.DEFEKTA, DEFEKTA_HEADERS, '#134e4a');
  ensureSheetWithHeaders_(ss, SHEET_NAMES.USULAN_OBAT, USULAN_OBAT_HEADERS, '#065f46');
  ensureSheetWithHeaders_(ss, SHEET_NAMES.SUPPLIERS, SUPPLIER_HEADERS, '#713f12');
  var settingsSheet = ensureSheetWithHeaders_(ss, SHEET_NAMES.SETTINGS, SETTINGS_HEADERS, '#0f172a');

  if (settingsSheet.getLastRow() <= 1) {
    var defaultSettings = [
      ['namaApotek', 'Apotek Sehat Sejahtera'],
      ['alamatApotek', 'Jl. Merdeka No. 45, Jakarta Pusat'],
      ['sipaNo', '19880412/SIPA_31.71/2024/2.1'],
      ['namaApoteker', 'apt. Setefanus Henry, S.Farm.'],
      ['teleponApotek', '021-3456789'],
      ['siaNo', '503/0012/SIA/DPMPTSP/2023'],
      ['ppnRate', '11'],
      ['diskonCOD_reguler', '0'],
      ['diskonCOD_prekursor', '0'],
      ['diskonCOD_oot', '0'],
      ['diskonCOD_retur', '0'],
      ['targetPbf_reguler', ''],
      ['targetPbf_prekursor', ''],
      ['targetPbf_oot', ''],
      ['targetPbf_retur', ''],
    ];
    settingsSheet.getRange(2, 1, defaultSettings.length, 2).setValues(defaultSettings);
  }
  return { success: true, message: 'Semua sheet berhasil diinisialisasi.' };
}

function ensureSheetWithHeaders_(ss, sheetName, headers, headerColorHex) {
  var sheet = ss.getSheetByName(sheetName);
  if (!sheet) {
    sheet = ss.insertSheet(sheetName);
  }
  if (sheet.getLastRow() === 0) {
    var headerRange = sheet.getRange(1, 1, 1, headers.length);
    headerRange.setValues([headers]);
    headerRange.setFontWeight('bold');
    headerRange.setBackground(headerColorHex || '#1e293b');
    headerRange.setFontColor('#ffffff');
    sheet.setFrozenRows(1);
    sheet.autoResizeColumns(1, Math.min(headers.length, 16));
  }
  return sheet;
}

// ============================================================================
// 3. HELPER TANGGAL LOKAL, BENTUK SEDIAAN, & SKOR KECOCOKAN OBAT
// ============================================================================

function getLocalTodayIso_() {
  var tz = Session.getScriptTimeZone() || 'Asia/Jakarta';
  return Utilities.formatDate(new Date(), tz, 'yyyy-MM-dd');
}

function normalizeToIsoDate_(rawDate) {
  if (rawDate === null || rawDate === undefined || rawDate === '') return '';
  var tz = Session.getScriptTimeZone() || 'Asia/Jakarta';

  if (Object.prototype.toString.call(rawDate) === '[object Date]') {
    if (isNaN(rawDate.getTime())) return '';
    return Utilities.formatDate(rawDate, tz, 'yyyy-MM-dd');
  }

  var str = String(rawDate).trim();
  if (!str || str === '-' || str === '--') return '';

  // ISO YYYY-MM-DD
  var isoMatch = str.match(/^(\d{4})[-\/](\d{1,2})[-\/](\d{1,2})/);
  if (isoMatch) {
    return isoMatch[1] + '-' + ('0' + isoMatch[2]).slice(-2) + '-' + ('0' + isoMatch[3]).slice(-2);
  }

  // DD/MM/YYYY or DD-MM-YYYY
  var dmyMatch = str.match(/^(\d{1,2})[-\/](\d{1,2})[-\/](\d{4})$/);
  if (dmyMatch) {
    var d = parseInt(dmyMatch[1], 10);
    var m = parseInt(dmyMatch[2], 10);
    var y = parseInt(dmyMatch[3], 10);
    if (m >= 1 && m <= 12 && d >= 1 && d <= 31) {
      return y + '-' + ('0' + m).slice(-2) + '-' + ('0' + d).slice(-2);
    }
  }

  var parsed = new Date(str);
  if (!isNaN(parsed.getTime())) {
    return Utilities.formatDate(parsed, tz, 'yyyy-MM-dd');
  }
  return '';
}

var DOSAGE_FORM_DICT_ = {
  tablet: 'Tablet', tab: 'Tablet', tabs: 'Tablet', tbl: 'Tablet',
  kaplet: 'Kaplet', kaptab: 'Kaplet', kapl: 'Kaplet', kpl: 'Kaplet', caplet: 'Kaplet',
  kapsul: 'Kapsul', capsul: 'Kapsul', capsule: 'Kapsul', cap: 'Kapsul', caps: 'Kapsul',
  sirup: 'Sirup', syrup: 'Sirup', syr: 'Sirup', sir: 'Sirup',
  'dry syrup': 'Dry Syrup', 'sirup kering': 'Dry Syrup',
  suspensi: 'Suspensi', suspension: 'Suspensi', susp: 'Suspensi',
  'salep mata': 'Salep Mata', salep: 'Salep', ointment: 'Salep', oint: 'Salep', zalf: 'Salep',
  krim: 'Krim', cream: 'Krim', crm: 'Krim', gel: 'Gel', lotion: 'Lotion',
  'tetes mata': 'Tetes Mata', 'tetes telinga': 'Tetes Telinga', 'tetes hidung': 'Tetes Hidung',
  tetes: 'Tetes', drop: 'Drop', drops: 'Drop', gtt: 'Drop',
  injeksi: 'Injeksi', inj: 'Injeksi', ampul: 'Ampul', vial: 'Vial', infus: 'Infus',
  suppositoria: 'Suppositoria', supp: 'Suppositoria', ovula: 'Ovula',
  serbuk: 'Serbuk', sachet: 'Sachet', inhaler: 'Inhaler', nebule: 'Nebule',
};

var GENERIC_PACK_UNITS_ = {
  box: true, dos: true, doos: true, karton: true, pack: true,
  pcs: true, botol: true, btl: true, tube: true, fls: true,
  flash: true, flacon: true, pot: true, strip: true, blister: true, roll: true,
};

function parseDrugNameAndDosage_(rawName) {
  if (!rawName) return { original: '', cleanNama: '', dosageForm: '' };
  var str = String(rawName).trim();
  var lower = str.toLowerCase();
  var detectedForm = '';
  var cleaned = str;

  var multiWords = ['dry syrup', 'sirup kering', 'tetes mata', 'tetes telinga', 'tetes hidung', 'salep mata'];
  for (var i = 0; i < multiWords.length; i++) {
    var mw = multiWords[i];
    var reMw = new RegExp('\\b' + mw + '\\b', 'i');
    if (reMw.test(lower)) {
      detectedForm = DOSAGE_FORM_DICT_[mw];
      cleaned = cleaned.replace(reMw, ' ');
      break;
    }
  }

  if (!detectedForm) {
    var keys = Object.keys(DOSAGE_FORM_DICT_);
    for (var j = 0; j < keys.length; j++) {
      var kw = keys[j];
      if (kw.indexOf(' ') !== -1) continue;
      var reSw = new RegExp('\\b' + kw + '\\b\\.?', 'i');
      if (reSw.test(cleaned)) {
        detectedForm = DOSAGE_FORM_DICT_[kw];
        cleaned = cleaned.replace(reSw, ' ');
        break;
      }
    }
  }

  cleaned = cleaned.replace(/[\(\)\[\]]/g, ' ').replace(/\s+/g, ' ').trim();
  return { original: str, cleanNama: cleaned, dosageForm: detectedForm };
}

function resolveDosageDescriptor_(item) {
  var parsed = parseDrugNameAndDosage_(item.nama || '');
  var form = item.bentukSediaan ? String(item.bentukSediaan).trim() : '';
  if (!form && parsed.dosageForm) form = parsed.dosageForm;

  var packHint = String(item.satuan || item.kemasan || '').trim();
  if (!form && packHint) {
    var packParsed = parseDrugNameAndDosage_(packHint);
    if (packParsed.dosageForm) form = packParsed.dosageForm;
  }

  var normPack = packHint.toLowerCase().replace(/[^a-z0-9]/g, '');
  var isGenericPack = !!GENERIC_PACK_UNITS_[normPack];
  var baseNorm = parsed.cleanNama.toLowerCase().replace(/[^a-z0-9\s]/g, ' ').replace(/\s+/g, ' ').trim();

  return {
    baseNorm: baseNorm,
    dosageForm: form,
    packUnit: isGenericPack ? '' : normPack,
  };
}

function scoreDrugMatch_(target, candidate) {
  if (target.sku && candidate.sku && String(target.sku).trim() !== '' &&
      String(target.sku).trim().toLowerCase() === String(candidate.sku).trim().toLowerCase()) {
    return 1.0;
  }

  var t = resolveDosageDescriptor_(target);
  var c = resolveDosageDescriptor_(candidate);
  if (!t.baseNorm || !c.baseNorm) return 0;

  // Tolak keras bila bentuk sediaan berbeda (contoh: Farsifen Tablet vs Farsifen Sirup)
  if (t.dosageForm && c.dosageForm && t.dosageForm.toLowerCase() !== c.dosageForm.toLowerCase()) {
    return 0;
  }
  if (t.packUnit && c.packUnit && t.packUnit !== c.packUnit) {
    return 0;
  }

  var nameScore = 0;
  if (t.baseNorm === c.baseNorm) {
    nameScore = 1.0;
  } else {
    var tTokens = t.baseNorm.split(' ').filter(Boolean);
    var cTokens = c.baseNorm.split(' ').filter(Boolean);
    var common = 0;
    for (var i = 0; i < tTokens.length; i++) {
      if (cTokens.indexOf(tTokens[i]) !== -1) common++;
    }
    var maxLen = Math.max(tTokens.length, cTokens.length);
    nameScore = maxLen > 0 ? common / maxLen : 0;
    if (tTokens.length > 0 && cTokens.length > 0 && tTokens[0] !== cTokens[0]) {
      nameScore *= 0.6;
    }
  }

  if (nameScore < 0.72) return 0;
  if (t.dosageForm && c.dosageForm && t.dosageForm.toLowerCase() === c.dosageForm.toLowerCase()) {
    return Math.min(1.0, nameScore + 0.05);
  }
  if ((t.dosageForm && !c.dosageForm) || (!t.dosageForm && c.dosageForm)) {
    return nameScore * 0.92;
  }
  return nameScore;
}

function isInvalidOrPlaceholderPbf_(pbf) {
  if (!pbf) return true;
  var norm = String(pbf).trim().toLowerCase();
  var invalid = ['', '-', '--', '---', 'n/a', 'na', 'null', 'undefined', 'none', 'tidak ada', 'tanpa pbf', 'pbf', 'distributor', 'belum ada'];
  return invalid.indexOf(norm) !== -1;
}

// ============================================================================
// 4. PENALARAN RIWAYAT PEMBELIAN (< HARI INI) & BEST PRICE PBF
// ============================================================================

/**
 * Mengambil History Harga, Tanggal Beli Terakhir, dan PBF Terakhir
 * STRICTLY dari Riwayat_Pembelian dengan tanggal < hari ini (waktu lokal).
 * Tidak ada fallback otomatis ke Master_Obat maupun Pricelist_PBF.
 */
function findLastPurchaseInfo_(row, historyList, referenceDate) {
  var todayIso = normalizeToIsoDate_(referenceDate) || getLocalTodayIso_();

  var isExplicitBarangBaru = row.isBarangBaru === true;
  var hasPriceOverride = row.historyHargaOverride !== undefined && row.historyHargaOverride !== null && row.historyHargaOverride !== '';
  var hasTglOverride = row.tanggalOverride !== undefined && row.tanggalOverride !== null && row.tanggalOverride !== '';
  var hasPbfOverride = row.pbfTerakhirOverride !== undefined && row.pbfTerakhirOverride !== null && row.pbfTerakhirOverride !== '';

  var rawDrug = String(row.nama || '').trim();
  if (!rawDrug) {
    return {
      pbf: isExplicitBarangBaru ? '-' : (hasPbfOverride ? String(row.pbfTerakhirOverride).trim() || '-' : '-'),
      tanggal: isExplicitBarangBaru ? '-' : (hasTglOverride ? String(row.tanggalOverride).trim() || '-' : '-'),
      historyHarga: isExplicitBarangBaru ? 0 : (hasPriceOverride ? Number(row.historyHargaOverride) || 0 : 0),
      source: (isExplicitBarangBaru || hasPbfOverride || hasTglOverride || hasPriceOverride) ? 'manual' : 'none',
      isBarangBaru: isExplicitBarangBaru || (!hasPbfOverride && !hasTglOverride && !hasPriceOverride),
    };
  }

  var target = {
    sku: row.sku || '',
    nama: rawDrug,
    satuan: row.satuan || '',
    kemasan: row.kemasan || '',
    bentukSediaan: row.bentukSediaan || '',
  };

  var matched = [];
  for (var i = 0; i < historyList.length; i++) {
    var h = historyList[i];
    var entryIso = normalizeToIsoDate_(h.tgl);
    // Wajib bertanggal valid dan strictly SEBELUM hari ini
    if (!/^\d{4}-\d{2}-\d{2}$/.test(entryIso) || entryIso >= todayIso) continue;

    var score = scoreDrugMatch_(target, {
      sku: h.sku || '',
      nama: h.nama || '',
      satuan: h.satuan || '',
      bentukSediaan: h.bentukSediaan || '',
    });
    if (score >= 0.78) {
      matched.push({ item: h, entryIso: entryIso, score: score, idx: i });
    }
  }

  matched.sort(function (a, b) {
    if (a.entryIso !== b.entryIso) return a.entryIso < b.entryIso ? 1 : -1;
    if (Math.abs(a.score - b.score) > 0.05) return b.score - a.score;
    return b.idx - a.idx;
  });

  var candidate = null;
  if (matched.length > 0) {
    var top = matched[0].item;
    var hppVal = Number(top.hpp) || 0;
    if (hppVal <= 0 && Number(top.hna) > 0) {
      hppVal = Math.round(Number(top.hna) * ((100 - (Number(top.diskon) || 0)) / 100) * 1.11 * 100) / 100;
    }
    var pbfVal = !isInvalidOrPlaceholderPbf_(top.pbf) ? String(top.pbf).trim() : '';
    candidate = {
      pbf: pbfVal || '-',
      tanggal: matched[0].entryIso,
      historyHarga: Math.round(hppVal * 100) / 100,
    };
  }

  var outPbf = isExplicitBarangBaru
    ? '-'
    : (hasPbfOverride ? (String(row.pbfTerakhirOverride).trim() || '-') : (candidate ? candidate.pbf : '-'));

  var outTgl = isExplicitBarangBaru
    ? '-'
    : (hasTglOverride ? (normalizeToIsoDate_(row.tanggalOverride) || String(row.tanggalOverride).trim() || '-') : (candidate ? candidate.tanggal : '-'));

  var outHarga = isExplicitBarangBaru
    ? 0
    : (hasPriceOverride ? (Number(row.historyHargaOverride) || 0) : (candidate ? candidate.historyHarga : 0));

  var source = isExplicitBarangBaru || hasPbfOverride || hasTglOverride || hasPriceOverride
    ? 'manual'
    : (candidate ? 'riwayat' : 'none');

  var isBaru = isExplicitBarangBaru || (outPbf === '-' && outTgl === '-' && outHarga <= 0);

  return {
    pbf: outPbf,
    tanggal: outTgl,
    historyHarga: outHarga,
    source: source,
    isBarangBaru: isBaru,
  };
}

function findBestPriceForDrug_(row, priceList) {
  if (!row || !row.nama || !priceList || priceList.length === 0) return null;
  var target = {
    sku: row.sku || '',
    nama: row.nama || '',
    satuan: row.satuan || '',
    kemasan: row.kemasan || '',
    bentukSediaan: row.bentukSediaan || '',
  };
  var isPpn = row.includePpn !== false;
  var candidates = [];

  for (var i = 0; i < priceList.length; i++) {
    var offer = priceList[i];
    if (!offer.nama || Number(offer.hna) <= 0 || isInvalidOrPlaceholderPbf_(offer.pbf)) continue;
    var score = scoreDrugMatch_(target, { sku: offer.sku || '', nama: offer.nama || '' });
    if (score >= 0.78) {
      var netto = Number(offer.hna) * ((100 - (Number(offer.diskon) || 0)) / 100);
      var effHpp = isPpn ? Math.round(netto * 1.11 * 100) / 100 : Math.round(netto * 100) / 100;
      candidates.push({ offer: offer, effHpp: effHpp, score: score });
    }
  }

  if (candidates.length === 0) return null;
  candidates.sort(function (a, b) {
    if (a.effHpp !== b.effHpp) return a.effHpp - b.effHpp;
    return b.score - a.score;
  });
  return candidates[0];
}

// Custom Formula Spreadsheet: =CEK_RIWAYAT_TERAKHIR(A2, B2)
function CEK_RIWAYAT_TERAKHIR(namaObat, kemasanAtauSatuan) {
  if (!namaObat) return '-';
  var state = getAppState();
  var info = findLastPurchaseInfo_(
    { nama: String(namaObat), kemasan: String(kemasanAtauSatuan || ''), satuan: String(kemasanAtauSatuan || '') },
    state.history
  );
  if (info.isBarangBaru) return 'Barang Baru (-)';
  return info.tanggal + ' | ' + info.pbf + ' | Rp ' + Number(info.historyHarga).toLocaleString('id-ID');
}

// Custom Formula Spreadsheet: =CEK_PBF_TERMURAH(A2, B2)
function CEK_PBF_TERMURAH(namaObat, kemasanAtauSatuan) {
  if (!namaObat) return '-';
  var state = getAppState();
  var best = findBestPriceForDrug_(
    { nama: String(namaObat), kemasan: String(kemasanAtauSatuan || ''), satuan: String(kemasanAtauSatuan || '') },
    state.priceList
  );
  if (!best) return '-';
  return best.offer.pbf + ' (Rp ' + Number(best.effHpp).toLocaleString('id-ID') + ')';
}

// ============================================================================
// 5. BACA & TULIS DATABASE GOOGLE SHEETS (RPC UNTUK WEB APP & WEBHOOK)
// ============================================================================

function readSheetObjects_(ss, sheetName, mapperFn) {
  var sheet = ss.getSheetByName(sheetName);
  if (!sheet || sheet.getLastRow() <= 1) return [];
  var values = sheet.getDataRange().getValues();
  var list = [];
  for (var i = 1; i < values.length; i++) {
    var r = values[i];
    if (r.join('').trim() === '') continue;
    list.push(mapperFn(r, i));
  }
  return list;
}

function writeSheetObjects_(ss, sheetName, headers, rowsArray, headerColorHex) {
  var sheet = ensureSheetWithHeaders_(ss, sheetName, headers, headerColorHex);
  var lastRow = sheet.getLastRow();
  if (lastRow > 1) {
    sheet.getRange(2, 1, lastRow - 1, headers.length).clearContent();
  }
  if (rowsArray.length > 0) {
    sheet.getRange(2, 1, rowsArray.length, headers.length).setValues(rowsArray);
  }
}

function getSettingsMap_(ss) {
  var sheet = ss.getSheetByName(SHEET_NAMES.SETTINGS);
  var map = {
    namaApotek: 'Apotek Sehat Sejahtera',
    alamatApotek: 'Jl. Merdeka No. 45, Jakarta Pusat',
    sipaNo: '19880412/SIPA_31.71/2024/2.1',
    namaApoteker: 'apt. Setefanus Henry, S.Farm.',
    teleponApotek: '',
    siaNo: '',
    ppnRate: 11,
  };
  if (!sheet || sheet.getLastRow() <= 1) return map;
  var values = sheet.getDataRange().getValues();
  for (var i = 1; i < values.length; i++) {
    var k = String(values[i][0] || '').trim();
    var v = values[i][1];
    if (k) map[k] = v;
  }
  map.ppnRate = Number(map.ppnRate) || 11;
  return map;
}

function mapCalcRow_(r, idx) {
  var includePpn = r[8] === false || String(r[8]).toUpperCase() === 'FALSE' || String(r[8]).toLowerCase() === 'tidak' ? false : true;
  var hna = Number(r[6]) || 0;
  var diskonPct = Number(r[7]) || 0;
  var netto = hna * ((100 - diskonPct) / 100);
  var hnaPlusPpn = includePpn ? Math.round(netto * 1.11 * 100) / 100 : Math.round(netto * 100) / 100;
  return {
    id: String(r[0] || ('row_' + idx)),
    sku: String(r[1] || ''),
    nama: String(r[2] || ''),
    bentukSediaan: String(r[3] || ''),
    kemasan: String(r[4] || ''),
    satuan: String(r[4] || ''),
    pabrik: String(r[5] || ''),
    hna: hna,
    diskonPct: diskonPct,
    includePpn: includePpn,
    hnaPlusPpn: Number(r[9]) > 0 ? Number(r[9]) : hnaPlusPpn,
    minta: Number(r[10]) || 0,
    beli: Number(r[11]) || 0,
    pbf: String(r[12] || ''),
    historyHarga: Number(r[13]) || 0,
    tanggal: normalizeToIsoDate_(r[14]) || (r[14] ? String(r[14]) : ''),
    pbfTerakhir: String(r[15] || ''),
    stok: r[16] !== undefined && r[16] !== null ? r[16] : 0,
    catatan: String(r[17] || ''),
    isBarangBaru: r[18] === true || String(r[18]).toUpperCase() === 'TRUE',
    historyHargaOverride: r[19] !== '' && r[19] !== null && r[19] !== undefined ? Number(r[19]) : undefined,
    tanggalOverride: r[20] ? String(r[20]) : undefined,
    pbfTerakhirOverride: r[21] ? String(r[21]) : undefined,
  };
}

function serializeCalcRow_(row) {
  var isPpn = row.includePpn !== false;
  var netto = (Number(row.hna) || 0) * ((100 - (Number(row.diskonPct) || 0)) / 100);
  var hpp = isPpn ? Math.round(netto * 1.11 * 100) / 100 : Math.round(netto * 100) / 100;
  return [
    row.id || ('row_' + new Date().getTime()),
    row.sku || '',
    row.nama || '',
    row.bentukSediaan || '',
    row.kemasan || row.satuan || '',
    row.pabrik || '',
    Number(row.hna) || 0,
    Number(row.diskonPct) || 0,
    isPpn,
    hpp,
    Number(row.minta) || 0,
    Number(row.beli) || 0,
    row.pbf || '',
    Number(row.historyHarga) || 0,
    row.tanggal || '',
    row.pbfTerakhir || '',
    row.stok !== undefined ? row.stok : 0,
    row.catatan || '',
    row.isBarangBaru === true,
    row.historyHargaOverride !== undefined && row.historyHargaOverride !== null ? row.historyHargaOverride : '',
    row.tanggalOverride || '',
    row.pbfTerakhirOverride || '',
  ];
}

function getAppState() {
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  initializeSheets();
  var settingsMap = getSettingsMap_(ss);

  var history = readSheetObjects_(ss, SHEET_NAMES.HISTORY, function (r, i) {
    return {
      id: String(r[0] || ('hist_' + i)),
      tgl: normalizeToIsoDate_(r[1]) || String(r[1] || ''),
      noSp: String(r[2] || ''),
      kategori: String(r[3] || 'reguler').toLowerCase(),
      sku: String(r[4] || ''),
      nama: String(r[5] || ''),
      satuan: String(r[6] || ''),
      bentukSediaan: String(r[7] || ''),
      pbf: String(r[8] || ''),
      hna: Number(r[9]) || 0,
      diskon: Number(r[10]) || 0,
      hpp: Number(r[11]) || 0,
      qty: Number(r[12]) || 0,
      total: Number(r[13]) || 0,
      catatan: String(r[14] || ''),
    };
  });

  // Terapkan penalaran riwayat < hari ini secara live saat membaca baris perhitungan
  var hydrateCalcRows = function (sheetName) {
    var rows = readSheetObjects_(ss, sheetName, mapCalcRow_);
    return rows.map(function (row) {
      var info = findLastPurchaseInfo_(row, history);
      row.historyHarga = info.historyHarga;
      row.tanggal = info.tanggal === '-' ? '' : info.tanggal;
      row.pbfTerakhir = info.pbf === '-' ? '' : info.pbf;
      return row;
    });
  };

  return {
    todayLocal: getLocalTodayIso_(),
    rows: {
      reguler: hydrateCalcRows(SHEET_NAMES.REGULER),
      prekursor: hydrateCalcRows(SHEET_NAMES.PREKURSOR),
      oot: hydrateCalcRows(SHEET_NAMES.OOT),
      retur: hydrateCalcRows(SHEET_NAMES.RETUR),
    },
    diskonCOD: {
      reguler: Number(settingsMap.diskonCOD_reguler) || 0,
      prekursor: Number(settingsMap.diskonCOD_prekursor) || 0,
      oot: Number(settingsMap.diskonCOD_oot) || 0,
      retur: Number(settingsMap.diskonCOD_retur) || 0,
    },
    targetPbfOrder: {
      reguler: String(settingsMap.targetPbf_reguler || ''),
      prekursor: String(settingsMap.targetPbf_prekursor || ''),
      oot: String(settingsMap.targetPbf_oot || ''),
      retur: String(settingsMap.targetPbf_retur || ''),
    },
    masterList: readSheetObjects_(ss, SHEET_NAMES.MASTER, function (r, i) {
      return {
        id: String(r[0] || ('m_' + i)),
        sku: String(r[1] || ''),
        nama: String(r[2] || ''),
        kategori: String(r[3] || 'reguler').toLowerCase(),
        bentukSediaan: String(r[4] || ''),
        kemasan: String(r[5] || ''),
        satuan: String(r[6] || ''),
        pabrik: String(r[7] || ''),
        pbf: String(r[8] || ''),
        hna: Number(r[9]) || 0,
        includePpn: r[10] === false || String(r[10]).toUpperCase() === 'FALSE' ? false : true,
        historyHarga: Number(r[11]) || 0,
        tanggal: normalizeToIsoDate_(r[12]) || '',
        stok: Number(r[13]) || 0,
        minStok: Number(r[14]) || 0,
        nomorIzinEdar: String(r[15] || ''),
      };
    }),
    priceList: readSheetObjects_(ss, SHEET_NAMES.PRICELIST, function (r, i) {
      return {
        id: String(r[0] || ('pl_' + i)),
        sku: String(r[1] || ''),
        nama: String(r[2] || ''),
        pbf: String(r[3] || ''),
        hna: Number(r[4]) || 0,
        diskon: Number(r[5]) || 0,
        includePpn: r[6] === false || String(r[6]).toUpperCase() === 'FALSE' ? false : true,
        hpp: Number(r[7]) || 0,
        stok: Number(r[8]) || 0,
        tglUpdate: normalizeToIsoDate_(r[9]) || '',
        kontakPbf: String(r[10] || ''),
        catatan: String(r[11] || ''),
      };
    }),
    history: history,
    defektaList: readSheetObjects_(ss, SHEET_NAMES.DEFEKTA, function (r, i) {
      return {
        id: String(r[0] || ('def_' + i)),
        sku: String(r[1] || ''),
        nama: String(r[2] || ''),
        kategori: String(r[3] || 'reguler').toLowerCase(),
        stok: Number(r[4]) || 0,
        minStok: Number(r[5]) || 0,
        satuan: String(r[6] || 'Box'),
        pabrik: String(r[7] || ''),
        pbf: String(r[8] || ''),
        hna: Number(r[9]) || 0,
        diskon: Number(r[10]) || 0,
        hpp: Number(r[11]) || 0,
        jumlahUsul: Number(r[12]) || 0,
        prioritas: String(r[13] || 'rutin').toLowerCase(),
        status: String(r[14] || 'menipis').toLowerCase(),
        tglDicatat: normalizeToIsoDate_(r[15]) || '',
        catatan: String(r[16] || ''),
      };
    }),
    usulanObatList: readSheetObjects_(ss, SHEET_NAMES.USULAN_OBAT, function (r, i) {
      return {
        id: String(r[0] || ('usul_' + i)),
        tanggal: normalizeToIsoDate_(r[1]) || '',
        apotekPeminta: String(r[2] || ''),
        namaObat: String(r[3] || ''),
        jumlah: Number(r[4]) || 0,
        satuan: String(r[5] || 'Box'),
        kategori: String(r[6] || 'reguler').toLowerCase(),
        prioritas: String(r[7] || 'rutin').toLowerCase(),
        status: String(r[8] || 'menunggu').toLowerCase(),
        pemohon: String(r[9] || ''),
        pabrik: String(r[10] || ''),
        pbf: String(r[11] || ''),
        perkiraanHna: Number(r[12]) || 0,
        catatan: String(r[13] || ''),
      };
    }),
    suppliers: readSheetObjects_(ss, SHEET_NAMES.SUPPLIERS, function (r, i) {
      return {
        id: String(r[0] || ('sup_' + i)),
        kode: String(r[1] || ''),
        nama: String(r[2] || ''),
        alamat: String(r[3] || ''),
        salesNama: String(r[4] || ''),
        salesKontak: String(r[5] || ''),
        tempoHari: Number(r[6]) || 0,
        minOrder: Number(r[7]) || 0,
        diskonCODDefault: Number(r[8]) || 0,
        catatan: String(r[9] || ''),
      };
    }),
    settings: {
      namaApotek: String(settingsMap.namaApotek || ''),
      alamatApotek: String(settingsMap.alamatApotek || ''),
      sipaNo: String(settingsMap.sipaNo || ''),
      namaApoteker: String(settingsMap.namaApoteker || ''),
      teleponApotek: String(settingsMap.teleponApotek || ''),
      siaNo: String(settingsMap.siaNo || ''),
      ppnRate: Number(settingsMap.ppnRate) || 11,
    },
  };
}

function saveCalculationRows(kategori, rows, targetPbf, diskonCod) {
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  var sheetName = CATEGORY_TO_SHEET[kategori] || SHEET_NAMES.REGULER;
  var serialized = (rows || []).map(serializeCalcRow_);
  writeSheetObjects_(ss, sheetName, CALC_HEADERS, serialized);
  upsertSettingsEntries_(ss, [
    ['diskonCOD_' + kategori, String(Number(diskonCod) || 0)],
    ['targetPbf_' + kategori, String(targetPbf || '')],
  ]);
  return { success: true };
}

function saveMasterList(items) {
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  var rows = (items || []).map(function (m) {
    return [
      m.id || ('m_' + new Date().getTime()), m.sku || '', m.nama || '', m.kategori || 'reguler',
      m.bentukSediaan || '', m.kemasan || '', m.satuan || '', m.pabrik || '', m.pbf || '-',
      Number(m.hna) || 0, m.includePpn !== false, Number(m.historyHarga) || 0,
      m.tanggal || '', Number(m.stok) || 0, Number(m.minStok) || 0, m.nomorIzinEdar || '',
    ];
  });
  writeSheetObjects_(ss, SHEET_NAMES.MASTER, MASTER_HEADERS, rows, '#1e3a8a');
  return { success: true };
}

function savePriceList(items) {
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  var rows = (items || []).map(function (p) {
    var isPpn = p.includePpn !== false;
    var netto = (Number(p.hna) || 0) * ((100 - (Number(p.diskon) || 0)) / 100);
    var hpp = Number(p.hpp) > 0 ? Number(p.hpp) : (isPpn ? Math.round(netto * 1.11) : Math.round(netto));
    return [
      p.id || ('pl_' + new Date().getTime()), p.sku || '', p.nama || '', p.pbf || '',
      Number(p.hna) || 0, Number(p.diskon) || 0, isPpn, hpp,
      Number(p.stok) || 0, p.tglUpdate || getLocalTodayIso_(), p.kontakPbf || '', p.catatan || '',
    ];
  });
  writeSheetObjects_(ss, SHEET_NAMES.PRICELIST, PRICELIST_HEADERS, rows, '#581c87');
  return { success: true };
}

function saveHistoryList(items) {
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  var rows = (items || []).map(function (h) {
    return [
      h.id || ('hist_' + new Date().getTime()), normalizeToIsoDate_(h.tgl) || h.tgl || getLocalTodayIso_(),
      h.noSp || '', h.kategori || 'reguler', h.sku || '', h.nama || '', h.satuan || '',
      h.bentukSediaan || '', h.pbf || '', Number(h.hna) || 0, Number(h.diskon) || 0,
      Number(h.hpp) || 0, Number(h.qty) || 0, Number(h.total) || 0, h.catatan || '',
    ];
  });
  writeSheetObjects_(ss, SHEET_NAMES.HISTORY, HISTORY_HEADERS, rows, '#0c4a6e');
  return { success: true };
}

function saveDefektaList(items) {
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  var rows = (items || []).map(function (d) {
    return [
      d.id || ('def_' + new Date().getTime()), d.sku || '', d.nama || '', d.kategori || 'reguler',
      Number(d.stok) || 0, Number(d.minStok) || 0, d.satuan || 'Box', d.pabrik || '',
      d.pbf || '', Number(d.hna) || 0, Number(d.diskon) || 0, Number(d.hpp) || 0,
      Number(d.jumlahUsul) || 0, d.prioritas || 'rutin', d.status || 'menipis',
      d.tglDicatat || getLocalTodayIso_(), d.catatan || '',
    ];
  });
  writeSheetObjects_(ss, SHEET_NAMES.DEFEKTA, DEFEKTA_HEADERS, rows, '#134e4a');
  return { success: true };
}

function saveUsulanObatList(items) {
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  var rows = (items || []).map(function (u) {
    return [
      u.id || ('usul_' + new Date().getTime()), u.tanggal || getLocalTodayIso_(),
      u.apotekPeminta || '', u.namaObat || '', Number(u.jumlah) || 0, u.satuan || 'Box',
      u.kategori || 'reguler', u.prioritas || 'rutin', u.status || 'menunggu',
      u.pemohon || '', u.pabrik || '', u.pbf || '', Number(u.perkiraanHna) || 0, u.catatan || '',
    ];
  });
  writeSheetObjects_(ss, SHEET_NAMES.USULAN_OBAT, USULAN_OBAT_HEADERS, rows, '#065f46');
  return { success: true };
}

function saveSuppliersList(items) {
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  var rows = (items || []).map(function (s) {
    return [
      s.id || ('sup_' + new Date().getTime()), s.kode || '', s.nama || '', s.alamat || '',
      s.salesNama || '', s.salesKontak || '', Number(s.tempoHari) || 0,
      Number(s.minOrder) || 0, Number(s.diskonCODDefault) || 0, s.catatan || '',
    ];
  });
  writeSheetObjects_(ss, SHEET_NAMES.SUPPLIERS, SUPPLIER_HEADERS, rows, '#713f12');
  return { success: true };
}

function saveSettingsProfile(settings) {
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  upsertSettingsEntries_(ss, [
    ['namaApotek', settings.namaApotek || ''],
    ['alamatApotek', settings.alamatApotek || ''],
    ['sipaNo', settings.sipaNo || ''],
    ['namaApoteker', settings.namaApoteker || ''],
    ['teleponApotek', settings.teleponApotek || ''],
    ['siaNo', settings.siaNo || ''],
    ['ppnRate', String(Number(settings.ppnRate) || 11)],
  ]);
  return { success: true };
}

function upsertSettingsEntries_(ss, pairs) {
  var sheet = ensureSheetWithHeaders_(ss, SHEET_NAMES.SETTINGS, SETTINGS_HEADERS, '#0f172a');
  var values = sheet.getDataRange().getValues();
  var keyIndex = {};
  for (var i = 1; i < values.length; i++) {
    keyIndex[String(values[i][0] || '').trim()] = i + 1;
  }
  pairs.forEach(function (pair) {
    var rIdx = keyIndex[pair[0]];
    if (rIdx) {
      sheet.getRange(rIdx, 2).setValue(pair[1]);
    } else {
      sheet.appendRow([pair[0], pair[1]]);
    }
  });
}

function saveAllAppState(state) {
  initializeSheets();
  if (state.rows) {
    saveCalculationRows('reguler', state.rows.reguler || [], (state.targetPbfOrder || {}).reguler || '', (state.diskonCOD || {}).reguler || 0);
    saveCalculationRows('prekursor', state.rows.prekursor || [], (state.targetPbfOrder || {}).prekursor || '', (state.diskonCOD || {}).prekursor || 0);
    saveCalculationRows('oot', state.rows.oot || [], (state.targetPbfOrder || {}).oot || '', (state.diskonCOD || {}).oot || 0);
    saveCalculationRows('retur', state.rows.retur || [], (state.targetPbfOrder || {}).retur || '', (state.diskonCOD || {}).retur || 0);
  }
  if (state.masterList) saveMasterList(state.masterList);
  if (state.priceList) savePriceList(state.priceList);
  if (state.history) saveHistoryList(state.history);
  if (state.defektaList) saveDefektaList(state.defektaList);
  if (state.usulanObatList) saveUsulanObatList(state.usulanObatList);
  if (state.suppliers) saveSuppliersList(state.suppliers);
  if (state.settings) saveSettingsProfile(state.settings);
  return { success: true };
}

// ============================================================================
// 6. SIMPAN TRANSAKSI HARI INI KE RIWAYAT (RETENSI RIWAYAT SEBELUMNYA)
// ============================================================================

function commitCategoryToHistory(kategori, targetPbf, noSp, rows, diskonCod) {
  var state = getAppState();
  var txDate = getLocalTodayIso_();
  var newHistoryEntries = [];
  var updatedMaster = state.masterList.slice();

  (rows || []).forEach(function (r, idx) {
    var qty = Number(r.beli) > 0 ? Number(r.beli) : Number(r.minta);
    if (!r.nama || qty <= 0) return;

    var isPpn = r.includePpn !== false;
    var netto = (Number(r.hna) || 0) * ((100 - (Number(r.diskonPct) || 0)) / 100);
    var hpp = isPpn ? Math.round(netto * 1.11 * 100) / 100 : Math.round(netto * 100) / 100;
    var activePbf = (!isInvalidOrPlaceholderPbf_(targetPbf) ? targetPbf : '') || (!isInvalidOrPlaceholderPbf_(r.pbf) ? r.pbf : '-');

    newHistoryEntries.push({
      id: 'hist_' + new Date().getTime() + '_' + idx,
      tgl: txDate,
      noSp: noSp || ('SP-' + txDate.replace(/-/g, '')),
      kategori: kategori,
      sku: r.sku || '',
      nama: r.nama,
      satuan: r.satuan || r.kemasan || '',
      bentukSediaan: r.bentukSediaan || '',
      pbf: activePbf,
      hna: Number(r.hna) || 0,
      diskon: Number(r.diskonPct) || 0,
      hpp: hpp,
      qty: qty,
      total: Math.round(hpp * qty),
      catatan: r.catatan || '',
    });

    // Update atau tambahkan ke Master_Obat
    var mIdx = -1;
    for (var j = 0; j < updatedMaster.length; j++) {
      if (scoreDrugMatch_(r, updatedMaster[j]) >= 0.88) {
        mIdx = j;
        break;
      }
    }
    if (mIdx >= 0) {
      updatedMaster[mIdx].hna = Number(r.hna) || updatedMaster[mIdx].hna;
      updatedMaster[mIdx].historyHarga = hpp;
      updatedMaster[mIdx].tanggal = txDate;
      if (!isInvalidOrPlaceholderPbf_(activePbf)) updatedMaster[mIdx].pbf = activePbf;
    } else {
      updatedMaster.unshift({
        id: 'm_' + new Date().getTime() + '_' + idx,
        sku: r.sku || ('SKU-' + String(updatedMaster.length + 1).padStart(4, '0')),
        nama: r.nama,
        kategori: kategori,
        bentukSediaan: r.bentukSediaan || parseDrugNameAndDosage_(r.nama).dosageForm || '',
        kemasan: r.kemasan || r.satuan || 'Box',
        satuan: r.satuan || 'Box',
        pabrik: r.pabrik || '',
        pbf: activePbf,
        hna: Number(r.hna) || 0,
        includePpn: isPpn,
        historyHarga: hpp,
        tanggal: txDate,
        stok: 0,
        minStok: 5,
      });
    }
  });

  var mergedHistory = newHistoryEntries.concat(state.history);
  saveHistoryList(mergedHistory);
  saveMasterList(updatedMaster);

  // PERTAHANKAN riwayat pembelian sebelumnya (< txDate) di baris aktif
  var retainedRows = (rows || []).map(function (row) {
    var prevInfo = findLastPurchaseInfo_(row, mergedHistory, txDate);
    row.historyHarga = prevInfo.historyHarga;
    row.tanggal = prevInfo.tanggal === '-' ? '' : prevInfo.tanggal;
    row.pbfTerakhir = prevInfo.pbf === '-' ? '' : prevInfo.pbf;
    return row;
  });
  saveCalculationRows(kategori, retainedRows, targetPbf, diskonCod);

  return {
    success: true,
    addedCount: newHistoryEntries.length,
    txDate: txDate,
    state: getAppState(),
  };
}

// ============================================================================
// 7. SINKRONISASI SHEET LANGSUNG DARI MENU SPREADSHEET
// ============================================================================

function syncAllCalculationSheetsHistory() {
  var state = getAppState();
  ['reguler', 'prekursor', 'oot', 'retur'].forEach(function (kat) {
    saveCalculationRows(kat, state.rows[kat], state.targetPbfOrder[kat], state.diskonCOD[kat]);
  });
  try {
    SpreadsheetApp.getUi().alert('Sinkronisasi Selesai', 'Seluruh lembar Perhitungan telah disinkronkan dengan Riwayat Pembelian sebelum hari ini (' + getLocalTodayIso_() + ').', SpreadsheetApp.getUi().ButtonSet.OK);
  } catch (e) {}
}

function applyBestPricesToActiveSheet() {
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  var activeName = ss.getActiveSheet().getName();
  var foundCat = '';
  Object.keys(CATEGORY_TO_SHEET).forEach(function (cat) {
    if (CATEGORY_TO_SHEET[cat] === activeName) foundCat = cat;
  });
  if (!foundCat) {
    SpreadsheetApp.getUi().alert('Info', 'Buka salah satu sheet Perhitungan (Reguler/Prekursor/OOT/Retur) terlebih dahulu.', SpreadsheetApp.getUi().ButtonSet.OK);
    return;
  }
  var state = getAppState();
  var rows = state.rows[foundCat].map(function (r) {
    var best = findBestPriceForDrug_(r, state.priceList);
    if (best) {
      r.pbf = best.offer.pbf;
      r.hna = best.offer.hna;
      r.diskonPct = best.offer.diskon || 0;
    }
    return r;
  });
  saveCalculationRows(foundCat, rows, state.targetPbfOrder[foundCat], state.diskonCOD[foundCat]);
  SpreadsheetApp.getUi().alert('Selesai', 'Penawaran PBF termurah dari Pricelist_PBF telah diterapkan pada ' + activeName + '.', SpreadsheetApp.getUi().ButtonSet.OK);
}
