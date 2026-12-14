import * as baileysPkg from '@whiskeysockets/baileys';
import { WhatsAppAuth } from '../models/WhatsAppAuth.js';
import { getDatabaseStatus } from '../config/db.js';

const { proto, initAuthCreds, BufferJSON } = baileysPkg;

const keyLocks = new Map();

function withKeyLock(key, fn) {
  const prev = keyLocks.get(key) || Promise.resolve();
  const next = prev.then(fn, fn);
  keyLocks.set(
    key,
    next.catch(() => {})
  );
  return next;
}

function fixKey(raw) {
  return String(raw || '')
    .replace(/\//g, '__')
    .replace(/:/g, '-');
}

export async function hasMongoAuthCreds() {
  if (!getDatabaseStatus().connected) return false;
  const doc = await WhatsAppAuth.exists({ key: 'creds.json' });
  return Boolean(doc);
}

export async function clearMongoAuthState() {
  if (!getDatabaseStatus().connected) return;
  await WhatsAppAuth.deleteMany({});
}

/**
 * MongoDB Atlas-backed Baileys v7.x multi-device auth state.
 * Keeps Host WhatsApp linked across Render restarts, sleeps, and redeploys.
 */
export async function useMongoDBAuthState() {
  const writeData = (data, file) => {
    const key = fixKey(file);
    return withKeyLock(key, async () => {
      const serialized = JSON.stringify(data, BufferJSON.replacer);
      await WhatsAppAuth.findOneAndUpdate(
        { key },
        { $set: { data: serialized } },
        { upsert: true, new: true }
      );
    });
  };

  const readData = (file) => {
    const key = fixKey(file);
    return withKeyLock(key, async () => {
      try {
        const doc = await WhatsAppAuth.findOne({ key }).lean();
        if (!doc?.data) return null;
        return JSON.parse(doc.data, BufferJSON.reviver);
      } catch {
        return null;
      }
    });
  };

  const removeData = (file) => {
    const key = fixKey(file);
    return withKeyLock(key, async () => {
      try {
        await WhatsAppAuth.deleteOne({ key });
      } catch {
        // ignore missing keys
      }
    });
  };

  const creds = (await readData('creds.json')) || initAuthCreds();

  return {
    state: {
      creds,
      keys: {
        get: async (type, ids) => {
          const data = {};
          await Promise.all(
            ids.map(async (id) => {
              let value = await readData(`${type}-${id}.json`);
              if (type === 'app-state-sync-key' && value) {
                value = proto.Message.AppStateSyncKeyData.fromObject(value);
              }
              data[id] = value;
            })
          );
          return data;
        },
        set: async (data) => {
          const tasks = [];
          for (const category in data) {
            for (const id in data[category]) {
              const value = data[category][id];
              const file = `${category}-${id}.json`;
              tasks.push(value ? writeData(value, file) : removeData(file));
            }
          }
          await Promise.all(tasks);
        },
        clear: async () => {
          await WhatsAppAuth.deleteMany({ key: { $ne: 'creds.json' } });
        },
        list: async function* (type) {
          const prefix = `${fixKey(type)}-`;
          const docs = await WhatsAppAuth.find({
            key: { $regex: `^${prefix.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}` },
          }).lean();
          for (const doc of docs) {
            const rawId = doc.key.slice(prefix.length).replace(/\.json$/, '');
            let value = null;
            try {
              value = JSON.parse(doc.data, BufferJSON.reviver);
            } catch {
              value = null;
            }
            if (type === 'app-state-sync-key' && value) {
              value = proto.Message.AppStateSyncKeyData.fromObject(value);
            }
            if (value !== null && value !== undefined) {
              yield [rawId, value];
            }
          }
        },
        listIds: async function* (type) {
          const prefix = `${fixKey(type)}-`;
          const docs = await WhatsAppAuth.find({
            key: { $regex: `^${prefix.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}` },
          })
            .select('key')
            .lean();
          for (const doc of docs) {
            yield doc.key.slice(prefix.length).replace(/\.json$/, '');
          }
        },
      },
    },
    saveCreds: async () => {
      return writeData(creds, 'creds.json');
    },
  };
}
