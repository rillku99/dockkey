/** Firestore palsu dengan transaksi optimistik untuk pengujian kuota tanpa kredensial. */

export class FakeFieldValue {
  static serverTimestamp() {
    return { __serverTimestamp: true };
  }
}

function clone(value) {
  return value === undefined ? undefined : JSON.parse(JSON.stringify(value));
}

let sequence = 0;

export class FakeFirestore {
  constructor() {
    this.docs = new Map();
    this.versions = new Map();
  }

  collection(name) {
    const store = this;
    const makeRef = (id) => {
      const path = `${name}/${id ?? `auto-${++sequence}`}`;
      return {
        path,
        id: path.split("/").pop(),
        async get() {
          const data = store.docs.get(path);
          return { exists: data !== undefined, id: this.id, data: () => clone(data) };
        },
        async set(data, options = {}) {
          const current = store.docs.get(path) ?? {};
          const merged = options.merge ? { ...current, ...clone(data) } : clone(data);
          store.docs.set(path, merged);
          store.versions.set(path, (store.versions.get(path) ?? 0) + 1);
        },
        async update(data) {
          if (!store.docs.has(path)) throw new Error(`NOT_FOUND ${path}`);
          store.docs.set(path, { ...store.docs.get(path), ...clone(data) });
          store.versions.set(path, (store.versions.get(path) ?? 0) + 1);
        },
        async delete() {
          store.docs.delete(path);
          store.versions.set(path, (store.versions.get(path) ?? 0) + 1);
        }
      };
    };

    return {
      doc: makeRef,
      where(field, op, value) {
        const matches = [...store.docs.entries()]
          .filter(([path, data]) => path.startsWith(`${name}/`) && op === "==" && data?.[field] === value)
          .map(([path, data]) => makeRef(path.split("/").pop()));
        return {
          orderBy() {
            return {
              limit(max) {
                return {
                  async get() {
                    return { docs: matches.slice(0, max).map((ref) => ({
                      id: ref.id,
                      data: () => clone(store.docs.get(ref.path))
                    })) };
                  }
                };
              }
            };
          }
        };
      }
    };
  }

  async runTransaction(fn) {
    for (let attempt = 0; attempt < 8; attempt++) {
      const working = new Map(this.docs);
      const touched = new Map();
      const written = new Set();
      const track = (ref) => {
        touched.set(ref.path, this.versions.get(ref.path) ?? 0);
      };
      const tx = {
        async get(ref) {
          track(ref);
          const data = working.get(ref.path);
          return { exists: data !== undefined, id: ref.id, data: () => clone(data) };
        },
        set(ref, data, options = {}) {
          track(ref);
          written.add(ref.path);
          const current = working.get(ref.path) ?? {};
          working.set(ref.path, options.merge ? { ...current, ...clone(data) } : clone(data));
        },
        update(ref, data) {
          track(ref);
          written.add(ref.path);
          if (!working.has(ref.path)) throw new Error(`NOT_FOUND ${ref.path}`);
          working.set(ref.path, { ...working.get(ref.path), ...clone(data) });
        },
        delete(ref) {
          track(ref);
          written.add(ref.path);
          working.delete(ref.path);
        }
      };

      try {
        const result = await fn(tx);
        for (const [path, version] of touched) {
          if ((this.versions.get(path) ?? 0) !== version) {
            const error = new Error("TRANSACTION_CONFLICT");
            error.code = "ABORTED";
            throw error;
          }
        }
        for (const path of written) {
          if (working.has(path)) this.docs.set(path, working.get(path));
          else this.docs.delete(path);
          this.versions.set(path, (this.versions.get(path) ?? 0) + 1);
        }
        return result;
      } catch (error) {
        if (error?.code === "ABORTED") continue;
        throw error;
      }
    }
    throw new Error("TRANSACTION_RETRY_EXHAUSTED");
  }
}
