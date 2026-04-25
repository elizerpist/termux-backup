import { getDatabase } from './initDB';

export const ListColumnDB = {
  // Returns array of length `count` with full worker objects (id/name/color_slot/icon_slot/photo_uri) or null
  async loadColumns(count) {
    const db = getDatabase();
    const result = await db.execAsync([{
      sql: `SELECT lca.col_index, w.id, w.name, w.color_slot, w.icon_slot, w.photo_uri
            FROM list_column_assignments lca
            LEFT JOIN workers w ON w.id = lca.worker_id
            WHERE lca.col_index < ?`,
      args: [count],
    }], true);
    const arr = Array(count).fill(null);
    (result[0].rows || []).forEach(r => {
      if (r.col_index >= 0 && r.col_index < count && r.id) {
        arr[r.col_index] = {
          id: r.id,
          name: r.name,
          color_slot: r.color_slot,
          icon_slot: r.icon_slot,
          photo_uri: r.photo_uri || null,
        };
      }
    });
    return arr;
  },

  // Save a single column slot (workerId = null to clear)
  async saveColumn(colIndex, workerId) {
    const db = getDatabase();
    if (workerId === null || workerId === undefined) {
      await db.execAsync([{
        sql: `DELETE FROM list_column_assignments WHERE col_index = ?`,
        args: [colIndex],
      }], false);
    } else {
      await db.execAsync([{
        sql: `INSERT OR REPLACE INTO list_column_assignments (col_index, worker_id) VALUES (?, ?)`,
        args: [colIndex, workerId],
      }], false);
    }
  },
};
