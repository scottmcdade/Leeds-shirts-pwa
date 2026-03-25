// Basic IndexedDB helpers
const DB_NAME = 'leedsShirtsDB';
const DB_VERSION = 1;

function openDB() {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = (e) => {
      const db = req.result;
      if (!db.objectStoreNames.contains('shirts')) {
        const store = db.createObjectStore('shirts', { keyPath: 'id' });
        store.createIndex('isOwned', 'isOwned', { unique: false });
        store.createIndex('season', 'season', { unique: false });
      }
      if (!db.objectStoreNames.contains('lookups')) {
        db.createObjectStore('lookups', { keyPath: 'id' }); // singleton: id='singleton'
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

async function withStore(storeName, mode, fn) {
  const db = await openDB();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(storeName, mode);
    const store = tx.objectStore(storeName);
    const result = fn(store);
    tx.oncomplete = () => resolve(result);
    tx.onerror = () => reject(tx.error);
  });
}

// Shirts CRUD
export async function listShirts() {
  return withStore('shirts', 'readonly', (store) => new Promise((resolve) => {
    const req = store.getAll();
    req.onsuccess = () => resolve(req.result || []);
  }));
}
export async function getShirt(id) {
  return withStore('shirts', 'readonly', (store) => store.get(id));
}
export async function saveShirt(shirt) {
  return withStore('shirts', 'readwrite', (store) => store.put(shirt));
}
export async function deleteShirt(id) {
  return withStore('shirts', 'readwrite', (store) => store.delete(id));
}

// Lookups (dynamic picklists)
const DEFAULTS = {
  manufacturers: ["Adidas","Kappa","Macron","Puma","Nike","Hummel","Admiral","Asics","Diadora","Umbro","Lotto","Score Draw (Retro)","Other…"],
  sponsors: ["Strongbow","Thistle Hotels","Packard Bell","Whyte & Mackay","NetFlights","Premier Farnell","Enterprise Insurance","32Red","SBOTOP","Clipper","Wish","Eleven Sports Media","No sponsor","Charity/Special","Other…"],
  sizes: ["S","M","L","XL","2XL","3XL","4XL","Player Issue (Slim)","Match Worn Cut","Other…"],
  locations: ["Wardrobe","Storage Box A","Storage Box B","Office Rail","Display Case","Other…"]
};

function makeSeasons() {
  const start = 1960;
  const now = new Date();
  const year = now.getFullYear();
  const month = now.getMonth() + 1; // 1-12
  const endYear = month >= 7 ? year + 1 : year; // current season end year
  const arr = [];
  for (let y = start; y < endYear; y++) {
    const next = ('' + ((y + 1) % 100)).padStart(2, '0');
    arr.push(`${y}–${next}`);
  }
  return arr.reverse();
}

export async function getLookups() {
  const seed = { id: 'singleton', manufacturers: [], sponsors: [], sizes: [], locations: [] };
  return await withStore('lookups', 'readwrite', (store) => new Promise((resolve) => {
    const get = store.get('singleton');
    get.onsuccess = () => {
      let data = get.result || seed;
      store.put(data); // ensure exists
      resolve({ seasons: makeSeasons(), defaults: DEFAULTS, user: data });
    };
  }));
}

function addUnique(arr, value) {
  const v = (value || '').trim();
  if (!v) return arr;
  if (arr.some(x => x.toLowerCase() === v.toLowerCase())) return arr;
  return [...arr, v].sort((a,b)=>a.localeCompare(b, undefined, {sensitivity:'base'}));
}

export async function learnPicklist(values) {
  const { manufacturer, sponsor, size, location } = values;
  return withStore('lookups', 'readwrite', (store) => new Promise((resolve) => {
    const get = store.get('singleton');
    get.onsuccess = () => {
      const data = get.result || { id:'singleton', manufacturers:[], sponsors:[], sizes:[], locations:[] };
      data.manufacturers = addUnique(data.manufacturers, manufacturer);
      data.sponsors      = addUnique(data.sponsors, sponsor);
      if (size) data.sizes = addUnique(data.sizes, size);
      if (location) data.locations = addUnique(data.locations, location);
      store.put(data);
      resolve(true);
    };
  }));
}

export async function updatePicklists(key, arr) {
  return withStore('lookups', 'readwrite', (store) => new Promise((resolve) => {
    const get = store.get('singleton');
    get.onsuccess = () => {
      const data = get.result || { id:'singleton', manufacturers:[], sponsors:[], sizes:[], locations:[] };
      data[key] = arr;
      store.put(data);
      resolve(true);
    };
  }));
}
