import { initializeApp, getApps } from 'firebase/app';
import {
  getAuth,
  GoogleAuthProvider,
  signInWithPopup,
  signOut,
  onAuthStateChanged,
  type User,
} from 'firebase/auth';
import {
  getFirestore,
  doc,
  getDoc,
  getDocFromServer,
  setDoc,
  deleteDoc,
  writeBatch,
  onSnapshot,
} from 'firebase/firestore';
import firebaseConfig from '../../firebase-applet-config.json';
import { AppStateData, LocalVaultFile } from '../types';

export enum OperationType {
  CREATE = 'create',
  UPDATE = 'update',
  DELETE = 'delete',
  LIST = 'list',
  GET = 'get',
  WRITE = 'write',
}

export interface FirestoreErrorInfo {
  error: string;
  operationType: OperationType;
  path: string | null;
  authInfo: {
    userId?: string | null;
    email?: string | null;
    emailVerified?: boolean | null;
    isAnonymous?: boolean | null;
    tenantId?: string | null;
    providerInfo?: {
      providerId?: string | null;
      email?: string | null;
    }[];
  };
}

export { onAuthStateChanged, type User };

// Initialize Firebase App
const app = getApps().length === 0 ? initializeApp(firebaseConfig) : getApps()[0];

// Critical: export db with specific firestoreDatabaseId
export const db = getFirestore(app, firebaseConfig.firestoreDatabaseId);
export const auth = getAuth(app);
export const googleProvider = new GoogleAuthProvider();

// Batas aman payloadJson per dokumen Firestore (rules max 900.000, Firestore doc max 1.048.576 bytes)
const MAX_SINGLE_DOC_BYTES = 700_000;
const CHUNK_STRING_SLICE_LIMIT = 550_000;

export function handleFirestoreError(error: unknown, operationType: OperationType, path: string | null): never {
  const errInfo: FirestoreErrorInfo = {
    error: error instanceof Error ? error.message : String(error),
    authInfo: {
      userId: auth.currentUser?.uid,
      email: auth.currentUser?.email,
      emailVerified: auth.currentUser?.emailVerified,
      isAnonymous: auth.currentUser?.isAnonymous,
      tenantId: auth.currentUser?.tenantId,
      providerInfo:
        auth.currentUser?.providerData?.map((provider) => ({
          providerId: provider.providerId,
          email: provider.email,
        })) || [],
    },
    operationType,
    path,
  };
  console.error('Firestore Error: ', JSON.stringify(errInfo));
  throw new Error(JSON.stringify(errInfo));
}

// Connection test on boot / modal open
export async function testConnection(): Promise<boolean> {
  if (typeof navigator !== 'undefined' && !navigator.onLine) {
    throw new Error('the client is offline');
  }
  try {
    await getDocFromServer(doc(db, 'test', 'connection'));
  } catch (error) {
    if (error instanceof Error && error.message.includes('the client is offline')) {
      console.error('Please check your Firebase configuration.');
      throw error;
    }
    // Missing/permission-denied on test/connection still confirms server reachability
  }
  return true;
}

function getUtf8ByteLength(str: string): number {
  return new TextEncoder().encode(str).length;
}

function uint8ArrayToBase64(bytes: Uint8Array): string {
  const chunkSize = 0x8000;
  const parts: string[] = [];
  for (let i = 0; i < bytes.length; i += chunkSize) {
    parts.push(String.fromCharCode(...bytes.subarray(i, i + chunkSize)));
  }
  return btoa(parts.join(''));
}

function base64ToUint8Array(b64: string): Uint8Array {
  const binary = atob(b64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}

export async function compressStringToGzipBase64(text: string): Promise<string | null> {
  if (typeof CompressionStream === 'undefined') return null;
  try {
    const stream = new Blob([text]).stream().pipeThrough(new CompressionStream('gzip'));
    const buffer = await new Response(stream).arrayBuffer();
    return uint8ArrayToBase64(new Uint8Array(buffer));
  } catch {
    return null;
  }
}

export async function decompressGzipBase64ToString(b64: string): Promise<string> {
  if (typeof DecompressionStream === 'undefined') {
    throw new Error('Peramban tidak mendukung dekompresi data cloud (DecompressionStream).');
  }
  const bytes = base64ToUint8Array(b64);
  const copy = new Uint8Array(bytes.byteLength);
  copy.set(bytes);
  const stream = new Blob([copy.buffer]).stream().pipeThrough(new DecompressionStream('gzip'));
  return await new Response(stream).text();
}

/**
 * Menghapus blob berat & rekursif (jsonData / dataBase64) dari vaultFiles sebelum diunggah ke Firestore.
 * Data operasional utama (masterList, priceList, history, rows, defekta, usulan, suppliers, settings) tetap 100% utuh.
 */
export function sanitizeAppStateForCloud(appState: AppStateData): AppStateData {
  const cleanVaultMeta: LocalVaultFile[] = (appState.vaultFiles || []).map((v) => ({
    id: v.id,
    name: v.name,
    size: v.size,
    type: v.type,
    timestamp: v.timestamp,
    category: v.category,
    itemCount: v.itemCount,
  }));

  return {
    ...appState,
    vaultFiles: cleanVaultMeta,
  };
}

/**
 * Mempertahankan arsip snapshot lokal (jsonData / dataBase64) saat memulihkan state dari Cloud
 * jika metadata berkas cocok atau hanya tersedia di perangkat lokal.
 */
export function mergeLocalVaultBlobsOnRestore(
  cloudState: AppStateData,
  localVaultFiles: LocalVaultFile[] = []
): AppStateData {
  if (!localVaultFiles || localVaultFiles.length === 0) return cloudState;

  const localMap = new Map<string, LocalVaultFile>();
  localVaultFiles.forEach((v) => localMap.set(v.id, v));

  const mergedVault = (cloudState.vaultFiles || []).map((cv) => {
    const lv = localMap.get(cv.id);
    if (lv && (!cv.jsonData && !cv.dataBase64)) {
      return {
        ...cv,
        jsonData: lv.jsonData,
        dataBase64: lv.dataBase64,
      };
    }
    return cv;
  });

  // Sertakan snapshot lokal lain yang belum tercatat di cloud
  const cloudIds = new Set(mergedVault.map((v) => v.id));
  localVaultFiles.forEach((lv) => {
    if (!cloudIds.has(lv.id) && (lv.jsonData || lv.dataBase64)) {
      mergedVault.push(lv);
    }
  });

  return {
    ...cloudState,
    vaultFiles: mergedVault,
  };
}

/**
 * Memecah string JSON/Base64 secara aman berdasarkan batas byte UTF-8 agar setiap dokumen
 * selalu berada di bawah batas 900.000 byte pada firestore.rules dan 1 MiB limit Firestore.
 */
export function splitStringIntoSafeChunks(input: string, maxCharsOrBytes = CHUNK_STRING_SLICE_LIMIT): string[] {
  const chunks: string[] = [];
  let cursor = 0;

  while (cursor < input.length) {
    let end = Math.min(cursor + maxCharsOrBytes, input.length);
    let slice = input.slice(cursor, end);

    // Jika mengandung karakter multi-byte UTF-8, perkecil slice hingga byte length <= maxCharsOrBytes
    while (getUtf8ByteLength(slice) > maxCharsOrBytes && end > cursor + 1) {
      const ratio = maxCharsOrBytes / getUtf8ByteLength(slice);
      end = Math.max(cursor + 1, cursor + Math.floor((end - cursor) * ratio * 0.95));
      slice = input.slice(cursor, end);
    }

    chunks.push(slice);
    cursor = end;
  }

  return chunks;
}

// Google Sign-in helper
export async function loginWithGoogle(): Promise<User> {
  let result;
  try {
    result = await signInWithPopup(auth, googleProvider);
  } catch (authErr: any) {
    if (authErr?.code === 'auth/popup-closed-by-user' || authErr?.code === 'auth/cancelled-popup-request') {
      throw new Error('Jendela masuk Google ditutup oleh pengguna.');
    }
    if (authErr?.code === 'auth/popup-blocked') {
      throw new Error('Popup peramban diblokir. Harap izinkan popup untuk masuk dengan Google.');
    }
    throw authErr;
  }

  // Sync / create user profile in Firestore
  if (result?.user) {
    const userRef = doc(db, 'users', result.user.uid);
    const userProfilePayload = {
      userId: result.user.uid,
      email: result.user.email || '',
      displayName: result.user.displayName || 'Pengguna Apotek',
      updatedAt: new Date().toISOString(),
    };
    try {
      await setDoc(userRef, userProfilePayload, { merge: true });
    } catch (firestoreErr) {
      handleFirestoreError(firestoreErr, OperationType.WRITE, `users/${result.user.uid}`);
    }
  }
  return result.user;
}

// Sign-out helper
export async function logoutFirebase(): Promise<void> {
  await signOut(auth);
}

// Cloud State Save Helper (otomatis sanitasi, kompresi gzip, dan chunking jika > 700 KB)
export async function saveAppStateToCloud(
  userId: string,
  appState: AppStateData,
  namaApotek?: string
): Promise<void> {
  const path = `users/${userId}/cloudState/current`;
  const updatedAt = new Date().toISOString();
  const safeApotekName = (namaApotek || appState.settings?.namaApotek || 'Apotek').slice(0, 250);

  try {
    const currentDocRef = doc(db, 'users', userId, 'cloudState', 'current');

    // Baca manifest lama jika ada agar sisa chunk lama dapat dibersihkan
    let previousChunkCount = 0;
    try {
      const existingSnap = await getDoc(currentDocRef);
      if (existingSnap.exists()) {
        const prevJson = existingSnap.data()?.payloadJson;
        if (typeof prevJson === 'string' && prevJson.includes('"__cloudManifest"')) {
          const prevParsed = JSON.parse(prevJson);
          if (prevParsed?.__cloudManifest && typeof prevParsed.chunkCount === 'number') {
            previousChunkCount = prevParsed.chunkCount;
          }
        }
      }
    } catch {
      // Abaikan kegagalan pra-baca manifest lama
    }

    const cloudSafeState = sanitizeAppStateForCloud(appState);
    const rawJson = JSON.stringify(cloudSafeState);
    const rawBytes = getUtf8ByteLength(rawJson);

    // Jalur 1: Data mentah muat dalam 1 dokumen (< 700 KB)
    if (rawBytes <= MAX_SINGLE_DOC_BYTES) {
      await setDoc(
        currentDocRef,
        {
          userId,
          namaApotek: safeApotekName,
          payloadJson: rawJson,
          updatedAt,
        },
        { merge: true }
      );
      await cleanupStaleChunks(userId, 0, previousChunkCount);
      return;
    }

    // Jalur 2: Kompresi Gzip agar muat dalam 1 dokumen
    const compressedB64 = await compressStringToGzipBase64(rawJson);
    if (compressedB64) {
      const singleCompressedEnvelope = JSON.stringify({
        __cloudFormat: 'v2',
        encoding: 'gzip-base64',
        rawBytes,
        json: compressedB64,
      });

      if (getUtf8ByteLength(singleCompressedEnvelope) <= MAX_SINGLE_DOC_BYTES) {
        await setDoc(
          currentDocRef,
          {
            userId,
            namaApotek: safeApotekName,
            payloadJson: singleCompressedEnvelope,
            updatedAt,
          },
          { merge: true }
        );
        await cleanupStaleChunks(userId, 0, previousChunkCount);
        return;
      }
    }

    // Jalur 3: Multi-Dokumen Chunking (untuk database sangat besar > 700 KB setelah kompresi)
    const dataToChunk = compressedB64 || rawJson;
    const encoding: 'gzip-base64' | 'raw' = compressedB64 ? 'gzip-base64' : 'raw';
    const slices = splitStringIntoSafeChunks(dataToChunk, CHUNK_STRING_SLICE_LIMIT);
    const syncId = `sync_${Date.now()}`;

    // Tulis semua chunk terlebih dahulu (batch max 400 operasi per batch)
    for (let start = 0; start < slices.length; start += 400) {
      const batch = writeBatch(db);
      const end = Math.min(start + 400, slices.length);
      for (let i = start; i < end; i++) {
        const chunkRef = doc(db, 'users', userId, 'cloudState', `chunk_${i}`);
        batch.set(chunkRef, {
          userId,
          namaApotek: safeApotekName,
          payloadJson: JSON.stringify({
            __cloudChunk: true,
            syncId,
            index: i,
            data: slices[i],
          }),
          updatedAt,
        });
      }
      await batch.commit();
    }

    // Tulis manifest ke dokumen current
    const manifestJson = JSON.stringify({
      __cloudManifest: true,
      version: 2,
      syncId,
      encoding,
      chunkCount: slices.length,
      rawBytes,
      updatedAt,
    });

    await setDoc(
      currentDocRef,
      {
        userId,
        namaApotek: safeApotekName,
        payloadJson: manifestJson,
        updatedAt,
      },
      { merge: true }
    );

    await cleanupStaleChunks(userId, slices.length, previousChunkCount);
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

async function cleanupStaleChunks(userId: string, activeCount: number, previousCount: number): Promise<void> {
  if (previousCount <= activeCount) return;
  try {
    for (let i = activeCount; i < previousCount; i++) {
      await deleteDoc(doc(db, 'users', userId, 'cloudState', `chunk_${i}`));
    }
  } catch {
    // Non-fatal cleanup
  }
}

async function decodeCloudPayloadJson(userId: string, payloadJson: string): Promise<AppStateData> {
  const parsed = JSON.parse(payloadJson);

  // Format v2 single compressed doc
  if (parsed && parsed.__cloudFormat === 'v2' && parsed.encoding === 'gzip-base64' && typeof parsed.json === 'string') {
    const decompressed = await decompressGzipBase64ToString(parsed.json);
    return JSON.parse(decompressed) as AppStateData;
  }

  // Format v2 multi-chunk manifest
  if (parsed && parsed.__cloudManifest === true && typeof parsed.chunkCount === 'number') {
    const chunkIndices = Array.from({ length: parsed.chunkCount }, (_, idx) => idx);
    const chunkSnaps = await Promise.all(
      chunkIndices.map((idx) => getDoc(doc(db, 'users', userId, 'cloudState', `chunk_${idx}`)))
    );

    const assembledParts: string[] = [];
    for (let i = 0; i < chunkSnaps.length; i++) {
      const snap = chunkSnaps[i];
      if (!snap.exists()) {
        throw new Error(`Bagian data cloud (chunk_${i}) tidak ditemukan.`);
      }
      const chunkRaw = snap.data()?.payloadJson;
      const chunkObj = JSON.parse(chunkRaw);
      if (parsed.syncId && chunkObj.syncId && chunkObj.syncId !== parsed.syncId) {
        throw new Error('Data cloud sedang dalam proses pembaruan. Silakan coba beberapa detik lagi.');
      }
      assembledParts.push(chunkObj.data || '');
    }

    const combined = assembledParts.join('');
    const finalJson =
      parsed.encoding === 'gzip-base64' ? await decompressGzipBase64ToString(combined) : combined;
    return JSON.parse(finalJson) as AppStateData;
  }

  // Format legacy plain JSON
  return parsed as AppStateData;
}

// Cloud State Load Helper
export async function loadAppStateFromCloud(userId: string): Promise<AppStateData | null> {
  const path = `users/${userId}/cloudState/current`;
  try {
    const docRef = doc(db, 'users', userId, 'cloudState', 'current');
    const snapshot = await getDoc(docRef);
    if (!snapshot.exists()) return null;
    const data = snapshot.data();
    if (data?.payloadJson) {
      return await decodeCloudPayloadJson(userId, data.payloadJson);
    }
    return null;
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, path);
  }
}

// Real-time Cloud State Listener
export function subscribeToCloudState(
  userId: string,
  onData: (state: AppStateData, updatedAt: string) => void,
  onError?: (err: Error) => void
): () => void {
  const path = `users/${userId}/cloudState/current`;
  const docRef = doc(db, 'users', userId, 'cloudState', 'current');
  const unsubscribe = onSnapshot(
    docRef,
    (snapshot) => {
      if (snapshot.exists()) {
        const data = snapshot.data();
        if (data?.payloadJson) {
          decodeCloudPayloadJson(userId, data.payloadJson)
            .then((parsed) => {
              onData(parsed, data.updatedAt || new Date().toISOString());
            })
            .catch((e) => {
              console.error('Failed to parse cloud payload json:', e);
            });
        }
      }
    },
    (error) => {
      try {
        handleFirestoreError(error, OperationType.GET, path);
      } catch (wrapped: any) {
        if (onError) onError(wrapped);
      }
    }
  );
  return unsubscribe;
}
