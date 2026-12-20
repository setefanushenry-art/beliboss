import { DrugCalculationRow, DrugCategory } from '../types';
import { getLocalIsoDateString } from './bestPriceHelper';
import { isInvalidOrPlaceholderPbf } from './masterPriceSync';

export interface UsulanDraftSnapshot {
  id: string;
  title: string;
  createdAt: string;
  kategori: DrugCategory;
  targetPbf: string;
  diskonCOD: number;
  itemCount: number;
  totalEstimasi: number;
  source: 'auto_before_reset' | 'manual_save' | 'file_export';
  rows: DrugCalculationRow[];
}

const DRAFT_STORAGE_KEY = 'beliboss_usulan_draft_snapshots_v1';
const MAX_LOCAL_DRAFTS = 8;

export function calculateDraftTotal(rows: DrugCalculationRow[], diskonCOD: number = 0): number {
  const subtotal = rows.reduce((sum, r) => {
    const isPpn = r.includePpn !== false;
    const diskonRp = (r.hna || 0) * ((r.diskonPct || 0) / 100);
    const nettoHna = (r.hna || 0) - diskonRp;
    const hargaJadi = r.hargaJadi && r.hargaJadi > 0 ? r.hargaJadi : isPpn ? nettoHna * 1.11 : nettoHna;
    return sum + hargaJadi * (r.beli || 0);
  }, 0);
  return Math.max(0, Math.round((subtotal - subtotal * ((diskonCOD || 0) / 100)) * 100) / 100);
}

export function loadSavedDraftSnapshots(): UsulanDraftSnapshot[] {
  try {
    const raw = localStorage.getItem(DRAFT_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function saveDraftSnapshotToStorage(params: {
  rows: DrugCalculationRow[];
  kategori: DrugCategory;
  targetPbf?: string;
  diskonCOD?: number;
  source: UsulanDraftSnapshot['source'];
  title?: string;
}): UsulanDraftSnapshot | null {
  const validRows = (params.rows || []).filter(
    (r) => r.nama && r.nama.trim().length > 0 && ((r.beli || 0) > 0 || (r.minta || 0) > 0 || (r.hna || 0) > 0)
  );
  if (validRows.length === 0) return null;

  const cleanPbf = !isInvalidOrPlaceholderPbf(params.targetPbf)
    ? String(params.targetPbf).trim()
    : '';
  const totalEstimasi = calculateDraftTotal(validRows, params.diskonCOD || 0);

  const now = new Date();
  const timeLabel = now.toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' });
  const dateLabel = getLocalIsoDateString();
  const defaultTitle =
    params.title ||
    (cleanPbf
      ? `Draft ${params.kategori.toUpperCase()} - ${cleanPbf} (${timeLabel})`
      : `Draft ${params.kategori.toUpperCase()} (${dateLabel} ${timeLabel})`);

  const snapshot: UsulanDraftSnapshot = {
    id: `draft_${Date.now()}_${Math.random().toString(36).substring(2, 6)}`,
    title: defaultTitle,
    createdAt: now.toISOString(),
    kategori: params.kategori,
    targetPbf: cleanPbf || '-',
    diskonCOD: params.diskonCOD || 0,
    itemCount: validRows.length,
    totalEstimasi,
    source: params.source,
    rows: validRows.map((r) => ({ ...r })),
  };

  try {
    const existing = loadSavedDraftSnapshots();
    const updated = [snapshot, ...existing].slice(0, MAX_LOCAL_DRAFTS);
    localStorage.setItem(DRAFT_STORAGE_KEY, JSON.stringify(updated));
  } catch (err) {
    console.warn('Gagal menyimpan snapshot draft ke localStorage:', err);
  }

  return snapshot;
}

export function deleteDraftSnapshotFromStorage(id: string): UsulanDraftSnapshot[] {
  const next = loadSavedDraftSnapshots().filter((d) => d.id !== id);
  try {
    localStorage.setItem(DRAFT_STORAGE_KEY, JSON.stringify(next));
  } catch {
    // ignore storage errors
  }
  return next;
}

export function buildDraftExportBlob(snapshot: UsulanDraftSnapshot): {
  blob: Blob;
  filename: string;
} {
  const payload = {
    type: 'beliboss_usulan_draft',
    version: 1,
    exportedAt: new Date().toISOString(),
    draft: snapshot,
  };
  const jsonStr = JSON.stringify(payload, null, 2);
  const blob = new Blob([jsonStr], { type: 'application/json' });
  const safeCat = snapshot.kategori.toUpperCase();
  const safePbf =
    snapshot.targetPbf && snapshot.targetPbf !== '-'
      ? `_${snapshot.targetPbf.replace(/[^a-zA-Z0-9_-]+/g, '_')}`
      : '';
  const filename = `Draft_Usulan_${safeCat}${safePbf}_${getLocalIsoDateString()}.json`;
  return { blob, filename };
}
