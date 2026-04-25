import { getDatabase } from './initDB';
import { generateId } from '../utils/idGenerator';

export const ShiftDB = {
  async getAllShifts() {
    const db = getDatabase();
    const result = await db.execAsync([{
      sql: 'SELECT * FROM shifts ORDER BY created_at DESC',
      args: []
    }], false);
    const shifts = result[0].rows || [];

    const tResult = await db.execAsync([{
      sql: `SELECT st.shift_id, t.id, t.name, t.color_slot, t.icon_slot
            FROM shift_timeslots st
            JOIN timeslots t ON st.timeslot_id = t.id`,
      args: []
    }], false);
    const allTimeslots = tResult[0].rows || [];

    const sResult = await db.execAsync([{
      sql: `SELECT ss.shift_id, s.id, s.name, s.color_slot, s.icon_slot
            FROM shift_skills ss
            JOIN skills s ON ss.skill_id = s.id`,
      args: []
    }], false);
    const allSkills = sResult[0].rows || [];

    let allRoles = [];
    try {
      const rResult = await db.execAsync([{
        sql: `SELECT sr.shift_id, r.id, r.name, r.start_time, r.end_time, r.color_slot, r.icon_slot
              FROM shift_roles sr
              JOIN roles r ON sr.role_id = r.id`,
        args: []
      }], false);
      allRoles = rResult[0].rows || [];
    } catch (e) {
      // shift_roles table may not exist on older DB instances (created on next full restart)
    }

    return shifts.map(shift => ({
      ...shift,
      timeslots: allTimeslots.filter(t => t.shift_id === shift.id),
      skills: allSkills.filter(s => s.shift_id === shift.id),
      roles: allRoles.filter(r => r.shift_id === shift.id),
    }));
  },

  async getShiftById(id) {
    const db = getDatabase();
    const result = await db.execAsync([{
      sql: 'SELECT * FROM shifts WHERE id = ?',
      args: [id]
    }], false);
    const rows = result[0].rows || [];
    return rows.length > 0 ? rows[0] : null;
  },

  async createShift({ name, startTime, endTime, colorSlot, iconSlot }) {
    const db = getDatabase();
    const id = generateId();
    await db.execAsync([{
      sql: 'INSERT INTO shifts (id, name, start_time, end_time, color_slot, icon_slot) VALUES (?, ?, ?, ?, ?, ?)',
      args: [id, name, startTime, endTime, colorSlot, iconSlot]
    }], false);
    return await this.getShiftById(id);
  },

  async updateShift(id, { name, startTime, endTime, colorSlot, iconSlot }) {
    const db = getDatabase();
    await db.execAsync([{
      sql: 'UPDATE shifts SET name = ?, start_time = ?, end_time = ?, color_slot = ?, icon_slot = ? WHERE id = ?',
      args: [name, startTime, endTime, colorSlot, iconSlot, id]
    }], false);
    return await this.getShiftById(id);
  },

  async deleteShift(id) {
    const db = getDatabase();
    await db.execAsync([{
      sql: 'DELETE FROM shifts WHERE id = ?',
      args: [id]
    }], false);
    return true;
  },

  async saveShiftTimeslots(shiftId, timeslotIds) {
    const db = getDatabase();
    await db.execAsync([{
      sql: 'DELETE FROM shift_timeslots WHERE shift_id = ?',
      args: [shiftId]
    }], false);
    for (const timeslotId of timeslotIds) {
      await db.execAsync([{
        sql: 'INSERT INTO shift_timeslots (shift_id, timeslot_id) VALUES (?, ?)',
        args: [shiftId, timeslotId]
      }], false);
    }
  },

  async saveShiftSkills(shiftId, skillIds) {
    const db = getDatabase();
    await db.execAsync([{
      sql: 'DELETE FROM shift_skills WHERE shift_id = ?',
      args: [shiftId]
    }], false);
    for (const skillId of skillIds) {
      await db.execAsync([{
        sql: 'INSERT INTO shift_skills (shift_id, skill_id) VALUES (?, ?)',
        args: [shiftId, skillId]
      }], false);
    }
  },

  async getWorkerShifts(workerId) {
    const db = getDatabase();
    const result = await db.execAsync([{
      sql: `SELECT s.* FROM shifts s
            INNER JOIN worker_shifts ws ON s.id = ws.shift_id
            WHERE ws.worker_id = ?`,
      args: [workerId]
    }], false);
    return result[0].rows || [];
  },

  async saveShiftRoles(shiftId, roleIds) {
    const db = getDatabase();
    await db.execAsync([{
      sql: 'DELETE FROM shift_roles WHERE shift_id = ?',
      args: [shiftId]
    }], false);
    for (const roleId of roleIds) {
      await db.execAsync([{
        sql: 'INSERT INTO shift_roles (shift_id, role_id) VALUES (?, ?)',
        args: [shiftId, roleId]
      }], false);
    }
  },

  async saveWorkerShifts(workerId, shiftIds) {
    const db = getDatabase();
    await db.execAsync([{
      sql: 'DELETE FROM worker_shifts WHERE worker_id = ?',
      args: [workerId]
    }], false);
    for (const shiftId of shiftIds) {
      await db.execAsync([{
        sql: 'INSERT INTO worker_shifts (worker_id, shift_id) VALUES (?, ?)',
        args: [workerId, shiftId]
      }], false);
    }
  },
};
