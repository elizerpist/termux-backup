import { getDatabase } from './initDB';

export const DayColumnDB = {
  // Save column layout as array of {entryIds} per column.
  // columns = DayBreakdownModal column objects (each has .groups[].entries[].id)
  async saveLayout(dateStr, columns) {
    const db = getDatabase();
    const layout = columns.map(col => ({
      entryIds: col.groups.flatMap(g => g.entries.map(e => e.id)),
    }));
    await db.execAsync([{
      sql: `INSERT OR REPLACE INTO day_column_layouts (date, layout_json) VALUES (?, ?)`,
      args: [dateStr, JSON.stringify(layout)],
    }], false);
  },

  // Returns saved layout array [{entryIds:[...]}] or null if not found.
  async loadLayout(dateStr) {
    const db = getDatabase();
    const result = await db.execAsync([{
      sql: `SELECT layout_json FROM day_column_layouts WHERE date = ?`,
      args: [dateStr],
    }], true);
    const rows = result[0].rows || [];
    if (!rows.length) return null;
    try { return JSON.parse(rows[0].layout_json); } catch { return null; }
  },
};
