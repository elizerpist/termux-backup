import { getDatabase } from './initDB';
import { generateId } from '../utils/idGenerator';

export const WorkerAvailabilityDB = {
  /**
   * Get all availability entries for a worker in a date range.
   * Returns { [dateStr]: 'vacation' | 'dayoff' | 'preferred' }
   */
  async getWorkerAvailability(workerId, startDate, endDate) {
    const db = getDatabase();
    const result = await db.execAsync([{
      sql: 'SELECT date, availability_type FROM worker_availability WHERE worker_id = ? AND date >= ? AND date <= ?',
      args: [workerId, startDate, endDate],
    }], false);
    const rows = result[0].rows || [];
    const map = {};
    for (const row of rows) {
      map[row.date] = row.availability_type;
    }
    return map;
  },

  /**
   * Toggle availability for a single date.
   * - Same type already exists → delete (toggle off)
   * - Different type or new → upsert
   * Returns the new type string or null if deleted.
   */
  async toggleAvailability(workerId, date, availabilityType) {
    const db = getDatabase();
    const existing = await db.execAsync([{
      sql: 'SELECT id, availability_type FROM worker_availability WHERE worker_id = ? AND date = ?',
      args: [workerId, date],
    }], false);
    const rows = existing[0].rows || [];

    if (rows.length > 0 && rows[0].availability_type === availabilityType) {
      // Same type: toggle off
      await db.execAsync([{
        sql: 'DELETE FROM worker_availability WHERE worker_id = ? AND date = ?',
        args: [workerId, date],
      }], false);
      return null;
    } else {
      // Upsert with new type
      const id = rows.length > 0 ? rows[0].id : generateId();
      await db.execAsync([{
        sql: 'INSERT OR REPLACE INTO worker_availability (id, worker_id, date, availability_type) VALUES (?, ?, ?, ?)',
        args: [id, workerId, date, availabilityType],
      }], false);
      return availabilityType;
    }
  },

  /**
   * Get availability for multiple workers in a month.
   * Returns { [workerId]: { [dateStr]: type } }
   */
  async getAvailabilityForMonth(workerIds, year, month) {
    if (!workerIds || workerIds.length === 0) return {};
    const db = getDatabase();
    const monthStr = String(month + 1).padStart(2, '0');
    const startDate = `${year}-${monthStr}-01`;
    const endDate = `${year}-${monthStr}-31`;
    const placeholders = workerIds.map(() => '?').join(',');
    const result = await db.execAsync([{
      sql: `SELECT worker_id, date, availability_type FROM worker_availability WHERE worker_id IN (${placeholders}) AND date >= ? AND date <= ?`,
      args: [...workerIds, startDate, endDate],
    }], false);
    const rows = result[0].rows || [];
    const map = {};
    for (const row of rows) {
      if (!map[row.worker_id]) map[row.worker_id] = {};
      map[row.worker_id][row.date] = row.availability_type;
    }
    return map;
  },
};
