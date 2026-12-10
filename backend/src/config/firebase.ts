import fs from 'node:fs';
import { cert, getApps, initializeApp, applicationDefault, type App } from 'firebase-admin/app';
import { getFirestore, type Firestore, type Query } from 'firebase-admin/firestore';
import { config } from './env.js';
import { DatabaseUnavailableError } from '../utils/errors.js';

export type WhereOp = '==' | '!=' | '<' | '<=' | '>' | '>=' | 'array-contains';

export interface QueryFilter {
  field: string;
  op: WhereOp;
  value: unknown;
}

export interface QueryOptions {
  filters?: QueryFilter[];
  orderBy?: { field: string; direction: 'asc' | 'desc' };
  limit?: number;
}

export interface DatabaseAdapter {
  readonly mode: 'firestore' | 'memory-test';
  isConnected(): boolean;
  setDisconnected(disconnected: boolean): void;
  healthCheck(): Promise<{ connected: boolean; mode: string; projectId: string; error?: string }>;
  getDoc<T extends Record<string, unknown>>(collection: string, id: string): Promise<(T & { id: string }) | null>;
  setDoc<T extends Record<string, unknown>>(collection: string, id: string, data: T): Promise<T & { id: string }>;
  updateDoc<T extends Record<string, unknown>>(
    collection: string,
    id: string,
    patch: Partial<T>
  ): Promise<(T & { id: string }) | null>;
  deleteDoc(collection: string, id: string): Promise<boolean>;
  queryDocs<T extends Record<string, unknown>>(
    collection: string,
    options?: QueryOptions
  ): Promise<Array<T & { id: string }>>;
  claimIdempotencyKey(key: string, metadata: Record<string, unknown>): Promise<{ claimed: boolean; existing?: Record<string, unknown> }>;
  deleteCollectionByField(collection: string, field: string, value: unknown): Promise<number>;
  clearAllForTests?(): void;
}

function compareValues(a: unknown, b: unknown): number {
  if (a === b) return 0;
  if (a === undefined || a === null) return -1;
  if (b === undefined || b === null) return 1;
  if (typeof a === 'number' && typeof b === 'number') return a - b;
  return String(a).localeCompare(String(b));
}

function matchesFilter(doc: Record<string, unknown>, filter: QueryFilter): boolean {
  const val = doc[filter.field];
  switch (filter.op) {
    case '==':
      return val === filter.value;
    case '!=':
      return val !== filter.value;
    case '<':
      return compareValues(val, filter.value) < 0;
    case '<=':
      return compareValues(val, filter.value) <= 0;
    case '>':
      return compareValues(val, filter.value) > 0;
    case '>=':
      return compareValues(val, filter.value) >= 0;
    case 'array-contains':
      return Array.isArray(val) && val.includes(filter.value);
    default:
      return false;
  }
}

export class InMemoryFirestoreAdapter implements DatabaseAdapter {
  public readonly mode = 'memory-test' as const;
  private collections = new Map<string, Map<string, Record<string, unknown>>>();
  private disconnected = false;

  public isConnected(): boolean {
    return !this.disconnected;
  }

  public setDisconnected(disconnected: boolean): void {
    this.disconnected = disconnected;
  }

  private assertConnected(): void {
    if (this.disconnected) {
      throw new DatabaseUnavailableError('Firebase Firestore connection is offline');
    }
  }

  private getCol(name: string): Map<string, Record<string, unknown>> {
    let col = this.collections.get(name);
    if (!col) {
      col = new Map();
      this.collections.set(name, col);
    }
    return col;
  }

  public async healthCheck(): Promise<{ connected: boolean; mode: string; projectId: string; error?: string }> {
    if (this.disconnected) {
      return {
        connected: false,
        mode: this.mode,
        projectId: config.firebase.projectId || 'memory-test',
        error: 'Database disconnected'
      };
    }
    return {
      connected: true,
      mode: this.mode,
      projectId: config.firebase.projectId || 'memory-test'
    };
  }

  public async getDoc<T extends Record<string, unknown>>(
    collection: string,
    id: string
  ): Promise<(T & { id: string }) | null> {
    this.assertConnected();
    const record = this.getCol(collection).get(id);
    if (!record) return null;
    return { ...(structuredClone(record) as T), id };
  }

  public async setDoc<T extends Record<string, unknown>>(
    collection: string,
    id: string,
    data: T
  ): Promise<T & { id: string }> {
    this.assertConnected();
    const copy = structuredClone(data) as Record<string, unknown>;
    delete copy.id;
    this.getCol(collection).set(id, copy);
    return { ...(structuredClone(copy) as T), id };
  }

  public async updateDoc<T extends Record<string, unknown>>(
    collection: string,
    id: string,
    patch: Partial<T>
  ): Promise<(T & { id: string }) | null> {
    this.assertConnected();
    const col = this.getCol(collection);
    const existing = col.get(id);
    if (!existing) return null;
    const merged = { ...existing, ...structuredClone(patch) } as Record<string, unknown>;
    delete merged.id;
    col.set(id, merged);
    return { ...(structuredClone(merged) as T), id };
  }

  public async deleteDoc(collection: string, id: string): Promise<boolean> {
    this.assertConnected();
    return this.getCol(collection).delete(id);
  }

  public async queryDocs<T extends Record<string, unknown>>(
    collection: string,
    options?: QueryOptions
  ): Promise<Array<T & { id: string }>> {
    this.assertConnected();
    const col = this.getCol(collection);
    let results: Array<T & { id: string }> = [];
    for (const [id, data] of col.entries()) {
      const full = { ...(structuredClone(data) as T), id };
      if (!options?.filters || options.filters.every((f) => matchesFilter(full, f))) {
        results.push(full);
      }
    }
    if (options?.orderBy) {
      const { field, direction } = options.orderBy;
      results.sort((a, b) => {
        const cmp = compareValues(a[field], b[field]);
        return direction === 'asc' ? cmp : -cmp;
      });
    }
    if (options?.limit && options.limit > 0) {
      results = results.slice(0, options.limit);
    }
    return results;
  }

  public async claimIdempotencyKey(
    key: string,
    metadata: Record<string, unknown>
  ): Promise<{ claimed: boolean; existing?: Record<string, unknown> }> {
    this.assertConnected();
    const col = this.getCol('idempotency_keys');
    const existing = col.get(key);
    if (existing) {
      return { claimed: false, existing: structuredClone(existing) };
    }
    col.set(key, { ...structuredClone(metadata), createdAt: new Date().toISOString() });
    return { claimed: true };
  }

  public async deleteCollectionByField(collection: string, field: string, value: unknown): Promise<number> {
    this.assertConnected();
    const col = this.getCol(collection);
    let count = 0;
    for (const [id, doc] of col.entries()) {
      if (doc[field] === value) {
        col.delete(id);
        count += 1;
      }
    }
    return count;
  }

  public clearAllForTests(): void {
    this.collections.clear();
    this.disconnected = false;
  }
}

export class FirebaseFirestoreAdapter implements DatabaseAdapter {
  public readonly mode = 'firestore' as const;
  private db: Firestore | null = null;
  private app: App | null = null;
  private disconnected = false;
  private initError: string | null = null;

  constructor() {
    this.initialize();
  }

  private initialize(): void {
    try {
      const existingApps = getApps();
      if (existingApps.length > 0 && existingApps[0]) {
        this.app = existingApps[0];
        this.db = getFirestore(this.app);
        return;
      }

      const fb = config.firebase;
      if (fb.serviceAccountPath && fs.existsSync(fb.serviceAccountPath)) {
        const raw = fs.readFileSync(fb.serviceAccountPath, 'utf8');
        const serviceAccount = JSON.parse(raw) as { project_id?: string };
        this.app = initializeApp({
          credential: cert(fb.serviceAccountPath),
          projectId: fb.projectId || serviceAccount.project_id,
          databaseURL: fb.databaseUrl || undefined
        });
      } else if (fb.projectId && fb.clientEmail && fb.privateKey) {
        this.app = initializeApp({
          credential: cert({
            projectId: fb.projectId,
            clientEmail: fb.clientEmail,
            privateKey: fb.privateKey
          }),
          projectId: fb.projectId,
          databaseURL: fb.databaseUrl || undefined
        });
      } else if (fb.emulatorHost && fb.projectId) {
        this.app = initializeApp({ projectId: fb.projectId });
      } else if (fb.projectId) {
        this.app = initializeApp({
          credential: applicationDefault(),
          projectId: fb.projectId
        });
      } else {
        this.initError =
          'Firebase credentials are not configured. Set FIREBASE_PROJECT_ID and service account credentials or FIRESTORE_EMULATOR_HOST.';
        this.disconnected = true;
        return;
      }

      this.db = getFirestore(this.app);
      this.db.settings({ ignoreUndefinedProperties: true });
    } catch (err) {
      this.initError = err instanceof Error ? err.message : 'Failed to initialize Firebase Admin SDK';
      this.disconnected = true;
    }
  }

  public isConnected(): boolean {
    return !this.disconnected && this.db !== null;
  }

  public setDisconnected(disconnected: boolean): void {
    this.disconnected = disconnected;
  }

  private getDb(): Firestore {
    if (this.disconnected || !this.db) {
      throw new DatabaseUnavailableError(this.initError ?? 'Firebase Firestore database is unavailable');
    }
    return this.db;
  }

  public async healthCheck(): Promise<{ connected: boolean; mode: string; projectId: string; error?: string }> {
    if (this.disconnected || !this.db) {
      return {
        connected: false,
        mode: this.mode,
        projectId: config.firebase.projectId || 'unconfigured',
        error: this.initError ?? 'Firestore disconnected'
      };
    }
    try {
      await this.db.collection('_health').doc('ping').get();
      return {
        connected: true,
        mode: this.mode,
        projectId: config.firebase.projectId
      };
    } catch (err) {
      return {
        connected: false,
        mode: this.mode,
        projectId: config.firebase.projectId,
        error: err instanceof Error ? err.message : 'Firestore connectivity check failed'
      };
    }
  }

  public async getDoc<T extends Record<string, unknown>>(
    collection: string,
    id: string
  ): Promise<(T & { id: string }) | null> {
    const db = this.getDb();
    try {
      const snap = await db.collection(collection).doc(id).get();
      if (!snap.exists) return null;
      return { ...(snap.data() as T), id: snap.id };
    } catch (err) {
      throw new DatabaseUnavailableError(err instanceof Error ? err.message : 'Firestore getDoc failed');
    }
  }

  public async setDoc<T extends Record<string, unknown>>(
    collection: string,
    id: string,
    data: T
  ): Promise<T & { id: string }> {
    const db = this.getDb();
    const payload = { ...data } as Record<string, unknown>;
    delete payload.id;
    try {
      await db.collection(collection).doc(id).set(payload);
      return { ...(payload as T), id };
    } catch (err) {
      throw new DatabaseUnavailableError(err instanceof Error ? err.message : 'Firestore setDoc failed');
    }
  }

  public async updateDoc<T extends Record<string, unknown>>(
    collection: string,
    id: string,
    patch: Partial<T>
  ): Promise<(T & { id: string }) | null> {
    const db = this.getDb();
    const ref = db.collection(collection).doc(id);
    const payload = { ...patch } as Record<string, unknown>;
    delete payload.id;
    try {
      const snap = await ref.get();
      if (!snap.exists) return null;
      await ref.update(payload);
      const updated = await ref.get();
      return { ...(updated.data() as T), id: updated.id };
    } catch (err) {
      throw new DatabaseUnavailableError(err instanceof Error ? err.message : 'Firestore updateDoc failed');
    }
  }

  public async deleteDoc(collection: string, id: string): Promise<boolean> {
    const db = this.getDb();
    try {
      const ref = db.collection(collection).doc(id);
      const snap = await ref.get();
      if (!snap.exists) return false;
      await ref.delete();
      return true;
    } catch (err) {
      throw new DatabaseUnavailableError(err instanceof Error ? err.message : 'Firestore deleteDoc failed');
    }
  }

  public async queryDocs<T extends Record<string, unknown>>(
    collection: string,
    options?: QueryOptions
  ): Promise<Array<T & { id: string }>> {
    const db = this.getDb();
    try {
      let query: Query = db.collection(collection);
      if (options?.filters) {
        for (const f of options.filters) {
          query = query.where(f.field, f.op, f.value);
        }
      }
      if (options?.orderBy) {
        query = query.orderBy(options.orderBy.field, options.orderBy.direction);
      }
      if (options?.limit && options.limit > 0) {
        query = query.limit(options.limit);
      }
      const snap = await query.get();
      return snap.docs.map((doc) => ({ ...(doc.data() as T), id: doc.id }));
    } catch (err) {
      throw new DatabaseUnavailableError(err instanceof Error ? err.message : 'Firestore queryDocs failed');
    }
  }

  public async claimIdempotencyKey(
    key: string,
    metadata: Record<string, unknown>
  ): Promise<{ claimed: boolean; existing?: Record<string, unknown> }> {
    const db = this.getDb();
    const ref = db.collection('idempotency_keys').doc(key);
    try {
      return await db.runTransaction(async (tx) => {
        const snap = await tx.get(ref);
        if (snap.exists) {
          return { claimed: false, existing: snap.data() as Record<string, unknown> };
        }
        tx.set(ref, { ...metadata, createdAt: new Date().toISOString() });
        return { claimed: true };
      });
    } catch (err) {
      throw new DatabaseUnavailableError(err instanceof Error ? err.message : 'Firestore transaction failed');
    }
  }

  public async deleteCollectionByField(collection: string, field: string, value: unknown): Promise<number> {
    const db = this.getDb();
    try {
      const snap = await db.collection(collection).where(field, '==', value).get();
      if (snap.empty) return 0;
      const batch = db.batch();
      snap.docs.forEach((doc) => batch.delete(doc.ref));
      await batch.commit();
      return snap.size;
    } catch (err) {
      throw new DatabaseUnavailableError(err instanceof Error ? err.message : 'Firestore batch delete failed');
    }
  }
}

let activeDb: DatabaseAdapter | null = null;

export function getDatabase(): DatabaseAdapter {
  if (!activeDb) {
    if (config.nodeEnv === 'test' || config.firebase.testMode === 'memory') {
      activeDb = new InMemoryFirestoreAdapter();
    } else {
      activeDb = new FirebaseFirestoreAdapter();
    }
  }
  return activeDb;
}

export function setDatabaseForTests(adapter: DatabaseAdapter): void {
  activeDb = adapter;
}
