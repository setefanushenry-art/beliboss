import * as XLSX from 'xlsx';
import * as pdfjsLib from 'pdfjs-dist';
import {
  DrugCalculationRow,
  DrugCategory,
  MasterDrugItem,
  PriceOfferItem,
  PurchaseHistoryItem,
} from '../types';
import { generateSKU } from './db';
import {
  DOSAGE_FORM_DICT,
  extractClinicalFormFromUnit,
  findLastPurchaseInfo,
  isInvalidOrPlaceholderPbf,
  normalizeDrugName,
  parseDrugNameAndDosage,
  resolveEffectiveDosageDescriptor,
  scoreDrugMatch,
} from './bestPriceHelper';
import { parseFlexiblePrice } from './numberParser';

try {
  if (typeof window !== 'undefined' && !pdfjsLib.GlobalWorkerOptions.workerSrc) {
    // @ts-ignore
    pdfjsLib.GlobalWorkerOptions.workerSrc = `https://cdnjs.cloudflare.com/ajax/libs/pdf.js/${pdfjsLib.version || '4.10.38'}/pdf.worker.min.mjs`;
  }
} catch {
  // Ignore worker setup fallback
}

export interface ScannedDocumentRowInput {
  no?: number;
  sku?: string;
  nama: string;
  pabrik?: string;
  kemasan?: string;
  historyHarga?: number;
  tglBeli?: string;
  pbfTerakhir?: string;
  hargaJadi?: number;
  stok?: string | number;
  pesan: number;
  total?: number;
  hna?: number;
  diskonPct?: number;
  includePpn?: boolean;
  pbf?: string;
  catatan?: string;
}

export interface ReconciledScannedItem {
  id: string;
  selected: boolean;
  rawSku: string;
  rawNama: string;
  sku: string;
  nama: string;
  pabrik: string;
  kemasan: string;
  satuan: string;
  bentukSediaan: string;
  hna: number;
  hnaPlusPpn: number;
  diskonPct: number;
  hargaJadi: number;
  includePpn: boolean;
  stok: number | string;
  pesan: number;
  pbf: string;
  catatan: string;
  historyHarga: number;
  tanggal: string;
  pbfTerakhir: string;
  matchSource: 'master_pricelist' | 'master' | 'pricelist' | 'document_only';
  matchNote: string;
}

export interface ScannedDocumentParseResult {
  kategori: DrugCategory;
  targetPbf: string;
  diskonCOD: number;
  tanggalDokumen: string;
  namaApotek: string;
  sourceFormat: 'image' | 'pdf_text' | 'pdf_vision' | 'excel' | 'json';
  rawItems: ScannedDocumentRowInput[];
  exactRows?: DrugCalculationRow[];
}

export function normalizeScannedCategory(raw?: string, fileName?: string): DrugCategory {
  const combined = `${raw || ''} ${fileName || ''}`.toLowerCase();
  if (combined.includes('prekursor') || combined.includes('precursor') || combined.includes('sku-pre')) {
    return 'prekursor';
  }
  if (combined.includes('oot') || combined.includes('sku-oot')) {
    return 'oot';
  }
  if (combined.includes('retur') || combined.includes('sku-ret')) {
    return 'retur';
  }
  return 'reguler';
}

function stripTrailingEllipsis(val?: string): { clean: string; truncated: boolean } {
  const s = (val || '').trim();
  const truncated = /(\.\.\.|…)+$/.test(s);
  const clean = s.replace(/(\.\.\.|…)+$/g, '').trim();
  return { clean, truncated };
}

function parseDocNumeric(val: any): number {
  if (typeof val === 'number') {
    return isNaN(val) ? 0 : val;
  }
  if (val === null || val === undefined) return 0;
  const str = String(val).trim();
  if (!str || str === '-' || str === '--') return 0;
  return parseFlexiblePrice(str);
}

function resolveDocFormCompatible(
  targetDesc: ReturnType<typeof resolveEffectiveDosageDescriptor>,
  candDesc: ReturnType<typeof resolveEffectiveDosageDescriptor>
): boolean {
  if (targetDesc.clinicalForm && candDesc.clinicalForm && targetDesc.clinicalForm !== candDesc.clinicalForm) {
    return false;
  }
  if (targetDesc.containerUnit && candDesc.containerUnit) {
    const liquidSet = new Set(['botol']);
    const solidSet = new Set(['strip', 'blister']);
    const topicalSet = new Set(['tube']);
    const parenteralSet = new Set(['ampul', 'vial']);
    const groupOf = (u: string) =>
      liquidSet.has(u) ? 'liquid' : solidSet.has(u) ? 'solid' : topicalSet.has(u) ? 'topical' : parenteralSet.has(u) ? 'parenteral' : u;
    if (groupOf(targetDesc.containerUnit) !== groupOf(candDesc.containerUnit)) {
      return false;
    }
  }
  return true;
}

function scorePrefixOrFullMatch(
  rawSku: string,
  rawNama: string,
  kemasan: string,
  targetHargaJadi: number,
  cand: {
    sku?: string;
    nama?: string;
    satuan?: string;
    kemasan?: string;
    bentukSediaan?: string;
    approxHpp?: number;
  }
): number {
  const skuInfo = stripTrailingEllipsis(rawSku);
  const nameInfo = stripTrailingEllipsis(rawNama);
  const candSku = (cand.sku || '').trim();
  const candNama = (cand.nama || '').trim();
  if (!candNama) return 0;

  const targetDesc = resolveEffectiveDosageDescriptor({
    nama: nameInfo.clean,
    satuan: kemasan,
    kemasan,
  });
  const candDesc = resolveEffectiveDosageDescriptor({
    nama: candNama,
    satuan: cand.satuan,
    kemasan: cand.kemasan,
    bentukSediaan: cand.bentukSediaan,
  });

  if (!resolveDocFormCompatible(targetDesc, candDesc)) {
    return 0;
  }

  let score = 0;

  // 1. SKU matching (exact or truncated prefix like "SKU-REG-VL...")
  if (skuInfo.clean && candSku && skuInfo.clean !== '-') {
    const sLow = skuInfo.clean.toLowerCase();
    const cLow = candSku.toLowerCase();
    if (sLow === cLow) {
      score += 0.55;
    } else if (skuInfo.truncated && sLow.length >= 6 && cLow.startsWith(sLow)) {
      score += 0.45;
    } else if (!skuInfo.truncated && sLow.length >= 8 && cLow.startsWith(sLow)) {
      score += 0.35;
    }
  }

  // 2. Name matching (exact, truncated prefix, or token score)
  if (nameInfo.clean) {
    const nLow = nameInfo.clean.toLowerCase();
    const cLow = candNama.toLowerCase();
    const nNorm = normalizeDrugName(nameInfo.clean);
    const cNorm = normalizeDrugName(candNama);

    if (nLow === cLow || (nNorm && nNorm === cNorm)) {
      score += 0.65;
    } else if (nameInfo.truncated && nLow.length >= 4 && cLow.startsWith(nLow)) {
      score += 0.58;
    } else if (nameInfo.truncated && nNorm.length >= 4 && cNorm.startsWith(nNorm)) {
      score += 0.54;
    } else if (nLow.length >= 4 && cLow.startsWith(nLow)) {
      score += 0.48;
    } else {
      const baseScore = scoreDrugMatch(
        { sku: skuInfo.truncated ? undefined : skuInfo.clean, nama: nameInfo.clean, satuan: kemasan, kemasan },
        { sku: cand.sku, nama: cand.nama, satuan: cand.satuan, kemasan: cand.kemasan, bentukSediaan: cand.bentukSediaan }
      );
      if (baseScore >= 0.78) {
        score += baseScore * 0.6;
      }
    }
  }

  if (score < 0.45) return 0;

  // 3. Kemasan / unit compatibility bonus
  if (kemasan && kemasan !== '-') {
    const kLow = kemasan.trim().toLowerCase();
    const candUnitBlob = `${cand.satuan || ''} ${cand.kemasan || ''} ${cand.bentukSediaan || ''}`.toLowerCase();
    if (candUnitBlob.includes(kLow)) {
      score += 0.1;
    }
  }

  // 4. Price proximity bonus (helps disambiguate when two variants share prefix)
  if (targetHargaJadi > 0 && cand.approxHpp && cand.approxHpp > 0) {
    const diffRatio = Math.abs(targetHargaJadi - cand.approxHpp) / Math.max(targetHargaJadi, cand.approxHpp);
    if (diffRatio <= 0.02) score += 0.12;
    else if (diffRatio <= 0.15) score += 0.05;
  }

  return score;
}

/**
 * Reconciles raw scanned items against Master Obat, Price List PBF, and strictly pre-today Riwayat Pembelian.
 * Resolves truncated PNG names/SKUs ("SKU-REG-ZSF...", "Piroxicam 20mg IFI - 1...")
 * and falls back cleanly to document Harga Jadi when HNA/Master breakdown is absent or differs.
 */
export function reconcileScannedItems(
  parsed: ScannedDocumentParseResult,
  masterList: MasterDrugItem[],
  priceList: PriceOfferItem[],
  history: PurchaseHistoryItem[]
): ReconciledScannedItem[] {
  const cleanTargetPbf = !isInvalidOrPlaceholderPbf(parsed.targetPbf) ? parsed.targetPbf.trim() : '';

  return parsed.rawItems
    .filter((item) => item && item.nama && item.nama.trim().length > 0)
    .map((raw, idx) => {
      const rawNama = String(raw.nama || '').trim();
      const rawSku = String(raw.sku || '').trim() === '-' ? '' : String(raw.sku || '').trim();
      const rawKemasan = String(raw.kemasan || '').trim() === '-' ? '' : String(raw.kemasan || '').trim();
      const rawPabrik = String(raw.pabrik || '').trim() === '-' ? '' : String(raw.pabrik || '').trim();
      const pesanQty = Math.max(0, Math.round(parseDocNumeric(raw.pesan) || 0)) || 1;
      const docTotal = parseDocNumeric(raw.total);
      let docHargaJadi = parseDocNumeric(raw.hargaJadi);
      if (docHargaJadi <= 0 && docTotal > 0 && pesanQty > 0) {
        docHargaJadi = Math.round((docTotal / pesanQty) * 100) / 100;
      }

      const rawHna = parseDocNumeric(raw.hna);
      const rawDiskon = parseDocNumeric(raw.diskonPct);

      // 1. Find best Master Drug match (prefix-aware & dosage-form-strict)
      let bestMaster: MasterDrugItem | undefined;
      let bestMasterScore = 0;
      masterList.forEach((m) => {
        const mIsPpn = m.includePpn !== false;
        const mApproxHpp = m.hargaJadi && m.hargaJadi > 0 ? m.hargaJadi : (mIsPpn ? (m.hna || 0) * 1.11 : (m.hna || 0));
        const s = scorePrefixOrFullMatch(rawSku, rawNama, rawKemasan, docHargaJadi, {
          sku: m.sku,
          nama: m.nama,
          satuan: m.satuan,
          kemasan: m.kemasan,
          bentukSediaan: m.bentukSediaan,
          approxHpp: mApproxHpp,
        });
        if (s > bestMasterScore) {
          bestMasterScore = s;
          bestMaster = m;
        }
      });

      // 2. Find matching Price List offers (prioritizing targetPbf or matching price)
      let matchedOffers: { offer: PriceOfferItem; score: number; hpp: number; isTargetPbf: boolean }[] = [];
      priceList.forEach((pl) => {
        if (!pl.nama || pl.hna <= 0 || isInvalidOrPlaceholderPbf(pl.pbf)) return;
        const plIsPpn = pl.includePpn !== false;
        const plNetto = pl.hna * ((100 - (pl.diskon || 0)) / 100);
        const plHpp = pl.hpp && pl.hpp > 0 ? pl.hpp : (plIsPpn ? plNetto * 1.11 : plNetto);

        const s = scorePrefixOrFullMatch(
          bestMaster?.sku || rawSku,
          bestMaster?.nama || rawNama,
          rawKemasan || bestMaster?.kemasan || bestMaster?.satuan || '',
          docHargaJadi,
          {
            sku: pl.sku,
            nama: pl.nama,
            approxHpp: plHpp,
          }
        );

        if (s >= 0.5) {
          const isTarget = Boolean(
            cleanTargetPbf && pl.pbf.trim().toLowerCase() === cleanTargetPbf.toLowerCase()
          );
          matchedOffers.push({ offer: pl, score: s, hpp: plHpp, isTargetPbf: isTarget });
        }
      });

      matchedOffers.sort((a, b) => {
        if (a.isTargetPbf !== b.isTargetPbf) return a.isTargetPbf ? -1 : 1;
        if (docHargaJadi > 0) {
          const diffA = Math.abs(a.hpp - docHargaJadi);
          const diffB = Math.abs(b.hpp - docHargaJadi);
          if (Math.abs(diffA - diffB) > 10) return diffA - diffB;
        }
        return b.score - a.score;
      });

      const bestOfferEntry = matchedOffers[0];
      const bestOffer = bestOfferEntry?.offer;

      // 3. Resolve clean Name, SKU, Pabrik, Packaging
      const nameCleanInfo = stripTrailingEllipsis(rawNama);
      const resolvedNama = bestMaster?.nama || bestOffer?.nama || nameCleanInfo.clean || rawNama;
      const skuCleanInfo = stripTrailingEllipsis(rawSku);
      const resolvedSku =
        bestMaster?.sku ||
        bestOffer?.sku ||
        (!skuCleanInfo.truncated && skuCleanInfo.clean ? skuCleanInfo.clean : '') ||
        generateSKU(parsed.kategori);

      const resolvedPabrik =
        (rawPabrik && rawPabrik !== '-' ? rawPabrik : '') ||
        (bestMaster?.pabrik && bestMaster.pabrik !== '-' ? bestMaster.pabrik : '') ||
        '-';

      const parsedName = parseDrugNameAndDosage(resolvedNama);
      const clinicalFromKemasan = extractClinicalFormFromUnit(rawKemasan);
      const resolvedBentuk =
        bestMaster?.bentukSediaan ||
        (clinicalFromKemasan ? DOSAGE_FORM_DICT[clinicalFromKemasan] || clinicalFromKemasan : '') ||
        parsedName.dosageForm ||
        '';
      const resolvedSatuan = rawKemasan || bestMaster?.satuan || resolvedBentuk || 'Box';
      const resolvedKemasan = rawKemasan || bestMaster?.kemasan || resolvedSatuan;

      // 4. Resolve PBF Tujuan Order
      const resolvedPbf =
        (raw.pbf && !isInvalidOrPlaceholderPbf(raw.pbf) ? raw.pbf.trim() : '') ||
        cleanTargetPbf ||
        (bestOffer?.pbf && !isInvalidOrPlaceholderPbf(bestOffer.pbf) ? bestOffer.pbf.trim() : '') ||
        (bestMaster?.pbf && !isInvalidOrPlaceholderPbf(bestMaster.pbf) ? bestMaster.pbf.trim() : '') ||
        '';

      // 5. Reconcile HNA, Diskon, PPN & Harga Jadi:
      // Priority:
      // - If source (e.g. Perhitungan Excel) gave explicit HNA > 0 -> keep exact HNA & Diskon
      // - Else if Master/Pricelist HPP matches docHargaJadi (within Rp 5 tolerance) -> use Master/Pricelist HNA & Diskon
      // - Else keep docHargaJadi exact (using Harga Jadi / Non-PPN mode if price differs or no Master/Pricelist exists)
      let finalHna = 0;
      let finalDiskon = 0;
      let finalIncludePpn = true;
      let finalHargaJadi = docHargaJadi;
      let finalHnaPlusPpn = 0;

      if (rawHna > 0) {
        finalHna = rawHna;
        finalDiskon = rawDiskon;
        finalIncludePpn = raw.includePpn !== false;
        const netto = finalHna * ((100 - finalDiskon) / 100);
        const computedHJ = Math.round((finalIncludePpn ? netto * 1.11 : netto) * 100) / 100;
        finalHargaJadi = docHargaJadi > 0 ? docHargaJadi : computedHJ;
        finalHnaPlusPpn = finalIncludePpn ? Math.round(finalHna * 1.11 * 100) / 100 : finalHna;
      } else if (bestOffer && bestOffer.hna > 0) {
        const offerIsPpn = bestOffer.includePpn !== false;
        const offerNetto = bestOffer.hna * ((100 - (bestOffer.diskon || 0)) / 100);
        const offerHJ = Math.round((offerIsPpn ? offerNetto * 1.11 : offerNetto) * 100) / 100;

        if (docHargaJadi <= 0 || Math.abs(offerHJ - docHargaJadi) <= 5) {
          finalHna = bestOffer.hna;
          finalDiskon = bestOffer.diskon || 0;
          finalIncludePpn = offerIsPpn;
          finalHargaJadi = docHargaJadi > 0 ? docHargaJadi : offerHJ;
          finalHnaPlusPpn = offerIsPpn ? Math.round(finalHna * 1.11 * 100) / 100 : finalHna;
        } else {
          // Document Harga Jadi differs from Pricelist -> preserve document Harga Jadi faithfully
          finalIncludePpn = false;
          finalHna = docHargaJadi;
          finalHnaPlusPpn = docHargaJadi;
          finalDiskon = 0;
          finalHargaJadi = docHargaJadi;
        }
      } else if (bestMaster && bestMaster.hna > 0) {
        const masterIsPpn = bestMaster.includePpn !== false;
        const masterHJ =
          bestMaster.hargaJadi && bestMaster.hargaJadi > 0
            ? bestMaster.hargaJadi
            : Math.round((masterIsPpn ? bestMaster.hna * 1.11 : bestMaster.hna) * 100) / 100;

        if (docHargaJadi <= 0 || Math.abs(masterHJ - docHargaJadi) <= 5) {
          finalHna = bestMaster.hna;
          finalDiskon = 0;
          finalIncludePpn = masterIsPpn;
          finalHargaJadi = docHargaJadi > 0 ? docHargaJadi : masterHJ;
          finalHnaPlusPpn = masterIsPpn ? Math.round(finalHna * 1.11 * 100) / 100 : finalHna;
        } else {
          finalIncludePpn = false;
          finalHna = docHargaJadi;
          finalHnaPlusPpn = docHargaJadi;
          finalDiskon = 0;
          finalHargaJadi = docHargaJadi;
        }
      } else {
        finalIncludePpn = false;
        finalHna = docHargaJadi;
        finalHnaPlusPpn = docHargaJadi;
        finalDiskon = 0;
        finalHargaJadi = docHargaJadi;
      }

      // 6. Strictly resolve History Harga, Tanggal Beli Terakhir & PBF Terakhir from Riwayat Pembelian (< today)
      const lastInfo = findLastPurchaseInfo(
        {
          sku: resolvedSku,
          nama: resolvedNama,
          satuan: resolvedSatuan,
          kemasan: resolvedKemasan,
          bentukSediaan: resolvedBentuk,
        },
        history,
        masterList,
        priceList
      );

      let matchSource: ReconciledScannedItem['matchSource'] = 'document_only';
      let matchNote = 'Menggunakan Harga Jadi langsung dari file';
      if (bestMaster && bestOffer) {
        matchSource = 'master_pricelist';
        matchNote =
          Math.abs((bestOffer.hpp || 0) - docHargaJadi) <= 5 || docHargaJadi <= 0
            ? `Cocok Master & Pricelist (${bestOffer.pbf})`
            : `Nama/SKU dari Master · Pakai Harga Jadi dokumen`;
      } else if (bestMaster) {
        matchSource = 'master';
        matchNote =
          Math.abs(finalHna * (finalIncludePpn ? 1.11 : 1) - docHargaJadi) <= 5 && finalIncludePpn
            ? 'Cocok Master Obat & HNA'
            : 'Nama/SKU dari Master · Pakai Harga Jadi dokumen';
      } else if (bestOffer) {
        matchSource = 'pricelist';
        matchNote =
          Math.abs((bestOffer.hpp || 0) - docHargaJadi) <= 5 || docHargaJadi <= 0
            ? `Cocok Pricelist (${bestOffer.pbf})`
            : 'Nama dari Pricelist · Pakai Harga Jadi dokumen';
      }

      const rawStok =
        raw.stok !== undefined && raw.stok !== null && String(raw.stok).trim() !== ''
          ? String(raw.stok).trim()
          : bestMaster?.stok ?? 0;
      const parsedStokNum = /^\d+$/.test(String(rawStok)) ? parseInt(String(rawStok), 10) : rawStok;

      return {
        id: `scan_${Date.now()}_${idx}_${Math.random().toString(36).substring(2, 6)}`,
        selected: true,
        rawSku: rawSku || '-',
        rawNama,
        sku: resolvedSku,
        nama: resolvedNama,
        pabrik: resolvedPabrik,
        kemasan: resolvedKemasan || 'Box',
        satuan: resolvedSatuan || 'Box',
        bentukSediaan: resolvedBentuk,
        hna: Math.round(finalHna * 100) / 100,
        hnaPlusPpn: Math.round(finalHnaPlusPpn * 100) / 100,
        diskonPct: finalDiskon,
        hargaJadi: Math.round(finalHargaJadi * 100) / 100,
        includePpn: finalIncludePpn,
        stok: parsedStokNum,
        pesan: pesanQty,
        pbf: resolvedPbf,
        catatan:
          raw.catatan ||
          (resolvedPbf
            ? `Scan Dokumen · PBF: ${resolvedPbf}`
            : 'Scan Dokumen Hasil Download'),
        historyHarga: lastInfo.historyHarga > 0 ? lastInfo.historyHarga : 0,
        tanggal: lastInfo.tanggal && lastInfo.tanggal !== '-' ? lastInfo.tanggal : '',
        pbfTerakhir: lastInfo.pbf && lastInfo.pbf !== '-' ? lastInfo.pbf : '',
        matchSource,
        matchNote,
      };
    });
}

export function buildCalculationRowFromScanned(
  item: ReconciledScannedItem,
  category: DrugCategory,
  overrideTargetPbf?: string
): DrugCalculationRow {
  const effectivePbf =
    overrideTargetPbf && overrideTargetPbf !== '-'
      ? overrideTargetPbf
      : item.pbf && item.pbf !== '-'
      ? item.pbf
      : '';

  return {
    id: `row_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`,
    sku: item.sku || generateSKU(category),
    nama: item.nama,
    hnaPlusPpn: item.hnaPlusPpn,
    hna: item.hna,
    diskonPct: item.diskonPct,
    minta: item.pesan || 1,
    beli: item.pesan || 1,
    pabrik: item.pabrik || '-',
    kemasan: item.kemasan || 'Box',
    satuan: item.satuan || item.kemasan || 'Box',
    bentukSediaan: item.bentukSediaan || '',
    pbf: effectivePbf,
    historyHarga: item.historyHarga || 0,
    tanggal: item.tanggal || '',
    pbfTerakhir: item.pbfTerakhir || '',
    stok: item.stok ?? 0,
    catatan: item.catatan || '',
    includePpn: item.includePpn,
    hargaJadi: item.hargaJadi,
  };
}

/**
 * Parse downloaded Excel (.xlsx, .xls, .csv) from exportUsulanToExcel or exportPerhitunganToExcel
 */
export async function parseDownloadedExcelFile(file: File): Promise<ScannedDocumentParseResult> {
  const buffer = await file.arrayBuffer();
  const workbook = XLSX.read(new Uint8Array(buffer), { type: 'array' });
  const firstSheetName = workbook.SheetNames[0] || '';
  const worksheet = workbook.Sheets[firstSheetName];
  if (!worksheet) {
    throw new Error('Lembar kerja Excel kosong atau tidak dapat dibaca.');
  }

  const sheetRows: Record<string, any>[] = XLSX.utils.sheet_to_json(worksheet, { defval: '' });
  if (!sheetRows || sheetRows.length === 0) {
    throw new Error('Tidak ada baris data pada file Excel yang dipilih.');
  }

  let detectedTargetPbf = '';
  let detectedCod = 0;
  const pbfCounts: Record<string, number> = {};
  const rawItems: ScannedDocumentRowInput[] = [];

  sheetRows.forEach((r) => {
    const namaRaw = String(
      r['Nama Obat'] || r['NAMA OBAT'] || r['nama'] || r['Nama'] || ''
    ).trim();
    if (!namaRaw) return;

    const upperName = namaRaw.toUpperCase();

    // Detect COD discount summary row
    if (upperName.includes('DISKON TUNAI') || upperName.includes('DISKON COD')) {
      const pctMatch = namaRaw.match(/\(([\d.,]+)\s*%\)/);
      if (pctMatch) {
        detectedCod = parseFloat(pctMatch[1].replace(',', '.')) || 0;
      }
      return;
    }

    // Extract Target PBF from summary row and skip summary rows
    if (
      upperName.startsWith('SUBTOTAL USULAN') ||
      upperName.startsWith('TOTAL AKHIR') ||
      upperName.startsWith('TOTAL ESTIMASI')
    ) {
      const sumPbf = String(r['PBF Tujuan Order'] || r['PBF Rekomendasi'] || '').trim();
      if (!isInvalidOrPlaceholderPbf(sumPbf)) {
        detectedTargetPbf = sumPbf;
      }
      return;
    }

    const rowPbf = String(
      r['PBF Tujuan Order'] || r['PBF Rekomendasi'] || r['PBF'] || r['Distributor'] || ''
    ).trim();
    if (!isInvalidOrPlaceholderPbf(rowPbf)) {
      pbfCounts[rowPbf] = (pbfCounts[rowPbf] || 0) + 1;
    }

    const statusPpnStr = String(r['Status PPN'] || '').toLowerCase();
    const isNonPpn = statusPpnStr.includes('non-ppn') || statusPpnStr.includes('tanpa ppn') || statusPpnStr.includes('harga jadi');

    const hna = parseDocNumeric(r['HNA Satuan (Rp)'] || r['HNA (Rp)'] || r['HNA']);
    const diskonPct = parseDocNumeric(r['Diskon (%)'] || r['Diskon']);
    const hargaJadi = parseDocNumeric(
      r['Harga Jadi (Rp)'] || r['HARGA JADI'] || r['HPP / Unit (Rp)'] || r['HPP']
    );
    const pesan = Math.max(
      1,
      Math.round(parseDocNumeric(r['Kuantitas Pesan'] || r['Kuantitas Beli'] || r['PESAN'] || r['Qty'] || r['Minta/Beli']) || 1)
    );
    const total = parseDocNumeric(r['Total Harga (Rp)'] || r['Subtotal (Rp)'] || r['TOTAL']);

    rawItems.push({
      no: parseInt(String(r['No'] || r['NO'] || rawItems.length + 1), 10) || rawItems.length + 1,
      sku: String(r['Kode SKU'] || r['SKU'] || '').trim(),
      nama: namaRaw,
      pabrik: String(r['Pabrik / Produsen'] || r['Pabrik'] || r['PABRIK'] || '-').trim(),
      kemasan: String(r['Kemasan'] || r['KEMASAN'] || r['Satuan'] || 'Box').trim(),
      historyHarga: parseDocNumeric(r['History Harga (Rp)'] || r['HIST. HARGA']),
      tglBeli: String(r['Tgl Beli Terakhir'] || r['TGL BELI'] || '').trim(),
      pbfTerakhir: String(r['PBF Terakhir Beli'] || r['PBF TERAKHIR'] || '').trim(),
      hargaJadi: hargaJadi > 0 ? hargaJadi : (total > 0 && pesan > 0 ? total / pesan : 0),
      stok: r['Sisa Stok'] !== undefined && r['Sisa Stok'] !== '' ? r['Sisa Stok'] : (r['Stok'] ?? 0),
      pesan,
      total,
      hna,
      diskonPct,
      includePpn: statusPpnStr ? !isNonPpn : undefined,
      pbf: !isInvalidOrPlaceholderPbf(rowPbf) ? rowPbf : '',
    });
  });

  if (!detectedTargetPbf) {
    const topPbf = Object.entries(pbfCounts).sort((a, b) => b[1] - a[1])[0]?.[0];
    if (topPbf) detectedTargetPbf = topPbf;
  }

  return {
    kategori: normalizeScannedCategory(firstSheetName, file.name),
    targetPbf: detectedTargetPbf || '-',
    diskonCOD: detectedCod,
    tanggalDokumen: '',
    namaApotek: '',
    sourceFormat: 'excel',
    rawItems,
  };
}

interface PdfToken {
  x: number;
  y: number;
  w: number;
  text: string;
}

/**
 * Extract structured Usulan PDF exported via jsPDF locally first, falling back to Gemini Vision if scanned image PDF.
 */
export async function parseDownloadedPdfFile(file: File): Promise<ScannedDocumentParseResult> {
  const arrayBuffer = await file.arrayBuffer();

  try {
    const loadingTask = pdfjsLib.getDocument({ data: arrayBuffer.slice(0) });
    const pdfDoc = await loadingTask.promise;

    let allTextLines: string[] = [];
    let detectedCategoryRaw = '';
    let detectedTargetPbf = '';
    let detectedCod = 0;
    let detectedDate = '';
    let detectedPharmacy = '';
    const extractedItems: ScannedDocumentRowInput[] = [];

    // Column X boundaries learned from header row across pages
    let colCenters: { name: string; minX: number; maxX: number }[] | null = null;

    for (let pageNum = 1; pageNum <= pdfDoc.numPages; pageNum++) {
      const page = await pdfDoc.getPage(pageNum);
      const textContent = await page.getTextContent();
      const tokens: PdfToken[] = [];

      textContent.items.forEach((it: any) => {
        if ('str' in it && it.str && it.str.trim()) {
          tokens.push({
            x: it.transform[4],
            y: it.transform[5],
            w: it.width || it.str.length * 4,
            text: it.str.trim(),
          });
        }
      });

      if (tokens.length === 0) continue;

      // Group tokens by baseline Y (tolerance 3.5pt) sorted top-to-bottom
      const rowsByY: { y: number; tokens: PdfToken[] }[] = [];
      tokens.sort((a, b) => b.y - a.y || a.x - b.x);
      tokens.forEach((t) => {
        const existing = rowsByY.find((r) => Math.abs(r.y - t.y) <= 3.5);
        if (existing) {
          existing.tokens.push(t);
        } else {
          rowsByY.push({ y: t.y, tokens: [t] });
        }
      });

      rowsByY.forEach((r) => r.tokens.sort((a, b) => a.x - b.x));
      const linesText = rowsByY.map((r) => r.tokens.map((t) => t.text).join(' '));
      allTextLines.push(...linesText);

      // Parse Header Info on Page 1
      if (pageNum === 1) {
        const catLine = linesText.find((l) => /USULAN\s+PENGADAAN/i.test(l));
        if (catLine) detectedCategoryRaw = catLine;

        const dateLine = linesText.find((l) => /Tanggal\s+Dokumen\s*:/i.test(l));
        if (dateLine) {
          detectedDate = dateLine.replace(/.*Tanggal\s+Dokumen\s*:\s*/i, '').trim();
        }

        // Find PBF TUJUAN ORDER box row and the line immediately below it
        const pbfHeaderRowIdx = rowsByY.findIndex((r) =>
          r.tokens.some((t) => /PBF\s+TUJUAN\s+ORDER/i.test(t.text))
        );
        if (pbfHeaderRowIdx >= 0) {
          const pbfHeaderToken = rowsByY[pbfHeaderRowIdx].tokens.find((t) =>
            /PBF\s+TUJUAN\s+ORDER/i.test(t.text)
          );
          const centerRef = pbfHeaderToken ? pbfHeaderToken.x + pbfHeaderToken.w / 2 : 105;
          for (let k = pbfHeaderRowIdx + 1; k <= Math.min(rowsByY.length - 1, pbfHeaderRowIdx + 3); k++) {
            const candidateTokens = rowsByY[k].tokens.filter(
              (t) =>
                Math.abs(t.x + t.w / 2 - centerRef) < 55 &&
                !/Distributor Terpilih|Pemesanan didistribusikan|Kategori:|Format:|Total Usulan|Telah Diverifikasi/i.test(t.text)
            );
            if (candidateTokens.length > 0) {
              const joined = candidateTokens.map((t) => t.text).join(' ').trim();
              if (joined) {
                detectedTargetPbf = joined;
                break;
              }
            }
          }
        }
      }

      // Detect COD Discount line anywhere
      const codLine = linesText.find((l) => /Diskon\s+Tunai\s*\/\s*COD/i.test(l));
      if (codLine) {
        const m = codLine.match(/\(([\d.,]+)\s*%\)/);
        if (m) detectedCod = parseFloat(m[1].replace(',', '.')) || 0;
      }

      // Detect Table Header Row: NO, SKU, NAMA OBAT, ... HARGA JADI, STOK, PESAN, TOTAL
      const headerRowIdx = rowsByY.findIndex((r) => {
        const txt = r.tokens.map((t) => t.text).join(' ').toUpperCase();
        return txt.includes('NAMA OBAT') && (txt.includes('HARGA JADI') || txt.includes('PESAN'));
      });

      if (headerRowIdx >= 0) {
        const hdrTokens = rowsByY[headerRowIdx].tokens;
        const findHdrX = (regex: RegExp): number | null => {
          const match = hdrTokens.find((t) => regex.test(t.text));
          return match ? match.x : null;
        };

        const rawCols: { name: string; x: number }[] = [
          { name: 'NO', x: findHdrX(/^NO$/i) ?? 10 },
          { name: 'SKU', x: findHdrX(/^SKU$/i) ?? 18 },
          { name: 'NAMA OBAT', x: findHdrX(/NAMA/i) ?? 35 },
          { name: 'PABRIK', x: findHdrX(/PABRIK/i) ?? 68 },
          { name: 'KEMASAN', x: findHdrX(/KEMASAN/i) ?? 83 },
          { name: 'HIST. HARGA', x: findHdrX(/HIST/i) ?? 95 },
          { name: 'TGL BELI', x: findHdrX(/TGL/i) ?? 112 },
          { name: 'PBF TERAKHIR', x: findHdrX(/PBF/i) ?? 125 },
          { name: 'HARGA JADI', x: findHdrX(/HARGA\s*JADI/i) ?? 142 },
          { name: 'STOK', x: findHdrX(/STOK/i) ?? 160 },
          { name: 'PESAN', x: findHdrX(/PESAN/i) ?? 170 },
          { name: 'TOTAL', x: findHdrX(/TOTAL/i) ?? 180 },
        ].sort((a, b) => a.x - b.x);

        colCenters = rawCols.map((c, idx) => {
          const prevMid = idx === 0 ? 0 : (rawCols[idx - 1].x + c.x) / 2;
          const nextMid = idx === rawCols.length - 1 ? 999 : (c.x + rawCols[idx + 1].x) / 2;
          return { name: c.name, minX: prevMid, maxX: nextMid };
        });
      }

      if (colCenters) {
        const startIdx = headerRowIdx >= 0 ? headerRowIdx + 1 : 0;
        let currentItem: ScannedDocumentRowInput | null = null;

        for (let i = startIdx; i < rowsByY.length; i++) {
          const rowText = rowsByY[i].tokens.map((t) => t.text).join(' ');
          if (
            /^(Dibuat oleh|Mengetahui|Subtotal\s*\(|Diskon Tunai|TOTAL ESTIMASI|Halaman\s+\d+|.*Dokumen Resmi Usulan Pengadaan)/i.test(
              rowText
            )
          ) {
            if (currentItem) {
              extractedItems.push(currentItem);
              currentItem = null;
            }
            continue;
          }

          const bucket: Record<string, string[]> = {};
          rowsByY[i].tokens.forEach((tok) => {
            // Right-aligned numeric columns align by right edge, left-aligned by left edge
            const tokMid = tok.x + Math.min(tok.w / 2, 12);
            const matchedCol =
              colCenters!.find((c) => tokMid >= c.minX && tokMid < c.maxX) ||
              colCenters!.find((c) => tok.x >= c.minX && tok.x < c.maxX);
            if (matchedCol) {
              if (!bucket[matchedCol.name]) bucket[matchedCol.name] = [];
              bucket[matchedCol.name].push(tok.text);
            }
          });

          const noStr = (bucket['NO'] || []).join('').trim();
          const isNewRow = /^\d+$/.test(noStr) && parseInt(noStr, 10) > 0;

          if (isNewRow) {
            if (currentItem) extractedItems.push(currentItem);
            const nama = (bucket['NAMA OBAT'] || []).join(' ').trim();
            const pesanNum = parseInt((bucket['PESAN'] || []).join('').trim(), 10) || 1;
            const hargaJadiNum = parseDocNumeric((bucket['HARGA JADI'] || []).join(' '));
            const totalNum = parseDocNumeric((bucket['TOTAL'] || []).join(' '));

            currentItem = {
              no: parseInt(noStr, 10),
              sku: (bucket['SKU'] || []).join(' ').trim(),
              nama,
              pabrik: (bucket['PABRIK'] || []).join(' ').trim(),
              kemasan: (bucket['KEMASAN'] || []).join(' ').trim(),
              historyHarga: parseDocNumeric((bucket['HIST. HARGA'] || []).join(' ')),
              tglBeli: (bucket['TGL BELI'] || []).join(' ').trim(),
              pbfTerakhir: (bucket['PBF TERAKHIR'] || []).join(' ').trim(),
              hargaJadi: hargaJadiNum,
              stok: (bucket['STOK'] || []).join(' ').trim() || '0',
              pesan: pesanNum,
              total: totalNum,
            };
          } else if (currentItem) {
            // Append wrapped multiline text (e.g. long drug names or PBF names in Portrait PDF)
            if (bucket['NAMA OBAT']?.length) {
              currentItem.nama = `${currentItem.nama} ${bucket['NAMA OBAT'].join(' ')}`.trim();
            }
            if (bucket['PABRIK']?.length) {
              currentItem.pabrik = `${currentItem.pabrik || ''} ${bucket['PABRIK'].join(' ')}`.trim();
            }
            if (bucket['PBF TERAKHIR']?.length) {
              currentItem.pbfTerakhir = `${currentItem.pbfTerakhir || ''} ${bucket['PBF TERAKHIR'].join(' ')}`.trim();
            }
          }
        }

        if (currentItem) {
          extractedItems.push(currentItem);
        }
      }
    }

    const validItems = extractedItems.filter((it) => it.nama && it.nama !== '-');
    if (validItems.length > 0) {
      return {
        kategori: normalizeScannedCategory(detectedCategoryRaw, file.name),
        targetPbf: detectedTargetPbf || '-',
        diskonCOD: detectedCod,
        tanggalDokumen: detectedDate,
        namaApotek: detectedPharmacy,
        sourceFormat: 'pdf_text',
        rawItems: validItems,
      };
    }
  } catch (err) {
    console.warn('Local PDF text parsing fell back to Vision AI:', err);
  }

  // Fallback to Gemini Vision API if PDF is scanned / image-based
  const base64 = await readFileAsDataUrl(file);
  const visionResult = await scanDocumentViaApi(base64, 'application/pdf', file.name);
  return {
    ...visionResult,
    sourceFormat: 'pdf_vision',
  };
}

function readFileAsDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ''));
    reader.onerror = () => reject(new Error('Gagal membaca berkas dari perangkat.'));
    reader.readAsDataURL(file);
  });
}

async function prepareImageBase64ForVision(file: File): Promise<{ base64: string; mimeType: string }> {
  const rawDataUrl = await readFileAsDataUrl(file);
  return new Promise((resolve) => {
    const img = new Image();
    img.onload = () => {
      // Keep high resolution (up to 2400px) so compact table numerals stay razor-sharp for AI OCR
      const maxDim = 2400;
      let w = img.width;
      let h = img.height;
      if (w <= maxDim && h <= maxDim) {
        resolve({ base64: rawDataUrl, mimeType: file.type || 'image/png' });
        return;
      }
      if (w > h) {
        h = Math.round((h * maxDim) / w);
        w = maxDim;
      } else {
        w = Math.round((w * maxDim) / h);
        h = maxDim;
      }
      const canvas = document.createElement('canvas');
      canvas.width = w;
      canvas.height = h;
      const ctx = canvas.getContext('2d');
      if (ctx) {
        ctx.drawImage(img, 0, 0, w, h);
        resolve({ base64: canvas.toDataURL('image/png'), mimeType: 'image/png' });
      } else {
        resolve({ base64: rawDataUrl, mimeType: file.type || 'image/png' });
      }
    };
    img.onerror = () => resolve({ base64: rawDataUrl, mimeType: file.type || 'image/png' });
    img.src = rawDataUrl;
  });
}

async function scanDocumentViaApi(
  fileBase64: string,
  mimeType: string,
  fileName: string
): Promise<ScannedDocumentParseResult> {
  const response = await fetch('/api/scan-usulan-document', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ fileBase64, mimeType, fileName }),
  });

  if (!response.ok) {
    const errPayload = await response.json().catch(() => ({}));
    throw new Error(errPayload.error || `Gagal memindai dokumen (HTTP ${response.status}).`);
  }

  const json = await response.json();
  if (!json.success || !json.data || !Array.isArray(json.data.items)) {
    throw new Error('Hasil ekstraksi dokumen tidak valid atau kosong.');
  }

  const d = json.data;
  return {
    kategori: normalizeScannedCategory(d.kategori, fileName),
    targetPbf: d.targetPbf && String(d.targetPbf).trim() ? String(d.targetPbf).trim() : '-',
    diskonCOD: parseDocNumeric(d.diskonCOD),
    tanggalDokumen: String(d.tanggalDokumen || '').trim(),
    namaApotek: String(d.namaApotek || '').trim(),
    sourceFormat: 'image',
    rawItems: d.items,
  };
}

export async function parseDownloadedImageFile(file: File): Promise<ScannedDocumentParseResult> {
  const { base64, mimeType } = await prepareImageBase64ForVision(file);
  return scanDocumentViaApi(base64, mimeType, file.name);
}

/**
 * Parse Draft Usulan JSON or Beliboss backup JSON
 */
export async function parseDownloadedJsonDraftFile(
  file: File,
  fallbackCategory: DrugCategory = 'reguler'
): Promise<ScannedDocumentParseResult> {
  const text = await file.text();
  let parsed: any;
  try {
    parsed = JSON.parse(text);
  } catch {
    throw new Error('Berkas JSON draft tidak valid atau rusak.');
  }

  let kategori: DrugCategory = fallbackCategory;
  let targetPbf = '-';
  let diskonCOD = 0;
  let tanggalDokumen = '';
  let sourceRows: any[] = [];

  if (parsed?.draft && Array.isArray(parsed.draft.rows)) {
    kategori = normalizeScannedCategory(parsed.draft.kategori, file.name);
    targetPbf = parsed.draft.targetPbf || '-';
    diskonCOD = parseDocNumeric(parsed.draft.diskonCOD);
    tanggalDokumen = parsed.draft.createdAt ? String(parsed.draft.createdAt).slice(0, 10) : '';
    sourceRows = parsed.draft.rows;
  } else if (Array.isArray(parsed?.rows)) {
    kategori = normalizeScannedCategory(parsed.kategori, file.name);
    targetPbf = parsed.targetPbf || '-';
    diskonCOD = parseDocNumeric(parsed.diskonCOD);
    sourceRows = parsed.rows;
  } else if (parsed?.rows && typeof parsed.rows === 'object') {
    const preferredCat = parsed.rows[fallbackCategory]?.some((r: any) => r?.nama?.trim())
      ? fallbackCategory
      : (['reguler', 'prekursor', 'oot', 'retur'] as DrugCategory[]).find((c) =>
          parsed.rows[c]?.some((r: any) => r?.nama?.trim())
        ) || fallbackCategory;
    kategori = preferredCat;
    targetPbf = parsed.targetPbfOrder?.[preferredCat] || '-';
    diskonCOD = parseDocNumeric(parsed.diskonCOD?.[preferredCat]);
    sourceRows = parsed.rows[preferredCat] || [];
  } else if (Array.isArray(parsed)) {
    sourceRows = parsed;
  }

  const validSourceRows = sourceRows.filter((r) => r && String(r.nama || '').trim().length > 0);
  if (validSourceRows.length === 0) {
    throw new Error('Tidak ditemukan daftar obat usulan di dalam berkas JSON draft.');
  }

  const rawItems: ScannedDocumentRowInput[] = validSourceRows.map((r, idx) => {
    const isPpn = r.includePpn !== false;
    const hna = parseDocNumeric(r.hna);
    const diskonPct = parseDocNumeric(r.diskonPct);
    const netto = hna * ((100 - diskonPct) / 100);
    const computedHJ = isPpn ? netto * 1.11 : netto;
    const hargaJadi = parseDocNumeric(r.hargaJadi) || Math.round(computedHJ * 100) / 100;
    const pesan = Math.max(1, Math.round(parseDocNumeric(r.beli ?? r.pesan ?? r.minta) || 1));

    return {
      no: idx + 1,
      sku: String(r.sku || '').trim(),
      nama: String(r.nama || '').trim(),
      pabrik: String(r.pabrik || '-').trim(),
      kemasan: String(r.kemasan || r.satuan || 'Box').trim(),
      historyHarga: parseDocNumeric(r.historyHarga),
      tglBeli: String(r.tanggal || '').trim(),
      pbfTerakhir: String(r.pbfTerakhir || '').trim(),
      hargaJadi,
      stok: r.stok ?? 0,
      pesan,
      total: hargaJadi * pesan,
      hna,
      diskonPct,
      includePpn: r.includePpn !== undefined ? Boolean(r.includePpn) : undefined,
      pbf: String(r.pbf || '').trim(),
      catatan: String(r.catatan || '').trim(),
    };
  });

  if (targetPbf === '-') {
    const firstPbf = rawItems.find((r) => r.pbf && !isInvalidOrPlaceholderPbf(r.pbf))?.pbf;
    if (firstPbf) targetPbf = firstPbf;
  }

  return {
    kategori,
    targetPbf,
    diskonCOD,
    tanggalDokumen,
    namaApotek: '',
    sourceFormat: 'json',
    rawItems,
    exactRows: validSourceRows,
  };
}

/**
 * Unified router for any downloaded Usulan/Perhitungan file (PNG, JPG, WEBP, PDF, XLSX, XLS, CSV, JSON)
 */
export async function scanDownloadedFile(file: File): Promise<ScannedDocumentParseResult> {
  const nameLower = file.name.toLowerCase();
  const typeLower = (file.type || '').toLowerCase();

  if (nameLower.endsWith('.json') || typeLower.includes('json')) {
    return parseDownloadedJsonDraftFile(file);
  }

  if (
    nameLower.endsWith('.xlsx') ||
    nameLower.endsWith('.xls') ||
    nameLower.endsWith('.csv') ||
    typeLower.includes('spreadsheet') ||
    typeLower.includes('excel') ||
    typeLower.includes('csv')
  ) {
    return parseDownloadedExcelFile(file);
  }

  if (nameLower.endsWith('.pdf') || typeLower === 'application/pdf') {
    return parseDownloadedPdfFile(file);
  }

  if (
    typeLower.startsWith('image/') ||
    nameLower.endsWith('.png') ||
    nameLower.endsWith('.jpg') ||
    nameLower.endsWith('.jpeg') ||
    nameLower.endsWith('.webp')
  ) {
    return parseDownloadedImageFile(file);
  }

  throw new Error('Format file belum didukung. Gunakan gambar PNG/JPG, PDF, Excel (.xlsx/.csv), atau Draft JSON.');
}
