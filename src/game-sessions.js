// Persistent local game-session store for games against computer opponents.
// IndexedDB keeps multiple independent bot games. localStorage is a fallback
// for browsers or test environments where IndexedDB is unavailable.
(function () {
  const DB_NAME = 'openboard-bot-sessions';
  const DB_VERSION = 1;
  const STORE_NAME = 'sessions';
  const FALLBACK_KEY = 'openboard-bot-sessions-fallback-v1';
  let databasePromise = null;
  let useFallback = typeof indexedDB === 'undefined';

  function openDatabase() {
    if (useFallback) return Promise.reject(new Error('IndexedDB unavailable'));
    if (databasePromise) return databasePromise;
    databasePromise = new Promise((resolve, reject) => {
      const request = indexedDB.open(DB_NAME, DB_VERSION);
      request.onupgradeneeded = () => {
        const database = request.result;
        if (!database.objectStoreNames.contains(STORE_NAME)) {
          const store = database.createObjectStore(STORE_NAME, { keyPath: 'id' });
          store.createIndex('updatedAt', 'updatedAt');
        }
      };
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error || new Error('Could not open the bot game store.'));
    }).catch((error) => {
      useFallback = true;
      throw error;
    });
    return databasePromise;
  }

  function readFallback() {
    try {
      const parsed = JSON.parse(localStorage.getItem(FALLBACK_KEY) || '[]');
      return Array.isArray(parsed) ? parsed.filter((entry) => entry && typeof entry.id === 'string') : [];
    } catch {
      return [];
    }
  }

  function writeFallback(list) {
    try {
      localStorage.setItem(FALLBACK_KEY, JSON.stringify(list.slice(0, 80)));
    } catch (error) {
      console.error('Could not save local bot game sessions:', error);
    }
  }

  function runStore(mode, action) {
    return openDatabase().then((database) => new Promise((resolve, reject) => {
      const transaction = database.transaction(STORE_NAME, mode);
      const store = transaction.objectStore(STORE_NAME);
      let result;
      try {
        result = action(store);
      } catch (error) {
        reject(error);
        return;
      }
      transaction.oncomplete = () => resolve(result && typeof result === 'object' && 'result' in result ? result.result : result);
      transaction.onerror = () => reject(transaction.error || new Error('The bot game store transaction failed.'));
      transaction.onabort = () => reject(transaction.error || new Error('The bot game store transaction was aborted.'));
    }));
  }

  async function getAll() {
    if (!useFallback) {
      try {
        const sessions = await runStore('readonly', (store) => store.getAll());
        return Array.isArray(sessions) ? sessions : [];
      } catch (error) {
        useFallback = true;
        console.warn('IndexedDB is unavailable; using local storage for bot games.', error);
      }
    }
    return readFallback();
  }

  async function get(id) {
    if (!useFallback) {
      try {
        return await runStore('readonly', (store) => store.get(id));
      } catch (error) {
        useFallback = true;
      }
    }
    return readFallback().find((entry) => entry.id === id) || null;
  }

  async function put(session) {
    if (!session || typeof session.id !== 'string') throw new Error('A bot game session needs an ID.');
    if (!useFallback) {
      try {
        await runStore('readwrite', (store) => store.put(session));
        return session;
      } catch (error) {
        if (String(error?.name || '').includes('Quota')) throw error;
        useFallback = true;
        console.warn('IndexedDB save failed; using local storage for bot games.', error);
      }
    }
    const list = readFallback().filter((entry) => entry.id !== session.id);
    list.unshift(session);
    writeFallback(list);
    return session;
  }

  async function remove(id) {
    if (!useFallback) {
      try {
        await runStore('readwrite', (store) => store.delete(id));
        return;
      } catch (error) {
        useFallback = true;
      }
    }
    writeFallback(readFallback().filter((entry) => entry.id !== id));
  }

  window.OpenboardGameSessions = {
    getAll,
    get,
    put,
    remove,
    isPersistent: () => !useFallback,
  };
})();
