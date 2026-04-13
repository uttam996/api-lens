import { getDb, isConnected } from './mongo';
import { Filter, Document } from 'mongodb';

export interface LogPage {
  logs: Document[];
  total: number;
  page: number;
  limit: number;
}

export interface StatsObject {
  totalRequests: number;
  errorRate: number;
  avgResponseTime: number;
  slowestEndpoint: string | null;
  fastestEndpoint: string | null;
  mostCalledEndpoint: string | null;
  requestsPerMinute: { time: string; count: number }[];
}

export async function queryLogs(filters: Record<string, string | undefined>): Promise<LogPage> {
  if (!isConnected() || !getDb()) {
    return { logs: [], total: 0, page: 1, limit: 50 };
  }
  const db = getDb()!;
  
  const page = parseInt(filters.page || '1', 10);
  const limit = parseInt(filters.limit || '50', 10);
  const skip = (page - 1) * limit;

  // Build MongoDB filter query
  const query: Filter<Document> = {};
  
  if (filters.method) query['request.method'] = filters.method;
  if (filters.status) query['response.status_code'] = parseInt(filters.status, 10);
  if (filters.path) query['request.path'] = { $regex: filters.path, $options: 'i' };
  if (filters.userId) query['auth.user_id'] = filters.userId;
  if (filters.service) query['service'] = filters.service;
  
  // Generic search across common fields
  if (filters.search) {
    const searchRegex = { $regex: filters.search, $options: 'i' };
    query.$or = [
      { 'request.path': searchRegex },
      { 'auth.user_id': searchRegex },
      { 'request.ip': searchRegex },
      { 'service': searchRegex },
    ];
  }

  // Dynamic filters: any key starting with 'q.' is treated as a field path
  // E.g. q.request.user_agent=Mozilla -> query['request.user_agent'] = 'Mozilla'
  Object.keys(filters).forEach(key => {
    if (key.startsWith('q.')) {
      const fieldPath = key.substring(2);
      const value = filters[key];
      if (value) {
        // Try to parse as number if it looks like one
        if (/^\d+$/.test(value)) {
          query[fieldPath] = parseInt(value, 10);
        } else {
          query[fieldPath] = { $regex: value, $options: 'i' };
        }
      }
    }
  });
  
  if (filters.fromDate || filters.toDate) {
    query.timestamp = {};
    if (filters.fromDate) query.timestamp.$gte = new Date(filters.fromDate);
    if (filters.toDate) query.timestamp.$lte = new Date(filters.toDate);
  }

  // Find matching collections based on dates
  const collectionsRaw = await db.listCollections({ name: /^api_logs_/ }).toArray();
  
  // Categorize and filter collections
  const candidates: { name: string; latestPossible: Date }[] = [];
  const fromTime = filters.fromDate ? new Date(filters.fromDate).getTime() : 0;
  const toTime = filters.toDate ? new Date(filters.toDate).getTime() : Infinity;

  for (const collInfo of collectionsRaw) {
    const name = collInfo.name;
    let include = true;
    let latestPossible = new Date(8640000000000000); // Max date

    // Parse date-based partitions to filter/sort
    const dailyMatch = name.match(/^api_logs_(\d{4})_(\d{2})_(\d{2})$/);
    const monthlyMatch = name.match(/^api_logs_(\d{4})_(\d{2})$/);

    if (dailyMatch) {
      const year = parseInt(dailyMatch[1], 10);
      const month = parseInt(dailyMatch[2], 10) - 1;
      const day = parseInt(dailyMatch[3], 10);
      const start = Date.UTC(year, month, day);
      const end = Date.UTC(year, month, day + 1);
      if (end < fromTime || start > toTime) include = false;
      latestPossible = new Date(end);
    } else if (monthlyMatch) {
      const year = parseInt(monthlyMatch[1], 10);
      const month = parseInt(monthlyMatch[2], 10) - 1;
      const start = Date.UTC(year, month, 1);
      const end = Date.UTC(year, month + 1, 1);
      if (end < fromTime || start > toTime) include = false;
      latestPossible = new Date(end);
    }
    // Field-based partitions don't have dates in names, so we must include them

    if (include) {
      candidates.push({ name, latestPossible });
    }
  }

  // Sort candidates by latest possible timestamp (descending)
  candidates.sort((a, b) => b.latestPossible.getTime() - a.latestPossible.getTime());
  
  let allLogs: Document[] = [];
  let totalLogs = 0;

  for (const candidate of candidates) {
    const collection = db.collection(candidate.name);
    const count = await collection.countDocuments(query);
    if (count === 0) continue;
    
    totalLogs += count;
    
    // Always fetch potential matches to ensure correct sorting across collections.
    // We only stop querying more collections if the "earliest" log in our current 
    // allLogs is newer than the "latestPossible" of all remaining collections.
    if (allLogs.length < skip + limit || (allLogs.length > 0 && allLogs[allLogs.length - 1].timestamp < candidate.latestPossible)) {
      const docs = await collection.find(query)
        .sort({ timestamp: -1 })
        .limit(skip + limit)
        .toArray();
      allLogs = allLogs.concat(docs);
      
      // Re-sort and prune to keep memory usage sane
      allLogs.sort((a, b) => b.timestamp.getTime() - a.timestamp.getTime());
      if (allLogs.length > (skip + limit) * 2) {
        allLogs = allLogs.slice(0, (skip + limit) * 2);
      }
    }
  }

  const paginatedLogs = allLogs.slice(skip, skip + limit);
  return { logs: paginatedLogs, total: totalLogs, page, limit };
}

export async function getLogStats(filters: Record<string, string | undefined>): Promise<StatsObject> {
  if (!isConnected() || !getDb()) {
    return {
      totalRequests: 0,
      errorRate: 0,
      avgResponseTime: 0,
      slowestEndpoint: null,
      fastestEndpoint: null,
      mostCalledEndpoint: null,
      requestsPerMinute: []
    };
  }

  const from = filters.from ? new Date(filters.from) : undefined;
  const to = filters.to ? new Date(filters.to) : undefined;

  const db = getDb()!;
  const collectionsRaw = await db.listCollections({ name: /^api_logs_/ }).toArray();
  const collections = collectionsRaw.map(c => c.name);
  
  let totalReqs = 0;
  let errorReqs = 0;
  let totalTime = 0;
  const pathCounts: Record<string, number> = {};
  let slowest = { path: null as string | null, time: 0 };
  let fastest = { path: null as string | null, time: Infinity };
  
  const query: Filter<Document> = {};
  if (from || to) {
    query.timestamp = {};
    if (from) query.timestamp.$gte = from;
    if (to) query.timestamp.$lte = to;
  }
  
  if (filters.service) {
    query.service = filters.service;
  }

  let rpmData: { time: string; count: number }[] = [];
  
  for (const collName of collections) {
    const coll = db.collection(collName);
    
    // Aggregate RPM (Requests per minute for the last hour)
    const lastHour = new Date();
    lastHour.setHours(lastHour.getHours() - 1);
    
    const rpmAgg = await coll.aggregate([
      { $match: { ...query, timestamp: { $gte: lastHour } } },
      {
        $group: {
          _id: {
            $dateToString: { format: "%Y-%m-%d %H:%M", date: "$timestamp" }
          },
          count: { $sum: 1 }
        }
      },
      { $sort: { "_id": 1 } }
    ]).toArray();
    
    rpmData = rpmData.concat(rpmAgg.map((item: Document) => ({ time: item._id, count: item.count })));

    // Use aggregation for stats to avoid pulling all docs into memory
    const statsAgg = await coll.aggregate([
      { $match: query },
      {
        $group: {
          _id: null,
          totalCount: { $sum: 1 },
          errorCount: {
            $sum: { $cond: [{ $gte: ["$response.status_code", 400] }, 1, 0] }
          },
          totalResponseTime: { $sum: "$response.response_time_ms" },
          maxResponseTime: { $max: "$response.response_time_ms" },
          minResponseTime: { $min: { $cond: [{ $gt: ["$response.response_time_ms", 0] }, "$response.response_time_ms", 999999] } }
        }
      }
    ]).toArray();

    if (statsAgg.length > 0) {
      const s = statsAgg[0];
      totalReqs += s.totalCount;
      errorReqs += s.errorCount;
      totalTime += s.totalResponseTime;
      
      if (s.maxResponseTime > slowest.time) {
        // We still need to find which path was the slowest if we want that detail.
        // For efficiency, we can do a separate query or just skip it if it's too expensive.
        // Let's do a targeted find for the slowest one.
        const slowestDoc = await coll.find({ ...query, 'response.response_time_ms': s.maxResponseTime }).limit(1).project({ 'request.path': 1 }).next();
        if (slowestDoc) slowest = { path: slowestDoc.request.path, time: s.maxResponseTime };
      }
      if (s.minResponseTime < fastest.time) {
        const fastestDoc = await coll.find({ ...query, 'response.response_time_ms': s.minResponseTime }).limit(1).project({ 'request.path': 1 }).next();
        if (fastestDoc) fastest = { path: fastestDoc.request.path, time: s.minResponseTime };
      }
    }

    // Most called endpoint aggregation
    const pathAgg = await coll.aggregate([
      { $match: query },
      { $group: { _id: "$request.path", count: { $sum: 1 } } },
      { $sort: { count: -1 } },
      { $limit: 1 }
    ]).toArray();

    if (pathAgg.length > 0) {
      const p = pathAgg[0];
      if (p.count > (pathCounts[p._id] || 0)) {
        pathCounts[p._id] = p.count;
      }
    }
  }

  let mostCalled = null;
  let maxCount = 0;
  for (const [p, c] of Object.entries(pathCounts)) {
    if (c > maxCount) {
      maxCount = c;
      mostCalled = p;
    }
  }

  return {
    totalRequests: totalReqs,
    errorRate: totalReqs > 0 ? (errorReqs / totalReqs) * 100 : 0,
    avgResponseTime: totalReqs > 0 ? totalTime / totalReqs : 0,
    slowestEndpoint: slowest.path,
    fastestEndpoint: fastest.time === Infinity ? null : fastest.path,
    mostCalledEndpoint: mostCalled,
    requestsPerMinute: rpmData.sort((a, b) => a.time.localeCompare(b.time))
  };
}
