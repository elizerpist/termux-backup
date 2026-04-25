import { getDatabase } from './initDB';
import { generateId } from '../utils/idGenerator';

export const ScheduleDB = {
  /**
   * Add a single role entry for a specific date.
   * sourceType: 'role' | 'skill' | 'timeslot' | 'shift'
   * sourceId: null for direct role drops, else the parent skill/timeslot/shift id
   * Skips if identical (date + role_id + source_type + source_id) already exists.
   */
  async addRoleEntry(date, roleId, sourceType = 'role', sourceId = null) {
    const db = getDatabase();
    const id = generateId();
    try {
      // Skip duplicate (same role from same source on same date)
      const existing = await db.execAsync([{
        sql: `SELECT COUNT(*) as cnt FROM schedule_entries WHERE date=? AND role_id=? AND source_type=? AND (source_id=? OR (source_id IS NULL AND ? IS NULL))`,
        args: [date, roleId, sourceType, sourceId, sourceId]
      }], false);
      if ((existing[0].rows[0]?.cnt || 0) > 0) return null;

      await db.execAsync([{
        sql: `INSERT INTO schedule_entries (id, date, role_id, source_type, source_id, worker_id) VALUES (?, ?, ?, ?, ?, NULL)`,
        args: [id, date, roleId, sourceType, sourceId]
      }], false);
      return id;
    } catch (error) {
      console.error('Error adding role entry:', error);
      throw error;
    }
  },

  /**
   * Add all roles belonging to a skill to a date.
   */
  async addSkillEntries(date, skillId) {
    const db = getDatabase();
    const result = await db.execAsync([{
      sql: `SELECT r.id as role_id FROM skill_roles sr JOIN roles r ON sr.role_id = r.id WHERE sr.skill_id = ?`,
      args: [skillId]
    }], false);
    const roles = result[0].rows || [];
    for (const row of roles) {
      await this.addRoleEntry(date, row.role_id, 'skill', skillId);
    }
  },

  /**
   * Add all roles belonging to a timeslot to a date.
   */
  async addTimeslotEntries(date, timeslotId) {
    const db = getDatabase();
    const result = await db.execAsync([{
      sql: `SELECT r.id as role_id FROM timeslot_roles tr JOIN roles r ON tr.role_id = r.id WHERE tr.timeslot_id = ?`,
      args: [timeslotId]
    }], false);
    const roles = result[0].rows || [];
    for (const row of roles) {
      await this.addRoleEntry(date, row.role_id, 'timeslot', timeslotId);
    }
  },

  /**
   * Add roles from a shift (from its skills + timeslots, deduplicated) to a date.
   */
  async addShiftEntries(date, shiftId) {
    const db = getDatabase();

    // Roles from shift's skills
    const skillRolesResult = await db.execAsync([{
      sql: `SELECT DISTINCT r.id as role_id
            FROM shift_skills ss
            JOIN skill_roles sr ON ss.skill_id = sr.skill_id
            JOIN roles r ON sr.role_id = r.id
            WHERE ss.shift_id = ?`,
      args: [shiftId]
    }], false);

    // Roles from shift's timeslots
    const tsRolesResult = await db.execAsync([{
      sql: `SELECT DISTINCT r.id as role_id
            FROM shift_timeslots st
            JOIN timeslot_roles tr ON st.timeslot_id = tr.timeslot_id
            JOIN roles r ON tr.role_id = r.id
            WHERE st.shift_id = ?`,
      args: [shiftId]
    }], false);

    // Deduplicate
    const seen = new Set();
    const allRoles = [...(skillRolesResult[0].rows || []), ...(tsRolesResult[0].rows || [])];
    for (const row of allRoles) {
      if (!seen.has(row.role_id)) {
        seen.add(row.role_id);
        await this.addRoleEntry(date, row.role_id, 'shift', shiftId);
      }
    }
  },

  /**
   * Get all entries for a month — JOINs roles (not skills) for display.
   */
  async getEntriesByMonth(year, month) {
    const db = getDatabase();
    const monthStr = String(month + 1).padStart(2, '0');
    const startDate = `${year}-${monthStr}-01`;
    const endDate = `${year}-${monthStr}-31`;

    try {
      const result = await db.execAsync([{
        sql: `SELECT
                se.id,
                se.date,
                se.role_id,
                se.source_type,
                se.source_id,
                se.worker_id,
                r.name as role_name,
                r.color_slot,
                r.icon_slot,
                r.start_time,
                r.end_time,
                w.name as worker_name,
                w.color_slot as worker_color_slot,
                w.icon_slot as worker_icon_slot
              FROM schedule_entries se
              JOIN roles r ON se.role_id = r.id
              LEFT JOIN workers w ON se.worker_id = w.id
              WHERE se.date >= ? AND se.date <= ?
              ORDER BY se.date ASC, se.created_at ASC`,
        args: [startDate, endDate]
      }], false);

      const entries = result[0].rows || [];
      const entriesByDate = {};
      entries.forEach(entry => {
        if (!entriesByDate[entry.date]) entriesByDate[entry.date] = [];
        entriesByDate[entry.date].push(entry);
      });
      return entriesByDate;
    } catch (error) {
      console.error('Error getting entries by month:', error);
      return {};
    }
  },

  async removeEntry(entryId) {
    const db = getDatabase();
    await db.execAsync([{
      sql: `DELETE FROM schedule_entries WHERE id = ?`,
      args: [entryId]
    }], false);
  },

  async removeRoleEntries(date, roleId) {
    const db = getDatabase();
    await db.execAsync([{
      sql: `DELETE FROM schedule_entries WHERE date = ? AND role_id = ?`,
      args: [date, roleId]
    }], false);
  },

  async removeOneEntry(date, roleId) {
    const db = getDatabase();
    const result = await db.execAsync([{
      sql: `SELECT id FROM schedule_entries WHERE date = ? AND role_id = ? ORDER BY created_at DESC LIMIT 1`,
      args: [date, roleId]
    }], false);
    const rows = result[0].rows || [];
    if (rows.length > 0) await this.removeEntry(rows[0].id);
  },

  /**
   * Retroactive sync: remove entries that came from a specific source and have a role
   * that was removed from that source (e.g., a skill lost one of its roles).
   */
  async removeEntriesBySourceAndRoles(sourceType, sourceId, roleIds) {
    if (!roleIds || roleIds.length === 0) return;
    const db = getDatabase();
    const placeholders = roleIds.map(() => '?').join(',');
    await db.execAsync([{
      sql: `DELETE FROM schedule_entries WHERE source_type = ? AND source_id = ? AND role_id IN (${placeholders})`,
      args: [sourceType, sourceId, ...roleIds]
    }], false);
  },

  async hasRoleEntry(date, roleId) {
    const db = getDatabase();
    const result = await db.execAsync([{
      sql: `SELECT COUNT(*) as count FROM schedule_entries WHERE date = ? AND role_id = ?`,
      args: [date, roleId]
    }], false);
    return (result[0].rows[0]?.count || 0) > 0;
  },

  async toggleEntry(date, roleId) {
    const exists = await this.hasRoleEntry(date, roleId);
    if (exists) {
      await this.removeRoleEntries(date, roleId);
      return 'removed';
    } else {
      await this.addRoleEntry(date, roleId, 'role', null);
      return 'added';
    }
  },

  async assignWorkerToEntry(entryId, workerId) {
    const db = getDatabase();
    await db.execAsync([{
      sql: `UPDATE schedule_entries SET worker_id = ? WHERE id = ?`,
      args: [workerId, entryId]
    }], false);
  },

  async removeWorkerFromEntry(entryId) {
    const db = getDatabase();
    await db.execAsync([{
      sql: `UPDATE schedule_entries SET worker_id = NULL WHERE id = ?`,
      args: [entryId]
    }], false);
  },

  /**
   * Get the current effective role IDs for a shift (from its skills + timeslots).
   * Used for retroactive sync: compute old set before saving, new set after.
   */
  async getEffectiveRoleIdsForShift(shiftId) {
    const db = getDatabase();
    const skillRolesResult = await db.execAsync([{
      sql: `SELECT DISTINCT r.id as role_id
            FROM shift_skills ss
            JOIN skill_roles sr ON ss.skill_id = sr.skill_id
            JOIN roles r ON sr.role_id = r.id
            WHERE ss.shift_id = ?`,
      args: [shiftId]
    }], false);
    const tsRolesResult = await db.execAsync([{
      sql: `SELECT DISTINCT r.id as role_id
            FROM shift_timeslots st
            JOIN timeslot_roles tr ON st.timeslot_id = tr.timeslot_id
            JOIN roles r ON tr.role_id = r.id
            WHERE st.shift_id = ?`,
      args: [shiftId]
    }], false);
    const all = [...(skillRolesResult[0].rows || []), ...(tsRolesResult[0].rows || [])];
    return [...new Set(all.map(r => r.role_id))];
  },

  async clearMonth(year, month) {
    const db = getDatabase();
    const monthStr = String(month + 1).padStart(2, '0');
    const prefix = `${year}-${monthStr}-%`;
    await db.execAsync([{
      sql: `DELETE FROM schedule_entries WHERE date LIKE ?`,
      args: [prefix]
    }], false);
  },
};
