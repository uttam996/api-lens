import { getDb, isConnected } from './mongo';
import { ApiLensAlertsConfig } from '../config/defaults';
import { uuidv7 } from 'uuidv7';

export interface DynamicAlert extends ApiLensAlertsConfig {
  _id: string;
  name: string;
  createdAt: string;
  updatedAt: string;
}

export async function getDynamicAlerts(): Promise<DynamicAlert[]> {
  if (!isConnected() || !getDb()) return [];
  const db = getDb()!;
  return await db.collection<DynamicAlert>('api_lens_alerts').find({}).toArray();
}

export async function saveDynamicAlert(alert: Partial<DynamicAlert>): Promise<string> {
  if (!isConnected() || !getDb()) throw new Error('Database not connected');
  const db = getDb()!;
  
  const id = alert._id || uuidv7();
  const now = new Date().toISOString();
  
  const doc: DynamicAlert = {
    ...alert as any,
    _id: id,
    updatedAt: now,
    createdAt: alert.createdAt || now
  };

  await db.collection('api_lens_alerts').updateOne(
    { _id: id as any },
    { $set: doc },
    { upsert: true }
  );
  
  return id;
}

export async function deleteDynamicAlert(id: string): Promise<void> {
  if (!isConnected() || !getDb()) throw new Error('Database not connected');
  const db = getDb()!;
  await db.collection('api_lens_alerts').deleteOne({ _id: id as any });
}
