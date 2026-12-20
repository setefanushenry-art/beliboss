import React, { useState, useRef } from 'react';
import {
  Upload,
  Cloud,
  CheckCircle2,
  AlertCircle,
  RefreshCw,
  FileText,
  Database,
  ArrowRight,
  ShieldCheck,
  Sparkles,
  Layers,
  History,
  X,
  FileCheck,
  Check,
  HardDrive,
  LogIn,
} from 'lucide-react';
import { type User } from 'firebase/auth';
import { AppStateData, LocalVaultFile } from '../../types';
import { saveAppStateToCloud, loginWithGoogle } from '../../utils/firebase';
import { saveAppStateToCloudSQL } from '../../utils/cloudSql';
import { saveAppState } from '../../utils/db';

interface BackupUploadSyncModalProps {
  isOpen: boolean;
  onClose: () => void;
  currentAppState: AppStateData;
  onApplyState: (newState: AppStateData) => void;
  onShowToast: (title: string, type?: 'success' | 'warning' | 'error' | 'info', subtitle?: string) => void;
  currentUser: User | null;
  lastCloudSyncTime: string | null;
  setLastCloudSyncTime: (time: string | null) => void;
}

interface ParsedBackupInfo {
  namaApotek: string;
  masterCount: number;
  historyCount: number;
  priceListCount: number;
  rowsCount: number;
  defektaCount: number;
  usulanCount: number;
  suppliersCount: number;
  exportDate?: string;
  fileName: string;
  fileSizeBytes: number;
  rawParsedData: any;
}

export const BackupUploadSyncModal: React.FC<BackupUploadSyncModalProps> = ({
  isOpen,
  onClose,
  currentAppState,
  onApplyState,
  onShowToast,
  currentUser,
  lastCloudSyncTime: _lastCloudSyncTime,
  setLastCloudSyncTime,
}) => {
  const [dragActive, setDragActive] = useState(false);
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [parsedInfo, setParsedInfo] = useState<ParsedBackupInfo | null>(null);
  const [parseError, setParseError] = useState<string | null>(null);
  const [restoreMode, setRestoreMode] = useState<'replace' | 'merge'>('replace');
  const [autoSyncToCloud, setAutoSyncToCloud] = useState<boolean>(true);
  const [isProcessing, setIsProcessing] = useState<boolean>(false);
  const [currentStep, setCurrentStep] = useState<number>(0);
  const [syncLogs, setSyncLogs] = useState<Array<{ id: string; text: string; status: 'pending' | 'success' | 'error' }>>([]);
  const [isDone, setIsDone] = useState<boolean>(false);

  const fileInputRef = useRef<HTMLInputElement>(null);

  if (!isOpen) return null;

  const handleDrag = (e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    if (e.type === 'dragenter' || e.type === 'dragover') {
      setDragActive(true);
    } else if (e.type === 'dragleave') {
      setDragActive(false);
    }
  };

  const processFile = (file: File) => {
    setParseError(null);
    setParsedInfo(null);
    setIsDone(false);
    setSyncLogs([]);

    if (!file.name.toLowerCase().endsWith('.json')) {
      setParseError('Berkas harus berformat .JSON.');
      return;
    }

    setSelectedFile(file);

    const reader = new FileReader();
    reader.onload = (e) => {
      try {
        const text = e.target?.result as string;
        const parsed = JSON.parse(text);

        // Normalize state structure
        const candidateState = parsed.appState || parsed.jsonData || parsed;

        const hasRecognizedKeys =
          candidateState &&
          (candidateState.masterList ||
            candidateState.rows ||
            candidateState.priceList ||
            candidateState.history ||
            candidateState.settings);

        if (!hasRecognizedKeys) {
          setParseError('Format berkas JSON tidak memiliki struktur database apotek Beliboss yang valid.');
          return;
        }

        const masterCount = Array.isArray(candidateState.masterList) ? candidateState.masterList.length : 0;
        const historyCount = Array.isArray(candidateState.history) ? candidateState.history.length : 0;
        const priceListCount = Array.isArray(candidateState.priceList) ? candidateState.priceList.length : 0;
        const defektaCount = Array.isArray(candidateState.defektaList) ? candidateState.defektaList.length : 0;
        const usulanCount = Array.isArray(candidateState.usulanObatList) ? candidateState.usulanObatList.length : 0;
        const suppliersCount = Array.isArray(candidateState.suppliers) ? candidateState.suppliers.length : 0;

        let rowsCount = 0;
        if (candidateState.rows) {
          rowsCount += Array.isArray(candidateState.rows.reguler) ? candidateState.rows.reguler.length : 0;
          rowsCount += Array.isArray(candidateState.rows.prekursor) ? candidateState.rows.prekursor.length : 0;
          rowsCount += Array.isArray(candidateState.rows.oot) ? candidateState.rows.oot.length : 0;
        }

        const namaApotek = candidateState.settings?.namaApotek || parsed.namaApotek || 'Apotek Beliboss';
        const exportDate = parsed.timestamp || candidateState.timestamp || new Date().toISOString();

        setParsedInfo({
          namaApotek,
          masterCount,
          historyCount,
          priceListCount,
          rowsCount,
          defektaCount,
          usulanCount,
          suppliersCount,
          exportDate,
          fileName: file.name,
          fileSizeBytes: file.size,
          rawParsedData: candidateState,
        });
      } catch (err: any) {
        setParseError(`Gagal membaca berkas JSON: ${err.message || 'Format tidak valid'}`);
      }
    };
    reader.readAsText(file);
  };

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    setDragActive(false);

    if (e.dataTransfer.files && e.dataTransfer.files[0]) {
      processFile(e.dataTransfer.files[0]);
    }
  };

  const handleFileSelect = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (e.target.files && e.target.files[0]) {
      processFile(e.target.files[0]);
    }
  };

  const handleExecuteRestoreAndSync = async () => {
    if (!parsedInfo) return;

    setIsProcessing(true);
    setParseError(null);
    const candidate = parsedInfo.rawParsedData;

    let targetState: AppStateData;

    if (restoreMode === 'replace') {
      targetState = {
        ...currentAppState,
        ...candidate,
        rows: candidate.rows || currentAppState.rows,
        masterList: candidate.masterList || currentAppState.masterList,
        priceList: candidate.priceList || currentAppState.priceList,
        history: candidate.history || currentAppState.history,
        suppliers: candidate.suppliers || currentAppState.suppliers,
        defektaList: candidate.defektaList || currentAppState.defektaList,
        usulanObatList: candidate.usulanObatList || currentAppState.usulanObatList,
        settings: {
          ...currentAppState.settings,
          ...(candidate.settings || {}),
        },
      };
    } else {
      // Smart merge
      const existingMasterSkus = new Set(currentAppState.masterList.map((m) => m.sku));
      const newMasters = (candidate.masterList || []).filter((m: any) => !existingMasterSkus.has(m.sku));

      const existingHistoryIds = new Set(currentAppState.history.map((h) => h.id));
      const newHistories = (candidate.history || []).filter((h: any) => !existingHistoryIds.has(h.id));

      const existingPriceMap = new Map(currentAppState.priceList.map((p) => [`${p.sku}_${p.pbf}`, p]));
      const newPriceList = [...currentAppState.priceList];
      (candidate.priceList || []).forEach((p: any) => {
        const key = `${p.sku}_${p.pbf}`;
        if (!existingPriceMap.has(key)) {
          newPriceList.push(p);
        }
      });

      targetState = {
        ...currentAppState,
        masterList: [...currentAppState.masterList, ...newMasters],
        history: [...currentAppState.history, ...newHistories],
        priceList: newPriceList,
        suppliers: candidate.suppliers && candidate.suppliers.length > 0 ? candidate.suppliers : currentAppState.suppliers,
        settings: {
          ...currentAppState.settings,
          ...(candidate.settings || {}),
        },
      };
    }

    // Add this file to Vault files so user can access it in File Manager (without recursive vaultFiles)
    const { vaultFiles: _omitVault, ...targetCoreWithoutVault } = targetState;
    const vaultItem: LocalVaultFile = {
      id: 'vault_sync_' + Date.now(),
      name: parsedInfo.fileName,
      size: parsedInfo.fileSizeBytes,
      type: 'backup',
      timestamp: new Date().toLocaleString('id-ID'),
      category: 'Cadangan Auto-Sync',
      itemCount: parsedInfo.masterCount + parsedInfo.historyCount + parsedInfo.priceListCount,
      jsonData: targetCoreWithoutVault,
    };

    targetState.vaultFiles = [vaultItem, ...(currentAppState.vaultFiles || []).filter((v) => v.name !== parsedInfo.fileName)];

    const logs: Array<{ id: string; text: string; status: 'pending' | 'success' | 'error' }> = [
      { id: '1', text: 'Membaca & memverifikasi struktur cadangan data', status: 'success' },
      { id: '2', text: 'Memperbarui database lokal apotek (IndexedDB / LocalStorage)', status: 'pending' },
      { id: '3', text: 'Menyinkronkan otomatis ke Google Cloud Firestore', status: 'pending' },
      { id: '4', text: 'Menyinkronkan otomatis ke Cloud SQL (PostgreSQL)', status: 'pending' },
      { id: '5', text: 'Menyimpan salinan ke Vault Penyimpanan Internal', status: 'pending' },
    ];
    setSyncLogs(logs);

    try {
      // Step 2: Save to local
      setCurrentStep(1);
      saveAppState(targetState);
      onApplyState(targetState);
      logs[1].status = 'success';
      setSyncLogs([...logs]);

      // Step 3: Cloud Firestore sync
      if (autoSyncToCloud && currentUser) {
        setCurrentStep(2);
        try {
          await saveAppStateToCloud(currentUser.uid, targetState, targetState.settings.namaApotek);
          logs[2].status = 'success';
        } catch (fErr: any) {
          console.warn('Firestore sync warning:', fErr);
          logs[2].status = 'error';
        }
        setSyncLogs([...logs]);

        // Step 4: Cloud SQL sync
        setCurrentStep(3);
        try {
          await saveAppStateToCloudSQL(targetState, targetState.settings.namaApotek);
          logs[3].status = 'success';
        } catch (sqlErr: any) {
          console.warn('Cloud SQL sync warning:', sqlErr);
          logs[3].status = 'error';
        }
        setSyncLogs([...logs]);

        const nowStr = new Date().toLocaleTimeString('id-ID');
        setLastCloudSyncTime(nowStr);
      } else if (autoSyncToCloud && !currentUser) {
        logs[2].status = 'pending';
        logs[3].status = 'pending';
        setSyncLogs([...logs]);
      }

      // Step 5: Vault saved
      setCurrentStep(4);
      logs[4].status = 'success';
      setSyncLogs([...logs]);

      setIsDone(true);
      onShowToast(
        'Cadangan Berhasil Dimuat & Disinkronkan!',
        'success',
        `${parsedInfo.masterCount} Master SKU & ${parsedInfo.historyCount} Riwayat aktif dan tersinkronisasi.`
      );
    } catch (err: any) {
      console.error('Error applying backup:', err);
      setParseError(`Gagal menerapkan cadangan: ${err.message || 'Kesalahan sistem'}`);
    } finally {
      setIsProcessing(false);
    }
  };

  const handleLoginAndCompleteSync = async () => {
    setIsProcessing(true);
    try {
      const user = await loginWithGoogle();
      if (user && parsedInfo) {
        await saveAppStateToCloud(user.uid, currentAppState, currentAppState.settings?.namaApotek);
        await saveAppStateToCloudSQL(currentAppState, currentAppState.settings?.namaApotek);
        const nowStr = new Date().toLocaleTimeString('id-ID');
        setLastCloudSyncTime(nowStr);
        onShowToast('Cloud Sync Selesai!', 'success', `Database apotek disinkronkan ke Cloud Firestore & Cloud SQL (${nowStr})`);
        setIsDone(true);
      }
    } catch (err: any) {
      onShowToast('Gagal Login Google', 'error', err?.message);
    } finally {
      setIsProcessing(false);
    }
  };

  const resetModal = () => {
    setSelectedFile(null);
    setParsedInfo(null);
    setParseError(null);
    setSyncLogs([]);
    setIsDone(false);
    setCurrentStep(0);
  };

  return (
    <div
      id="backup-upload-sync-modal-backdrop"
      className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-slate-950/80 backdrop-blur-md animate-in fade-in duration-200"
    >
      <div
        id="backup-upload-sync-modal-container"
        className="relative w-full max-w-2xl bg-slate-900 border border-slate-700/80 rounded-2xl shadow-2xl shadow-indigo-950/40 text-slate-100 overflow-hidden flex flex-col max-h-[92vh]"
      >
        {/* Header */}
        <div className="px-5 py-4 border-b border-slate-800 flex items-center justify-between bg-gradient-to-r from-indigo-950/60 via-slate-900 to-slate-900">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-indigo-500/20 border border-indigo-500/30 flex items-center justify-center text-indigo-400">
              <Upload className="w-5 h-5" />
            </div>
            <div>
              <h3 className="text-base font-bold text-white flex items-center gap-2">
                Unggah &amp; Auto-Sync Cadangan Data
                <span className="text-[10px] px-2 py-0.5 rounded-full font-bold bg-indigo-500/20 text-indigo-300 border border-indigo-500/30 flex items-center gap-1">
                  <Sparkles className="w-3 h-3 text-amber-400" />
                  Auto-Sync
                </span>
              </h3>
              <p className="text-xs text-slate-400">
                Unggah berkas database JSON untuk otomatis dipulihkan dan disinkronkan ke Cloud
              </p>
            </div>
          </div>
          <button
            id="close-backup-upload-modal-btn"
            onClick={onClose}
            className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800 transition cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Content Body */}
        <div className="p-5 sm:p-6 space-y-5 overflow-y-auto">
          {/* File Upload Zone */}
          {!parsedInfo ? (
            <div
              id="backup-dropzone-area"
              onDragEnter={handleDrag}
              onDragLeave={handleDrag}
              onDragOver={handleDrag}
              onDrop={handleDrop}
              onClick={() => fileInputRef.current?.click()}
              className={`border-2 border-dashed rounded-2xl p-6 sm:p-8 text-center transition-all cursor-pointer flex flex-col items-center justify-center gap-3 ${
                dragActive
                  ? 'border-indigo-400 bg-indigo-500/10 scale-[1.01]'
                  : 'border-slate-700 hover:border-indigo-500/60 hover:bg-slate-800/40 bg-slate-800/20'
              }`}
            >
              <input
                ref={fileInputRef}
                type="file"
                accept=".json,application/json"
                onChange={handleFileSelect}
                className="hidden"
              />

              <div className="w-14 h-14 rounded-2xl bg-indigo-600/15 border border-indigo-500/30 flex items-center justify-center text-indigo-400 shadow-inner">
                <Upload className="w-7 h-7" />
              </div>

              <div>
                <p className="text-sm font-semibold text-white">
                  Klik untuk memilih atau tarik berkas cadangan ke sini
                </p>
                <p className="text-xs text-slate-400 mt-1">
                  Mendukung berkas format <span className="text-indigo-300 font-mono font-medium">.JSON</span> (ekspor Beliboss, snapshot arsip, atau backup database)
                </p>
              </div>

              <div className="flex items-center gap-2 mt-2">
                <span className="text-[11px] px-2.5 py-1 rounded-lg bg-slate-800 border border-slate-700/80 text-slate-300 flex items-center gap-1.5">
                  <ShieldCheck className="w-3.5 h-3.5 text-emerald-400" />
                  Verifikasi Struktur Otomatis
                </span>
                <span className="text-[11px] px-2.5 py-1 rounded-lg bg-slate-800 border border-slate-700/80 text-slate-300 flex items-center gap-1.5">
                  <Cloud className="w-3.5 h-3.5 text-amber-400" />
                  Otomatis Sinkronisasi Cloud
                </span>
              </div>
            </div>
          ) : (
            /* File Preview & Statistics Card */
            <div className="space-y-4">
              <div className="p-4 rounded-xl bg-slate-800/70 border border-indigo-500/30 flex flex-col gap-3">
                <div className="flex items-start justify-between gap-3">
                  <div className="flex items-center gap-3">
                    <div className="w-10 h-10 rounded-xl bg-indigo-500/20 text-indigo-300 border border-indigo-500/30 flex items-center justify-center shrink-0">
                      <FileCheck className="w-5 h-5 text-indigo-400" />
                    </div>
                    <div>
                      <h4 className="text-sm font-bold text-white flex items-center gap-2">
                        {parsedInfo.fileName}
                        <span className="text-[10px] px-2 py-0.5 rounded-full font-bold bg-emerald-500/20 text-emerald-300 border border-emerald-500/30">
                          Format Valid
                        </span>
                      </h4>
                      <p className="text-xs text-slate-400">
                        {parsedInfo.namaApotek} • {(parsedInfo.fileSizeBytes / 1024).toFixed(1)} KB
                      </p>
                    </div>
                  </div>

                  {!isProcessing && !isDone && (
                    <button
                      onClick={resetModal}
                      className="text-xs text-slate-400 hover:text-slate-200 underline cursor-pointer"
                    >
                      Ganti Berkas
                    </button>
                  )}
                </div>

                {/* Content Stat Badges */}
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 pt-2 border-t border-slate-700/60">
                  <div className="p-2 rounded-lg bg-slate-900/60 border border-slate-800">
                    <span className="text-[10px] text-slate-400 block">Master SKU</span>
                    <span className="text-sm font-bold text-emerald-400">{parsedInfo.masterCount} Item</span>
                  </div>
                  <div className="p-2 rounded-lg bg-slate-900/60 border border-slate-800">
                    <span className="text-[10px] text-slate-400 block">Riwayat Transaksi</span>
                    <span className="text-sm font-bold text-sky-400">{parsedInfo.historyCount} Data</span>
                  </div>
                  <div className="p-2 rounded-lg bg-slate-900/60 border border-slate-800">
                    <span className="text-[10px] text-slate-400 block">Price List PBF</span>
                    <span className="text-sm font-bold text-amber-400">{parsedInfo.priceListCount} Item</span>
                  </div>
                  <div className="p-2 rounded-lg bg-slate-900/60 border border-slate-800">
                    <span className="text-[10px] text-slate-400 block">Draft Perhitungan</span>
                    <span className="text-sm font-bold text-purple-400">{parsedInfo.rowsCount} Baris</span>
                  </div>
                </div>
              </div>

              {/* Options Section */}
              {!isDone && (
                <div className="space-y-3">
                  <label className="text-xs font-semibold text-slate-300 uppercase tracking-wider block">
                    Mode Penerapan Database
                  </label>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                    <div
                      onClick={() => setRestoreMode('replace')}
                      className={`p-3 rounded-xl border transition cursor-pointer flex items-start gap-2.5 ${
                        restoreMode === 'replace'
                          ? 'bg-indigo-500/15 border-indigo-400 text-white'
                          : 'bg-slate-800/40 border-slate-700/60 text-slate-400 hover:bg-slate-800/80'
                      }`}
                    >
                      <div className={`w-4 h-4 rounded-full mt-0.5 border flex items-center justify-center shrink-0 ${
                        restoreMode === 'replace' ? 'border-indigo-400 bg-indigo-500' : 'border-slate-500'
                      }`}>
                        {restoreMode === 'replace' && <div className="w-1.5 h-1.5 rounded-full bg-white" />}
                      </div>
                      <div>
                        <p className="text-xs font-bold text-white flex items-center gap-1.5">
                          <RefreshCw className="w-3 h-3 text-indigo-400" />
                          Timpa Penuh (Restore)
                        </p>
                        <p className="text-[11px] text-slate-400 mt-0.5 leading-relaxed">
                          Seluruh data lokal digantikan sepenuhnya dengan isi berkas cadangan ini.
                        </p>
                      </div>
                    </div>

                    <div
                      onClick={() => setRestoreMode('merge')}
                      className={`p-3 rounded-xl border transition cursor-pointer flex items-start gap-2.5 ${
                        restoreMode === 'merge'
                          ? 'bg-indigo-500/15 border-indigo-400 text-white'
                          : 'bg-slate-800/40 border-slate-700/60 text-slate-400 hover:bg-slate-800/80'
                      }`}
                    >
                      <div className={`w-4 h-4 rounded-full mt-0.5 border flex items-center justify-center shrink-0 ${
                        restoreMode === 'merge' ? 'border-indigo-400 bg-indigo-500' : 'border-slate-500'
                      }`}>
                        {restoreMode === 'merge' && <div className="w-1.5 h-1.5 rounded-full bg-white" />}
                      </div>
                      <div>
                        <p className="text-xs font-bold text-white flex items-center gap-1.5">
                          <Layers className="w-3 h-3 text-emerald-400" />
                          Gabung Cerdas (Merge)
                        </p>
                        <p className="text-[11px] text-slate-400 mt-0.5 leading-relaxed">
                          Menambahkan Master SKU &amp; Riwayat baru tanpa menghapus data lokal yang ada.
                        </p>
                      </div>
                    </div>
                  </div>

                  {/* Auto Sync Toggle */}
                  <div className="p-3 rounded-xl bg-slate-800/50 border border-slate-700/70 flex items-center justify-between gap-3">
                    <div className="flex items-center gap-2.5">
                      <Cloud className="w-4 h-4 text-amber-400 shrink-0" />
                      <div>
                        <p className="text-xs font-semibold text-white">
                          Otomatis Sinkronkan ke Cloud (Firestore &amp; Cloud SQL)
                        </p>
                        <p className="text-[11px] text-slate-400">
                          {currentUser
                            ? `Tersambung ke akun: ${currentUser.displayName || currentUser.email}`
                            : 'Belum masuk akun Google. Anda dapat masuk saat proses sinkronisasi.'}
                        </p>
                      </div>
                    </div>
                    <label className="relative inline-flex items-center cursor-pointer">
                      <input
                        type="checkbox"
                        checked={autoSyncToCloud}
                        onChange={(e) => setAutoSyncToCloud(e.target.checked)}
                        className="sr-only peer"
                      />
                      <div className="w-9 h-5 bg-slate-700 peer-focus:outline-none rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-slate-300 after:border after:rounded-full after:h-4 after:w-4 after:transition-all peer-checked:bg-amber-500"></div>
                    </label>
                  </div>
                </div>
              )}

              {/* Progress & Live Sync Logs */}
              {syncLogs.length > 0 && (
                <div className="p-4 rounded-xl bg-slate-950/60 border border-slate-800 space-y-2">
                  <span className="text-[11px] font-semibold text-slate-400 uppercase tracking-wider block mb-1">
                    Status Eksekusi &amp; Sinkronisasi
                  </span>
                  {syncLogs.map((log) => (
                    <div key={log.id} className="flex items-center justify-between text-xs py-1">
                      <span className="text-slate-300 flex items-center gap-2">
                        {log.status === 'success' ? (
                          <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
                        ) : log.status === 'pending' ? (
                          <RefreshCw className="w-3.5 h-3.5 text-indigo-400 animate-spin shrink-0" />
                        ) : (
                          <AlertCircle className="w-3.5 h-3.5 text-rose-400 shrink-0" />
                        )}
                        <span>{log.text}</span>
                      </span>
                      <span
                        className={`text-[10px] font-medium px-2 py-0.5 rounded ${
                          log.status === 'success'
                            ? 'bg-emerald-500/20 text-emerald-300'
                            : log.status === 'pending'
                            ? 'bg-indigo-500/20 text-indigo-300'
                            : 'bg-rose-500/20 text-rose-300'
                        }`}
                      >
                        {log.status === 'success' ? 'Selesai' : log.status === 'pending' ? 'Memproses...' : 'Dilewati'}
                      </span>
                    </div>
                  ))}
                </div>
              )}

              {/* Google Login Call-to-Action if user is not logged in */}
              {isDone && !currentUser && autoSyncToCloud && (
                <div className="p-4 rounded-xl bg-amber-500/10 border border-amber-500/30 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div>
                    <p className="text-xs font-bold text-amber-200 flex items-center gap-1.5">
                      <Cloud className="w-4 h-4 text-amber-400" />
                      Lanjutkan Sinkronisasi ke Cloud
                    </p>
                    <p className="text-[11px] text-slate-300 mt-0.5">
                      Data lokal apotek telah berhasil dimuat. Masuk akun Google untuk otomatis mengunggah snapshot ini ke Cloud Firestore &amp; Cloud SQL sekarang.
                    </p>
                  </div>
                  <button
                    onClick={handleLoginAndCompleteSync}
                    disabled={isProcessing}
                    className="px-4 py-2 rounded-xl text-xs font-bold bg-white text-slate-900 hover:bg-slate-100 transition shadow flex items-center justify-center gap-2 cursor-pointer shrink-0"
                  >
                    <LogIn className="w-3.5 h-3.5" />
                    <span>Masuk Google &amp; Sinkronkan</span>
                  </button>
                </div>
              )}
            </div>
          )}

          {/* Error Message */}
          {parseError && (
            <div className="p-3 rounded-xl bg-rose-500/15 border border-rose-500/30 text-rose-300 text-xs flex items-start gap-2.5">
              <AlertCircle className="w-4 h-4 text-rose-400 shrink-0 mt-0.5" />
              <div className="flex-1">
                <p className="font-semibold">Format Berkas Tidak Sesuai</p>
                <p className="mt-0.5 text-rose-200/80">{parseError}</p>
              </div>
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="px-5 py-3.5 bg-slate-900 border-t border-slate-800 flex items-center justify-between">
          <div className="text-[11px] text-slate-400 flex items-center gap-1.5">
            <Database className="w-3.5 h-3.5 text-indigo-400" />
            <span>Multi-Target Sync: IndexedDB + Firestore + Cloud SQL</span>
          </div>

          <div className="flex items-center gap-2">
            <button
              onClick={onClose}
              className="px-4 py-2 rounded-xl text-xs font-semibold bg-slate-800 hover:bg-slate-700 text-slate-200 transition cursor-pointer"
            >
              {isDone ? 'Tutup' : 'Batal'}
            </button>

            {parsedInfo && !isDone && (
              <button
                id="execute-restore-sync-btn"
                onClick={handleExecuteRestoreAndSync}
                disabled={isProcessing}
                className="px-5 py-2 rounded-xl text-xs font-bold bg-gradient-to-r from-indigo-600 to-indigo-500 hover:from-indigo-500 hover:to-indigo-400 text-white shadow-lg shadow-indigo-600/30 flex items-center gap-2 transition cursor-pointer disabled:opacity-50"
              >
                {isProcessing ? (
                  <>
                    <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                    <span>Menyinkronkan...</span>
                  </>
                ) : (
                  <>
                    <Sparkles className="w-3.5 h-3.5 text-amber-300" />
                    <span>Terapkan &amp; Auto-Sync Sekarang</span>
                  </>
                )}
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
