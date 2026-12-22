/**
 * Active-tab localStorage & sessionStorage access via chrome.scripting.executeScript.
 */

export async function readWebStorage(tabId, kind) {
  const [{ result }] = await chrome.scripting.executeScript({
    target: { tabId },
    args: [kind],
    func: (storageKind) => {
      const store = storageKind === 'sessionStorage' ? window.sessionStorage : window.localStorage;
      const items = [];
      for (let i = 0; i < store.length; i += 1) {
        const key = store.key(i);
        if (key !== null) {
          items.push({ key, value: store.getItem(key) ?? '' });
        }
      }
      return items.sort((a, b) => a.key.localeCompare(b.key, undefined, { sensitivity: 'base' }));
    },
  });
  return Array.isArray(result) ? result : [];
}

export async function setWebStorageItem(tabId, kind, key, value) {
  await chrome.scripting.executeScript({
    target: { tabId },
    args: [kind, String(key), String(value)],
    func: (storageKind, k, v) => {
      const store = storageKind === 'sessionStorage' ? window.sessionStorage : window.localStorage;
      store.setItem(k, v);
    },
  });
}

export async function removeWebStorageItem(tabId, kind, key) {
  await chrome.scripting.executeScript({
    target: { tabId },
    args: [kind, String(key)],
    func: (storageKind, k) => {
      const store = storageKind === 'sessionStorage' ? window.sessionStorage : window.localStorage;
      store.removeItem(k);
    },
  });
}

export async function clearWebStorage(tabId, kind) {
  await chrome.scripting.executeScript({
    target: { tabId },
    args: [kind],
    func: (storageKind) => {
      const store = storageKind === 'sessionStorage' ? window.sessionStorage : window.localStorage;
      store.clear();
    },
  });
}
