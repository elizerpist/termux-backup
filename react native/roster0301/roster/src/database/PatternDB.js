import { getDatabase } from './initDB';
import { generateId } from '../utils/idGenerator';

export const PatternDB = {
  async getAllPatterns() {
    const db = getDatabase();

    const patternsResult = await db.execAsync([{
      sql: `SELECT id, name, type, is_yearly FROM patterns ORDER BY rowid ASC`,
      args: []
    }], false);
    const patterns = patternsResult[0].rows || [];

    // LEFT JOIN all four referenced tables to get display info per entry
    const entriesResult = await db.execAsync([{
      sql: `SELECT pe.id, pe.pattern_id, pe.entry_type, pe.reference_id,
                   pe.position, pe.is_active, pe.sort_order,
                   r.name as role_name, r.color_slot as role_color_slot, r.icon_slot as role_icon_slot,
                   s.name as skill_name, s.color_slot as skill_color_slot, s.icon_slot as skill_icon_slot,
                   ts.name as timeslot_name, ts.color_slot as timeslot_color_slot, ts.icon_slot as timeslot_icon_slot,
                   sh.name as shift_name, sh.color_slot as shift_color_slot, sh.icon_slot as shift_icon_slot
            FROM pattern_entries pe
            LEFT JOIN roles r ON pe.entry_type = 'role' AND pe.reference_id = r.id
            LEFT JOIN skills s ON pe.entry_type = 'skill' AND pe.reference_id = s.id
            LEFT JOIN timeslots ts ON pe.entry_type = 'timeslot' AND pe.reference_id = ts.id
            LEFT JOIN shifts sh ON pe.entry_type = 'shift' AND pe.reference_id = sh.id
            ORDER BY pe.sort_order ASC, pe.position ASC`,
      args: []
    }], false);
    const rawEntries = entriesResult[0].rows || [];

    // Resolve display_name and display_color_slot on JS side
    const entries = rawEntries.map(e => {
      let display_name, display_color_slot, display_icon_slot;
      switch (e.entry_type) {
        case 'role':
          display_name = e.role_name; display_color_slot = e.role_color_slot; display_icon_slot = e.role_icon_slot; break;
        case 'skill':
          display_name = e.skill_name; display_color_slot = e.skill_color_slot; display_icon_slot = e.skill_icon_slot; break;
        case 'timeslot':
          display_name = e.timeslot_name; display_color_slot = e.timeslot_color_slot; display_icon_slot = e.timeslot_icon_slot; break;
        case 'shift':
          display_name = e.shift_name; display_color_slot = e.shift_color_slot; display_icon_slot = e.shift_icon_slot; break;
        default:
          display_name = '?'; display_color_slot = 1; display_icon_slot = 1;
      }
      return { ...e, display_name, display_color_slot, display_icon_slot };
    });

    return patterns.map(pattern => ({
      ...pattern,
      entries: entries.filter(e => e.pattern_id === pattern.id)
    }));
  },

  async createPattern(name, type, isYearly) {
    const db = getDatabase();
    const id = generateId();
    await db.execAsync([{
      sql: `INSERT INTO patterns (id, name, type, is_yearly) VALUES (?, ?, ?, ?)`,
      args: [id, name, type, isYearly ? 1 : 0]
    }], false);
    return id;
  },

  async savePatternEntries(patternId, entries) {
    const db = getDatabase();
    await db.execAsync([{
      sql: `DELETE FROM pattern_entries WHERE pattern_id = ?`,
      args: [patternId]
    }], false);
    for (const entry of entries) {
      const id = generateId();
      await db.execAsync([{
        sql: `INSERT INTO pattern_entries (id, pattern_id, entry_type, reference_id, position, is_active, sort_order) VALUES (?, ?, ?, ?, ?, ?, ?)`,
        args: [id, patternId, entry.entry_type, entry.reference_id, entry.position, entry.is_active ? 1 : 0, entry.sort_order]
      }], false);
    }
  },

  async updatePattern(patternId, name, type, isYearly) {
    const db = getDatabase();
    await db.execAsync([{
      sql: `UPDATE patterns SET name = ?, type = ?, is_yearly = ? WHERE id = ?`,
      args: [name, type, isYearly ? 1 : 0, patternId]
    }], false);
  },

  async deletePattern(patternId) {
    const db = getDatabase();
    await db.execAsync([{
      sql: `DELETE FROM pattern_entries WHERE pattern_id = ?`,
      args: [patternId]
    }], false);
    await db.execAsync([{
      sql: `DELETE FROM patterns WHERE id = ?`,
      args: [patternId]
    }], false);
  },
};
