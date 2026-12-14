const store = new Map();
export const kvs = { get: async (k) => store.get(k), set: async (k, v) => { store.set(k, v); } };
export default kvs;
