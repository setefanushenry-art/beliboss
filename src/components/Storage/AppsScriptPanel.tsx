import React, { useState } from 'react';
import {
  FileCode,
  Copy,
  Check,
  Download,
  CloudUpload,
  CloudDownload,
  BookOpen,
  Terminal,
  Link2,
  Sparkles,
} from 'lucide-react';
import { AppStateData } from '../../types';
import codeGsRaw from '../../../apps-script/Code.gs?raw';
import indexHtmlRaw from '../../../apps-script/Index.html?raw';
import manifestJsonRaw from '../../../apps-script/appsscript.json?raw';

interface AppsScriptPanelProps {
  appState: AppStateData;
  onUpdateAppState: (newState: AppStateData) => void;
  onShowToast: (msg: string, type?: 'success' | 'warning' | 'error' | 'info') => void;
  onOpenConfirmDialog: (title: string, message: string, onConfirm: () => void) => void;
}

type ScriptFileKey = 'Code.gs' | 'Index.html' | 'appsscript.json';

const SCRIPT_FILES: Array<{
  key: ScriptFileKey;
  label: string;
  desc: string;
  content: string;
  mimeType: string;
}> = [
  {
    key: 'Code.gs',
    label: 'Code.gs (Backend & Rumus Sheet)',
    desc: 'Logika server Apps Script, inisialisasi 11 tab Google Sheets, HNA/PPN/HPP, pemisahan sediaan, penalaran riwayat < hari ini, dan Webhook doGet/doPost.',
    content: codeGsRaw,
    mimeType: 'text/plain;charset=utf-8',
  },
  {
    key: 'Index.html',
    label: 'Index.html (Tampilan Web App)',
    desc: 'Antarmuka Web App HTML + Tailwind untuk dijalankan langsung di script.google.com lengkap dengan cetak Usulan & simpan Riwayat.',
    content: indexHtmlRaw,
    mimeType: 'text/html;charset=utf-8',
  },
  {
    key: 'appsscript.json',
    label: 'appsscript.json (Manifest Zona Waktu)',
    desc: 'Konfigurasi runtime V8 dan zona waktu lokal Asia/Jakarta agar batas tanggal < hari ini akurat.',
    content: manifestJsonRaw,
    mimeType: 'application/json;charset=utf-8',
  },
];

const APPS_SCRIPT_URL_STORAGE_KEY = 'beliboss_apps_script_webapp_url';

export const AppsScriptPanel: React.FC<AppsScriptPanelProps> = ({
  appState,
  onUpdateAppState,
  onShowToast,
  onOpenConfirmDialog,
}) => {
  const [selectedFile, setSelectedFile] = useState<ScriptFileKey>('Code.gs');
  const [copiedKey, setCopiedKey] = useState<ScriptFileKey | null>(null);
  const [webAppUrl, setWebAppUrl] = useState<string>(() => {
    try {
      return localStorage.getItem(APPS_SCRIPT_URL_STORAGE_KEY) || '';
    } catch {
      return '';
    }
  });
  const [isSyncing, setIsSyncing] = useState(false);

  const activeFile = SCRIPT_FILES.find((f) => f.key === selectedFile) || SCRIPT_FILES[0];

  const handleCopy = async (file: typeof SCRIPT_FILES[number]) => {
    try {
      await navigator.clipboard.writeText(file.content);
      setCopiedKey(file.key);
      onShowToast(`Kode ${file.key} berhasil disalin ke clipboard!`, 'success');
      setTimeout(() => setCopiedKey(null), 2500);
    } catch {
      onShowToast(`Gagal menyalin ${file.key}. Gunakan tombol Unduh Berkas.`, 'warning');
    }
  };

  const handleDownload = (file: typeof SCRIPT_FILES[number]) => {
    const blob = new Blob([file.content], { type: file.mimeType });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = file.key;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
    onShowToast(`Berkas ${file.key} berhasil diunduh.`, 'success');
  };

  const handleDownloadAll = () => {
    SCRIPT_FILES.forEach((f, idx) => {
      setTimeout(() => handleDownload(f), idx * 150);
    });
  };

  const handleSaveUrl = (val: string) => {
    setWebAppUrl(val);
    try {
      localStorage.setItem(APPS_SCRIPT_URL_STORAGE_KEY, val.trim());
    } catch {
      // Ignore storage quota errors
    }
  };

  const handlePushToAppsScript = async () => {
    const trimmed = webAppUrl.trim();
    if (!trimmed || !trimmed.startsWith('https://script.google.com/')) {
      onShowToast('Masukkan URL Web App Apps Script yang valid (https://script.google.com/macros/s/.../exec).', 'warning');
      return;
    }

    setIsSyncing(true);
    try {
      const response = await fetch(trimmed, {
        method: 'POST',
        headers: { 'Content-Type': 'text/plain;charset=utf-8' },
        body: JSON.stringify({
          action: 'syncAll',
          stateData: appState,
        }),
      });
      const result = await response.json();
      if (!result.success) {
        throw new Error(result.error || 'Respons Apps Script tidak berhasil.');
      }
      onShowToast('Seluruh data berhasil dikirim ke Google Sheets via Apps Script!', 'success');
    } catch (err: any) {
      onShowToast(`Gagal mengirim ke Apps Script: ${err?.message || 'Periksa akses deployment Web App (Anyone).'}`, 'error');
    } finally {
      setIsSyncing(false);
    }
  };

  const handlePullFromAppsScript = () => {
    const trimmed = webAppUrl.trim();
    if (!trimmed || !trimmed.startsWith('https://script.google.com/')) {
      onShowToast('Masukkan URL Web App Apps Script yang valid terlebih dahulu.', 'warning');
      return;
    }

    onOpenConfirmDialog(
      'Tarik Database dari Google Sheets (Apps Script)',
      'Data di browser saat ini akan diperbarui dengan data terbaru dari Google Spreadsheet Anda. Lanjutkan?',
      async () => {
        setIsSyncing(true);
        try {
          const separator = trimmed.includes('?') ? '&' : '?';
          const response = await fetch(`${trimmed}${separator}action=exportState`);
          const result = await response.json();
          if (!result.success || !result.data) {
            throw new Error(result.error || 'Data Google Sheets kosong atau tidak valid.');
          }
          onUpdateAppState({
            ...appState,
            ...result.data,
          });
          onShowToast('Database berhasil ditarik dari Google Sheets via Apps Script!', 'success');
        } catch (err: any) {
          onShowToast(`Gagal menarik data: ${err?.message || 'Pastikan deployment Web App aktif.'}`, 'error');
        } finally {
          setIsSyncing(false);
        }
      }
    );
  };

  return (
    <div className="space-y-4">
      {/* Header & Panduan Singkat */}
      <div className="bg-white/[0.04] backdrop-blur-2xl border border-white/10 rounded-3xl p-5 sm:p-6 shadow-2xl space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 border-b border-white/10">
          <div>
            <h3 className="text-sm sm:text-base font-bold text-white flex items-center gap-2">
              <FileCode className="w-4 h-4 text-emerald-400" />
              <span>Kode Script Google Apps Script (Google Sheets &amp; Web App)</span>
            </h3>
            <p className="text-xs text-slate-300 mt-1">
              Salin atau unduh paket script lengkap (<code className="text-emerald-300">Code.gs</code>, <code className="text-sky-300">Index.html</code>, <code className="text-amber-300">appsscript.json</code>) untuk menjalankan aplikasi ini langsung di Google Sheets &amp; Apps Script.
            </p>
          </div>
          <button
            type="button"
            onClick={handleDownloadAll}
            className="px-4 py-2 bg-emerald-600 hover:bg-emerald-500 text-white rounded-2xl text-xs font-bold flex items-center justify-center gap-1.5 shadow-lg shadow-emerald-600/25 transition cursor-pointer shrink-0"
          >
            <Download className="w-4 h-4" />
            <span>Unduh Semua Berkas (3 File)</span>
          </button>
        </div>

        {/* 4 Langkah Pemasangan */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5 text-xs">
          <div className="p-3 rounded-2xl bg-black/25 border border-white/10">
            <span className="text-emerald-400 font-bold block mb-1">1. Buka Apps Script</span>
            <p className="text-slate-300 leading-relaxed">
              Buat Google Spreadsheet baru &rarr; menu <strong>Ekstensi</strong> &rarr; <strong>Apps Script</strong>.
            </p>
          </div>
          <div className="p-3 rounded-2xl bg-black/25 border border-white/10">
            <span className="text-sky-400 font-bold block mb-1">2. Tempel Code.gs &amp; Index.html</span>
            <p className="text-slate-300 leading-relaxed">
              Ganti isi <strong>Code.gs</strong>, lalu klik tanda <strong>+ &rarr; HTML</strong> bernama <code className="text-white">Index</code> dan tempel <strong>Index.html</strong>.
            </p>
          </div>
          <div className="p-3 rounded-2xl bg-black/25 border border-white/10">
            <span className="text-amber-400 font-bold block mb-1">3. Inisialisasi Sheet</span>
            <p className="text-slate-300 leading-relaxed">
              Jalankan fungsi <code className="text-white">initializeSheets</code> (atau muat ulang Spreadsheet untuk membuka menu <strong>Beliboss Apotek</strong>).
            </p>
          </div>
          <div className="p-3 rounded-2xl bg-black/25 border border-white/10">
            <span className="text-indigo-400 font-bold block mb-1">4. Terapkan Web App</span>
            <p className="text-slate-300 leading-relaxed">
              Klik <strong>Terapkan &rarr; Deployment baru &rarr; Aplikasi Web</strong> (Akses: <em>Siapa saja</em>) untuk membuka aplikasi atau sinkronisasi.
            </p>
          </div>
        </div>
      </div>

      {/* Editor / Viewer Kode Script */}
      <div className="bg-white/[0.04] backdrop-blur-2xl border border-white/10 rounded-3xl p-5 sm:p-6 shadow-2xl space-y-4">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
          <div className="flex flex-wrap gap-2">
            {SCRIPT_FILES.map((file) => (
              <button
                key={file.key}
                type="button"
                onClick={() => setSelectedFile(file.key)}
                className={`px-3.5 py-2 rounded-xl text-xs font-bold border transition cursor-pointer flex items-center gap-1.5 ${
                  selectedFile === file.key
                    ? 'bg-indigo-600 text-white border-indigo-400 shadow-lg shadow-indigo-600/25'
                    : 'bg-white/5 text-slate-300 border-white/10 hover:bg-white/10'
                }`}
              >
                <Terminal className="w-3.5 h-3.5" />
                <span>{file.key}</span>
              </button>
            ))}
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => handleCopy(activeFile)}
              className="px-3.5 py-2 rounded-xl bg-amber-500/20 hover:bg-amber-500/30 text-amber-200 border border-amber-400/30 text-xs font-bold flex items-center gap-1.5 transition cursor-pointer"
            >
              {copiedKey === activeFile.key ? (
                <>
                  <Check className="w-3.5 h-3.5 text-emerald-400" />
                  <span>Tersalin</span>
                </>
              ) : (
                <>
                  <Copy className="w-3.5 h-3.5" />
                  <span>Salin {activeFile.key}</span>
                </>
              )}
            </button>
            <button
              type="button"
              onClick={() => handleDownload(activeFile)}
              className="px-3.5 py-2 rounded-xl bg-white/10 hover:bg-white/15 text-white border border-white/15 text-xs font-bold flex items-center gap-1.5 transition cursor-pointer"
            >
              <Download className="w-3.5 h-3.5" />
              <span>Unduh {activeFile.key}</span>
            </button>
          </div>
        </div>

        <div className="flex items-center gap-2 text-xs text-slate-300 bg-black/25 px-3.5 py-2 rounded-xl border border-white/5">
          <BookOpen className="w-3.5 h-3.5 text-indigo-400 shrink-0" />
          <span>{activeFile.desc}</span>
        </div>

        <pre className="w-full max-h-[420px] overflow-auto rounded-2xl bg-slate-950/90 border border-white/10 p-4 text-[11px] leading-relaxed font-mono text-emerald-200 select-all">
          <code>{activeFile.content}</code>
        </pre>
      </div>

      {/* Opsional: Jembatan Sinkronisasi Langsung ke Google Sheets via Web App URL */}
      <div className="bg-white/[0.04] backdrop-blur-2xl border border-white/10 rounded-3xl p-5 sm:p-6 shadow-2xl space-y-3">
        <div className="flex items-center gap-2 text-sm font-bold text-white">
          <Link2 className="w-4 h-4 text-sky-400" />
          <span>Sinkronisasi Langsung dengan Google Sheets (Opsional)</span>
        </div>
        <p className="text-xs text-slate-300">
          Jika Anda sudah men-deploy <code className="text-emerald-300">Code.gs</code> sebagai Web App, tempelkan URL <code className="text-sky-300">/exec</code> di bawah ini untuk mengirim atau menarik database secara langsung antara aplikasi ini dan Google Sheets Anda.
        </p>
        <div className="flex flex-col sm:flex-row gap-2.5">
          <input
            type="url"
            value={webAppUrl}
            onChange={(e) => handleSaveUrl(e.target.value)}
            placeholder="https://script.google.com/macros/s/AKfycb.../exec"
            className="flex-1 px-3.5 py-2.5 rounded-xl bg-black/30 border border-white/10 text-xs text-white font-mono focus:border-indigo-400 focus:outline-hidden"
          />
          <button
            type="button"
            disabled={isSyncing}
            onClick={handlePushToAppsScript}
            className="px-4 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-500 disabled:opacity-50 text-white text-xs font-bold flex items-center justify-center gap-1.5 transition cursor-pointer shrink-0"
          >
            <CloudUpload className="w-4 h-4" />
            <span>{isSyncing ? 'Memproses...' : 'Kirim ke Sheets'}</span>
          </button>
          <button
            type="button"
            disabled={isSyncing}
            onClick={handlePullFromAppsScript}
            className="px-4 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 disabled:opacity-50 text-white text-xs font-bold flex items-center justify-center gap-1.5 transition cursor-pointer shrink-0"
          >
            <CloudDownload className="w-4 h-4" />
            <span>Tarik dari Sheets</span>
          </button>
        </div>
        <div className="flex items-center gap-1.5 text-[11px] text-slate-400">
          <Sparkles className="w-3.5 h-3.5 text-amber-400 shrink-0" />
          <span>Rumus Spreadsheet siap pakai setelah terpasang: <code className="text-slate-200">=CEK_RIWAYAT_TERAKHIR(NamaObat, Kemasan)</code> dan <code className="text-slate-200">=CEK_PBF_TERMURAH(NamaObat, Kemasan)</code>.</span>
        </div>
      </div>
    </div>
  );
};
