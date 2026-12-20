import * as XLSX from 'xlsx';
import { jsPDF } from 'jspdf';
import autoTable from 'jspdf-autotable';
import * as htmlToImage from 'html-to-image';
import html2canvas from 'html2canvas';
import {
  AppStateData,
  DefektaItem,
  DrugCalculationRow,
  DrugCategory,
  MasterDrugItem,
  PharmacyProfile,
  PriceOfferItem,
  PurchaseHistoryItem,
} from '../types';
import { findLastPurchaseInfo, getEffectiveHistoryInfo, getLocalIsoDateString } from './bestPriceHelper';

// In-memory reference to user-selected directory handle (File System Access API)
let connectedDirectoryHandle: any = null;

export const FileSystemManager = {
  isFileSystemAccessSupported(): boolean {
    return typeof window !== 'undefined' && 'showDirectoryPicker' in window;
  },

  getConnectedDirectory(): any {
    return connectedDirectoryHandle;
  },

  async pickAndConnectDirectory(): Promise<{ success: boolean; name: string; message: string }> {
    if (!this.isFileSystemAccessSupported()) {
      return {
        success: false,
        name: '',
        message: 'Peramban ini tidak mendukung File System Access API secara langsung. Gunakan dialog simpan biasa.',
      };
    }

    try {
      // @ts-ignore
      const handle = await window.showDirectoryPicker({
        mode: 'readwrite',
        id: 'apotek_internal_folder',
        startIn: 'documents',
      });

      // Verify permission
      // @ts-ignore
      const permission = await handle.requestPermission({ mode: 'readwrite' });
      if (permission === 'granted') {
        connectedDirectoryHandle = handle;
        return {
          success: true,
          name: handle.name,
          message: `Berhasil terhubung ke folder internal perangkat: "${handle.name}"`,
        };
      } else {
        return {
          success: false,
          name: '',
          message: 'Izin akses folder ditolak oleh pengguna.',
        };
      }
    } catch (err: any) {
      if (err.name === 'AbortError') {
        return { success: false, name: '', message: 'Pemilihan folder dibatalkan.' };
      }
      return { success: false, name: '', message: err.message || 'Gagal menghubungkan folder.' };
    }
  },

  disconnectDirectory(): void {
    connectedDirectoryHandle = null;
  },

  async listFilesInConnectedDirectory(): Promise<Array<{ name: string; kind: string; size?: number; lastModified?: number }>> {
    if (!connectedDirectoryHandle) return [];
    const files: Array<{ name: string; kind: string; size?: number; lastModified?: number }> = [];

    try {
      // @ts-ignore
      for await (const entry of connectedDirectoryHandle.values()) {
        if (entry.kind === 'file') {
          const file = await entry.getFile();
          files.push({
            name: entry.name,
            kind: 'file',
            size: file.size,
            lastModified: file.lastModified,
          });
        } else {
          files.push({
            name: entry.name,
            kind: 'directory',
          });
        }
      }
      return files.sort((a, b) => (b.lastModified || 0) - (a.lastModified || 0));
    } catch (err) {
      console.error('Error listing directory files:', err);
      return [];
    }
  },

  // Direct trigger download helper (safe for all iframes & browsers)
  triggerDirectDownload(blobOrUrl: Blob | string, filename: string): boolean {
    try {
      const isString = typeof blobOrUrl === 'string';
      const url = isString ? blobOrUrl : window.URL.createObjectURL(blobOrUrl);
      const a = document.createElement('a');
      a.style.position = 'fixed';
      a.style.top = '-9999px';
      a.style.left = '-9999px';
      a.href = url;
      a.download = filename;
      document.body.appendChild(a);
      a.click();
      setTimeout(() => {
        try {
          document.body.removeChild(a);
          if (!isString) {
            window.URL.revokeObjectURL(url);
          }
        } catch {
          // ignore cleanup errors
        }
      }, 500);
      return true;
    } catch (e) {
      console.error('triggerDirectDownload failed:', e);
      return false;
    }
  },

  async saveBlobToInternalStorage(
    blob: Blob,
    suggestedName: string,
    fileTypeDesc: string,
    extension: string
  ): Promise<{ success: boolean; savedPath: string }> {
    // 1. If user linked a folder handle directly, write straight into it!
    if (connectedDirectoryHandle) {
      try {
        // @ts-ignore
        const fileHandle = await connectedDirectoryHandle.getFileHandle(suggestedName, { create: true });
        const writable = await fileHandle.createWritable();
        await writable.write(blob);
        await writable.close();
        return {
          success: true,
          savedPath: `${connectedDirectoryHandle.name}/${suggestedName}`,
        };
      } catch (err) {
        console.warn('Gagal menulis langsung ke handle folder tersambung, beralih ke unduhan langsung...', err);
      }
    }

    // 2. Try showSaveFilePicker ONLY if outside iframe and supported
    const isInsideIframe = typeof window !== 'undefined' && window.self !== window.top;
    if (!isInsideIframe && typeof window !== 'undefined' && 'showSaveFilePicker' in window) {
      try {
        // @ts-ignore
        const handle = await window.showSaveFilePicker({
          suggestedName: suggestedName,
          types: [
            {
              description: fileTypeDesc,
              accept: { [blob.type || 'application/octet-stream']: [extension] },
            },
          ],
        });
        const writable = await handle.createWritable();
        await writable.write(blob);
        await writable.close();
        return {
          success: true,
          savedPath: handle.name,
        };
      } catch (err: any) {
        if (err.name === 'AbortError') {
          return { success: false, savedPath: '' };
        }
        console.warn('showSaveFilePicker error, falling back to download...', err);
      }
    }

    // 3. Fallback standard direct download
    const ok = this.triggerDirectDownload(blob, suggestedName);
    if (ok) {
      return {
        success: true,
        savedPath: `Unduhan Lokal (${suggestedName})`,
      };
    }
    return { success: false, savedPath: '' };
  },

  // Export Perhitungan / Usulan to Excel
  async exportPerhitunganToExcel(
    rows: DrugCalculationRow[],
    category: DrugCategory,
    codDiscountPct: number,
    apotekName = 'Apotek'
  ): Promise<{ success: boolean; path: string }> {
    const today = getLocalIsoDateString();
    const data = rows
      .filter((r) => r.nama && r.nama.trim())
      .map((r, idx) => {
        const isPpn = r.includePpn !== false;
        const diskonRp = r.hna * (r.diskonPct / 100);
        const hnaStlhDiskon = r.hna - diskonRp;
        const hpp = isPpn ? hnaStlhDiskon * 1.11 : hnaStlhDiskon;
        const subtotal = hpp * (r.beli || 0);

        return {
          No: idx + 1,
          'Kode SKU': r.sku || '-',
          'Nama Obat': r.nama,
          'Status PPN': isPpn ? 'Kena PPN 11%' : 'Harga Jadi (Non-PPN)',
          'HNA + PPN (Rp)': Math.round(r.hnaPlusPpn || (isPpn ? r.hna * 1.11 : r.hna)),
          'HNA Satuan (Rp)': Math.round(r.hna || 0),
          'Diskon (%)': r.diskonPct || 0,
          'Jumlah Diskon (Rp)': Math.round(diskonRp),
          'HNA Stlh Diskon (Rp)': Math.round(hnaStlhDiskon),
          'HPP / Unit (Rp)': Math.round(hpp),
          'Kuantitas Beli': r.beli || 0,
          'Subtotal (Rp)': Math.round(subtotal),
          'Pabrik / Produsen': r.pabrik || '-',
          'PBF Rekomendasi': r.pbf || '-',
        };
      });

    const worksheet = XLSX.utils.json_to_sheet(data);
    const workbook = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(workbook, worksheet, `Perhitungan ${category.toUpperCase()}`);

    const wbout = XLSX.write(workbook, { bookType: 'xlsx', type: 'array' });
    const blob = new Blob([wbout], {
      type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    });

    const fileName = `Perhitungan_${category.toUpperCase()}_${apotekName.replace(/\s+/g, '_')}_${today}.xlsx`;
    const res = await this.saveBlobToInternalStorage(blob, fileName, 'Lembar Kerja Excel (.xlsx)', '.xlsx');
    return { success: res.success, path: res.savedPath };
  },

  // Export Usulan Pembelian to Excel
  async exportUsulanToExcel(
    rows: DrugCalculationRow[],
    category: DrugCategory,
    codDiscountPct: number,
    apotekName = 'Apotek',
    targetPbf?: string,
    history?: PurchaseHistoryItem[],
    masterList?: MasterDrugItem[],
    priceList?: PriceOfferItem[]
  ): Promise<{ success: boolean; path: string }> {
    const today = getLocalIsoDateString();
    const validRows = rows.filter((r) => r.nama && (r.beli > 0 || r.minta > 0));

    const formatPrice2Dec = (val: number | undefined | null): string => {
      if (val === undefined || val === null || isNaN(val)) return '0,00';
      return Number(val).toLocaleString('id-ID', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
    };

    let grandTotal = 0;
    const data = validRows.map((r, idx) => {
      const isPpn = r.includePpn !== false;
      const diskonRp = (r.hna || 0) * ((r.diskonPct || 0) / 100);
      const nettoHna = (r.hna || 0) - diskonRp;
      const hargaJadi = r.hargaJadi && r.hargaJadi > 0 ? r.hargaJadi : (isPpn ? nettoHna * 1.11 : nettoHna);
      const subtotal = hargaJadi * (r.beli || 0);
      grandTotal += subtotal;

      const {
        effectiveHistHarga,
        effectiveTglBeli,
        effectivePbfTerakhir,
        isHistHargaEmpty,
      } = getEffectiveHistoryInfo(r, history, masterList, priceList);

      return {
        No: idx + 1,
        'Kode SKU': r.sku || '-',
        'Nama Obat': r.nama,
        Pabrik: r.pabrik || '-',
        Kemasan: r.kemasan || '-',
        'History Harga (Rp)': isHistHargaEmpty || effectiveHistHarga <= 0 ? '-' : Math.round(effectiveHistHarga * 100) / 100,
        'Tgl Beli Terakhir': effectiveTglBeli,
        'PBF Terakhir Beli': effectivePbfTerakhir,
        'PBF Tujuan Order': targetPbf || r.pbf || '-',
        'Status PPN': isPpn ? 'PPN 11%' : 'Harga Jadi (Non-PPN)',
        'Harga Jadi (Rp)': Math.round(hargaJadi * 100) / 100,
        'Sisa Stok': r.stok !== undefined && r.stok !== '' ? r.stok : 0,
        'Kuantitas Pesan': r.beli || 0,
        'Total Harga (Rp)': Math.round(subtotal * 100) / 100,
      };
    });

    const codDiscountRp = grandTotal * (codDiscountPct / 100);
    const finalTotal = grandTotal - codDiscountRp;

    // Append summary rows
    data.push({
      No: '' as any,
      'Kode SKU': '',
      'Nama Obat': 'SUBTOTAL USULAN',
      Pabrik: '',
      Kemasan: '',
      'History Harga (Rp)': '' as any,
      'Tgl Beli Terakhir': '',
      'PBF Terakhir Beli': '',
      'PBF Tujuan Order': targetPbf || '-',
      'Status PPN': '',
      'Harga Jadi (Rp)': '' as any,
      'Sisa Stok': '' as any,
      'Kuantitas Pesan': '' as any,
      'Total Harga (Rp)': Math.round(grandTotal),
    });

    if (codDiscountPct > 0) {
      data.push({
        No: '' as any,
        'Kode SKU': '',
        'Nama Obat': `DISKON TUNAI / COD (${codDiscountPct}%)`,
        Pabrik: '',
        Kemasan: '',
        'History Harga (Rp)': '' as any,
        'Tgl Beli Terakhir': '',
        'PBF Terakhir Beli': '',
        'PBF Tujuan Order': '',
        'Status PPN': '',
        'Harga Jadi (Rp)': '' as any,
        'Sisa Stok': '' as any,
        'Kuantitas Pesan': '' as any,
        'Total Harga (Rp)': -Math.round(codDiscountRp),
      });
    }

    data.push({
      No: '' as any,
      'Kode SKU': '',
      'Nama Obat': 'TOTAL AKHIR ESTIMASI (SETELAH DISKON)',
      Pabrik: '',
      Kemasan: '',
      'History Harga (Rp)': '' as any,
      'Tgl Beli Terakhir': '',
      'PBF Terakhir Beli': '',
      'PBF Tujuan Order': targetPbf || '-',
      'Status PPN': '',
      'Harga Jadi (Rp)': '' as any,
      'Sisa Stok': '' as any,
      'Kuantitas Pesan': '' as any,
      'Total Harga (Rp)': Math.round(finalTotal),
    });

    const worksheet = XLSX.utils.json_to_sheet(data);
    const workbook = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(workbook, worksheet, `Usulan ${category.toUpperCase()}`);

    const wbout = XLSX.write(workbook, { bookType: 'xlsx', type: 'array' });
    const blob = new Blob([wbout], {
      type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    });

    const fileName = `Usulan_Pembelian_${category.toUpperCase()}_${today}.xlsx`;
    const res = await this.saveBlobToInternalStorage(blob, fileName, 'Lembar Kerja Excel (.xlsx)', '.xlsx');
    return { success: res.success, path: res.savedPath };
  },

  // Export Usulan to PDF with Portrait / Landscape support (Clean Modern Layout)
  async exportUsulanToPDF(
    rows: DrugCalculationRow[],
    category: DrugCategory,
    codDiscountPct: number,
    settings: AppStateData['settings'],
    orientation: 'portrait' | 'landscape' = 'portrait',
    targetPbf?: string,
    history?: PurchaseHistoryItem[],
    masterList?: MasterDrugItem[],
    priceList?: PriceOfferItem[]
  ): Promise<{ success: boolean; path: string }> {
    const isLandscape = orientation === 'landscape';
    const doc = new jsPDF({
      orientation: isLandscape ? 'landscape' : 'portrait',
      unit: 'mm',
      format: 'a4',
    });

    const pageWidth = isLandscape ? 297 : 210;
    const pageHeight = isLandscape ? 210 : 297;
    const marginX = isLandscape ? 12 : 10;
    const contentWidth = pageWidth - marginX * 2;

    const today = new Date().toLocaleDateString('id-ID', {
      weekday: 'long',
      day: 'numeric',
      month: 'long',
      year: 'numeric',
    });

    const validRows = rows.filter((r) => r.nama && (r.beli > 0 || r.minta > 0));

    // 1. Top Pill Badge & Document Subtitle
    let curY = 11;
    const pillText = `USULAN PENGADAAN • ${category.toUpperCase()}`;
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(7.5);
    const pillW = doc.getTextWidth(pillText) + 9;
    doc.setFillColor(15, 118, 110); // #0f766e
    doc.roundedRect(marginX, curY, pillW, 6.2, 3.1, 3.1, 'F');
    doc.setTextColor(255, 255, 255);
    doc.text(pillText, marginX + 4.5, curY + 4.3);

    doc.setTextColor(100, 116, 139); // Slate 500
    doc.setFontSize(7.5);
    doc.setFont('helvetica', 'bold');
    doc.text('DOKUMEN RESMI PENGADAAN', marginX + pillW + 4, curY + 4.3);

    // 2. Kop Apotek
    curY += 12.5;
    doc.setTextColor(15, 23, 42); // Slate 900
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(15);
    doc.text(settings.namaApotek || 'APOTEK SEHAT SEJAHTERA', marginX, curY);

    curY += 5.2;
    doc.setTextColor(51, 65, 85); // Slate 700
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8.5);
    doc.text(settings.alamatApotek || 'Jl. Farmasi Raya No. 88', marginX, curY);

    curY += 4.5;
    doc.setTextColor(100, 116, 139); // Slate 500
    doc.setFontSize(7.5);
    doc.text(
      `SIPA: ${settings.sipaNo || '-'}  •  Apoteker: ${settings.namaApoteker || '-'}  •  Telp: ${settings.teleponApotek || '-'}`,
      marginX,
      curY
    );

    // 3. Meta Card
    curY += 5;
    const metaCardH = 23;
    doc.setFillColor(248, 250, 252); // #f8fafc
    doc.setDrawColor(226, 232, 240); // #e2e8f0
    doc.setLineWidth(0.35);
    doc.roundedRect(marginX, curY, contentWidth, metaCardH, 2.5, 2.5, 'FD');

    // Left Meta
    doc.setTextColor(51, 65, 85);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7.2);
    doc.text(`Tanggal Dokumen: ${today}`, marginX + 4.5, curY + 6.5);
    doc.text(
      `Kategori: ${category.toUpperCase()}  •  Format: ${isLandscape ? 'Landscape (A4 Lebar)' : 'Portrait (A4 Standar)'}`,
      marginX + 4.5,
      curY + 12
    );
    doc.setTextColor(100, 116, 139);
    doc.text('Status: Dokumen Pengadaan Tersimpan', marginX + 4.5, curY + 17.5);

    // Center PBF Card
    const isPbfExplicitEmpty = !targetPbf || targetPbf.trim() === '' || targetPbf.trim() === '-';
    const targetPbfDisplay = isPbfExplicitEmpty ? '-' : targetPbf.trim().toUpperCase();
    const boxW = isLandscape ? 98 : 74;
    const boxH = 17.5;
    const boxX = marginX + (contentWidth - boxW) / 2;
    const boxY = curY + 2.75;

    doc.setFillColor(255, 255, 255);
    doc.setDrawColor(15, 118, 110); // #0f766e
    doc.setLineWidth(0.4);
    doc.roundedRect(boxX, boxY, boxW, boxH, 2, 2, 'FD');

    // Small vector truck icon in PDF
    const truckLabel = 'PBF TUJUAN ORDER (DISTRIBUTOR)';
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(6.5);
    const labelW = doc.getTextWidth(truckLabel);
    const iconStartX = boxX + (boxW - (labelW + 4.5)) / 2;
    const iconY = boxY + 2.8;
    doc.setDrawColor(15, 118, 110);
    doc.setLineWidth(0.3);
    doc.rect(iconStartX, iconY, 2.2, 1.6);
    doc.line(iconStartX + 2.2, iconY + 0.5, iconStartX + 3.1, iconY + 0.5);
    doc.line(iconStartX + 3.1, iconY + 0.5, iconStartX + 3.3, iconY + 1.6);
    doc.line(iconStartX + 2.2, iconY + 1.6, iconStartX + 3.3, iconY + 1.6);
    doc.circle(iconStartX + 0.7, iconY + 1.9, 0.35);
    doc.circle(iconStartX + 2.6, iconY + 1.9, 0.35);

    doc.setTextColor(15, 118, 110);
    doc.text(truckLabel, iconStartX + 4.5, boxY + 4.8);

    const pbfFontSize = targetPbfDisplay.length > 26 ? 7.5 : targetPbfDisplay.length > 18 ? 8.5 : 9.5;
    doc.setTextColor(15, 23, 42);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(pbfFontSize);
    doc.text(targetPbfDisplay, boxX + boxW / 2, boxY + 10.6, { align: 'center' });

    doc.setTextColor(15, 118, 110);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(6.2);
    doc.text(
      !isPbfExplicitEmpty ? 'Distributor Terpilih untuk Pengadaan Ini' : 'Pemesanan didistribusikan per baris PBF',
      boxX + boxW / 2,
      boxY + 14.8,
      { align: 'center' }
    );

    // Right Meta
    doc.setTextColor(15, 118, 110);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(8.2);
    doc.text(`Total Usulan: ${validRows.length} Item`, marginX + contentWidth - 4.5, curY + 9.5, { align: 'right' });
    doc.setTextColor(100, 116, 139);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(6.8);
    doc.text('Telah Diverifikasi Apoteker', marginX + contentWidth - 4.5, curY + 15, { align: 'right' });

    curY += metaCardH + 5;

    let grandTotal = 0;

    const formatPrice2Dec = (val: number | undefined | null): string => {
      if (val === undefined || val === null || isNaN(val)) return '0,00';
      return Number(val).toLocaleString('id-ID', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
    };

    const tableData = validRows.map((r, i) => {
      const isPpn = r.includePpn !== false;
      const diskonRp = (r.hna || 0) * ((r.diskonPct || 0) / 100);
      const nettoHna = (r.hna || 0) - diskonRp;
      const hargaJadi = r.hargaJadi && r.hargaJadi > 0 ? r.hargaJadi : (isPpn ? nettoHna * 1.11 : nettoHna);
      const subtotal = hargaJadi * (r.beli || 0);
      grandTotal += subtotal;

      const {
        effectiveHistHarga,
        effectiveTglBeli,
        effectivePbfTerakhir,
        isHistHargaEmpty,
      } = getEffectiveHistoryInfo(r, history, masterList, priceList);

      return [
        (i + 1).toString(),
        r.sku || '-',
        r.nama,
        r.pabrik || '-',
        r.satuan || r.kemasan || '-',
        !isHistHargaEmpty && effectiveHistHarga > 0 ? `Rp ${formatPrice2Dec(effectiveHistHarga)}` : '-',
        effectiveTglBeli || '-',
        effectivePbfTerakhir || '-',
        `Rp ${formatPrice2Dec(hargaJadi)}`,
        (r.stok !== undefined && r.stok !== '' ? r.stok : 0).toString(),
        (r.beli || 0).toString(),
        `Rp ${formatPrice2Dec(subtotal)}`,
      ];
    });

    if (isLandscape) {
      // Landscape table: 273mm width across 297mm page (margin left/right: 12mm)
      autoTable(doc, {
        head: [
          [
            'NO',
            'SKU',
            'NAMA OBAT',
            'PABRIK',
            'KEMASAN',
            'HIST. HARGA',
            'TGL BELI',
            'PBF TERAKHIR',
            'HARGA JADI',
            'STOK',
            'PESAN',
            'TOTAL',
          ],
        ],
        body: tableData,
        startY: curY,
        theme: 'plain',
        margin: { left: marginX, right: marginX, top: 14, bottom: 14 },
        headStyles: {
          fillColor: [15, 118, 110],
          textColor: 255,
          fontSize: 7.5,
          fontStyle: 'bold',
          valign: 'middle',
          cellPadding: { top: 2.6, bottom: 2.6, left: 2, right: 2 },
        },
        alternateRowStyles: {
          fillColor: [248, 250, 252],
        },
        styles: {
          fontSize: 7.2,
          textColor: [30, 41, 59],
          cellPadding: { top: 2.4, bottom: 2.4, left: 2, right: 2 },
          lineColor: [226, 232, 240],
          lineWidth: { bottom: 0.2, top: 0, left: 0, right: 0 },
          overflow: 'linebreak',
        },
        columnStyles: {
          0: { halign: 'center', cellWidth: 9, textColor: [100, 116, 139] },
          1: { halign: 'left', cellWidth: 26, textColor: [15, 118, 110] },
          2: { halign: 'left', cellWidth: 45, fontStyle: 'bold', textColor: [15, 23, 42] },
          3: { halign: 'left', cellWidth: 23 },
          4: { halign: 'left', cellWidth: 18 },
          5: { halign: 'right', cellWidth: 23 },
          6: { halign: 'center', cellWidth: 20 },
          7: { halign: 'left', cellWidth: 26 },
          8: { halign: 'right', cellWidth: 24 },
          9: { halign: 'center', cellWidth: 13 },
          10: { halign: 'center', fontStyle: 'bold', cellWidth: 15, textColor: [15, 118, 110] },
          11: { halign: 'right', fontStyle: 'bold', cellWidth: 31, textColor: [15, 23, 42] },
        },
        didParseCell: (data) => {
          if (data.section === 'head') {
            if (data.column.index === 0 || data.column.index === 6 || data.column.index === 9 || data.column.index === 10) {
              data.cell.styles.halign = 'center';
            } else if (data.column.index === 5 || data.column.index === 8 || data.column.index === 11) {
              data.cell.styles.halign = 'right';
            } else {
              data.cell.styles.halign = 'left';
            }
          } else if (data.section === 'body' && data.column.index === 1) {
            const txt = String(data.cell.raw || '');
            if (txt.length > 13) data.cell.styles.fontSize = 6.4;
          }
        },
      });
    } else {
      // Portrait table: 190mm width across 210mm page (margin left/right: 10mm)
      autoTable(doc, {
        head: [
          [
            'NO',
            'SKU',
            'NAMA OBAT',
            'PABRIK',
            'KEMASAN',
            'HIST. HARGA',
            'TGL BELI',
            'PBF TERAKHIR',
            'HARGA JADI',
            'STOK',
            'PESAN',
            'TOTAL',
          ],
        ],
        body: tableData,
        startY: curY,
        theme: 'plain',
        margin: { left: marginX, right: marginX, top: 14, bottom: 14 },
        headStyles: {
          fillColor: [15, 118, 110],
          textColor: 255,
          fontSize: 6.3,
          fontStyle: 'bold',
          valign: 'middle',
          cellPadding: { top: 2.3, bottom: 2.3, left: 1.4, right: 1.4 },
        },
        alternateRowStyles: {
          fillColor: [248, 250, 252],
        },
        styles: {
          fontSize: 6.2,
          textColor: [30, 41, 59],
          cellPadding: { top: 2.1, bottom: 2.1, left: 1.4, right: 1.4 },
          lineColor: [226, 232, 240],
          lineWidth: { bottom: 0.2, top: 0, left: 0, right: 0 },
          overflow: 'linebreak',
        },
        columnStyles: {
          0: { halign: 'center', cellWidth: 6.5, textColor: [100, 116, 139] },
          1: { halign: 'left', cellWidth: 22, textColor: [15, 118, 110] },
          2: { halign: 'left', cellWidth: 31.5, fontStyle: 'bold', textColor: [15, 23, 42] },
          3: { halign: 'left', cellWidth: 14.5 },
          4: { halign: 'left', cellWidth: 12 },
          5: { halign: 'right', cellWidth: 16.5 },
          6: { halign: 'center', cellWidth: 13 },
          7: { halign: 'left', cellWidth: 16.5 },
          8: { halign: 'right', cellWidth: 17 },
          9: { halign: 'center', cellWidth: 7.5 },
          10: { halign: 'center', fontStyle: 'bold', cellWidth: 9.5, textColor: [15, 118, 110] },
          11: { halign: 'right', fontStyle: 'bold', cellWidth: 23.5, textColor: [15, 23, 42] },
        },
        didParseCell: (data) => {
          if (data.section === 'head') {
            if (data.column.index === 0 || data.column.index === 6 || data.column.index === 9 || data.column.index === 10) {
              data.cell.styles.halign = 'center';
            } else if (data.column.index === 5 || data.column.index === 8 || data.column.index === 11) {
              data.cell.styles.halign = 'right';
            } else {
              data.cell.styles.halign = 'left';
            }
          } else if (data.section === 'body' && data.column.index === 1) {
            const txt = String(data.cell.raw || '');
            if (txt.length > 10) data.cell.styles.fontSize = 5.4;
          }
        },
      });
    }

    // @ts-ignore
    let finalY = (doc.lastAutoTable?.finalY || curY + 40) + 7;
    const requiredSpace = 34;
    if (finalY + requiredSpace > pageHeight - 14) {
      doc.addPage();
      finalY = 16;
    }

    const codDiscountRp = grandTotal * (codDiscountPct / 100);
    const finalTotal = grandTotal - codDiscountRp;

    // 4. Bottom Row: Signatures (Left & Center) + Mint Totals Card (Right)
    const totalsBoxW = isLandscape ? 86 : 68;
    const totalsBoxH = 26;
    const totalsBoxX = pageWidth - marginX - totalsBoxW;

    doc.setFillColor(240, 253, 247); // Soft mint #f0fdf7
    doc.setDrawColor(134, 239, 172); // #86efac
    doc.setLineWidth(0.35);
    doc.roundedRect(totalsBoxX, finalY, totalsBoxW, totalsBoxH, 2.5, 2.5, 'FD');

    doc.setTextColor(51, 65, 85);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(isLandscape ? 8 : 7.2);
    doc.text(`Subtotal (${validRows.length} item):`, totalsBoxX + 4, finalY + 6.5);
    doc.setTextColor(15, 23, 42);
    doc.text(`Rp ${formatPrice2Dec(grandTotal)}`, totalsBoxX + totalsBoxW - 4, finalY + 6.5, { align: 'right' });

    doc.setTextColor(15, 118, 110);
    doc.text(`Diskon Tunai / COD (${codDiscountPct}%):`, totalsBoxX + 4, finalY + 12);
    doc.text(`- Rp ${formatPrice2Dec(codDiscountRp)}`, totalsBoxX + totalsBoxW - 4, finalY + 12, { align: 'right' });

    doc.setDrawColor(187, 247, 208);
    doc.setLineWidth(0.25);
    doc.line(totalsBoxX + 4, finalY + 15, totalsBoxX + totalsBoxW - 4, finalY + 15);

    doc.setTextColor(6, 78, 59); // Emerald 900
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(isLandscape ? 9.5 : 8.5);
    doc.text('TOTAL ESTIMASI:', totalsBoxX + 4, finalY + 21.5);
    doc.text(`Rp ${formatPrice2Dec(finalTotal)}`, totalsBoxX + totalsBoxW - 4, finalY + 21.5, { align: 'right' });

    // Signatures Left & Middle aligned with Totals Card
    const sig1X = marginX;
    const sig2X = marginX + (isLandscape ? 82 : 60);

    doc.setTextColor(71, 85, 105);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7.5);
    doc.text('Dibuat oleh (Petugas Farmasi):', sig1X, finalY + 4);
    doc.setDrawColor(148, 163, 184);
    doc.setLineWidth(0.3);
    doc.line(sig1X, finalY + 20, sig1X + (isLandscape ? 52 : 42), finalY + 20);

    doc.text('Mengetahui (APA):', sig2X, finalY + 4);
    doc.setTextColor(15, 23, 42);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(7.5);
    doc.text(settings.namaApoteker || 'apt. ........................', sig2X, finalY + 20);
    doc.setTextColor(100, 116, 139);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(6.8);
    doc.text(`SIPA: ${settings.sipaNo || '........................'}`, sig2X, finalY + 24.5);

    // Professional Page Numbering and Footer across all pages
    const totalPages = (doc as any).internal.getNumberOfPages();
    for (let p = 1; p <= totalPages; p++) {
      doc.setPage(p);
      const footerY = pageHeight - 6;
      doc.setDrawColor(226, 232, 240);
      doc.setLineWidth(0.2);
      doc.line(marginX, footerY - 2.5, pageWidth - marginX, footerY - 2.5);
      doc.setFontSize(6.5);
      doc.setFont('helvetica', 'normal');
      doc.setTextColor(100, 116, 139);
      doc.text(
        `${settings.namaApotek || 'Sarana Apotek'} • Dokumen Resmi Usulan Pengadaan (${category.toUpperCase()})`,
        marginX,
        footerY
      );
      doc.text(`Halaman ${p} dari ${totalPages}`, pageWidth - marginX, footerY, { align: 'right' });
    }

    const pdfBlob = doc.output('blob');
    const fileName = `Dokumen_Usulan_${category.toUpperCase()}_${orientation}_${getLocalIsoDateString()}.pdf`;
    const res = await this.saveBlobToInternalStorage(pdfBlob, fileName, 'Dokumen PDF (.pdf)', '.pdf');
    return { success: res.success, path: res.savedPath };
  },

  // Direct 2D Canvas Generator for Usulan Pembelian (Native HiDPI Crisp Text, No Texture Downsampling, Zero SKU Cutoff)
  drawUsulanDocumentToCanvas(
    rows: DrugCalculationRow[],
    category: DrugCategory,
    settings: AppStateData['settings'],
    diskonCODPct: number,
    orientation: 'portrait' | 'landscape',
    targetPbf?: string,
    history?: PurchaseHistoryItem[],
    masterList?: MasterDrugItem[],
    priceList?: PriceOfferItem[]
  ): HTMLCanvasElement {
    const isLandscape = orientation === 'landscape';
    const canvas = document.createElement('canvas');
    // Keep landscape at 1360 and portrait at 1020 so 3x DPR renders at 4080px / 3060px (fits Android 4096px GL texture limit 1:1 without blurry downsampling)
    const width = isLandscape ? 1360 : 1020;
    const ctx = canvas.getContext('2d', { alpha: false });
    if (!ctx) return canvas;

    const validRows = rows.filter((r) => r.nama && (r.beli > 0 || r.minta > 0));
    const displayRows = validRows;

    const uiFont = '"Plus Jakarta Sans", -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif';
    const monoFont = '"JetBrains Mono", ui-monospace, SFMono-Regular, Menlo, monospace';

    const margin = isLandscape ? 32 : 28;
    const availableWidth = width - margin * 2;
    const headerRowH = 42;
    const baseRowHeight = 46;
    const lineHeightPx = 15.5;

    interface ColDef {
      name: string;
      w: number;
      align?: 'left' | 'center' | 'right';
    }

    const cols: ColDef[] = isLandscape
      ? [
          { name: 'NO', w: 40, align: 'center' },
          { name: 'SKU', w: 136, align: 'left' },
          { name: 'NAMA OBAT', w: 224, align: 'left' },
          { name: 'PABRIK', w: 108, align: 'left' },
          { name: 'KEMASAN', w: 86, align: 'left' },
          { name: 'HIST. HARGA', w: 108, align: 'right' },
          { name: 'TGL BELI', w: 88, align: 'center' },
          { name: 'PBF TERAKHIR', w: 144, align: 'left' },
          { name: 'HARGA JADI', w: 112, align: 'right' },
          { name: 'STOK', w: 54, align: 'center' },
          { name: 'PESAN', w: 60, align: 'center' },
          { name: 'TOTAL', w: availableWidth - (40 + 136 + 224 + 108 + 86 + 108 + 88 + 144 + 112 + 54 + 60), align: 'right' },
        ]
      : [
          { name: 'NO', w: 32, align: 'center' },
          { name: 'SKU', w: 114, align: 'left' },
          { name: 'NAMA OBAT', w: 148, align: 'left' },
          { name: 'PABRIK', w: 68, align: 'left' },
          { name: 'KEMASAN', w: 62, align: 'left' },
          { name: 'HIST. HARGA', w: 84, align: 'right' },
          { name: 'TGL BELI', w: 70, align: 'center' },
          { name: 'PBF TERAKHIR', w: 96, align: 'left' },
          { name: 'HARGA JADI', w: 94, align: 'right' },
          { name: 'STOK', w: 42, align: 'center' },
          { name: 'PESAN', w: 48, align: 'center' },
          { name: 'TOTAL', w: availableWidth - (32 + 114 + 148 + 68 + 62 + 84 + 70 + 96 + 94 + 42 + 48), align: 'right' },
        ];

    const wrapCanvasLines = (text: string, maxWidth: number, font: string, maxLines = 3): string[] => {
      const clean = (text || '-').trim() || '-';
      ctx.font = font;
      if (ctx.measureText(clean).width <= maxWidth) return [clean];

      const words = clean.split(/\s+/);
      const lines: string[] = [];
      let current = '';

      for (const word of words) {
        const candidate = current ? `${current} ${word}` : word;
        if (ctx.measureText(candidate).width <= maxWidth) {
          current = candidate;
        } else {
          if (current) {
            lines.push(current);
            current = word;
          } else {
            // Single long token that exceeds maxWidth: split cleanly across characters
            let chunk = '';
            for (const ch of word) {
              if (ctx.measureText(chunk + ch).width <= maxWidth) {
                chunk += ch;
              } else {
                if (chunk) lines.push(chunk);
                chunk = ch;
              }
            }
            current = chunk;
          }
          if (lines.length >= maxLines) break;
        }
      }
      if (current && lines.length < maxLines) {
        lines.push(current);
      }

      if (lines.length === maxLines) {
        const consumed = lines.join(' ').length;
        if (consumed < clean.length && ctx.measureText(lines[maxLines - 1]).width > maxWidth - 10) {
          let last = lines[maxLines - 1];
          while (last.length > 3 && ctx.measureText(last + '…').width > maxWidth) {
            last = last.slice(0, -1);
          }
          lines[maxLines - 1] = last + '…';
        }
      }
      return lines.length > 0 ? lines : ['-'];
    };

    const formatPrice2Dec = (val: number | undefined | null): string => {
      if (val === undefined || val === null || isNaN(val)) return '0,00';
      return Number(val).toLocaleString('id-ID', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
    };

    const bodyFontSize = isLandscape ? 12.5 : 11.4;
    const preparedRows = displayRows.map((row, idx) => {
      const isPpn = row.includePpn !== false;
      const diskonRp = (row.hna || 0) * ((row.diskonPct || 0) / 100);
      const nettoHna = (row.hna || 0) - diskonRp;
      const hargaJadi = row.hargaJadi && row.hargaJadi > 0 ? row.hargaJadi : (isPpn ? nettoHna * 1.11 : nettoHna);
      const subtotal = hargaJadi * (row.beli || 0);

      const {
        effectiveHistHarga,
        effectiveTglBeli,
        effectivePbfTerakhir,
        isHistHargaEmpty,
      } = getEffectiveHistoryInfo(row, history, masterList, priceList);

      const rawCells = [
        { text: String(idx + 1), align: 'center', color: '#475569', bold: true, mono: false, wrappable: false, autoFit: true },
        { text: row.sku || '-', align: 'left', color: '#0f766e', bold: true, mono: false, wrappable: false, autoFit: true },
        { text: row.nama || '-', align: 'left', color: '#0f172a', bold: true, mono: false, wrappable: true, autoFit: false },
        { text: row.pabrik || '-', align: 'left', color: '#1e293b', bold: false, mono: false, wrappable: true, autoFit: false },
        { text: row.satuan || row.kemasan || '-', align: 'left', color: '#1e293b', bold: false, mono: false, wrappable: true, autoFit: false },
        {
          text: !isHistHargaEmpty && effectiveHistHarga > 0 ? `Rp ${formatPrice2Dec(effectiveHistHarga)}` : '-',
          align: 'right',
          color: '#334155',
          bold: false,
          mono: !isHistHargaEmpty && effectiveHistHarga > 0,
          wrappable: false,
          autoFit: true,
        },
        { text: effectiveTglBeli || '-', align: 'center', color: '#334155', bold: false, mono: false, wrappable: false, autoFit: true },
        {
          text: effectivePbfTerakhir || '-',
          align: 'left',
          color: effectivePbfTerakhir && effectivePbfTerakhir !== '-' ? '#0f172a' : '#475569',
          bold: false,
          mono: false,
          wrappable: true,
          autoFit: false,
        },
        { text: `Rp ${formatPrice2Dec(hargaJadi)}`, align: 'right', color: '#0f172a', bold: false, mono: true, wrappable: false, autoFit: true },
        { text: String(row.stok !== undefined && row.stok !== '' ? row.stok : 0), align: 'center', color: '#1e293b', bold: true, mono: false, wrappable: false, autoFit: true },
        { text: String(row.beli || 0), align: 'center', color: '#0f766e', bold: true, mono: false, wrappable: false, autoFit: true },
        { text: `Rp ${formatPrice2Dec(subtotal)}`, align: 'right', color: '#0f172a', bold: true, mono: true, wrappable: false, autoFit: true },
      ];

      let maxLineCount = 1;
      const computedCells = rawCells.map((cell, cIdx) => {
        const colDef = cols[cIdx];
        const padX = isLandscape ? 14 : 10;
        const maxTextWidth = Math.max(20, colDef.w - padX);
        const fontFamily = cell.mono ? monoFont : uiFont;
        const weight = cell.bold ? '700' : cell.mono ? '600' : '500';

        if (cell.wrappable) {
          const font = `${weight} ${bodyFontSize}px ${fontFamily}`;
          const lines = wrapCanvasLines(cell.text, maxTextWidth, font, 3);
          if (lines.length > maxLineCount) maxLineCount = lines.length;
          return { ...cell, lines, font };
        }

        // Auto-fit single-line fields (SKU, prices, dates, quantities) so they NEVER truncate
        let fontSize = cell.bold ? bodyFontSize : bodyFontSize - 0.3;
        let font = `${weight} ${fontSize}px ${fontFamily}`;
        ctx.font = font;
        while (ctx.measureText(cell.text).width > maxTextWidth && fontSize > 8.2) {
          fontSize = Number((fontSize - 0.4).toFixed(1));
          font = `${weight} ${fontSize}px ${fontFamily}`;
          ctx.font = font;
        }
        return { ...cell, lines: [cell.text], font };
      });

      const computedHeight =
        maxLineCount <= 1 ? baseRowHeight : Math.max(baseRowHeight, 26 + maxLineCount * lineHeightPx);

      return {
        row,
        subtotal,
        cells: computedCells,
        height: computedHeight,
      };
    });

    const tableBodyHeight =
      preparedRows.length > 0
        ? preparedRows.reduce((sum, item) => sum + item.height, 0)
        : baseRowHeight;
    const tableHeight = headerRowH + tableBodyHeight;

    // Layout vertical budget matching crisp proportions
    const topSectionHeight = 272; // Pill + Kop + Meta Card + gaps
    const bottomSectionHeight = 144; // Gap + Signatures/Totals + bottom margin
    const totalHeight = topSectionHeight + tableHeight + bottomSectionHeight;

    const isMobileUA =
      typeof navigator !== 'undefined' && /iPhone|iPad|iPod|Android/i.test(navigator.userAgent || '');
    const maxCanvasArea = isMobileUA ? 24_000_000 : 48_000_000;
    const maxCanvasWidthPx = isMobileUA ? 4096 : 6144;
    const maxCanvasDim = isMobileUA ? 12000 : 16000;
    let dpr = isMobileUA ? 3 : 3.5;
    while (
      dpr > 2 &&
      (width * dpr * totalHeight * dpr > maxCanvasArea ||
        width * dpr > maxCanvasWidthPx ||
        totalHeight * dpr > maxCanvasDim)
    ) {
      dpr = Math.max(2, Number((dpr - 0.25).toFixed(2)));
    }

    canvas.width = Math.round(width * dpr);
    canvas.height = Math.round(totalHeight * dpr);
    ctx.scale(dpr, dpr);

    // Enforce maximum glyph & stroke precision
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';
    if ('textRendering' in ctx) {
      (ctx as any).textRendering = 'geometricPrecision';
    }

    // 1. Crisp Pure White Background
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, width, totalHeight);

    let y = 32;

    // 2. Pill Badge + Document Subtitle
    const pillLabel = `USULAN PENGADAAN • ${category.toUpperCase()}`;
    ctx.font = `700 12px ${uiFont}`;
    const pillTextW = ctx.measureText(pillLabel).width;
    const pillW = Math.max(204, pillTextW + 36);
    const pillH = 28;

    ctx.fillStyle = '#0f766e'; // Teal 700
    ctx.beginPath();
    ctx.roundRect(margin, y, pillW, pillH, pillH / 2);
    ctx.fill();

    ctx.fillStyle = '#ffffff';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(pillLabel, Math.round(margin + pillW / 2), Math.round(y + pillH / 2));

    ctx.fillStyle = '#334155'; // Slate 700 (high contrast)
    ctx.font = `700 12px ${uiFont}`;
    ctx.textAlign = 'left';
    ctx.fillText('DOKUMEN RESMI PENGADAAN', Math.round(margin + pillW + 14), Math.round(y + pillH / 2));
    ctx.textBaseline = 'alphabetic';

    y += 50;

    // 3. Kop Apotek
    ctx.fillStyle = '#0f172a'; // Slate 900
    ctx.font = `800 24px ${uiFont}`;
    ctx.fillText(settings.namaApotek || 'Apotek Sehat Sejahtera', margin, y);

    y += 23;
    ctx.fillStyle = '#1e293b'; // Slate 800
    ctx.font = `600 13.5px ${uiFont}`;
    ctx.fillText(settings.alamatApotek || 'Jl. Farmasi Raya No. 88', margin, y);

    y += 19;
    ctx.fillStyle = '#334155'; // Slate 700
    ctx.font = `500 12px ${uiFont}`;
    ctx.fillText(
      `SIPA: ${settings.sipaNo || '-'}  •  Apoteker: ${settings.namaApoteker || '-'}  •  Telp: ${settings.teleponApotek || '-'}`,
      margin,
      y
    );

    y += 22;

    // 4. Unified Meta Card
    const metaCardH = 110;
    ctx.fillStyle = '#f8fafc'; // Slate 50
    ctx.strokeStyle = '#cbd5e1'; // Slate 300 (sharper border)
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.roundRect(margin, y, availableWidth, metaCardH, 12);
    ctx.fill();
    ctx.stroke();

    const todayStr = new Date().toLocaleDateString('id-ID', {
      weekday: 'long',
      day: 'numeric',
      month: 'long',
      year: 'numeric',
    });

    // Left info in Meta Card
    ctx.fillStyle = '#0f172a';
    ctx.font = `600 12.2px ${uiFont}`;
    ctx.textAlign = 'left';
    ctx.fillText(`Tanggal Dokumen: ${todayStr}`, margin + 20, y + 33);
    ctx.fillText(
      `Kategori: ${category.toUpperCase()}  •  Format: ${isLandscape ? 'Landscape (A4 Lebar)' : 'Portrait (A4 Standar)'}`,
      margin + 20,
      y + 55
    );
    ctx.fillStyle = '#334155';
    ctx.font = `500 11.8px ${uiFont}`;
    ctx.fillText('Status: Dokumen Pengadaan Tersimpan', margin + 20, y + 77);

    // Center Card for PBF TUJUAN ORDER (Clean White Card with Teal Border & Vector Truck Icon)
    const isPbfExplicitEmpty = !targetPbf || targetPbf.trim() === '' || targetPbf.trim() === '-';
    const targetPbfDisplay = isPbfExplicitEmpty ? '-' : targetPbf.trim().toUpperCase();
    const centerCardW = isLandscape ? 430 : 350;
    const centerCardH = 84;
    const centerCardX = Math.round(margin + (availableWidth - centerCardW) / 2);
    const centerCardY = Math.round(y + (metaCardH - centerCardH) / 2);

    ctx.fillStyle = '#ffffff';
    ctx.strokeStyle = '#0f766e';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.roundRect(centerCardX, centerCardY, centerCardW, centerCardH, 8);
    ctx.fill();
    ctx.stroke();

    // Draw crisp vector truck icon + title centered
    const pbfTitle = 'PBF TUJUAN ORDER (DISTRIBUTOR)';
    ctx.font = `700 11.2px ${uiFont}`;
    const pbfTitleW = ctx.measureText(pbfTitle).width;
    const truckIconW = 14;
    const truckGap = 6;
    const combinedW = truckIconW + truckGap + pbfTitleW;
    const startHeaderX = centerCardX + (centerCardW - combinedW) / 2;
    const iconTopY = centerCardY + 14;

    ctx.strokeStyle = '#0f766e';
    ctx.lineWidth = 1.5;
    ctx.lineJoin = 'round';
    ctx.lineCap = 'round';
    // Truck cargo box
    ctx.strokeRect(startHeaderX, iconTopY, 8.5, 6.5);
    // Truck cab
    ctx.beginPath();
    ctx.moveTo(startHeaderX + 8.5, iconTopY + 2);
    ctx.lineTo(startHeaderX + 11.8, iconTopY + 2);
    ctx.lineTo(startHeaderX + 13.2, iconTopY + 4.5);
    ctx.lineTo(startHeaderX + 13.2, iconTopY + 6.5);
    ctx.lineTo(startHeaderX + 8.5, iconTopY + 6.5);
    ctx.stroke();
    // Truck wheels
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.arc(startHeaderX + 3, iconTopY + 7.2, 1.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(startHeaderX + 10.6, iconTopY + 7.2, 1.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = '#0f766e';
    ctx.textAlign = 'left';
    ctx.fillText(pbfTitle, startHeaderX + truckIconW + truckGap, centerCardY + 22);

    // PBF Distributor Name
    let pbfFontSize = 15.5;
    ctx.font = `800 ${pbfFontSize}px ${uiFont}`;
    while (ctx.measureText(targetPbfDisplay).width > centerCardW - 24 && pbfFontSize > 10.5) {
      pbfFontSize -= 0.5;
      ctx.font = `800 ${pbfFontSize}px ${uiFont}`;
    }
    ctx.textAlign = 'center';
    ctx.fillStyle = '#0f172a';
    ctx.fillText(targetPbfDisplay, Math.round(centerCardX + centerCardW / 2), centerCardY + 47);

    ctx.fillStyle = '#0f766e';
    ctx.font = `600 10.8px ${uiFont}`;
    ctx.fillText(
      !isPbfExplicitEmpty ? 'Distributor Terpilih untuk Pengadaan Ini' : 'Pemesanan didistribusikan per baris PBF',
      Math.round(centerCardX + centerCardW / 2),
      centerCardY + 67
    );

    // Right info in Meta Card
    ctx.textAlign = 'right';
    ctx.fillStyle = '#0f766e';
    ctx.font = `800 14px ${uiFont}`;
    ctx.fillText(`Total Usulan: ${validRows.length} Item`, width - margin - 20, y + 47);
    ctx.fillStyle = '#334155';
    ctx.font = `500 11.8px ${uiFont}`;
    ctx.fillText('Telah Diverifikasi Apoteker', width - margin - 20, y + 67);
    ctx.textAlign = 'left';

    y += metaCardH + 16;

    // 5. Rounded Table Container
    const tableTop = y;
    ctx.save();
    ctx.beginPath();
    ctx.roundRect(margin, tableTop, availableWidth, tableHeight, 8);
    ctx.clip();

    // Table Header Background
    ctx.fillStyle = '#0f766e';
    ctx.fillRect(margin, y, availableWidth, headerRowH);

    let curX = margin;
    ctx.fillStyle = '#ffffff';
    ctx.font = `700 ${isLandscape ? 11.2 : 10.2}px ${uiFont}`;
    ctx.textBaseline = 'middle';

    cols.forEach((col) => {
      const hPad = isLandscape ? 8 : 5;
      let textX = curX + hPad;
      if (col.align === 'center') textX = curX + col.w / 2;
      if (col.align === 'right') textX = curX + col.w - hPad;
      ctx.textAlign = col.align || 'left';
      ctx.fillText(col.name, Math.round(textX), Math.round(y + headerRowH / 2));
      curX += col.w;
    });

    y += headerRowH;

    // Table Rows
    let grandTotal = 0;

    if (preparedRows.length === 0) {
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(margin, y, availableWidth, baseRowHeight);
      ctx.fillStyle = '#475569';
      ctx.font = `italic 500 12.5px ${uiFont}`;
      ctx.textAlign = 'center';
      ctx.fillText(
        `Belum ada obat dengan kuantitas Pesan > 0 pada kategori ${category.toUpperCase()}.`,
        Math.round(margin + availableWidth / 2),
        Math.round(y + baseRowHeight / 2)
      );
      y += baseRowHeight;
    } else {
      preparedRows.forEach((prep, idx) => {
        const isEven = idx % 2 === 0;
        const rH = prep.height;
        grandTotal += prep.subtotal;

        ctx.fillStyle = isEven ? '#ffffff' : '#f8fafc';
        ctx.fillRect(margin, y, availableWidth, rH);

        // Crisp horizontal divider
        if (idx < preparedRows.length - 1) {
          ctx.strokeStyle = '#cbd5e1';
          ctx.lineWidth = 1;
          ctx.beginPath();
          ctx.moveTo(margin, Math.round(y + rH) - 0.5);
          ctx.lineTo(margin + availableWidth, Math.round(y + rH) - 0.5);
          ctx.stroke();
        }

        let cellX = margin;
        prep.cells.forEach((cell, cIdx) => {
          const colDef = cols[cIdx];
          const padX = isLandscape ? 8 : 5;
          ctx.fillStyle = cell.color;
          ctx.textAlign = (cell.align as CanvasTextAlign) || 'left';
          ctx.font = cell.font;

          let textX = cellX + padX;
          if (cell.align === 'center') textX = cellX + colDef.w / 2;
          if (cell.align === 'right') textX = cellX + colDef.w - padX;
          const roundedX = Math.round(textX);

          const totalTextBlockH = (cell.lines.length - 1) * lineHeightPx;
          const firstLineY = y + rH / 2 - totalTextBlockH / 2;
          cell.lines.forEach((line, lIdx) => {
            ctx.fillText(line, roundedX, Math.round(firstLineY + lIdx * lineHeightPx));
          });

          cellX += colDef.w;
        });

        y += rH;
      });
    }

    ctx.restore();

    // Crisp Rounded Outer Table Border
    ctx.strokeStyle = '#94a3b8';
    ctx.lineWidth = 1.25;
    ctx.beginPath();
    ctx.roundRect(margin, tableTop, availableWidth, tableHeight, 8);
    ctx.stroke();

    ctx.textBaseline = 'alphabetic';
    y += 24;

    // 6. Bottom Footer Row: Signatures (Left & Middle) + Soft Mint Totals Box (Right)
    const codDiscountRp = (grandTotal * diskonCODPct) / 100;
    const finalTotal = grandTotal - codDiscountRp;
    const boxWidth = isLandscape ? 392 : 332;
    const boxHeight = 108;
    const boxX = width - margin - boxWidth;

    ctx.fillStyle = '#f0fdf7'; // Soft mint
    ctx.strokeStyle = '#4ade80'; // Emerald 400 (sharper border)
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.roundRect(boxX, y, boxWidth, boxHeight, 10);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = '#0f172a';
    ctx.font = `500 12.2px ${uiFont}`;
    ctx.textAlign = 'left';
    ctx.fillText(`Subtotal (${displayRows.length} item):`, boxX + 18, y + 28);
    ctx.font = `600 12.5px ${monoFont}`;
    ctx.textAlign = 'right';
    ctx.fillText(`Rp  ${formatPrice2Dec(grandTotal)}`, boxX + boxWidth - 18, y + 28);

    ctx.fillStyle = '#0f766e';
    ctx.font = `600 12.2px ${uiFont}`;
    ctx.textAlign = 'left';
    ctx.fillText(`Diskon Tunai / COD (${diskonCODPct}%):`, boxX + 18, y + 49);
    ctx.font = `600 12.5px ${monoFont}`;
    ctx.textAlign = 'right';
    ctx.fillText(`-  Rp  ${formatPrice2Dec(codDiscountRp)}`, boxX + boxWidth - 18, y + 49);

    ctx.strokeStyle = '#86efac';
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.moveTo(boxX + 18, y + 62);
    ctx.lineTo(boxX + boxWidth - 18, y + 62);
    ctx.stroke();

    ctx.fillStyle = '#064e3b';
    ctx.font = `800 14px ${uiFont}`;
    ctx.textAlign = 'left';
    ctx.fillText('TOTAL ESTIMASI:', boxX + 18, y + 87);
    ctx.font = `700 16px ${monoFont}`;
    ctx.textAlign = 'right';
    ctx.fillText(`Rp  ${formatPrice2Dec(finalTotal)}`, boxX + boxWidth - 18, y + 87);

    // 7. Signatures (Left & Center aligned cleanly with Totals Card)
    const sig1X = margin;
    const sig2X = margin + (isLandscape ? 400 : 326);

    ctx.fillStyle = '#1e293b';
    ctx.font = `500 12.2px ${uiFont}`;
    ctx.textAlign = 'left';

    // Petugas Farmasi
    ctx.fillText('Dibuat oleh (Petugas Farmasi):', sig1X, y + 15);
    ctx.strokeStyle = '#64748b';
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.moveTo(sig1X, y + 66);
    ctx.lineTo(sig1X + 180, y + 66);
    ctx.stroke();

    // APA
    ctx.fillStyle = '#1e293b';
    ctx.fillText('Mengetahui (APA):', sig2X, y + 15);
    ctx.fillStyle = '#0f172a';
    ctx.font = `700 13px ${uiFont}`;
    ctx.fillText(settings.namaApoteker || 'apt. ........................', sig2X, y + 78);
    ctx.fillStyle = '#334155';
    ctx.font = `500 11.8px ${monoFont}`;
    ctx.fillText(`SIPA: ${settings.sipaNo || '........................'}`, sig2X, y + 95);

    return canvas;
  },

  // Export Usulan to PNG Image (with Ultra-HD 4x Direct Canvas 2D Generator)
  async exportUsulanToPNG(
    element: HTMLElement | null,
    rows: DrugCalculationRow[],
    category: DrugCategory,
    settings: AppStateData['settings'],
    diskonCODPct: number,
    orientation: 'portrait' | 'landscape',
    suggestedName: string,
    targetPbf?: string,
    history?: PurchaseHistoryItem[],
    masterList?: MasterDrugItem[],
    priceList?: PriceOfferItem[]
  ): Promise<{ success: boolean; path: string }> {
    // 1. Guaranteed Canvas 2D Direct Generator (4x Ultra-HD Retina, Preloaded WebFonts, Lossless toBlob)
    try {
      if (typeof document !== 'undefined' && (document as any).fonts) {
        const fontSet = (document as any).fonts;
        if (typeof fontSet.load === 'function') {
          await Promise.allSettled([
            fontSet.load('400 13px "Plus Jakarta Sans"'),
            fontSet.load('500 13px "Plus Jakarta Sans"'),
            fontSet.load('600 13px "Plus Jakarta Sans"'),
            fontSet.load('700 13px "Plus Jakarta Sans"'),
            fontSet.load('800 24px "Plus Jakarta Sans"'),
            fontSet.load('500 13px "JetBrains Mono"'),
            fontSet.load('600 13px "JetBrains Mono"'),
            fontSet.load('700 16px "JetBrains Mono"'),
          ]);
        }
        if (fontSet.ready) {
          await fontSet.ready;
        }
      }
      const canvas = this.drawUsulanDocumentToCanvas(
        rows,
        category,
        settings,
        diskonCODPct,
        orientation,
        targetPbf,
        history,
        masterList,
        priceList
      );
      if (canvas && canvas.width > 200 && canvas.height > 200) {
        const blob = await new Promise<Blob | null>((resolve) => {
          canvas.toBlob((b) => resolve(b), 'image/png');
        });
        if (blob && blob.size > 0) {
          return await this.saveBlobToInternalStorage(blob, suggestedName, 'Gambar PNG (.png)', '.png');
        }
        const dataUrl = canvas.toDataURL('image/png');
        const res = await fetch(dataUrl);
        const fallbackBlob = await res.blob();
        return await this.saveBlobToInternalStorage(fallbackBlob, suggestedName, 'Gambar PNG (.png)', '.png');
      }
    } catch (canvasErr) {
      console.warn('Direct Canvas PNG export failed, falling back to DOM capture:', canvasErr);
    }

    // 2. Fallback: In-Place Expanded html2canvas on live DOM element if canvas fails
    if (element) {
      const originalWidth = element.style.width;
      const originalMinWidth = element.style.minWidth;
      const originalMaxWidth = element.style.maxWidth;
      const originalOverflow = element.style.overflow;

      const scrollContainers = Array.from(
        element.querySelectorAll<HTMLElement>('.overflow-x-auto, [class*="overflow-x-auto"]')
      );
      const originalScrollStyles = scrollContainers.map((sc) => ({
        el: sc,
        overflow: sc.style.overflow,
        overflowX: sc.style.overflowX,
        maxWidth: sc.style.maxWidth,
        width: sc.style.width,
      }));

      try {
        const table = element.querySelector('table');
        const targetWidth = Math.max(table ? table.scrollWidth + 60 : 0, orientation === 'landscape' ? 1300 : 1050);

        element.style.width = `${targetWidth}px`;
        element.style.minWidth = `${targetWidth}px`;
        element.style.maxWidth = 'none';
        element.style.overflow = 'visible';

        scrollContainers.forEach((sc) => {
          sc.style.overflow = 'visible';
          sc.style.overflowX = 'visible';
          sc.style.maxWidth = 'none';
          sc.style.width = '100%';
        });

        await new Promise((resolve) => setTimeout(resolve, 60));

        const canvas = await html2canvas(element, {
          scale: 3,
          useCORS: true,
          allowTaint: true,
          backgroundColor: '#ffffff',
          logging: false,
          ignoreElements: (node) => node.classList?.contains('no-print'),
        });

        // Verify canvas has meaningful content
        if (canvas && canvas.width > 200 && canvas.height > 200) {
          const ctx = canvas.getContext('2d');
          if (ctx) {
            const sample = ctx.getImageData(50, 50, 50, 50).data;
            const hasColor = Array.from(sample).some((val, idx) => idx % 4 !== 3 && val < 250); // Not purely white
            if (hasColor) {
              const blob = await new Promise<Blob | null>((resolve) => {
                canvas.toBlob((b) => resolve(b), 'image/png');
              });
              if (blob && blob.size > 0) {
                return await this.saveBlobToInternalStorage(blob, suggestedName, 'Gambar PNG (.png)', '.png');
              }
              const dataUrl = canvas.toDataURL('image/png');
              const res = await fetch(dataUrl);
              const fallbackBlob = await res.blob();
              return await this.saveBlobToInternalStorage(fallbackBlob, suggestedName, 'Gambar PNG (.png)', '.png');
            }
          }
        }
      } catch (domErr) {
        console.error('DOM html2canvas fallback also failed:', domErr);
      } finally {
        element.style.width = originalWidth;
        element.style.minWidth = originalMinWidth;
        element.style.maxWidth = originalMaxWidth;
        element.style.overflow = originalOverflow;
        originalScrollStyles.forEach((item) => {
          item.el.style.overflow = item.overflow;
          item.el.style.overflowX = item.overflowX;
          item.el.style.maxWidth = item.maxWidth;
          item.el.style.width = item.width;
        });
      }
    }

    return { success: false, path: '' };
  },

  // Export Generic HTML Element to PNG image (HiDPI capped cleanly within mobile texture bounds)
  async exportElementToPNG(element: HTMLElement, suggestedName: string): Promise<{ success: boolean; path: string }> {
    const isMobileUA =
      typeof navigator !== 'undefined' && /iPhone|iPad|iPod|Android/i.test(navigator.userAgent || '');
    for (const scale of isMobileUA ? [3, 2] : [3.5, 2]) {
      try {
        const canvas = await html2canvas(element, {
          scale,
          useCORS: true,
          allowTaint: true,
          backgroundColor: '#ffffff',
          logging: false,
          ignoreElements: (node) => node.classList?.contains('no-print'),
        });
        if (canvas && canvas.width > 0 && canvas.height > 0) {
          const blob = await new Promise<Blob | null>((resolve) => {
            canvas.toBlob((b) => resolve(b), 'image/png');
          });
          if (blob && blob.size > 0) {
            return await this.saveBlobToInternalStorage(blob, suggestedName, 'Gambar PNG (.png)', '.png');
          }
        }
      } catch (err) {
        if (scale === 2) {
          console.error('exportElementToPNG failed:', err);
        }
      }
    }
    return { success: false, path: '' };
  },

  // Export Full JSON State Backup
  async exportAppStateToJSON(state: AppStateData): Promise<{ success: boolean; path: string }> {
    const today = getLocalIsoDateString();
    const jsonStr = JSON.stringify(state, null, 2);
    const blob = new Blob([jsonStr], { type: 'application/json' });
    const fileName = `Backup_Apotek_Full_${today}.json`;
    const res = await this.saveBlobToInternalStorage(blob, fileName, 'Berkas Cadangan JSON (.json)', '.json');
    return { success: res.success, path: res.savedPath };
  },

  // Export Master List to Excel
  async exportMasterListToExcel(masterList: MasterDrugItem[]): Promise<{ success: boolean; path: string }> {
    const today = getLocalIsoDateString();
    const data = masterList.map((m, i) => ({
      No: i + 1,
      'Kode SKU': m.sku || '-',
      'Nama Obat': m.nama,
      Kategori: m.kategori.toUpperCase(),
      Pabrik: m.pabrik || '-',
      Kemasan: m.kemasan || '-',
      'PBF Rekomendasi': m.pbf || '-',
      'HNA Terakhir (Rp)': Math.round(m.hna || 0),
      'HPP (+PPN 11%)': Math.round((m.hna || 0) * 1.11),
      'History Harga Terakhir': Math.round(m.historyHarga || 0),
      'Tanggal Pembelian': m.tanggal || '-',
      'Sisa Stok': m.stok || 0,
      'Stok Minimum': m.minStok || 0,
    }));

    const worksheet = XLSX.utils.json_to_sheet(data);
    const workbook = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(workbook, worksheet, 'Master Obat');

    const wbout = XLSX.write(workbook, { bookType: 'xlsx', type: 'array' });
    const blob = new Blob([wbout], {
      type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    });

    const fileName = `Master_Obat_SKU_${today}.xlsx`;
    const res = await this.saveBlobToInternalStorage(blob, fileName, 'Lembar Kerja Excel (.xlsx)', '.xlsx');
    return { success: res.success, path: res.savedPath };
  },

  // Export Price List to Excel
  async exportPriceListToExcel(priceList: PriceOfferItem[]): Promise<{ success: boolean; path: string }> {
    const today = getLocalIsoDateString();
    const data = priceList.map((p, i) => ({
      No: i + 1,
      'Kode SKU': p.sku || '-',
      'Nama Obat': p.nama,
      'PBF / Supplier': p.pbf,
      'Stok PBF': p.stok || 0,
      'HNA Satuan (Rp)': Math.round(p.hna || 0),
      'Diskon (%)': p.diskon || 0,
      'HPP (+PPN 11%) (Rp)': Math.round(p.hpp || 0),
      'Tanggal Update': p.tglUpdate,
      Kontak: p.kontakPbf || '-',
      Catatan: p.catatan || '-',
    }));

    const worksheet = XLSX.utils.json_to_sheet(data);
    const workbook = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(workbook, worksheet, 'Daftar Harga PBF');

    const wbout = XLSX.write(workbook, { bookType: 'xlsx', type: 'array' });
    const blob = new Blob([wbout], {
      type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    });

    const fileName = `List_Harga_PBF_${today}.xlsx`;
    const res = await this.saveBlobToInternalStorage(blob, fileName, 'Lembar Kerja Excel (.xlsx)', '.xlsx');
    return { success: res.success, path: res.savedPath };
  },

  // Export Purchase History to Excel
  async exportHistoryToExcel(history: PurchaseHistoryItem[]): Promise<{ success: boolean; path: string }> {
    const today = getLocalIsoDateString();
    const data = history.map((h, i) => ({
      No: i + 1,
      'Tanggal Transaksi': h.tgl,
      'No. SP / Faktur': h.noSp || '-',
      Kategori: h.kategori.toUpperCase(),
      'Kode SKU': h.sku || '-',
      'Nama Obat': h.nama,
      'PBF / Supplier': h.pbf,
      'HNA Satuan (Rp)': Math.round(h.hna || 0),
      'Diskon (%)': h.diskon || 0,
      'HPP (+PPN 11%) (Rp)': Math.round(h.hpp || 0),
      'Jumlah Pesanan': h.qty || 0,
      'Total Pembayaran (Rp)': Math.round(h.total || 0),
    }));

    const worksheet = XLSX.utils.json_to_sheet(data);
    const workbook = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(workbook, worksheet, 'Riwayat Pembelian');

    const wbout = XLSX.write(workbook, { bookType: 'xlsx', type: 'array' });
    const blob = new Blob([wbout], {
      type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    });

    const fileName = `Riwayat_Pembelian_${today}.xlsx`;
    const res = await this.saveBlobToInternalStorage(blob, fileName, 'Lembar Kerja Excel (.xlsx)', '.xlsx');
    return { success: res.success, path: res.savedPath };
  },

  // Export Defekta List to Excel
  async exportDefektaToExcel(defektaList: DefektaItem[]): Promise<{ success: boolean; path: string }> {
    const today = getLocalIsoDateString();
    const data = defektaList.map((d, i) => ({
      No: i + 1,
      'Kode SKU': d.sku || '-',
      'Nama Obat': d.nama,
      Kategori: d.kategori.toUpperCase(),
      'Stok Saat Ini': d.stok,
      'Stok Minimum': d.minStok,
      Satuan: d.satuan || 'Box',
      'Pabrik / Produsen': d.pabrik || '-',
      'PBF Rekomendasi': d.pbf || '-',
      'Estimasi HNA (Rp)': Math.round(d.hna || 0),
      'Diskon (%)': d.diskon || 0,
      'Estimasi HPP (Rp)': Math.round(d.hpp || 0),
      'Jumlah Usulan Beli': d.jumlahUsul || (d.minStok > d.stok ? d.minStok * 2 - d.stok : 1),
      'Prioritas Order': d.prioritas.toUpperCase(),
      Status: d.stok <= 0 ? 'HABIS' : d.stok <= d.minStok ? 'MENIPIS' : 'AMAN',
      'Tanggal Dicatat': d.tglDicatat || today,
      Catatan: d.catatan || '-',
    }));

    const worksheet = XLSX.utils.json_to_sheet(data);
    const workbook = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(workbook, worksheet, 'Buku Defekta Apotek');

    const wbout = XLSX.write(workbook, { bookType: 'xlsx', type: 'array' });
    const blob = new Blob([wbout], {
      type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    });

    const fileName = `Buku_Defekta_Apotek_${today}.xlsx`;
    const res = await this.saveBlobToInternalStorage(blob, fileName, 'Lembar Kerja Excel (.xlsx)', '.xlsx');
    return { success: res.success, path: res.savedPath };
  },

  // Export Defekta List to PDF
  async exportDefektaToPDF(
    defektaList: DefektaItem[],
    pharmacyInfo?: { namaApotek: string; alamatApotek: string; namaApoteker?: string; sipaNo?: string }
  ): Promise<{ success: boolean; path: string }> {
    const today = new Date().toLocaleDateString('id-ID', {
      day: 'numeric',
      month: 'long',
      year: 'numeric',
    });
    const todayFile = getLocalIsoDateString();

    const doc = new jsPDF({
      orientation: 'portrait',
      unit: 'mm',
      format: 'a4',
    });

    // Header Apotek
    doc.setFontSize(14);
    doc.setFont('helvetica', 'bold');
    doc.setTextColor(30, 41, 59);
    doc.text(pharmacyInfo?.namaApotek || 'APOTEK SISTEM', 14, 15);

    doc.setFontSize(9);
    doc.setFont('helvetica', 'normal');
    doc.setTextColor(100, 116, 139);
    doc.text(pharmacyInfo?.alamatApotek || 'Aplikasi Manajemen Farmasi & Pengadaan Obat', 14, 20);

    // Title
    doc.setFontSize(12);
    doc.setFont('helvetica', 'bold');
    doc.setTextColor(225, 29, 72); // rose color
    doc.text('BUKU DEFEKTA / DAFTAR OBAT HABIS & MENIPIS', 14, 28);

    doc.setFontSize(8.5);
    doc.setFont('helvetica', 'normal');
    doc.setTextColor(100, 116, 139);
    doc.text(`Tanggal Cetak: ${today}  |  Total Item: ${defektaList.length}`, 14, 33);

    // Table Data
    const tableData = defektaList.map((item, idx) => {
      const statusText = item.stok <= 0 ? 'HABIS' : item.stok <= item.minStok ? 'MENIPIS' : 'AMAN';
      const orderQty = item.jumlahUsul || (item.minStok > item.stok ? item.minStok * 2 - item.stok : 1);
      return [
        (idx + 1).toString(),
        item.nama,
        item.satuan || 'Box',
        item.stok.toString(),
        item.minStok.toString(),
        orderQty.toString(),
        item.pbf || '-',
        item.prioritas.toUpperCase(),
        statusText,
        item.catatan || '-',
      ];
    });

    autoTable(doc, {
      startY: 37,
      head: [['NO', 'NAMA OBAT', 'SATUAN', 'STOK', 'MIN', 'USUL BELI', 'PBF', 'PRIORITAS', 'STATUS', 'CATATAN']],
      body: tableData,
      theme: 'grid',
      headStyles: {
        fillColor: [30, 41, 59],
        textColor: [255, 255, 255],
        fontStyle: 'bold',
        fontSize: 8,
        halign: 'center',
      },
      styles: {
        fontSize: 7.5,
        cellPadding: 2,
        textColor: [30, 41, 59],
      },
      columnStyles: {
        0: { halign: 'center', cellWidth: 8 },
        1: { cellWidth: 45, fontStyle: 'bold' },
        2: { halign: 'center', cellWidth: 15 },
        3: { halign: 'center', cellWidth: 12, fontStyle: 'bold' },
        4: { halign: 'center', cellWidth: 12 },
        5: { halign: 'center', cellWidth: 15, fontStyle: 'bold', textColor: [225, 29, 72] },
        6: { cellWidth: 26 },
        7: { halign: 'center', cellWidth: 16 },
        8: { halign: 'center', cellWidth: 16, fontStyle: 'bold' },
        9: { cellWidth: 25 },
      },
      didParseCell: (data) => {
        if (data.section === 'body' && data.column.index === 8) {
          const val = data.cell.raw;
          if (val === 'HABIS') {
            data.cell.styles.textColor = [225, 29, 72];
            data.cell.styles.fontStyle = 'bold';
          } else if (val === 'MENIPIS') {
            data.cell.styles.textColor = [217, 119, 6];
            data.cell.styles.fontStyle = 'bold';
          }
        }
      },
    });

    // Signature Area
    const finalY = (doc as any).lastAutoTable ? (doc as any).lastAutoTable.finalY + 12 : 180;
    if (finalY < 260) {
      doc.setFontSize(8.5);
      doc.setFont('helvetica', 'normal');
      doc.setTextColor(30, 41, 59);
      doc.text('Petugas Farmasi / Apoteker,', 140, finalY);
      doc.text('( _______________________ )', 140, finalY + 18);
      if (pharmacyInfo?.namaApoteker) {
        doc.setFont('helvetica', 'bold');
        doc.text(pharmacyInfo.namaApoteker, 140, finalY + 18);
      }
    }

    const pdfBlob = doc.output('blob');
    const fileName = `Buku_Defekta_Apotek_${todayFile}.pdf`;
    const res = await this.saveBlobToInternalStorage(pdfBlob, fileName, 'Dokumen PDF (.pdf)', '.pdf');
    return { success: res.success, path: res.savedPath };
  },

  // Export Data Profil Apotek to Excel
  async exportPharmacyProfilesToExcel(
    profiles: PharmacyProfile[],
    activeId: string
  ): Promise<{ success: boolean; path: string }> {
    const today = getLocalIsoDateString();
    const data = profiles.map((p, i) => ({
      No: i + 1,
      'Status Profil': p.id === activeId ? 'SEDANG AKTIF' : 'Cadangan',
      'Nama Sarana Apotek': p.namaApotek,
      'Alamat Lengkap': p.alamatApotek || '-',
      'Kota / Wilayah': p.kota || '-',
      'Apoteker Pengelola (APA)': p.namaApoteker || '-',
      'Nomor SIPA': p.sipaNo || '-',
      'Nomor SIA (Izin)': p.siaNo || '-',
      'Telepon / WhatsApp': p.telepon || '-',
    }));

    const worksheet = XLSX.utils.json_to_sheet(data);
    worksheet['!cols'] = [
      { wch: 6 },
      { wch: 16 },
      { wch: 30 },
      { wch: 45 },
      { wch: 18 },
      { wch: 30 },
      { wch: 32 },
      { wch: 25 },
      { wch: 20 },
    ];
    const workbook = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(workbook, worksheet, 'Data Profil Apotek');

    const wbout = XLSX.write(workbook, { bookType: 'xlsx', type: 'array' });
    const blob = new Blob([wbout], {
      type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    });

    const fileName = `Data_Profil_Apotek_${today}.xlsx`;
    const res = await this.saveBlobToInternalStorage(blob, fileName, 'Lembar Kerja Excel (.xlsx)', '.xlsx');
    return { success: res.success, path: res.savedPath };
  },

  // Download Sample Template for Importing Pharmacy Profiles
  async downloadPharmacyTemplateExcel(): Promise<{ success: boolean; path: string }> {
    const templateData = [
      {
        'Nama Sarana Apotek': 'Apotek MERPATI MEDIKA',
        'Alamat Lengkap': 'Ruko Jalan Merpati, no 22 , Madiun',
        'Apoteker Pengelola (APA)': 'apt. Andany Oktamianingtyas Hartoyo S.Farm',
        'Nomor SIPA': 'NR35772605015742',
        'Nomor SIA (Izin)': '503/SIA/001/2023',
        'Telepon / WhatsApp': '0812-3456-7890',
        'Kota / Wilayah': 'Madiun',
      },
      {
        'Nama Sarana Apotek': 'Apotek Sami Sehat',
        'Alamat Lengkap': 'Jalan Gajahmada no 116c , Madiun',
        'Apoteker Pengelola (APA)': 'apt. Rosy Elok Chintiasari, S.Farm',
        'Nomor SIPA': '503.18/SIPA.1/0074/401.106/2022',
        'Nomor SIA (Izin)': '503/SIA/002/2022',
        'Telepon / WhatsApp': '0351-456789',
        'Kota / Wilayah': 'Madiun',
      },
    ];
    const worksheet = XLSX.utils.json_to_sheet(templateData);
    worksheet['!cols'] = [
      { wch: 28 },
      { wch: 40 },
      { wch: 36 },
      { wch: 32 },
      { wch: 25 },
      { wch: 20 },
      { wch: 18 },
    ];
    const workbook = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(workbook, worksheet, 'Template Profil Apotek');

    const wbout = XLSX.write(workbook, { bookType: 'xlsx', type: 'array' });
    const blob = new Blob([wbout], {
      type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    });

    const res = await this.saveBlobToInternalStorage(
      blob,
      'Template_Impor_Profil_Apotek.xlsx',
      'Lembar Kerja Excel (.xlsx)',
      '.xlsx'
    );
    return { success: res.success, path: res.savedPath };
  },

  // Export All Pharmacy Profiles to PDF
  async exportPharmacyProfilesToPDF(
    profiles: PharmacyProfile[],
    activeId: string
  ): Promise<{ success: boolean; path: string }> {
    const doc = new jsPDF({
      orientation: 'landscape',
      unit: 'mm',
      format: 'a4',
    });

    const pageWidth = 297;
    const today = new Date().toLocaleDateString('id-ID', {
      day: 'numeric',
      month: 'long',
      year: 'numeric',
    });
    const todayFile = getLocalIsoDateString();

    // Header Background Banner
    doc.setFillColor(30, 41, 59); // Slate 800
    doc.rect(0, 0, pageWidth, 24, 'F');

    // Accent line
    doc.setFillColor(79, 70, 229); // Indigo 600
    doc.rect(0, 23, pageWidth, 1.5, 'F');

    doc.setTextColor(255, 255, 255);
    doc.setFontSize(13);
    doc.setFont('helvetica', 'bold');
    doc.text('DAFTAR LEGALITAS & PROFIL SARANA APOTEK', 14, 11);

    doc.setFontSize(8.5);
    doc.setFont('helvetica', 'normal');
    doc.setTextColor(226, 232, 240);
    doc.text(
      `Sistem Administrasi Farmasi • Tanggal Cetak: ${today} • Total Profil: ${profiles.length} Sarana Apotek`,
      14,
      18
    );

    const tableData = profiles.map((p, i) => {
      const isActive = p.id === activeId;
      return [
        (i + 1).toString(),
        isActive ? 'SEDANG AKTIF' : 'Cadangan',
        p.namaApotek,
        p.alamatApotek || '-',
        p.namaApoteker || '-',
        p.sipaNo || '-',
        p.siaNo || '-',
        p.telepon || '-',
      ];
    });

    autoTable(doc, {
      head: [
        [
          'NO',
          'STATUS',
          'NAMA SARANA APOTEK',
          'ALAMAT LENGKAP',
          'APOTEKER PENGELOLA (APA)',
          'NOMOR SIPA',
          'NOMOR SIA',
          'TELEPON / WA',
        ],
      ],
      body: tableData,
      startY: 29,
      theme: 'grid',
      headStyles: {
        fillColor: [67, 56, 202], // Indigo 700
        textColor: 255,
        fontSize: 8,
        fontStyle: 'bold',
        halign: 'center',
      },
      styles: {
        fontSize: 7.5,
        cellPadding: 2.5,
        valign: 'middle',
      },
      columnStyles: {
        0: { halign: 'center', cellWidth: 10 },
        1: { halign: 'center', cellWidth: 24, fontStyle: 'bold' },
        2: { cellWidth: 50, fontStyle: 'bold' },
        3: { cellWidth: 60 },
        4: { cellWidth: 42 },
        5: { cellWidth: 38, fontStyle: 'bold' },
        6: { cellWidth: 30 },
        7: { cellWidth: 26 },
      },
      didParseCell: (data) => {
        if (data.section === 'body' && data.column.index === 1) {
          const val = data.cell.raw;
          if (typeof val === 'string' && val.includes('AKTIF')) {
            data.cell.styles.textColor = [5, 150, 105]; // Emerald
            data.cell.styles.fontStyle = 'bold';
          }
        }
      },
    });

    // Signature Area
    const finalY = (doc as any).lastAutoTable ? (doc as any).lastAutoTable.finalY + 12 : 165;
    if (finalY < 185) {
      doc.setFontSize(8.5);
      doc.setFont('helvetica', 'normal');
      doc.setTextColor(30, 41, 59);
      doc.text(`Dicetak pada: ${today}`, 14, finalY);
      doc.text('Apoteker Penanggung Jawab,', 220, finalY);
      doc.text('( ____________________________ )', 220, finalY + 18);
    }

    const pdfBlob = doc.output('blob');
    const fileName = `Daftar_Profil_Apotek_${todayFile}.pdf`;
    const res = await this.saveBlobToInternalStorage(pdfBlob, fileName, 'Dokumen PDF (.pdf)', '.pdf');
    return { success: res.success, path: res.savedPath };
  },

  // Export Single Pharmacy Identity Card / Surat Keterangan to PDF
  async exportSinglePharmacyToPDF(
    profile: PharmacyProfile,
    isCurrentActive: boolean
  ): Promise<{ success: boolean; path: string }> {
    const doc = new jsPDF({
      orientation: 'portrait',
      unit: 'mm',
      format: 'a4',
    });

    const pageWidth = 210;
    const today = new Date().toLocaleDateString('id-ID', {
      day: 'numeric',
      month: 'long',
      year: 'numeric',
    });
    const todayFile = getLocalIsoDateString();

    // Official Letterhead / Kop Apotek
    doc.setFillColor(67, 56, 202); // Indigo 700
    doc.rect(0, 0, pageWidth, 32, 'F');

    doc.setTextColor(255, 255, 255);
    doc.setFontSize(16);
    doc.setFont('helvetica', 'bold');
    doc.text(profile.namaApotek.toUpperCase(), 15, 14);

    doc.setFontSize(9);
    doc.setFont('helvetica', 'normal');
    doc.text(profile.alamatApotek || '-', 15, 21);
    doc.text(
      `Telp: ${profile.telepon || '-'}   •   SIA: ${profile.siaNo || '-'}`,
      15,
      27
    );

    // Subheader Card
    doc.setFillColor(248, 250, 252);
    doc.setDrawColor(226, 232, 240);
    doc.roundedRect(15, 38, 180, 22, 3, 3, 'FD');

    doc.setTextColor(15, 23, 42);
    doc.setFontSize(11);
    doc.setFont('helvetica', 'bold');
    doc.text('KARTU IDENTITAS & LEGALITAS SARANA APOTEK', 20, 46);

    doc.setFontSize(8.5);
    doc.setFont('helvetica', 'normal');
    doc.setTextColor(100, 116, 139);
    doc.text(
      `Status: ${isCurrentActive ? 'PROFIL AKTIF UTAMA' : 'PROFIL CADANGAN'}  |  Dokumen Resmi Administrasi Farmasi`,
      20,
      54
    );

    // Detail Table
    const details = [
      ['Nama Sarana Apotek', profile.namaApotek],
      ['Alamat Lengkap', profile.alamatApotek || '-'],
      ['Kota / Wilayah', profile.kota || '-'],
      ['Apoteker Pengelola Apotek (APA)', profile.namaApoteker || '-'],
      ['Nomor SIPA', profile.sipaNo || '-'],
      ['Nomor Izin Apotek (SIA)', profile.siaNo || '-'],
      ['Kontak Telepon / WhatsApp', profile.telepon || '-'],
      ['Status Penggunaan', isCurrentActive ? 'Aktif digunakan pada Kop Surat Pesanan (SP) & Perhitungan' : 'Tersimpan'],
      ['Tanggal Cetak Dokumen', today],
    ];

    autoTable(doc, {
      body: details,
      startY: 66,
      theme: 'striped',
      styles: {
        fontSize: 9,
        cellPadding: 3.5,
      },
      columnStyles: {
        0: { cellWidth: 65, fontStyle: 'bold', textColor: [51, 65, 85] },
        1: { cellWidth: 115, textColor: [15, 23, 42] },
      },
    });

    const finalY = (doc as any).lastAutoTable ? (doc as any).lastAutoTable.finalY + 22 : 170;
    doc.setFontSize(9);
    doc.setFont('helvetica', 'normal');
    doc.setTextColor(30, 41, 59);
    doc.text('Mengetahui,', 130, finalY);
    doc.text('Apoteker Pengelola Apotek (APA)', 130, finalY + 5);
    doc.text(`( ${profile.namaApoteker || '________________________'} )`, 130, finalY + 28);
    doc.setFontSize(8);
    doc.setTextColor(100, 116, 139);
    doc.text(`SIPA: ${profile.sipaNo || '-'}`, 130, finalY + 33);

    const pdfBlob = doc.output('blob');
    const safeName = profile.namaApotek.replace(/[^a-zA-Z0-9]/g, '_');
    const fileName = `Identitas_${safeName}_${todayFile}.pdf`;
    const res = await this.saveBlobToInternalStorage(pdfBlob, fileName, 'Dokumen PDF (.pdf)', '.pdf');
    return { success: res.success, path: res.savedPath };
  },
};
