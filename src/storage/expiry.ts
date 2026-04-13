import { getDb, isConnected } from './mongo';

export async function purgeOldLogs(days: number): Promise<{ deleted: number }> {
  if (!isConnected() || !getDb()) {
    console.warn('[api-lens] Cannot purge logs, not connected to DB.');
    return { deleted: 0 };
  }
  const db = getDb()!;
  
  // To keep it simple, we query collections matching api_logs_* and delete old docs
  // A better implementation would drop old collections entirely, but deleting docs handles boundary cases.
  const collections = await db.listCollections({ name: /^api_logs_/ }).toArray();
  const cutoffDate = new Date();
  cutoffDate.setDate(cutoffDate.getDate() - days);

  let totalDeleted = 0;

  for (const collInfo of collections) {
    const collection = db.collection(collInfo.name);
    try {
      const result = await collection.deleteMany({ timestamp: { $lt: cutoffDate } });
      totalDeleted += result.deletedCount;
    } catch (e) {
      console.error(`[api-lens] Failed to delete old logs from ${collInfo.name}:`, e);
    }
  }

  return { deleted: totalDeleted };
}
