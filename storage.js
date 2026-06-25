// --- Fail-Safe Layer for Local Storage & State Flags ---

let memoryStorage = {};
let isLocalStorageAvailable = false;
let isDirty = false;

try {
  localStorage.setItem("__test", "1");
  localStorage.removeItem("__test");
  isLocalStorageAvailable = true;
} catch (e) {
  console.warn(
    "LocalStorage blocked or restricted. Cascading to runtime in-memory profile store.",
  );
}

const safeStorage = {
  getItem: (key) =>
    isLocalStorageAvailable
      ? localStorage.getItem(key)
      : memoryStorage[key] || null,
  setItem: (key, val) => {
    if (isLocalStorageAvailable) localStorage.setItem(key, val);
    else memoryStorage[key] = String(val);
  },
  removeItem: (key) => {
    if (isLocalStorageAvailable) localStorage.removeItem(key);
    else delete memoryStorage[key];
  },
  getAllKeysWithPrefix: (prefix) => {
    if (isLocalStorageAvailable) {
      let keys = [];
      for (let i = 0; i < localStorage.length; i++) {
        if (localStorage.key(i).startsWith(prefix))
          keys.push(localStorage.key(i));
      }
      return keys;
    }
    return Object.keys(memoryStorage).filter((k) => k.startsWith(prefix));
  },
};

const PREFIX = "logic_sim_prof_";
const DRAFT_KEY = "logic_sim_draft";
const ACTIVE_KEY = "logic_sim_active_idx";

function setDirtyState(dirty) {
  isDirty = dirty;
  const indicator = document.getElementById("unsaved-indicator");
  const activeId = safeStorage.getItem(ACTIVE_KEY) || "__draft";

  if (isDirty && activeId !== "__draft") {
    indicator.style.display = "inline";
  } else {
    indicator.style.display = "none";
  }
}
