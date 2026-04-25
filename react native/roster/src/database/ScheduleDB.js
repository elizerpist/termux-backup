import { getDatabase } from './initDB';
import { generateId } from '../utils/idGenerator';

export const ScheduleDB = {
  /**
   * Add a single role entry for a specific date.
   * sourceType: 'role' | 'skill' | 'timeslot' | 'shift'
   * sourceId: null for direct role drops, else the parent skill/timeslot/shift id
   * Skips if identical (date + role_id + source_type + source_id) already exists.
   */
  async addRoleEntry(date, roleId, sourceType = 'role', sourceId = null, parentShiftId = null) {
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
        sql: `INSERT INTO schedule_entries (id, date, role_id, source_type, source_id, parent_shift_id, worker_id) VALUES (?, ?, ?, ?, ?, ?, NULL)`,
        args: [id, date, roleId, sourceType, sourceId, parentShiftId]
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
  async addSkillEntries(date, skillId, parentShiftId = null) {
    const db = getDatabase();
    const result = await db.execAsync([{
      sql: `SELECT r.id as role_id FROM skill_roles sr JOIN roles r ON sr.role_id = r.id WHERE sr.skill_id = ?`,
      args: [skillId]
    }], false);
    const roles = result[0].rows || [];
    for (const row of roles) {
      await this.addRoleEntry(date, row.role_id, 'skill', skillId, parentShiftId);
    }
  },

  /**
   * Add all roles belonging to a timeslot to a date.
   */
  async addTimeslotEntries(date, timeslotId, parentShiftId = null) {
    const db = getDatabase();
    const result = await db.execAsync([{
      sql: `SELECT r.id as role_id FROM timeslot_roles tr JOIN roles r ON tr.role_id = r.id WHERE tr.timeslot_id = ?`,
      args: [timeslotId]
    }], false);
    const roles = result[0].rows || [];
    for (const row of roles) {
      await this.addRoleEntry(date, row.role_id, 'timeslot', timeslotId, parentShiftId);
    }
  },

  /**
   * Add roles from a shift to a date.
   * Adds per-skill and per-timeslot (not globally deduplicated) so that skill
   * affiliation is preserved in source_type/source_id — enabling correct grouping
   * in DayBreakdownModal. A role shared across multiple skills gets one entry per
   * skill (intentional: represents distinct positions per skill group).
   */
  async addShiftEntries(date, shiftId) {
    const db = getDatabase();

    // Per-skill: preserves skill affiliation, tagged with parent shift
    const skillsResult = await db.execAsync([{
      sql: `SELECT skill_id FROM shift_skills WHERE shift_id = ?`,
      args: [shiftId]
    }], false);
    for (const row of (skillsResult[0].rows || [])) {
      await this.addSkillEntries(date, row.skill_id, shiftId);
    }

    // Per-timeslot: preserves timeslot affiliation, tagged with parent shift
    const tsResult = await db.execAsync([{
      sql: `SELECT timeslot_id FROM shift_timeslots WHERE shift_id = ?`,
      args: [shiftId]
    }], false);
    for (const row of (tsResult[0].rows || [])) {
      await this.addTimeslotEntries(date, row.timeslot_id, shiftId);
    }

    // Direct shift_roles, tagged with parent shift
    try {
      const drResult = await db.execAsync([{
        sql: `SELECT role_id FROM shift_roles WHERE shift_id = ?`,
        args: [shiftId]
      }], false);
      for (const row of (drResult[0].rows || [])) {
        await this.addRoleEntry(date, row.role_id, 'shift', shiftId, shiftId);
      }
    } catch (e) { /* shift_roles may not exist on older DB instances */ }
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
                se.parent_shift_id,
                se.worker_id,
                r.name as role_name,
                r.color_slot,
                r.icon_slot,
                r.start_time,
                r.end_time,
                w.name as worker_name,
                w.color_slot as worker_color_slot,
                w.icon_slot as worker_icon_slot,
                w.photo_uri as worker_photo_uri,
                sh.name as shift_name,
                sk.name as skill_name,
                sk.color_slot as skill_color_slot,
                sh_par.name as parent_shift_name,
                sh_par.color_slot as parent_shift_color_slot
              FROM schedule_entries se
              JOIN roles r ON se.role_id = r.id
              LEFT JOIN workers w ON se.worker_id = w.id
              LEFT JOIN shifts sh ON se.source_type = 'shift' AND se.source_id = sh.id
              LEFT JOIN skills sk ON se.source_type = 'skill' AND se.source_id = sk.id
              LEFT JOIN shifts sh_par ON se.parent_shift_id = sh_par.id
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

  async removeShiftFromDate(date, shiftId) {
    const db = getDatabase();
    await db.execAsync([{
      sql: `DELETE FROM schedule_entries WHERE date = ? AND parent_shift_id = ?`,
      args: [date, shiftId]
    }], false);
  },

  async removeSkillFromDate(date, skillId) {
    const db = getDatabase();
    await db.execAsync([{
      sql: `DELETE FROM schedule_entries WHERE date = ? AND source_type = 'skill' AND source_id = ? AND parent_shift_id IS NULL`,
      args: [date, skillId]
    }], false);
  },

  async removeStandaloneRoleFromDate(date, roleId) {
    const db = getDatabase();
    await db.execAsync([{
      sql: `DELETE FROM schedule_entries WHERE date = ? AND role_id = ? AND parent_shift_id IS NULL AND source_type = 'role'`,
      args: [date, roleId]
    }], false);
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

  async setParentShift(entryId, shiftId) {
    const db = getDatabase();
    await db.execAsync([{
      sql: `UPDATE schedule_entries SET parent_shift_id = ? WHERE id = ?`,
      args: [shiftId, entryId]
    }], false);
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

  // Unassign all entries for a worker in a specific month (list view column removal)
  async unassignEntriesForWorkerInMonth(workerId, year, month) {
    const db = getDatabase();
    const prefix = `${year}-${String(month + 1).padStart(2, '0')}-`;
    await db.execAsync([{
      sql: `UPDATE schedule_entries SET worker_id = NULL WHERE worker_id = ? AND date LIKE ?`,
      args: [workerId, prefix + '%']
    }], false);
  },

  // Unassign all entries for a worker across all dates (system delete)
  async unassignAllForWorker(workerId) {
    const db = getDatabase();
    await db.execAsync([{
      sql: `UPDATE schedule_entries SET worker_id = NULL WHERE worker_id = ?`,
      args: [workerId]
    }], false);
  },

  async moveEntry(entryId, newDate, newWorkerId) {
    const db = getDatabase();
    await db.execAsync([{
      sql: `UPDATE schedule_entries SET date = ?, worker_id = ? WHERE id = ?`,
      args: [newDate, newWorkerId, entryId]
    }], false);
  },

  /**
   * For a list of role IDs, return which skill (if any) each role belongs to.
   * Returns array of { role_id, skill_id, skill_name, skill_color_slot }.
   * A role may belong to multiple skills — all mappings are returned.
   */
  async getRoleSkillMappings(roleIds) {
    if (!roleIds || roleIds.length === 0) return [];
    const db = getDatabase();
    const placeholders = roleIds.map(() => '?').join(',');
    const result = await db.execAsync([{
      sql: `SELECT sr.role_id, sr.skill_id, s.name as skill_name, s.color_slot as skill_color_slot
            FROM skill_roles sr
            JOIN skills s ON sr.skill_id = s.id
            WHERE sr.role_id IN (${placeholders})`,
      args: roleIds
    }], false);
    return result[0].rows || [];
  },

  /**
   * For a list of role IDs and a specific shift, return which skill (from that shift's skill set)
   * each role belongs to. This ensures roles are grouped under skills actually in the shift,
   * not under unrelated skills that happen to also contain the role.
   * Returns array of { role_id, skill_id, skill_name, skill_color_slot }.
   */
  async getRoleSkillMappingsForShift(roleIds, shiftId) {
    if (!roleIds || roleIds.length === 0 || !shiftId) return [];
    const db = getDatabase();
    const placeholders = roleIds.map(() => '?').join(',');
    try {
      const result = await db.execAsync([{
        sql: `SELECT DISTINCT sr.role_id, sr.skill_id, s.name as skill_name, s.color_slot as skill_color_slot
              FROM skill_roles sr
              JOIN skills s ON sr.skill_id = s.id
              JOIN shift_skills ss ON ss.skill_id = sr.skill_id AND ss.shift_id = ?
              WHERE sr.role_id IN (${placeholders})`,
        args: [shiftId, ...roleIds]
      }], false);
      return result[0].rows || [];
    } catch (e) {
      return [];
    }
  },

  /**
   * Get role IDs for a skill.
   */
  async getRoleIdsForSkill(skillId) {
    const db = getDatabase();
    const result = await db.execAsync([{
      sql: `SELECT role_id FROM skill_roles WHERE skill_id = ?`,
      args: [skillId]
    }], false);
    return (result[0].rows || []).map(r => r.role_id);
  },

  /**
   * Get role IDs for a timeslot.
   */
  async getRoleIdsForTimeslot(timeslotId) {
    const db = getDatabase();
    const result = await db.execAsync([{
      sql: `SELECT role_id FROM timeslot_roles WHERE timeslot_id = ?`,
      args: [timeslotId]
    }], false);
    return (result[0].rows || []).map(r => r.role_id);
  },

  /**
   * Get all (role_id, skill_id) tuples for a shift via its skills.
   * Used by applyPatternToMonth to preserve skill affiliation.
   */
  async getSkillRoleTuplesForShift(shiftId) {
    const db = getDatabase();
    const result = await db.execAsync([{
      sql: `SELECT sr.role_id, ss.skill_id
            FROM shift_skills ss
            JOIN skill_roles sr ON ss.skill_id = sr.skill_id
            WHERE ss.shift_id = ?`,
      args: [shiftId]
    }], false);
    return result[0].rows || [];
  },

  /**
   * Get all (role_id, timeslot_id) tuples for a shift via its timeslots.
   * Used by applyPatternToMonth to preserve timeslot affiliation.
   */
  async getTimeslotRoleTuplesForShift(shiftId) {
    const db = getDatabase();
    const result = await db.execAsync([{
      sql: `SELECT tr.role_id, st.timeslot_id
            FROM shift_timeslots st
            JOIN timeslot_roles tr ON st.timeslot_id = tr.timeslot_id
            WHERE st.shift_id = ?`,
      args: [shiftId]
    }], false);
    return result[0].rows || [];
  },

  /**
   * Get role IDs directly assigned to a shift (via shift_roles table).
   * Used by applyPatternToMonth for source_type='shift' entries.
   */
  async getDirectShiftRoleIds(shiftId) {
    const db = getDatabase();
    try {
      const result = await db.execAsync([{
        sql: `SELECT role_id FROM shift_roles WHERE shift_id = ?`,
        args: [shiftId]
      }], false);
      return (result[0].rows || []).map(r => r.role_id);
    } catch (e) {
      return [];
    }
  },

  /**
   * Batch insert role entries, skipping duplicates with a single SELECT.
   * entries: [{date, roleId, sourceType, sourceId}]
   */
  async addRoleEntriesBatch(entries) {
    if (!entries || entries.length === 0) return;
    const db = getDatabase();

    // Single query to check existing duplicates for all affected dates
    const dates = [...new Set(entries.map(e => e.date))];
    const placeholders = dates.map(() => '?').join(',');
    const existingResult = await db.execAsync([{
      sql: `SELECT date, role_id, source_type, COALESCE(source_id, '__null__') as sid FROM schedule_entries WHERE date IN (${placeholders})`,
      args: dates
    }], false);

    const existing = new Set(
      (existingResult[0].rows || []).map(r => `${r.date}|${r.role_id}|${r.source_type}|${r.sid}`)
    );

    const toInsert = entries.filter(e => {
      const sid = e.sourceId ?? '__null__';
      return !existing.has(`${e.date}|${e.roleId}|${e.sourceType}|${sid}`);
    });

    if (toInsert.length === 0) return;

    // Insert all new entries in one execAsync call
    await db.execAsync(
      toInsert.map(e => ({
        sql: `INSERT INTO schedule_entries (id, date, role_id, source_type, source_id, worker_id) VALUES (?, ?, ?, ?, ?, NULL)`,
        args: [generateId(), e.date, e.roleId, e.sourceType, e.sourceId],
      })),
      false
    );
  },

  /**
   * Get the current effective role IDs for a shift (from its skills + timeslots + direct shift_roles).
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
    let directRoles = [];
    try {
      const drResult = await db.execAsync([{
        sql: `SELECT r.id as role_id FROM shift_roles sr JOIN roles r ON sr.role_id = r.id WHERE sr.shift_id = ?`,
        args: [shiftId]
      }], false);
      directRoles = drResult[0].rows || [];
    } catch (e) {}
    const all = [...(skillRolesResult[0].rows || []), ...(tsRolesResult[0].rows || []), ...directRoles];
    return [...new Set(all.map(r => r.role_id))];
  },

  /**
   * Update source_type and source_id for a single schedule entry.
   * Used when dragging a role into a skill group or when creating an ad-hoc group.
   */
  async setEntrySource(entryId, sourceType, sourceId) {
    const db = getDatabase();
    await db.execAsync([{
      sql: `UPDATE schedule_entries SET source_type = ?, source_id = ? WHERE id = ?`,
      args: [sourceType, sourceId, entryId]
    }], false);
  },

  /**
   * Create a new skill record for ad-hoc day grouping (when two solos are merged in DayBreakdownModal).
   * Also inserts all provided roleIds into skill_roles.
   * Returns the new skill id.
   */
  async createAdHocSkillGroup(name, colorSlot, startTime, endTime, roleIds) {
    const db = getDatabase();
    const id = generateId();
    await db.execAsync([{
      sql: `INSERT INTO skills (id, name, start_time, end_time, color_slot, icon_slot) VALUES (?, ?, ?, ?, ?, 0)`,
      args: [id, name || 'Csoport', startTime || '08:00', endTime || '16:00', colorSlot ?? 0]
    }], false);
    for (const roleId of roleIds) {
      try {
        await db.execAsync([{
          sql: `INSERT OR IGNORE INTO skill_roles (skill_id, role_id) VALUES (?, ?)`,
          args: [id, roleId]
        }], false);
      } catch (_) {}
    }
    return id;
  },

  /**
   * Add a role to an existing skill (INSERT OR IGNORE to skip duplicates).
   */
  async addRoleToSkill(skillId, roleId) {
    const db = getDatabase();
    try {
      await db.execAsync([{
        sql: `INSERT OR IGNORE INTO skill_roles (skill_id, role_id) VALUES (?, ?)`,
        args: [skillId, roleId]
      }], false);
    } catch (_) {}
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

  /**
   * Get unassigned entries (worker_id IS NULL) for a specific date, with role info.
   */
  async getUnassignedEntriesForDate(date) {
    const db = getDatabase();
    const result = await db.execAsync([{
      sql: `SELECT se.id, se.date, se.role_id, r.name as role_name,
                   r.start_time, r.end_time, r.color_slot
            FROM schedule_entries se
            JOIN roles r ON se.role_id = r.id
            WHERE se.date = ? AND se.worker_id IS NULL
            ORDER BY r.start_time ASC`,
      args: [date]
    }], false);
    return result[0].rows || [];
  },

  /**
   * Get unassigned entries (worker_id IS NULL) for a full month, with role info.
   * month is 0-indexed.
   */
  async getUnassignedEntriesForMonth(year, month) {
    const db = getDatabase();
    const monthStr = String(month + 1).padStart(2, '0');
    const startDate = `${year}-${monthStr}-01`;
    const endDate = `${year}-${monthStr}-31`;
    const result = await db.execAsync([{
      sql: `SELECT se.id, se.date, se.role_id, r.name as role_name,
                   r.start_time, r.end_time, r.color_slot
            FROM schedule_entries se
            JOIN roles r ON se.role_id = r.id
            WHERE se.date >= ? AND se.date <= ? AND se.worker_id IS NULL
            ORDER BY se.date ASC, r.start_time ASC`,
      args: [startDate, endDate]
    }], false);
    return result[0].rows || [];
  },

  /**
   * Get all entries for a specific date — flat array with role + worker info.
   */
  async getEntriesForDate(dateStr) {
    const db = getDatabase();
    try {
      const result = await db.execAsync([{
        sql: `SELECT
                se.id,
                se.date,
                se.role_id,
                se.source_type,
                se.source_id,
                se.parent_shift_id,
                se.worker_id,
                r.name as role_name,
                r.color_slot,
                r.icon_slot,
                r.start_time,
                r.end_time,
                w.name as worker_name,
                w.color_slot as worker_color_slot,
                w.icon_slot as worker_icon_slot,
                w.photo_uri as worker_photo_uri,
                sh.name as shift_name,
                sk.name as skill_name,
                sk.color_slot as skill_color_slot,
                sh_par.name as parent_shift_name,
                sh_par.color_slot as parent_shift_color_slot
              FROM schedule_entries se
              JOIN roles r ON se.role_id = r.id
              LEFT JOIN workers w ON se.worker_id = w.id
              LEFT JOIN shifts sh ON se.source_type = 'shift' AND se.source_id = sh.id
              LEFT JOIN skills sk ON se.source_type = 'skill' AND se.source_id = sk.id
              LEFT JOIN shifts sh_par ON se.parent_shift_id = sh_par.id
              WHERE se.date = ?
              ORDER BY r.start_time ASC, se.created_at ASC`,
        args: [dateStr]
      }], false);
      return result[0].rows || [];
    } catch (error) {
      console.error('Error getting entries for date:', error);
      return [];
    }
  },

  /**
   * Get total assigned minutes for a worker in a given month (0-indexed month).
   * Used for "least hours" rotation mode. Overnight-aware.
   */
  async getWorkerMonthMinutes(workerId, year, month) {
    const db = getDatabase();
    const monthStr = String(month + 1).padStart(2, '0');
    const startDate = `${year}-${monthStr}-01`;
    const endDate = `${year}-${monthStr}-31`;
    const result = await db.execAsync([{
      sql: `SELECT r.start_time, r.end_time
            FROM schedule_entries se
            JOIN roles r ON se.role_id = r.id
            WHERE se.worker_id = ? AND se.date >= ? AND se.date <= ?`,
      args: [workerId, startDate, endDate]
    }], false);
    const rows = result[0].rows || [];
    let totalMinutes = 0;
    for (const row of rows) {
      const [sh, sm] = row.start_time.split(':').map(Number);
      const [eh, em] = row.end_time.split(':').map(Number);
      const s = sh * 60 + sm;
      const e = eh * 60 + em;
      totalMinutes += e > s ? e - s : 1440 - s + e;
    }
    return totalMinutes;
  },
};
