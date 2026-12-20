import { DrugCalculationRow, MasterDrugItem, PriceOfferItem, PurchaseHistoryItem } from '../types';

/**
 * Strictly checks if a PBF / Distributor name is a placeholder, empty, or default value.
 * Any such entry MUST NEVER be treated as a valid price offer, nor should it ever
 * be chosen as the "lowest price" (PBF Termurah) in any comparison or calculation.
 */
export function isInvalidOrPlaceholderPbf(pbf: string | undefined | null): boolean {
  if (!pbf) return true;
  const trimmed = pbf.trim().toLowerCase();
  if (
    !trimmed ||
    trimmed === '-' ||
    trimmed === '--' ||
    trimmed === '---' ||
    trimmed === 'n/a' ||
    trimmed === 'na' ||
    trimmed === 'null' ||
    trimmed === 'undefined' ||
    trimmed === 'none' ||
    trimmed === 'tidak ada' ||
    trimmed === 'tanpa pbf' ||
    trimmed === 'belum diatur' ||
    trimmed === 'belum ada pbf' ||
    trimmed === 'belum ada distributor' ||
    trimmed === 'pbf' ||
    trimmed === 'distributor' ||
    trimmed === 'distributor utama' ||
    trimmed === 'distributor terpilih' ||
    trimmed === 'distributor pbf' ||
    trimmed === 'pbf rekomendasi' ||
    trimmed === 'pbf terpilih' ||
    trimmed === 'pbf default' ||
    trimmed === 'default pbf' ||
    trimmed === 'default distributor' ||
    trimmed === 'distributor default' ||
    trimmed === 'default' ||
    trimmed === 'supplier' ||
    trimmed === 'suplier' ||
    trimmed === 'supplier utama' ||
    trimmed === 'rekanan' ||
    trimmed === 'belum ada' ||
    trimmed === 'unknown' ||
    trimmed === 'lainnya' ||
    trimmed === 'pbf umum' ||
    trimmed === 'distributor umum' ||
    trimmed.startsWith('default distributor') ||
    trimmed.startsWith('distributor default') ||
    trimmed.startsWith('default pbf') ||
    trimmed.startsWith('pbf default') ||
    trimmed.startsWith('distributor (') ||
    trimmed.startsWith('pbf (') ||
    trimmed.includes('placeholder')
  ) {
    return true;
  }
  return false;
}

/**
 * Checks if a price offer is strictly valid.
 * An offer is ONLY valid if:
 * 1. It has a non-empty medicine name
 * 2. It has an HNA > 0 (strictly positive price, Rp 0 or missing is not a quote)
 * 3. It has a real, user-inputted distributor name (not a placeholder / default distributor)
 */
export function isValidPriceOffer(offer: PriceOfferItem | undefined | null): boolean {
  if (!offer) return false;
  if (!offer.nama || offer.nama.trim().length === 0) return false;
  const hnaVal = typeof offer.hna === 'number' ? offer.hna : parseFloat(String(offer.hna || 0));
  if (isNaN(hnaVal) || hnaVal <= 0) return false;
  if (isInvalidOrPlaceholderPbf(offer.pbf)) return false;
  return true;
}

export interface BestPriceMatchResult {
  hasMatch: boolean;
  bestOffer?: PriceOfferItem;
  allOffers: PriceOfferItem[];
  currentHpp: number;
  bestHpp: number;
  savingsRp: number;
  savingsPct: number;
  isCurrentBest: boolean;
  bestPbfName: string;
  bestHna: number;
  bestDiskon: number;
  bestStock: number;
}

export interface DrugSuggestionItem {
  id: string;
  nama: string;
  cleanNama?: string;
  dosageForm?: string;
  sku: string;
  kategori?: string;
  pabrik?: string;
  satuan?: string;
  source: 'master' | 'pricelist' | 'both';
  // Best HPP offer calculation
  bestHpp: number;
  bestHna: number;
  bestDiskon: number;
  bestNettoHna?: number;
  bestHnaPlusPpn?: number;
  bestDiskonRp?: number;
  bestPbf: string;
  bestStock?: number;
  // All available PBF price offers for this drug
  offers: {
    pbf: string;
    hna: number;
    diskon: number;
    hpp: number;
    stok?: number;
    kontak?: string;
    catatan?: string;
    isBestHpp: boolean;
  }[];
  // Price variance note
  savingsRpComparedToMax?: number;
}

export interface ParsedDrugName {
  original: string;
  cleanNama: string;
  dosageForm: string;
}

// Canonical dosage form dictionary mapping keyword to standardized clinical form
export const DOSAGE_FORM_DICT: Record<string, string> = {
  // Tablet & Kaplet
  tablet: 'Tablet',
  tab: 'Tablet',
  tabs: 'Tablet',
  tbl: 'Tablet',
  kaptab: 'Kaplet',
  kaplet: 'Kaplet',
  kapl: 'Kaplet',
  kpl: 'Kaplet',
  caplet: 'Kaplet',
  // Kapsul
  kapsul: 'Kapsul',
  capsul: 'Kapsul',
  capsule: 'Kapsul',
  cap: 'Kapsul',
  caps: 'Kapsul',
  // Sirup & Cairan
  sirup: 'Sirup',
  syrup: 'Sirup',
  syr: 'Sirup',
  sir: 'Sirup',
  'dry syrup': 'Dry Syrup',
  'sirup kering': 'Dry Syrup',
  suspensi: 'Suspensi',
  suspension: 'Suspensi',
  susp: 'Suspensi',
  larutan: 'Larutan',
  solutio: 'Larutan',
  sol: 'Larutan',
  emulsi: 'Emulsi',
  emuls: 'Emulsi',
  'obat kumur': 'Obat Kumur',
  gargle: 'Obat Kumur',
  // Salep & Topikal
  'salep mata': 'Salep Mata',
  'eye ointment': 'Salep Mata',
  salep: 'Salep',
  ointment: 'Salep',
  oint: 'Salep',
  zalf: 'Salep',
  salf: 'Salep',
  slp: 'Salep',
  krim: 'Krim',
  cream: 'Krim',
  crm: 'Krim',
  cr: 'Krim',
  gel: 'Gel',
  lotion: 'Lotion',
  pasta: 'Pasta',
  // Tetes (Drop)
  'tetes mata': 'Tetes Mata',
  'tetes telinga': 'Tetes Telinga',
  'tetes hidung': 'Tetes Hidung',
  tetes: 'Tetes',
  tts: 'Tetes',
  drop: 'Drop',
  drops: 'Drop',
  gtt: 'Drop',
  // Injeksi & Parenteral
  injeksi: 'Injeksi',
  injection: 'Injeksi',
  inj: 'Injeksi',
  ampul: 'Ampul',
  amp: 'Ampul',
  vial: 'Vial',
  infus: 'Infus',
  inf: 'Infus',
  // Suppositoria & Ovula
  suppositoria: 'Suppositoria',
  suppos: 'Suppositoria',
  supp: 'Suppositoria',
  sup: 'Suppositoria',
  ovula: 'Ovula',
  ovul: 'Ovula',
  enema: 'Enema',
  // Serbuk & Sachet
  serbuk: 'Serbuk',
  powder: 'Serbuk',
  pulvis: 'Serbuk',
  puyer: 'Puyer',
  sachet: 'Sachet',
  sach: 'Sachet',
  // Inhaler & Respirasi
  inhaler: 'Inhaler',
  inh: 'Inhaler',
  respule: 'Respule',
  resp: 'Respule',
  nebule: 'Nebule',
  nebu: 'Nebule',
  neb: 'Nebule',
  // Plester & Patch
  plester: 'Plester',
  patch: 'Patch',
};

const MULTI_WORD_FORMS = [
  'dry syrup',
  'sirup kering',
  'tetes mata',
  'tetes telinga',
  'tetes hidung',
  'salep mata',
  'eye ointment',
  'obat kumur',
];
const SINGLE_WORD_FORMS = Object.keys(DOSAGE_FORM_DICT).filter((k) => !k.includes(' '));

const MULTI_WORD_REGEXES = MULTI_WORD_FORMS.map((mw) => ({
  mw,
  testRe: new RegExp(`\\b${mw}\\b`, 'i'),
  replaceRe: new RegExp(`\\b${mw}\\b`, 'gi'),
}));
const SINGLE_WORD_REGEX = new RegExp(`\\b(${SINGLE_WORD_FORMS.join('|')})\\b`, 'gi');
const PARSED_DRUG_CACHE = new Map<string, ParsedDrugName>();
const EMPTY_PARSED_DRUG: ParsedDrugName = { original: '', cleanNama: '', dosageForm: '' };

/**
 * Separates core drug name from physical dosage form (bentuk sediaan fisik)
 * E.g.:
 * "Calcifar Tablet" -> cleanNama: "Calcifar", dosageForm: "Tablet"
 * "Farsifen (Sirup)" -> cleanNama: "Farsifen", dosageForm: "Sirup"
 * "Amoxicillin 500mg Kapsul" -> cleanNama: "Amoxicillin 500mg", dosageForm: "Kapsul"
 * "Sanmol Sirup 60ml" -> cleanNama: "Sanmol 60ml", dosageForm: "Sirup"
 */
export function parseDrugNameAndDosage(rawName: string): ParsedDrugName {
  if (!rawName) {
    return EMPTY_PARSED_DRUG;
  }
  const cached = PARSED_DRUG_CACHE.get(rawName);
  if (cached) return cached;

  const original = rawName.trim();
  if (!original) {
    return EMPTY_PARSED_DRUG;
  }
  let working = original;
  let detectedDosage = '';

  // 1. Multi-word forms first
  for (let i = 0; i < MULTI_WORD_REGEXES.length; i++) {
    const entry = MULTI_WORD_REGEXES[i];
    if (entry.testRe.test(working)) {
      detectedDosage = DOSAGE_FORM_DICT[entry.mw];
      working = working.replace(entry.replaceRe, ' ');
      break;
    }
  }

  // 2. Single-word dosage forms
  if (!detectedDosage) {
    SINGLE_WORD_REGEX.lastIndex = 0;
    const matches = Array.from(working.matchAll(SINGLE_WORD_REGEX));
    if (matches.length > 0) {
      // Pick the last matched word (most commonly at the end, e.g. "Grantusif tablet")
      const lastMatch = matches[matches.length - 1];
      const matchedWord = lastMatch[0].toLowerCase();
      if (DOSAGE_FORM_DICT[matchedWord]) {
        detectedDosage = DOSAGE_FORM_DICT[matchedWord];
        const matchIdx = lastMatch.index ?? -1;
        if (matchIdx >= 0) {
          working =
            working.slice(0, matchIdx) + ' ' + working.slice(matchIdx + matchedWord.length);
        }
      }
    }
  }

  // Clean empty brackets left behind e.g. "Farsifen ()", trailing/leading symbols, and collapse spaces
  const cleanNama = working
    .replace(/\(\s*\)/g, ' ')
    .replace(/\[\s*\]/g, ' ')
    .replace(/[\/\-_,]+$/g, '')
    .replace(/^[\/\-_,]+/g, '')
    .replace(/\s+/g, ' ')
    .trim();

  const parsed: ParsedDrugName = {
    original,
    cleanNama: cleanNama || original,
    dosageForm: detectedDosage,
  };
  if (PARSED_DRUG_CACHE.size >= 1200) {
    PARSED_DRUG_CACHE.clear();
  }
  PARSED_DRUG_CACHE.set(rawName, parsed);
  return parsed;
}

/**
 * Get intelligent drug suggestions with exact HPP calculations and best-price PBF highlights.
 * Filters out false matches caused by physical dosage form keywords (e.g. "tablet").
 */
export function getDrugSuggestionsWithBestPrice(
  searchTerm: string,
  masterList: MasterDrugItem[],
  priceList: PriceOfferItem[],
  history: PurchaseHistoryItem[] = []
): DrugSuggestionItem[] {
  // Support explicit search: "nama ; satuan" or "nama, satuan" (e.g. "Farsifen ; Sirup", "Farsifen ; Tablet")
  let explicitDrugQuery = '';
  let explicitSatuanQuery = '';
  if (searchTerm.includes(';') || searchTerm.includes(',')) {
    const parts = searchTerm.split(/[;,]/);
    explicitDrugQuery = (parts[0] || '').trim().toLowerCase();
    explicitSatuanQuery = (parts[1] || '').trim().toLowerCase();
  }

  const parsedSearch = parseDrugNameAndDosage(searchTerm);
  const searchCore = (explicitDrugQuery || parsedSearch.cleanNama).trim().toLowerCase();
  const searchDosage = (explicitSatuanQuery || parsedSearch.dosageForm).trim().toLowerCase();
  const rawTerm = searchTerm.trim().toLowerCase();

  if (!searchCore && !rawTerm) return [];

  const matchedDrugsMap = new Map<string, DrugSuggestionItem>();

  // Check if candidate matches search query (strictly rejects conflicting dosage forms)
  const checkIsMatch = (
    candRawName: string,
    candSatuan: string = '',
    candKemasan: string = '',
    candBentuk: string = '',
    sku: string = '',
    pabrik: string = ''
  ): { match: boolean; score: number } => {
    const parsedCand = parseDrugNameAndDosage(candRawName);
    const candCore = parsedCand.cleanNama.toLowerCase();
    const candClinical = resolveEffectiveDosageDescriptor({
      nama: candRawName,
      satuan: candSatuan,
      kemasan: candKemasan,
      bentukSediaan: candBentuk,
    }).clinicalForm;
    const candUnit = (candClinical || candBentuk || candKemasan || candSatuan || parsedCand.dosageForm || '').toLowerCase();
    const skuLower = (sku || '').toLowerCase();
    const pabrikLower = (pabrik || '').toLowerCase();

    const searchClinical = extractClinicalFormFromUnit(searchDosage);

    // Reject explicit dosage form conflict (e.g. searching "Farsifen Sirup" rejects "Farsifen Tablet")
    if (searchClinical && candClinical && searchClinical !== candClinical) {
      return { match: false, score: 0 };
    }

    // 1. Explicit search: "nama ; satuan"
    if (explicitDrugQuery) {
      const nameMatches =
        candCore.includes(explicitDrugQuery) ||
        candRawName.toLowerCase().includes(explicitDrugQuery) ||
        calculateDrugSimilarity(explicitDrugQuery, candCore) >= 0.6;

      if (!nameMatches) return { match: false, score: 0 };

      if (explicitSatuanQuery) {
        const unitMatches =
          candUnit.includes(explicitSatuanQuery) ||
          candRawName.toLowerCase().includes(explicitSatuanQuery) ||
          calculateDrugSimilarity(explicitSatuanQuery, candUnit) >= 0.6;
        if (unitMatches) {
          return { match: true, score: 0.98 };
        }
        return { match: false, score: 0 };
      }
      return { match: true, score: 0.9 };
    }

    // 2. SKU or Pabrik search
    if (skuLower && skuLower.includes(rawTerm)) return { match: true, score: 0.9 };
    if (pabrikLower && pabrikLower.includes(rawTerm)) return { match: true, score: 0.8 };

    // 3. User typed "Farsifen Sirup" or "Farsifen Tablet" (dosage form detected in searchDosage)
    if (searchCore && searchDosage) {
      const nameMatches =
        candCore.includes(searchCore) ||
        candRawName.toLowerCase().includes(searchCore) ||
        calculateDrugSimilarity(searchCore, candCore) >= 0.65;

      if (!nameMatches) return { match: false, score: 0 };

      const unitMatches =
        (candClinical && searchClinical && candClinical === searchClinical) ||
        candUnit.includes(searchDosage) ||
        candRawName.toLowerCase().includes(searchDosage);

      if (unitMatches) {
        return { match: true, score: 0.97 };
      }
      // Plain candidate without clinical dosage form can serve as lower-priority fallback
      if (!candClinical) {
        return { match: true, score: 0.65 };
      }
      return { match: false, score: 0 };
    }

    // 4. Core name search (e.g. "Farsifen" from "Farsifen")
    if (searchCore && searchCore.length >= 2) {
      if (candCore.includes(searchCore) || searchCore.includes(candCore) || candRawName.toLowerCase().includes(searchCore)) {
        let score = 0.85;
        if (searchDosage && candUnit === searchDosage) {
          score += 0.1;
        }
        return { match: true, score };
      }
      const sim = calculateDrugSimilarity(searchCore, candCore);
      if (sim >= 0.6) {
        return { match: true, score: sim };
      }
      return { match: false, score: 0 };
    }

    // 5. User typed only dosage form (e.g. "Tablet" or "Sirup")
    if (searchDosage) {
      if (candUnit.includes(searchDosage)) {
        return { match: true, score: 0.7 };
      }
    }

    if (candRawName.toLowerCase().includes(rawTerm)) {
      return { match: true, score: 0.6 };
    }

    return { match: false, score: 0 };
  };

  // 1. Check Master Drug List & integrate purchase history (Riwayat Pembelian & Riwayat Diskon)
  masterList.forEach((m) => {
    const res = checkIsMatch(m.nama, m.satuan || '', m.kemasan || '', m.bentukSediaan || '', m.sku, m.pabrik);
    if (res.match) {
      const parsedCand = parseDrugNameAndDosage(m.nama);
      const candDesc = resolveEffectiveDosageDescriptor({
        nama: m.nama,
        satuan: m.satuan,
        kemasan: m.kemasan,
        bentukSediaan: m.bentukSediaan,
      });
      const candFormLabel =
        (candDesc.clinicalForm && (DOSAGE_FORM_DICT[candDesc.clinicalForm] || candDesc.clinicalForm)) ||
        parsedCand.dosageForm ||
        '';
      const candUnitKey = (candDesc.clinicalForm || candDesc.containerUnit || m.satuan || m.kemasan || '').trim().toLowerCase();
      const candSku = (m.sku || '').trim().toLowerCase();
      // Ensure distinct key for different forms/units (e.g. Farsifen Sirup vs Farsifen Tablet)
      const key = `${normalizeDrugName(parsedCand.cleanNama)}_${candUnitKey}_${candSku || m.id}`;

      // Find any real transaction from Riwayat Pembelian (Purchase History) to extract true HPP and discount history
      let histDiskon = 0;
      let histHpp = 0;
      let histPbf = !isInvalidOrPlaceholderPbf(m.pbf) ? m.pbf.trim() : '';
      let histHna = m.hna || 0;

      if (history && history.length > 0) {
        const matchedHist: { item: PurchaseHistoryItem; score: number; idx: number }[] = [];
        history.forEach((h, idx) => {
          const score = scoreDrugMatch(
            { sku: m.sku, nama: m.nama, satuan: m.satuan, kemasan: m.kemasan, bentukSediaan: m.bentukSediaan },
            { sku: h.sku, nama: h.nama, satuan: h.satuan, bentukSediaan: h.bentukSediaan }
          );
          if (score >= 0.78) {
            matchedHist.push({ item: h, score, idx });
          }
        });

        if (matchedHist.length > 0) {
          matchedHist.sort((a, b) =>
            compareMatchedRecords(a.item.tgl, a.item.id, a.idx, a.score, b.item.tgl, b.item.id, b.idx, b.score)
          );
          const latest = matchedHist[0].item;
          histDiskon = latest.diskon ?? 0;
          if (latest.hna && latest.hna > 0) histHna = latest.hna;
          if (latest.pbf && !isInvalidOrPlaceholderPbf(latest.pbf)) histPbf = latest.pbf.trim();
          histHpp = latest.hpp > 0
            ? latest.hpp
            : latest.hna > 0
            ? Math.round(latest.hna * ((100 - histDiskon) / 100) * 1.11)
            : 0;
        }
      }

      // If no riwayat transaksi but master has historyHarga recorded
      if (histHpp <= 0 && m.historyHarga && m.historyHarga > 0) {
        histHpp = m.historyHarga;
        if (m.hna > 0 && m.historyHarga < m.hna * 1.11) {
          // Implied discount from previous purchase price
          histDiskon = Math.max(0, Math.round(((m.hna * 1.11 - m.historyHarga) / (m.hna * 1.11)) * 1000) / 10);
        }
      }

      // True HPP: if discount exists, HPP = HNA * (1 - disc) * 1.11; otherwise HNA * 1.11
      const trueMasterHpp = histHpp > 0
        ? histHpp
        : Math.round(m.hna * ((100 - histDiskon) / 100) * 1.11);

      const validHistPbf = histPbf && histPbf.trim() && histPbf !== '-' && histPbf.toLowerCase() !== 'distributor' && histPbf.toLowerCase() !== 'distributor utama' ? histPbf.trim() : '';
      const validMasterPbf = m.pbf && m.pbf.trim() && m.pbf !== '-' && m.pbf.toLowerCase() !== 'distributor' && m.pbf.toLowerCase() !== 'distributor utama' ? m.pbf.trim() : '-';
      const effectivePbf = validHistPbf || validMasterPbf;

      matchedDrugsMap.set(key, {
        id: m.id,
        nama: m.nama, // Full raw name retained intact for master integrity
        cleanNama: parsedCand.cleanNama, // Clean name for display without dosage noise
        dosageForm: candFormLabel || m.satuan || '',
        sku: m.sku,
        kategori: m.kategori,
        pabrik: m.pabrik,
        satuan: m.kemasan && !GENERIC_PACKAGING_UNITS.has(m.kemasan.toLowerCase()) ? m.kemasan : (m.satuan || candFormLabel || parsedCand.dosageForm),
        source: 'master',
        bestHpp: trueMasterHpp,
        bestHna: histHna,
        bestDiskon: histDiskon,
        bestPbf: effectivePbf,
        bestStock: m.stok,
        offers: [
          {
            pbf: effectivePbf,
            hna: histHna,
            diskon: histDiskon,
            hpp: trueMasterHpp,
            stok: m.stok,
            isBestHpp: true,
          },
        ],
      });
    }
  });

  // 2. Check Price List (PBF Offers) & merge ONLY when dosage form is strictly compatible
  priceList.forEach((pl) => {
    if (
      !pl.nama ||
      pl.hna <= 0 ||
      !pl.pbf ||
      pl.pbf.trim() === '-' ||
      pl.pbf.trim().toLowerCase() === 'distributor' ||
      pl.pbf.trim().toLowerCase() === 'distributor utama'
    )
      return;
    const res = checkIsMatch(pl.nama, '', '', '', pl.sku, pl.pbf);
    if (res.match) {
      const parsedPl = parseDrugNameAndDosage(pl.nama);
      const plClinical = extractClinicalFormFromUnit(parsedPl.dosageForm);
      const plUnit = (plClinical || parsedPl.dosageForm || '').trim().toLowerCase();
      const plCleanKey = normalizeDrugName(parsedPl.cleanNama);

      // Find if this price list offer matches an existing item in matchedDrugsMap with the SAME drug & compatible dosage form
      let targetKey = '';
      let bestMergeScore = 0;
      for (const [k, item] of matchedDrugsMap.entries()) {
        const matchScore = scoreDrugMatch(
          { sku: item.sku, nama: item.nama, satuan: item.satuan, bentukSediaan: item.dosageForm },
          { sku: pl.sku, nama: pl.nama }
        );
        if (matchScore >= 0.88 && matchScore > bestMergeScore) {
          bestMergeScore = matchScore;
          targetKey = k;
        }
      }

      if (!targetKey) {
        targetKey = `${plCleanKey}_${plUnit}_${pl.sku || pl.id}`;
      }

      const diskonRp = pl.hna * ((pl.diskon || 0) / 100);
      const offerHpp = Math.round((pl.hna - diskonRp) * 1.11);

      const offerObj = {
        pbf: pl.pbf,
        hna: pl.hna,
        diskon: pl.diskon || 0,
        hpp: offerHpp,
        stok: pl.stok,
        kontak: pl.kontakPbf,
        catatan: pl.catatan,
        isBestHpp: false,
      };

      if (matchedDrugsMap.has(targetKey)) {
        const existing = matchedDrugsMap.get(targetKey)!;
        existing.source = 'both';
        const existingOfferIdx = existing.offers.findIndex(
          (o) => o.pbf.toLowerCase() === pl.pbf.toLowerCase()
        );
        if (existingOfferIdx >= 0) {
          existing.offers[existingOfferIdx] = offerObj;
        } else {
          existing.offers.push(offerObj);
        }
      } else {
        matchedDrugsMap.set(targetKey, {
          id: pl.id,
          nama: pl.nama, // Full raw name retained intact for pricelist integrity
          cleanNama: parsedPl.cleanNama,
          dosageForm: parsedPl.dosageForm || '',
          sku: pl.sku || `SKU-${Math.random().toString(36).substring(2, 7).toUpperCase()}`,
          source: 'pricelist',
          bestHpp: offerHpp,
          bestHna: pl.hna,
          bestDiskon: pl.diskon || 0,
          bestPbf: pl.pbf,
          bestStock: pl.stok,
          satuan: parsedPl.dosageForm || 'Box',
          offers: [offerObj],
        });
      }
    }
  });

  // 3. Finalize best HPP determination for each drug suggestion
  const suggestions: DrugSuggestionItem[] = [];

  matchedDrugsMap.forEach((item) => {
    if (item.offers.length > 0) {
      item.offers.sort((a, b) => a.hpp - b.hpp);
      item.offers[0].isBestHpp = true;
      item.bestHpp = item.offers[0].hpp;
      item.bestHna = item.offers[0].hna;
      item.bestDiskon = item.offers[0].diskon;
      const discRp = item.bestHna * (item.bestDiskon / 100);
      item.bestDiskonRp = Math.round(discRp);
      item.bestNettoHna = Math.round(item.bestHna - discRp);
      item.bestHnaPlusPpn = Math.round(item.bestHna * 1.11);
      item.bestPbf = item.offers[0].pbf;
      item.bestStock = item.offers[0].stok;

      if (item.offers.length > 1) {
        const maxHpp = Math.max(...item.offers.map((o) => o.hpp));
        item.savingsRpComparedToMax = Math.max(0, maxHpp - item.bestHpp);
      }
    }
    suggestions.push(item);
  });

  // Sort suggestions: dosage match first if requested, then similarity, then lowest HPP
  suggestions.sort((a, b) => {
    if (searchDosage) {
      const aMatches = (a.dosageForm || '').toLowerCase() === searchDosage;
      const bMatches = (b.dosageForm || '').toLowerCase() === searchDosage;
      if (aMatches && !bMatches) return -1;
      if (!aMatches && bMatches) return 1;
    }

    const simA = calculateDrugSimilarity(searchCore || rawTerm, a.cleanNama || a.nama);
    const simB = calculateDrugSimilarity(searchCore || rawTerm, b.cleanNama || b.nama);
    if (Math.abs(simA - simB) > 0.15) {
      return simB - simA;
    }
    return a.bestHpp - b.bestHpp;
  });

  return suggestions.slice(0, 8);
}


/**
 * Normalize drug name for reliable matching
 * E.g. "AMOXICILLIN 500 MG CAPSUL" -> "amoxicillin 500mg"
 */
export function normalizeDrugName(name: string): string {
  if (!name) return '';
  return name
    .toLowerCase()
    .replace(/\s+/g, ' ')
    // Normalize dosage spacing: "500 mg" -> "500mg", "0.5 mg" -> "0.5mg"
    .replace(/(\d+(?:\.\d+)?)\s*(mg|g|gr|ml|iu|mcg|ug)/gi, '$1$2')
    // Remove punctuation
    .replace(/[^a-z0-9\s]/gi, '')
    .trim();
}

/**
 * Score drug name similarity (0 - 1)
 * Strictly rejects conflicting dosage forms (e.g. "Farsifen Tablet" vs "Farsifen Sirup" -> 0)
 * and prefers matching dosage forms over plain names without dosage forms.
 */
export function calculateDrugSimilarity(nameA: string, nameB: string): number {
  if (!nameA || !nameB) return 0;

  const parsedA = parseDrugNameAndDosage(nameA);
  const parsedB = parseDrugNameAndDosage(nameB);

  const formA = extractClinicalFormFromUnit(parsedA.dosageForm);
  const formB = extractClinicalFormFromUnit(parsedB.dosageForm);

  // Reject conflicting clinical dosage forms immediately (e.g. Tablet vs Sirup, Tablet vs Salep)
  if (formA && formB && formA !== formB) {
    return 0;
  }

  const normA = normalizeDrugName(parsedA.cleanNama);
  const normB = normalizeDrugName(parsedB.cleanNama);

  if (!normA || !normB) return 0;

  const onePlainOneSpecific = Boolean((formA && !formB) || (!formA && formB));

  // Exact clean name match
  if (normA === normB) {
    if (formA && formB && formA === formB) return 1.0;
    if (onePlainOneSpecific) return 0.76; // Plain fallback ranks strictly lower than form match
    return 1.0;
  }

  // Substring prefix match on clean name
  if (normA.startsWith(normB) || normB.startsWith(normA)) {
    const dosageBonus = formA && formB && formA === formB ? 0.08 : 0;
    const rawScore = Math.min(0.95, 0.82 + dosageBonus);
    return onePlainOneSpecific ? Math.min(0.72, rawScore) : rawScore;
  }

  // Token-based matching on clean drug names ONLY (so dosage words don't fake-match)
  const tokensA = normA.split(' ').filter(Boolean);
  const tokensB = normB.split(' ').filter(Boolean);

  let matchCount = 0;
  for (const tA of tokensA) {
    if (tokensB.includes(tA)) {
      matchCount++;
    }
  }

  // If no tokens in the clean drug name match, similarity is zero!
  if (matchCount === 0) {
    return 0;
  }

  // Check if dosage numbers match (e.g. 500mg vs 250mg)
  const numbersA: string[] = normA.match(/\d+[a-z]*/g) || [];
  const numbersB: string[] = normB.match(/\d+[a-z]*/g) || [];
  const numbersMatch =
    numbersA.length === 0 ||
    numbersB.length === 0 ||
    numbersA.every((num: string) => numbersB.includes(num));

  if (!numbersMatch) {
    return 0.2; // Penalize mismatching dosages (e.g. 500mg vs 250mg)
  }

  const tokenScore = matchCount / Math.max(tokensA.length, tokensB.length);
  return onePlainOneSpecific ? Math.min(0.7, tokenScore) : tokenScore;
}

const MONTH_NAME_MAP: Record<string, number> = {
  jan: 1, januari: 1, january: 1,
  feb: 2, februari: 2, february: 2,
  mar: 3, maret: 3, march: 3,
  apr: 4, april: 4,
  mei: 5, may: 5,
  jun: 6, juni: 6, june: 6,
  jul: 7, juli: 7, july: 7,
  agu: 8, ags: 8, agustus: 8, aug: 8, august: 8,
  sep: 9, sept: 9, september: 9,
  okt: 10, oktober: 10, oct: 10, october: 10,
  nov: 11, november: 11,
  des: 12, desember: 12, dec: 12, december: 12,
};

/**
 * Parses flexible date strings (ISO YYYY-MM-DD, DD/MM/YYYY, DD-MM-YYYY,
 * Indonesian/English month names like "25 Nov 2026", Excel serial numbers)
 * into local midnight epoch ms (returns 0 if invalid).
 */
export function parseFlexibleDateTimestamp(rawDate?: string | number | null): number {
  if (rawDate === undefined || rawDate === null) return 0;

  if (typeof rawDate === 'number' && !isNaN(rawDate)) {
    if (rawDate > 25000 && rawDate < 100000) {
      // Excel serial date (days since 1899-12-30)
      const utcMs = Date.UTC(1899, 11, 30) + Math.round(rawDate) * 86400000;
      const d = new Date(utcMs);
      return new Date(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate()).getTime();
    }
    return rawDate > 1000000000 ? rawDate : 0;
  }

  const s = String(rawDate).trim();
  if (!s || s === '-' || s === '--' || s.toLowerCase() === 'tanpa tanggal') return 0;

  // Numeric Excel serial string
  if (/^\d{5}$/.test(s)) {
    const serial = parseInt(s, 10);
    if (serial > 25000 && serial < 100000) {
      const utcMs = Date.UTC(1899, 11, 30) + serial * 86400000;
      const d = new Date(utcMs);
      return new Date(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate()).getTime();
    }
  }

  // 1. YYYY-MM-DD or YYYY/MM/DD (with optional ISO time part)
  const isoMatch = s.match(/^(\d{4})[-/](\d{1,2})[-/](\d{1,2})(?:[T\s](\d{1,2}):(\d{1,2})(?::(\d{1,2}))?)?/);
  if (isoMatch) {
    const year = parseInt(isoMatch[1], 10);
    const month = parseInt(isoMatch[2], 10);
    const day = parseInt(isoMatch[3], 10);
    if (month >= 1 && month <= 12 && day >= 1 && day <= 31) {
      const hr = isoMatch[4] ? parseInt(isoMatch[4], 10) : 0;
      const min = isoMatch[5] ? parseInt(isoMatch[5], 10) : 0;
      const sec = isoMatch[6] ? parseInt(isoMatch[6], 10) : 0;
      return new Date(year, month - 1, day, hr, min, sec).getTime();
    }
  }

  // 2. DD/MM/YYYY or DD-MM-YYYY (with optional time)
  const dmyMatch = s.match(/^(\d{1,2})[-/](\d{1,2})[-/](\d{2,4})(?:\s+(\d{1,2}):(\d{1,2}))?/);
  if (dmyMatch) {
    const first = parseInt(dmyMatch[1], 10);
    const second = parseInt(dmyMatch[2], 10);
    let year = parseInt(dmyMatch[3], 10);
    if (year < 100) year += 2000;
    // Standard DD/MM/YYYY in Indonesia unless second > 12 (MM/DD/YYYY)
    let day = first;
    let month = second;
    if (second > 12 && first <= 12) {
      month = first;
      day = second;
    }
    if (month >= 1 && month <= 12 && day >= 1 && day <= 31) {
      const hr = dmyMatch[4] ? parseInt(dmyMatch[4], 10) : 0;
      const min = dmyMatch[5] ? parseInt(dmyMatch[5], 10) : 0;
      return new Date(year, month - 1, day, hr, min, 0).getTime();
    }
  }

  // 3. Indonesian / English month text e.g. "Rabu, 25 November 2026" or "25 Nov 2026"
  const textMatch = s.match(/(?:[a-zA-Z]+,\s*)?(\d{1,2})[\s-]+([a-zA-Z]+)[\s-]+(\d{4})/);
  if (textMatch) {
    const day = parseInt(textMatch[1], 10);
    const monthNum = MONTH_NAME_MAP[textMatch[2].toLowerCase()];
    const year = parseInt(textMatch[3], 10);
    if (monthNum && day >= 1 && day <= 31) {
      return new Date(year, monthNum - 1, day).getTime();
    }
  }

  const parsed = Date.parse(s);
  return isNaN(parsed) ? 0 : parsed;
}

/**
 * Returns local calendar date formatted as YYYY-MM-DD (avoids UTC day shifts).
 */
export function getLocalIsoDateString(d: Date = new Date()): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

/**
 * Converts any recognized date string into canonical YYYY-MM-DD (local date).
 */
export function normalizeToIsoDateString(rawDate?: string | number | null): string {
  if (rawDate === undefined || rawDate === null) return '';
  const str = String(rawDate).trim();
  if (!str || str === '-' || str === '--') return '';
  if (/^\d{4}-\d{2}-\d{2}$/.test(str)) return str;

  const ts = parseFlexibleDateTimestamp(rawDate);
  if (!ts) return '';
  return getLocalIsoDateString(new Date(ts));
}

/**
 * Extracts embedded creation epoch timestamp from generated IDs like h_1764112345678_abc.
 */
export function extractRecordCreationTimestamp(id?: string | null): number {
  if (!id) return 0;
  const match = id.match(/_(\d{12,14})(?:_|$)/);
  if (match) {
    const num = parseInt(match[1], 10);
    return isNaN(num) ? 0 : num;
  }
  return 0;
}

/**
 * Compares two matched history/master records:
 * 1. Higher drug-match quality tier wins when difference >= 0.08
 * 2. Newer transaction date wins
 * 3. Newer creation timestamp wins on same date
 * 4. Earlier array index wins (since latest transactions are unshifted to index 0)
 */
export function compareMatchedRecords(
  tglA: string | undefined,
  idA: string | undefined,
  idxA: number,
  scoreA: number,
  tglB: string | undefined,
  idB: string | undefined,
  idxB: number,
  scoreB: number
): number {
  if (Math.abs(scoreB - scoreA) >= 0.08) {
    return scoreB - scoreA;
  }
  const timeA = parseFlexibleDateTimestamp(tglA);
  const timeB = parseFlexibleDateTimestamp(tglB);
  if (timeB !== timeA) {
    return timeB - timeA;
  }
  const createdA = extractRecordCreationTimestamp(idA);
  const createdB = extractRecordCreationTimestamp(idB);
  if (createdB !== createdA) {
    return createdB - createdA;
  }
  return idxA - idxB;
}

function isRealSku(sku?: string | null): boolean {
  if (!sku) return false;
  const s = sku.trim().toLowerCase();
  return s.length >= 3 && s !== '-' && s !== '--' && s !== 'auto' && s !== 'n/a' && s !== 'sku-';
}

export const GENERIC_PACKAGING_UNITS = new Set([
  'box',
  'dus',
  'pack',
  'pcs',
  'buah',
  'bks',
  'bungkus',
  'lsn',
  'lusin',
  'karton',
  'carton',
  'kaleng',
  'btl',
  'fls',
  'flakon',
]);

// Container units that imply packaging type rather than exact clinical dosage form
const CONTAINER_GROUP_SOLID_ORAL = new Set(['strip', 'blister']);
const CONTAINER_GROUP_TOPICAL = new Set(['tube']);
const CONTAINER_GROUP_LIQUID = new Set(['botol', 'btl', 'flakon', 'fls']);
const CONTAINER_GROUP_PARENTERAL = new Set(['ampul', 'amp', 'vial']);

const CLINICAL_SOLID_FORMS = new Set(['tablet', 'kaplet', 'kapsul']);
const CLINICAL_TOPICAL_FORMS = new Set(['salep', 'salep mata', 'krim', 'gel', 'pasta']);
const CLINICAL_LIQUID_FORMS = new Set([
  'sirup',
  'dry syrup',
  'suspensi',
  'larutan',
  'emulsi',
  'tetes',
  'drop',
  'tetes mata',
  'tetes telinga',
  'tetes hidung',
  'obat kumur',
]);
const CLINICAL_PARENTERAL_FORMS = new Set(['injeksi', 'infus', 'ampul', 'vial']);

function normalizeDosageUnit(unit?: string): string {
  if (!unit) return '';
  const u = unit.trim().toLowerCase();
  if (!u || u === '-' || u === '--') return '';
  return DOSAGE_FORM_DICT[u] ? DOSAGE_FORM_DICT[u].toLowerCase() : u;
}

/**
 * Extracts an explicit canonical clinical dosage form from a unit/kemasan string
 * (ignoring generic outer packaging like "Box", "Strip", "Dus", "Pcs", "Botol", "Tube").
 */
export function extractClinicalFormFromUnit(unit?: string): string {
  if (!unit) return '';
  const u = unit.trim().toLowerCase();
  if (!u || u === '-' || u === '--') return '';
  if (
    GENERIC_PACKAGING_UNITS.has(u) ||
    CONTAINER_GROUP_SOLID_ORAL.has(u) ||
    CONTAINER_GROUP_TOPICAL.has(u) ||
    u === 'botol'
  ) {
    return '';
  }
  const direct = normalizeDosageUnit(u);
  if (
    direct &&
    DOSAGE_FORM_DICT[u] &&
    direct !== 'ampul' &&
    direct !== 'vial'
  ) {
    return direct;
  }
  // Check multi-word or embedded dosage keyword inside unit string e.g. "Sirup 60ml", "Salep 5g"
  const parsed = parseDrugNameAndDosage(u);
  if (parsed.dosageForm) {
    const f = parsed.dosageForm.toLowerCase();
    if (f !== 'ampul' && f !== 'vial') {
      return f;
    }
  }
  return '';
}

function extractContainerUnit(unit?: string): string {
  if (!unit) return '';
  const tokens = unit.trim().toLowerCase().split(/[\s,\/\-()]+/).filter(Boolean);
  for (const t of tokens) {
    if (
      CONTAINER_GROUP_SOLID_ORAL.has(t) ||
      CONTAINER_GROUP_TOPICAL.has(t) ||
      CONTAINER_GROUP_LIQUID.has(t) ||
      CONTAINER_GROUP_PARENTERAL.has(t)
    ) {
      if (t === 'btl' || t === 'flakon' || t === 'fls') return 'botol';
      if (t === 'amp') return 'ampul';
      return t;
    }
  }
  return '';
}

export interface ResolvedDosageDescriptor {
  clinicalForm: string;
  containerUnit: string;
  displayLabel: string;
}

/**
 * Resolves the effective dosage form and container clue from combined
 * Nama Obat + Bentuk Sediaan + Kemasan + Satuan fields.
 * Prioritizes explicit user-edited Bentuk Sediaan / Kemasan over Name,
 * while never allowing generic outer packaging ("Box", "Dus") to mask clinical forms.
 */
export function resolveEffectiveDosageDescriptor(item: {
  nama?: string;
  satuan?: string;
  kemasan?: string;
  bentukSediaan?: string;
}): ResolvedDosageDescriptor {
  const fromBentuk = extractClinicalFormFromUnit(item.bentukSediaan);
  const fromKemasan = extractClinicalFormFromUnit(item.kemasan);
  const fromSatuan = extractClinicalFormFromUnit(item.satuan);
  const parsedName = parseDrugNameAndDosage(item.nama || '');
  const fromName = extractClinicalFormFromUnit(parsedName.dosageForm);

  // Explicit Bentuk Sediaan / Kemasan takes precedence so editing Kemasan from Tablet -> Sirup immediately takes effect
  const clinicalForm = fromBentuk || fromKemasan || fromSatuan || fromName || '';

  const containerUnit =
    extractContainerUnit(item.kemasan) ||
    extractContainerUnit(item.satuan) ||
    extractContainerUnit(item.bentukSediaan) ||
    extractContainerUnit(item.nama) ||
    '';

  const displayLabel =
    (clinicalForm && (DOSAGE_FORM_DICT[clinicalForm] || clinicalForm)) ||
    (containerUnit ? containerUnit.charAt(0).toUpperCase() + containerUnit.slice(1) : '');

  return {
    clinicalForm,
    containerUnit,
    displayLabel,
  };
}

function areContainersAndFormsCompatible(
  a: ResolvedDosageDescriptor,
  b: ResolvedDosageDescriptor
): boolean {
  // 1. Explicit clinical dosage forms must match if both are specified
  if (a.clinicalForm && b.clinicalForm && a.clinicalForm !== b.clinicalForm) {
    // Special case: Injeksi vs Ampul/Vial are compatible parenteral forms
    const bothParenteral =
      CLINICAL_PARENTERAL_FORMS.has(a.clinicalForm) && CLINICAL_PARENTERAL_FORMS.has(b.clinicalForm);
    if (!bothParenteral) return false;
  }

  // 2. Check container vs clinical form impossibility
  const checkContainerVsForm = (container: string, form: string): boolean => {
    if (!container || !form) return true;
    if (CONTAINER_GROUP_TOPICAL.has(container) && !CLINICAL_TOPICAL_FORMS.has(form)) {
      return false; // Tube cannot be Tablet or Sirup
    }
    if (CONTAINER_GROUP_SOLID_ORAL.has(container) && !CLINICAL_SOLID_FORMS.has(form)) {
      return false; // Strip/Blister cannot be Sirup, Salep, Tetes, or Injeksi
    }
    if (CONTAINER_GROUP_PARENTERAL.has(container) && !CLINICAL_PARENTERAL_FORMS.has(form)) {
      return false; // Ampul/Vial cannot be Tablet, Sirup, or Salep
    }
    if (
      CONTAINER_GROUP_LIQUID.has(container) &&
      (CLINICAL_TOPICAL_FORMS.has(form) || CLINICAL_SOLID_FORMS.has(form) || CLINICAL_PARENTERAL_FORMS.has(form))
    ) {
      // Botol holds Sirup/Suspensi/Tetes/Drop/Obat Kumur (not Salep/Strip/Tablet/Sirup vs Tablet)
      return CLINICAL_LIQUID_FORMS.has(form);
    }
    return true;
  };

  if (!checkContainerVsForm(a.containerUnit, b.clinicalForm)) return false;
  if (!checkContainerVsForm(b.containerUnit, a.clinicalForm)) return false;

  // 3. Check container vs container conflict
  if (a.containerUnit && b.containerUnit && a.containerUnit !== b.containerUnit) {
    const aCat = CONTAINER_GROUP_TOPICAL.has(a.containerUnit)
      ? 'topical'
      : CONTAINER_GROUP_SOLID_ORAL.has(a.containerUnit)
      ? 'solid'
      : CONTAINER_GROUP_LIQUID.has(a.containerUnit)
      ? 'liquid'
      : 'parenteral';
    const bCat = CONTAINER_GROUP_TOPICAL.has(b.containerUnit)
      ? 'topical'
      : CONTAINER_GROUP_SOLID_ORAL.has(b.containerUnit)
      ? 'solid'
      : CONTAINER_GROUP_LIQUID.has(b.containerUnit)
      ? 'liquid'
      : 'parenteral';
    if (aCat !== bCat) return false;
  }

  return true;
}

/**
 * Scores how accurately a database record matches a target drug row (0.0 to 1.0).
 * Strictly rejects different strengths (e.g. 500mg vs 250mg, 10+1 vs 5+1)
 * and different dosage forms / kemasan (e.g. Farsifen Tablet vs Farsifen Sirup, Acyclovir Tablet vs Acyclovir Salep).
 * Plain records without dosage form rank below form-matched records as fallback.
 */
export function scoreDrugMatch(
  target: { sku?: string; nama?: string; satuan?: string; kemasan?: string; bentukSediaan?: string },
  candidate: { sku?: string; nama?: string; satuan?: string; kemasan?: string; bentukSediaan?: string }
): number {
  const targetSku = isRealSku(target.sku) ? target.sku!.trim().toLowerCase() : '';
  const candSku = isRealSku(candidate.sku) ? candidate.sku!.trim().toLowerCase() : '';

  const rawTarget = (target.nama || '').trim();
  const rawCand = (candidate.nama || '').trim();

  const tDosage = resolveEffectiveDosageDescriptor(target);
  const cDosage = resolveEffectiveDosageDescriptor(candidate);

  // ALWAYS reject dosage form / incompatible container conflicts first (even if row still carries old SKU!)
  if (!areContainersAndFormsCompatible(tDosage, cDosage)) {
    return 0;
  }

  // Check explicit SKU match, guarding against stale SKU after drug rename or kemasan/form switch
  if (targetSku && candSku && targetSku === candSku) {
    if (!rawTarget || !rawCand) return 1.0;
    const tParsed = parseDrugNameAndDosage(rawTarget);
    const cParsed = parseDrugNameAndDosage(rawCand);
    const tNorm = normalizeDrugName(tParsed.cleanNama);
    const cNorm = normalizeDrugName(cParsed.cleanNama);
    const baseSim = calculateDrugSimilarity(tParsed.cleanNama, cParsed.cleanNama);
    if (tNorm === cNorm || baseSim >= 0.45 || tNorm.includes(cNorm) || cNorm.includes(tNorm)) {
      if (tDosage.clinicalForm && cDosage.clinicalForm && tDosage.clinicalForm === cDosage.clinicalForm) {
        return 1.0;
      }
      if (!tDosage.clinicalForm && !cDosage.clinicalForm) {
        return 0.98;
      }
      // SKU matches name, one has form and the other is plain
      return 0.81;
    }
    // If names completely differ, don't blindly trust stale SKU
  }

  if (!rawTarget || !rawCand) return 0;

  const tParsed = parseDrugNameAndDosage(rawTarget);
  const cParsed = parseDrugNameAndDosage(rawCand);

  const tRawNorm = normalizeDrugName(rawTarget);
  const cRawNorm = normalizeDrugName(rawCand);
  const tCleanNorm = normalizeDrugName(tParsed.cleanNama);
  const cCleanNorm = normalizeDrugName(cParsed.cleanNama);

  if (!tCleanNorm || !cCleanNorm) return 0;

  // Extract dosage / numeric strength tokens (e.g., 500mg, 101 from 10+1, 51 from 5+1)
  const numsT: string[] = tCleanNorm.match(/\d+[a-z]*/g) || [];
  const numsC: string[] = cCleanNorm.match(/\d+[a-z]*/g) || [];
  if (numsT.length > 0 && numsC.length > 0) {
    const tMatchesAll = numsT.every((n) => numsC.includes(n));
    const cMatchesAll = numsC.every((n) => numsT.includes(n));
    if (!tMatchesAll || !cMatchesAll) {
      return 0; // Numeric dosage/strength conflict (e.g. 500mg vs 250mg or 10+1 vs 5+1)
    }
  }

  const sameClinicalForm = Boolean(
    tDosage.clinicalForm && cDosage.clinicalForm && tDosage.clinicalForm === cDosage.clinicalForm
  );
  const onePlainOneSpecific = Boolean(
    (tDosage.clinicalForm && !cDosage.clinicalForm) || (!tDosage.clinicalForm && cDosage.clinicalForm)
  );
  const sameContainer = Boolean(
    tDosage.containerUnit && cDosage.containerUnit && tDosage.containerUnit === cDosage.containerUnit
  );

  // Exact full normalized name match
  if (tRawNorm === cRawNorm) {
    if (sameClinicalForm) return 1.0;
    if (onePlainOneSpecific) return 0.79; // Plain fallback strictly below matched form
    return sameContainer ? 0.99 : 0.97;
  }

  // Exact clean drug name match (e.g. row has nama="Farsifen" + kemasan="Tablet" vs Master="Farsifen Tablet")
  if (tCleanNorm === cCleanNorm) {
    if (sameClinicalForm) return 0.99;
    if (onePlainOneSpecific) return 0.79; // Lower tier fallback only if no form-specific record exists
    return sameContainer ? 0.97 : 0.95;
  }

  // Token-based similarity check on clean name (strict threshold >= 0.78 prevents cross-variant matches)
  const cleanSim = calculateDrugSimilarity(tParsed.cleanNama, cParsed.cleanNama);
  if (cleanSim >= 0.78) {
    if (sameClinicalForm) return Math.min(0.96, cleanSim);
    if (onePlainOneSpecific) return 0.78;
    return Math.min(0.93, cleanSim);
  }

  return 0;
}

const bestPriceCandidatesCache = new WeakMap<
  PriceOfferItem[],
  Map<string, { offer: PriceOfferItem; score: number }[]>
>();

/**
 * Find the best price offer from PriceList database for a given drug,
 * respecting dosage form and packaging (Kemasan/Satuan/Bentuk Sediaan).
 */
export function findBestPriceForDrug(
  drugName: string,
  priceList: PriceOfferItem[],
  currentHna: number = 0,
  currentDiskon: number = 0,
  currentPbf: string = '',
  drugDetails?: { sku?: string; satuan?: string; kemasan?: string; bentukSediaan?: string }
): BestPriceMatchResult {
  if (!drugName.trim() || priceList.length === 0) {
    return {
      hasMatch: false,
      allOffers: [],
      currentHpp: 0,
      bestHpp: 0,
      savingsRp: 0,
      savingsPct: 0,
      isCurrentBest: false,
      bestPbfName: '',
      bestHna: 0,
      bestDiskon: 0,
      bestStock: 0,
    };
  }

  const currentDiskonRp = currentHna * (currentDiskon / 100);
  const currentHpp = Math.round((currentHna - currentDiskonRp) * 1.11);

  const cacheKey = `${(drugDetails?.sku || '').trim().toLowerCase()}|${drugName.trim().toLowerCase()}|${(drugDetails?.satuan || '').trim().toLowerCase()}|${(drugDetails?.kemasan || '').trim().toLowerCase()}|${(drugDetails?.bentukSediaan || '').trim().toLowerCase()}`;

  let listCache = bestPriceCandidatesCache.get(priceList);
  if (!listCache) {
    listCache = new Map();
    bestPriceCandidatesCache.set(priceList, listCache);
  }

  let matchingOffers = listCache.get(cacheKey);
  if (!matchingOffers) {
    const targetDescriptor = {
      sku: drugDetails?.sku,
      nama: drugName,
      satuan: drugDetails?.satuan,
      kemasan: drugDetails?.kemasan,
      bentukSediaan: drugDetails?.bentukSediaan,
    };
    const targetClinical = resolveEffectiveDosageDescriptor(targetDescriptor).clinicalForm;

    // Filter matching offers from price list using strict dosage/kemasan-aware scoring
    let computed: { offer: PriceOfferItem; score: number }[] = [];

    for (let i = 0; i < priceList.length; i++) {
      const offer = priceList[i];
      if (!offer.nama || offer.hna <= 0 || isInvalidOrPlaceholderPbf(offer.pbf)) continue;
      const score = scoreDrugMatch(targetDescriptor, {
        sku: offer.sku,
        nama: offer.nama,
      });
      if (score >= 0.78) {
        computed.push({ offer, score });
      }
    }

    // Prioritize form-matched offers (>= 0.85) over plain fallback offers (< 0.85) when target specifies a clinical form
    if (targetClinical && computed.length > 0) {
      const formMatched = computed.filter((m) => m.score >= 0.85);
      if (formMatched.length > 0) {
        computed = formMatched;
      }
    }

    // Sort by highest matching tier first, then lowest HPP, then highest similarity score
    if (computed.length > 1) {
      computed.sort((a, b) => {
        if (Math.abs(b.score - a.score) >= 0.08) {
          return b.score - a.score;
        }
        if (a.offer.hpp !== b.offer.hpp) {
          return a.offer.hpp - b.offer.hpp;
        }
        return b.score - a.score;
      });
    }

    if (listCache.size >= 600) {
      listCache.clear();
    }
    listCache.set(cacheKey, computed);
    matchingOffers = computed;
  }

  if (matchingOffers.length === 0) {
    return {
      hasMatch: false,
      allOffers: [],
      currentHpp,
      bestHpp: currentHpp,
      savingsRp: 0,
      savingsPct: 0,
      isCurrentBest: true,
      bestPbfName: currentPbf || '',
      bestHna: currentHna,
      bestDiskon: currentDiskon,
      bestStock: 0,
    };
  }

  const bestOffer = matchingOffers[0].offer;
  const bestHpp = Math.round(bestOffer.hpp);
  const savingsRp = currentHpp > 0 ? Math.max(0, currentHpp - bestHpp) : 0;
  const savingsPct = currentHpp > 0 ? (savingsRp / currentHpp) * 100 : 0;
  const isCurrentBest = currentHpp > 0 && currentHpp <= bestHpp;

  return {
    hasMatch: true,
    bestOffer,
    allOffers: matchingOffers.map((m) => m.offer),
    currentHpp,
    bestHpp,
    savingsRp,
    savingsPct,
    isCurrentBest,
    bestPbfName: bestOffer.pbf,
    bestHna: bestOffer.hna,
    bestDiskon: bestOffer.diskon,
    bestStock: bestOffer.stok || 0,
  };
}

/**
 * Apply Best Price to a single calculation row
 */
export function applyBestPriceToRow(
  row: DrugCalculationRow,
  bestOffer: PriceOfferItem
): DrugCalculationRow {
  const hna = bestOffer.hna;
  const diskon = bestOffer.diskon;
  const isPpn = row.includePpn !== false;
  const hnaPlusPpn = isPpn ? Math.round(hna * 1.11) : hna;
  const discFactor = (100 - diskon) / 100;
  const nettoHna = hna * discFactor;
  const hargaJadi = Math.round(isPpn ? nettoHna * 1.11 : nettoHna);

  return {
    ...row,
    pbf: bestOffer.pbf,
    hna,
    hnaPlusPpn,
    diskonPct: diskon,
    hargaJadi,
    historyHarga: row.historyHarga || hna,
    catatan: bestOffer.catatan
      ? `${row.catatan ? row.catatan + ' | ' : ''}Best Price (${bestOffer.pbf})`
      : row.catatan,
  };
}

/**
 * Apply Best Price across all calculation rows in bulk
 */
export function applyBestPriceToAllRows(
  rows: DrugCalculationRow[],
  priceList: PriceOfferItem[]
): {
  updatedRows: DrugCalculationRow[];
  optimizedCount: number;
  totalSavingsRp: number;
  optimizedDetails: { nama: string; pbf: string; savingsRp: number }[];
} {
  let optimizedCount = 0;
  let totalSavingsRp = 0;
  const optimizedDetails: { nama: string; pbf: string; savingsRp: number }[] = [];

  const updatedRows = rows.map((row) => {
    if (!row.nama || !row.nama.trim()) return row;

    const result = findBestPriceForDrug(row.nama, priceList, row.hna, row.diskonPct, row.pbf, {
      sku: row.sku,
      satuan: row.satuan,
      kemasan: row.kemasan,
      bentukSediaan: row.bentukSediaan,
    });
    if (result.hasMatch && result.bestOffer && (!result.isCurrentBest || !row.pbf || row.hna === 0)) {
      const oldSubtotal = result.currentHpp * (row.beli || 1);
      const newSubtotal = result.bestHpp * (row.beli || 1);
      if (oldSubtotal > newSubtotal || row.hna === 0) {
        const diff = Math.max(0, oldSubtotal - newSubtotal);
        totalSavingsRp += diff;
        optimizedCount++;
        optimizedDetails.push({
          nama: row.nama,
          pbf: result.bestOffer.pbf,
          savingsRp: diff,
        });
        return applyBestPriceToRow(row, result.bestOffer);
      }
    }
    return row;
  });

  return {
    updatedRows,
    optimizedCount,
    totalSavingsRp,
    optimizedDetails,
  };
}

export interface LastPurchaseOption {
  source: 'riwayat' | 'master' | 'pricelist';
  pbf: string;
  tanggal: string;
  historyHarga: number;
  label: string;
  detail?: string;
  diskon?: number;
  hna?: number;
}

export interface LastPurchaseInfo {
  pbf: string;
  tanggal: string;
  historyHarga: number;
  diskon?: number;
  hna?: number;
  source: 'manual' | 'riwayat' | 'master' | 'pricelist' | 'none';
  pbfSource?: 'manual' | 'riwayat' | 'master' | 'pricelist' | 'none';
  priceSource?: 'manual' | 'riwayat' | 'master' | 'pricelist' | 'none';
  dateSource?: 'manual' | 'riwayat' | 'master' | 'pricelist' | 'none';
  options: LastPurchaseOption[];
}

const lastPurchaseHistoryCache = new WeakMap<
  PurchaseHistoryItem[],
  Map<string, LastPurchaseOption[]>
>();

/**
 * Cari otomatis History Harga, Tanggal Beli Terakhir, dan PBF Terakhir Beli untuk baris usulan.
 * Logika Penalaran Ketat:
 * 1. Hanya membaca data dari Riwayat Pembelian resmi (tidak mengambil otomatis dari Master SKU / Pricelist / cache lama).
 * 2. Hanya transaksi dengan tanggal kalender lokal SEBELUM hari ini (< todayLocal) yang dihitung
 *    sebagai pembelian terakhir (transaksi hari ini atau masa depan dikecualikan).
 * 3. Jika belum ada riwayat pembelian sebelum hari ini, kolom otomatis dikosongkan ('-' / 0).
 * 4. Tetap menghormati penimpaan manual (*Override) atau tanda isBarangBaru oleh pengguna.
 */
export function findLastPurchaseInfo(
  row: {
    sku?: string;
    nama?: string;
    satuan?: string;
    kemasan?: string;
    bentukSediaan?: string;
    pbfTerakhir?: string;
    pbfTerakhirOverride?: string | null;
    tanggal?: string;
    tanggalOverride?: string | null;
    historyHarga?: number;
    historyHargaOverride?: number | null;
    isBarangBaru?: boolean;
  },
  history: PurchaseHistoryItem[] = [],
  _masterList: MasterDrugItem[] = [],
  _priceList: PriceOfferItem[] = [],
  referenceDate?: string | Date
): LastPurchaseInfo {
  const options: LastPurchaseOption[] = [];

  const todayIso =
    (referenceDate instanceof Date
      ? getLocalIsoDateString(referenceDate)
      : referenceDate
      ? normalizeToIsoDateString(referenceDate)
      : '') || getLocalIsoDateString();

  const isExplicitBarangBaru = row.isBarangBaru === true;
  const hasPriceOverride = row.historyHargaOverride !== undefined && row.historyHargaOverride !== null;
  const hasTanggalOverride = row.tanggalOverride !== undefined && row.tanggalOverride !== null;
  const hasPbfOverride = row.pbfTerakhirOverride !== undefined && row.pbfTerakhirOverride !== null;

  const rawDrug = (row.nama || '').trim();
  if (!rawDrug) {
    const rawPrice = hasPriceOverride ? (row.historyHargaOverride || 0) : 0;
    const effPrice = isExplicitBarangBaru ? 0 : rawPrice;
    const rawPbf = hasPbfOverride ? (row.pbfTerakhirOverride || '') : '';
    const rawTgl = hasTanggalOverride ? (row.tanggalOverride || '') : '';
    return {
      pbf: isExplicitBarangBaru ? '-' : (rawPbf.trim() || '-'),
      tanggal: isExplicitBarangBaru ? '-' : (rawTgl.trim() || '-'),
      historyHarga: effPrice,
      source: hasPbfOverride || hasTanggalOverride || hasPriceOverride || isExplicitBarangBaru ? 'manual' : 'none',
      pbfSource: hasPbfOverride || isExplicitBarangBaru ? 'manual' : 'none',
      dateSource: hasTanggalOverride || isExplicitBarangBaru ? 'manual' : 'none',
      priceSource: hasPriceOverride || isExplicitBarangBaru ? 'manual' : 'none',
      options: [],
    };
  }

  // Candidate from Riwayat Transaksi (History) — strictly BEFORE today (< todayIso)
  let riwayatCandidate: LastPurchaseOption | null = null;
  if (history && history.length > 0) {
    const histKey = `${todayIso}|${(row.sku || '').trim().toLowerCase()}|${rawDrug.toLowerCase()}|${(row.satuan || '').trim().toLowerCase()}|${(row.kemasan || '').trim().toLowerCase()}|${(row.bentukSediaan || '').trim().toLowerCase()}`;
    let cacheForHist = lastPurchaseHistoryCache.get(history);
    if (!cacheForHist) {
      cacheForHist = new Map();
      lastPurchaseHistoryCache.set(history, cacheForHist);
    }

    let cachedOptions = cacheForHist.get(histKey);
    if (!cachedOptions) {
      const targetDescriptor = {
        sku: row.sku,
        nama: rawDrug,
        satuan: row.satuan,
        kemasan: row.kemasan,
        bentukSediaan: row.bentukSediaan,
      };

      const computeHistoryPrice = (h: PurchaseHistoryItem): number => {
        if (h.hpp && h.hpp > 0) return Math.round(h.hpp * 100) / 100;
        if (h.hna && h.hna > 0) {
          const disc = h.diskon || 0;
          return Math.round(h.hna * ((100 - disc) / 100) * 1.11 * 100) / 100;
        }
        if (h.total && h.qty && h.qty > 0) {
          return Math.round((h.total / h.qty) * 100) / 100;
        }
        return 0;
      };

      const matchedHistory: { item: PurchaseHistoryItem; entryIso: string; score: number; idx: number }[] = [];
      for (let idx = 0; idx < history.length; idx++) {
        const h = history[idx];
        const entryIso = normalizeToIsoDateString(h.tgl);
        // Reject missing/invalid dates, today's transactions, or future dates
        if (!/^\d{4}-\d{2}-\d{2}$/.test(entryIso) || entryIso >= todayIso) {
          continue;
        }
        const score = scoreDrugMatch(targetDescriptor, {
          sku: h.sku,
          nama: h.nama,
          satuan: h.satuan,
          bentukSediaan: h.bentukSediaan,
        });
        if (score >= 0.78) {
          matchedHistory.push({ item: h, entryIso, score, idx });
        }
      }

      const resolvedOptions: LastPurchaseOption[] = [];
      if (matchedHistory.length > 0) {
        matchedHistory.sort((a, b) =>
          compareMatchedRecords(a.entryIso, a.item.id, a.idx, a.score, b.entryIso, b.item.id, b.idx, b.score)
        );
        const latestEntry = matchedHistory[0];
        const latest = latestEntry.item;
        let price = computeHistoryPrice(latest);
        if (price <= 0) {
          for (const entry of matchedHistory) {
            const p = computeHistoryPrice(entry.item);
            if (p > 0) {
              price = p;
              break;
            }
          }
        }

        let validPbf = !isInvalidOrPlaceholderPbf(latest.pbf) ? latest.pbf.trim() : '';
        if (!validPbf) {
          for (const entry of matchedHistory) {
            if (!isInvalidOrPlaceholderPbf(entry.item.pbf)) {
              validPbf = entry.item.pbf.trim();
              break;
            }
          }
        }

        const validTgl = latestEntry.entryIso;

        resolvedOptions.push({
          source: 'riwayat',
          pbf: validPbf,
          tanggal: validTgl,
          historyHarga: price,
          diskon: latest.diskon ?? 0,
          hna: latest.hna ?? 0,
          label: 'Riwayat Pembelian',
          detail: `${validTgl || '-'} • ${validPbf || '-'} • Rp ${Number(price).toLocaleString('id-ID', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}${latest.diskon ? ` (Disc ${latest.diskon}%)` : ''}`,
        });

        // Expose up to 2 additional distinct pre-today history entries as selectable options
        const seenOptionKeys = new Set<string>([`${validTgl}|${validPbf.toLowerCase()}|${price}`]);
        for (let i = 1; i < matchedHistory.length && resolvedOptions.length < 3; i++) {
          const entry = matchedHistory[i];
          const ePrice = computeHistoryPrice(entry.item);
          const ePbf = !isInvalidOrPlaceholderPbf(entry.item.pbf) ? entry.item.pbf.trim() : '';
          const optKey = `${entry.entryIso}|${ePbf.toLowerCase()}|${ePrice}`;
          if (!seenOptionKeys.has(optKey)) {
            seenOptionKeys.add(optKey);
            resolvedOptions.push({
              source: 'riwayat',
              pbf: ePbf,
              tanggal: entry.entryIso,
              historyHarga: ePrice,
              diskon: entry.item.diskon ?? 0,
              hna: entry.item.hna ?? 0,
              label: 'Riwayat Sebelumnya',
              detail: `${entry.entryIso} • ${ePbf || '-'} • Rp ${Number(ePrice).toLocaleString('id-ID', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}${entry.item.diskon ? ` (Disc ${entry.item.diskon}%)` : ''}`,
            });
          }
        }
      }

      if (cacheForHist.size >= 600) {
        cacheForHist.clear();
      }
      cacheForHist.set(histKey, resolvedOptions);
      cachedOptions = resolvedOptions;
    }

    if (cachedOptions.length > 0) {
      riwayatCandidate = cachedOptions[0];
      options.push(...cachedOptions);
    }
  }

  // Resolve Effective Values:
  // Manual overrides (*Override or isBarangBaru) take top priority.
  // Otherwise, strictly use verified Riwayat Pembelian BEFORE today (< todayIso).
  // Never auto-fill from Master SKU, Pricelist, or stale cached row values.

  // 1. PBF Terakhir Beli
  let pbf = '-';
  let pbfSource: 'manual' | 'riwayat' | 'master' | 'pricelist' | 'none' = 'none';

  if (isExplicitBarangBaru) {
    pbf = '-';
    pbfSource = 'manual';
  } else if (hasPbfOverride) {
    const ov = (row.pbfTerakhirOverride || '').trim();
    pbf = !ov || ov === '-' ? '-' : ov;
    pbfSource = 'manual';
  } else if (riwayatCandidate?.pbf) {
    pbf = riwayatCandidate.pbf;
    pbfSource = 'riwayat';
  }

  // 2. Tanggal Beli Terakhir
  let tanggal = '-';
  let dateSource: 'manual' | 'riwayat' | 'master' | 'pricelist' | 'none' = 'none';

  if (isExplicitBarangBaru) {
    tanggal = '-';
    dateSource = 'manual';
  } else if (hasTanggalOverride) {
    const ov = (row.tanggalOverride || '').trim();
    tanggal = !ov || ov === '-' ? '-' : (normalizeToIsoDateString(ov) || ov);
    dateSource = 'manual';
  } else if (riwayatCandidate?.tanggal) {
    tanggal = riwayatCandidate.tanggal;
    dateSource = 'riwayat';
  }

  // 3. History Harga
  let historyHarga = 0;
  let priceSource: 'manual' | 'riwayat' | 'master' | 'pricelist' | 'none' = 'none';

  if (isExplicitBarangBaru) {
    historyHarga = 0;
    priceSource = 'manual';
  } else if (hasPriceOverride) {
    historyHarga = row.historyHargaOverride && row.historyHargaOverride > 0 ? row.historyHargaOverride : 0;
    priceSource = 'manual';
  } else if (riwayatCandidate && riwayatCandidate.historyHarga > 0) {
    historyHarga = riwayatCandidate.historyHarga;
    priceSource = 'riwayat';
  }

  // 4. Disc & HNA determination from Riwayat candidate
  let diskon = 0;
  let hna = 0;
  if (priceSource === 'riwayat' && riwayatCandidate) {
    diskon = riwayatCandidate.diskon || 0;
    hna = riwayatCandidate.hna || 0;
  } else if (riwayatCandidate?.diskon) {
    diskon = riwayatCandidate.diskon;
    hna = riwayatCandidate.hna || 0;
  }

  // Overall primary source
  let overallSource: 'manual' | 'riwayat' | 'master' | 'pricelist' | 'none' = 'none';
  if (pbfSource === 'manual' || priceSource === 'manual' || dateSource === 'manual') {
    overallSource = 'manual';
  } else if (pbfSource !== 'none') {
    overallSource = pbfSource;
  } else if (priceSource !== 'none') {
    overallSource = priceSource;
  } else if (dateSource !== 'none') {
    overallSource = dateSource;
  }

  return {
    pbf,
    tanggal,
    historyHarga,
    diskon,
    hna,
    source: overallSource,
    pbfSource,
    priceSource,
    dateSource,
    options,
  };
}

export interface EffectiveHistoryInfo {
  effectiveHistHarga: number;
  effectiveTglBeli: string;
  effectivePbfTerakhir: string;
  isBarangBaru: boolean;
  isHistHargaEmpty: boolean;
  isTglEmpty: boolean;
  isPbfEmpty: boolean;
  lastPurchase: LastPurchaseInfo;
}

/**
 * Single source of truth helper untuk mendapatkan riwayat harga, tanggal beli,
 * dan PBF terakhir yang efektif pada Usulan Obat, Export Excel/PDF, dan Cetak.
 */
export function getEffectiveHistoryInfo(
  row: {
    sku?: string;
    nama?: string;
    satuan?: string;
    kemasan?: string;
    bentukSediaan?: string;
    pbfTerakhir?: string;
    pbfTerakhirOverride?: string | null;
    tanggal?: string;
    tanggalOverride?: string | null;
    historyHarga?: number;
    historyHargaOverride?: number | null;
    isBarangBaru?: boolean;
  },
  history: PurchaseHistoryItem[] = [],
  masterList: MasterDrugItem[] = [],
  priceList: PriceOfferItem[] = [],
  referenceDate?: string | Date
): EffectiveHistoryInfo {
  const lastPurchase = findLastPurchaseInfo(row, history, masterList, priceList, referenceDate);

  const isExplicitBarangBaru = row.isBarangBaru === true;
  const effectivePbfTerakhir = isExplicitBarangBaru ? '-' : (lastPurchase.pbf || '-');
  const isPbfEmpty = effectivePbfTerakhir === '-' || effectivePbfTerakhir === '';

  const effectiveTglBeli = isExplicitBarangBaru ? '-' : (lastPurchase.tanggal || '-');
  const isTglEmpty = effectiveTglBeli === '-' || effectiveTglBeli === '';

  const effectiveHistHarga = isExplicitBarangBaru ? 0 : (lastPurchase.historyHarga || 0);
  const isHistHargaEmpty = effectiveHistHarga <= 0;

  const isBarangBaru = isExplicitBarangBaru || (isPbfEmpty && isTglEmpty && isHistHargaEmpty);

  return {
    effectiveHistHarga,
    effectiveTglBeli,
    effectivePbfTerakhir,
    isBarangBaru,
    isHistHargaEmpty,
    isTglEmpty,
    isPbfEmpty,
    lastPurchase,
  };
}

