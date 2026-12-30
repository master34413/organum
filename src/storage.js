import { tr } from './i18n.js';
import { migrateWorkspace } from './organizations.js';
import { cleanPins } from './pinned-links.js';

import { assignColors } from './space-colors.js';

const database = 'enlaces-local';
const store = 'library';
const key = 'main';
let connection;

function connect() {
  if (connection) return connection;
  connection = new Promise((resolve, reject) => {
    const request = indexedDB.open(database, 2);
    request.onupgradeneeded = () => {
      if (!request.result.objectStoreNames.contains(store)) request.result.createObjectStore(store);
      if (!request.result.objectStoreNames.contains('captureRequests')) request.result.createObjectStore('captureRequests');
    };
    request.onerror = () => reject(request.error);
    request.onsuccess = () => {
      request.result.onversionchange = () => {
        request.result.close();
        connection = undefined;
      };
      resolve(request.result);
    };
  }).catch((error) => {
    connection = undefined;
    throw error;
  });
  return connection;
}

export async function captureRequest(id, command) {
  const db = await connect();
  return new Promise((resolve, reject) => {
    const tx = db.transaction('captureRequests', command ? 'readwrite' : 'readonly');
    const requests = tx.objectStore('captureRequests'), read = requests.get(id);
    let record, failure;
    read.onsuccess = () => {
      record = read.result;
      if (!command) return;
      if (record && JSON.stringify(record.command) !== JSON.stringify(command)) {
        failure = new Error(tr("El identificador del guardado pertenece a otra solicitud.")); tx.abort(); return;
      }
      if (!record) { record = { command, status: 'pending', createdAt: Date.now() }; requests.put(record, id); }
    };
    tx.oncomplete = () => resolve(record);
    tx.onabort = () => reject(failure || tx.error);
  });
}

export async function commitCaptureRequest(id, apply, immediate) {
  // For one-shot captures, commit the receipt and library together. Never
  // persist a draft, source URLs, or the page contents in the request store.
  const fingerprint = immediate && Array.from(new Uint8Array(await crypto.subtle.digest(
    'SHA-256', new TextEncoder().encode(JSON.stringify(immediate))
  ))).join('-');
  const db = await connect();
  return new Promise((resolve, reject) => {
    const tx = db.transaction([store, 'captureRequests'], 'readwrite');
    const requests = tx.objectStore('captureRequests'), library = tx.objectStore(store);
    const read = requests.get(id);
    let result, failure;
    read.onsuccess = () => {
      const record = read.result ?? (immediate && {fingerprint, createdAt:Date.now()});
      if (record && fingerprint !== record.fingerprint) {
        failure = new Error(tr("El identificador del guardado pertenece a otra solicitud.")); tx.abort(); return;
      }
      if (!record) { failure = new Error(tr("No se encontró la solicitud. Vuelve a guardar.")); tx.abort(); return; }
      if (record.status === 'committed') { result = record.result; return; }
      const current = library.get(key);
      current.onsuccess = () => {
        try {
          const workspace = migrateWorkspace(current.result);
          result = apply(workspace, immediate ?? record.command);
          assignColors(workspace);
          workspace.organizations.forEach(cleanPins);
          workspace.revision = (workspace.revision || 0) + 1;
          library.put(workspace, key);
          requests.put({ ...record, command: record.command, status: 'committed', result, completedAt: Date.now() }, id);
        } catch (error) { failure = error; tx.abort(); }
      };
    };
    tx.oncomplete = () => resolve(result);
    tx.onabort = () => reject(failure || tx.error || new Error(tr("No se confirmó el guardado. Reintenta.")));
  });
}

export async function cleanCaptureRequests(protectedIds = [], prefix = '') {
  const db = await connect();
  const retained = new Set(protectedIds);
  return new Promise((resolve, reject) => {
    const tx = db.transaction('captureRequests', 'readwrite'), cursor = tx.objectStore('captureRequests').openCursor();
    cursor.onsuccess = () => { const entry = cursor.result; if (!entry) return;
      if (String(entry.key).startsWith(prefix) && !retained.has(entry.key) && entry.value.status === 'committed' && entry.value.completedAt < Date.now() - 7 * 86400000) entry.delete();
      entry.continue();
    };
    tx.oncomplete = resolve; tx.onabort = () => reject(tx.error);
  });
}

export async function readLibrary() {
  const db = await connect();
  return new Promise((resolve, reject) => {
    const transaction = db.transaction(store, 'readwrite');
    const objectStore = transaction.objectStore(store);
    const request = objectStore.get(key);
    let workspace;
    let failure;
    request.onsuccess = () => {
      try {
        const stored = request.result;
        workspace = migrateWorkspace(stored);
        if (assignColors(workspace) || workspace !== stored) objectStore.put(workspace, key);
      } catch (error) {
        failure = error;
        transaction.abort();
      }
    };
    transaction.oncomplete = () => resolve(workspace);
    transaction.onabort = () => reject(failure || transaction.error);
  });
}

export async function writeLibrary(change) {
  const db = await connect();
  return new Promise((resolve, reject) => {
    const transaction = db.transaction(store, 'readwrite');
    const objectStore = transaction.objectStore(store);
    const request = objectStore.get(key);
    let next;
    let failure;
    request.onsuccess = () => {
      try {
        const current = migrateWorkspace(request.result);
        next = change(current) || current;
        assignColors(next);
        next.organizations.forEach(cleanPins);
        next.revision = current.revision + 1;
        objectStore.put(next, key);
      } catch (error) {
        failure = error;
        transaction.abort();
      }
    };
    transaction.oncomplete = () => resolve(next);
    transaction.onabort = () => reject(failure || transaction.error || new Error(tr("La escritura no se completó.")));
  });
}
