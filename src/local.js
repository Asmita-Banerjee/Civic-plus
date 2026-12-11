/* ============ Standalone mode (GitHub Pages or any static host) ============
   Outside the Claude artifact runtime there is no shared database, so CivicPulse runs as a
   self-contained demo: the same data API, stored in this browser's localStorage, preloaded with
   the labelled sample data. Nothing is sent to a server. */
const SEED_DATA = __SEED__;
const LOCAL_KEY = "civicpulse_demo_v1";
function makeLocalBackend() {
  const store = new Map();
  let saved = null; try { saved = JSON.parse(localStorage.getItem(LOCAL_KEY) || "null"); } catch {}
  for (const [k, v] of Object.entries(saved || SEED_DATA)) store.set(k, v);
  const subs = new Set();
  const persist = () => { try { localStorage.setItem(LOCAL_KEY, JSON.stringify(Object.fromEntries(store))); } catch (e) { throw { code: "quota_exceeded", message: "This browser's storage is full. Use fewer or smaller photos, or reset the demo data." }; } };
  const notify = () => subs.forEach((s) => setTimeout(s, 0));
  const parentOf = (p) => p.split("/").slice(0, -1).join("/");
  const meta = { fromCache: false, hasPendingWrites: false };
  const snapDoc = (p) => ({ id: p.split("/").pop(), exists: store.has(p), data: () => (store.has(p) ? JSON.parse(JSON.stringify(store.get(p))) : undefined), metadata: meta });
  const clone = (d) => JSON.parse(JSON.stringify(d));
  function query(path, ord, lim) {
    const build = () => {
      let docs = [...store.keys()].filter((k) => parentOf(k) === path).map(snapDoc);
      if (ord) docs.sort((a, b) => ((a.data()[ord[0]] ?? 0) > (b.data()[ord[0]] ?? 0) ? 1 : -1) * (ord[1] === "desc" ? -1 : 1));
      if (lim) docs = docs.slice(0, lim);
      return { docs, size: docs.length, empty: !docs.length, docChanges: () => [], metadata: meta };
    };
    return {
      where() { return query(path, ord, lim); }, orderBy(f, d) { return query(path, [f, d || "asc"], lim); }, limit(n) { return query(path, ord, n); },
      async get() { return build(); },
      onSnapshot(next) { const s = () => next(build()); subs.add(s); setTimeout(s, 0); return () => subs.delete(s); },
    };
  }
  function docRef(p) {
    return {
      id: p.split("/").pop(), path: p,
      async get() { return snapDoc(p); },
      async set(d) { if (JSON.stringify(d).length > 256 * 1024) throw { code: "invalid_argument", message: "Too large." }; const prev = store.get(p); store.set(p, clone(d)); try { persist(); } catch (e) { prev === undefined ? store.delete(p) : store.set(p, prev); throw e; } notify(); },
      async update(d) { if (!store.has(p)) throw { code: "invalid_argument", message: "Missing document." }; await this.set({ ...store.get(p), ...clone(d) }); },
      async delete() { store.delete(p); persist(); notify(); },
      onSnapshot(next) { const s = () => next(snapDoc(p)); subs.add(s); setTimeout(s, 0); return () => subs.delete(s); },
      collection(c) { return colRef(p + "/" + c); },
    };
  }
  function colRef(p) {
    const q = query(p);
    return Object.assign(q, { path: p, doc: (id) => docRef(p + "/" + (id || Math.random().toString(36).slice(2, 12))), async add(d) { const r = docRef(p + "/" + Math.random().toString(36).slice(2, 12)); await r.set(d); return r; } });
  }
  return { doc: docRef, collection: colRef };
}
const LOCAL_USER = {
  isOwner: () => true, canEdit: () => true, can: () => true,
  id: async () => "demo-user", me: async () => ({ id: "demo-user" }),
  profiles: async (ids) => Object.fromEntries(ids.map((i) => [i, { name: i === "demo-user" ? "You (demo)" : "" }])),
};
function resetLocalDemo() { try { localStorage.removeItem(LOCAL_KEY); sessionStorage.removeItem("cp_preview"); } catch {} location.hash = "home"; location.reload(); }
