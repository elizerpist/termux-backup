import { getDatabase } from './initDB';
import { generateId } from '../utils/idGenerator';

export const TimeslotDB = {
  async getAllTimeslots() {
    const db = getDatabase();
    const result = await db.execAsync([{
      sql: 'SELECT * FROM timeslots ORDER BY created_at DESC',
      args: []
    }], false);
    const timeslots = result[0].rows || [];

    const rolesResult = await db.execAsync([{
      sql: `SELECT tr.timeslot_id, r.id, r.name, r.start_time, r.end_time, r.color_slot, r.icon_slot
            FROM timeslot_roles tr
            JOIN roles r ON tr.role_id = r.id
            ORDER BY r.start_time ASC`,
      args: []
    }], false);
    const allRoles = rolesResult[0].rows || [];

    return timeslots.map(ts => ({
      ...ts,
      roles: allRoles.filter(r => r.timeslot_id === ts.id)
    }));
  },

  async getTimeslotById(id) {
    const db = getDatabase();
    const result = await db.execAsync([{
      sql: 'SELECT * FROM timeslots WHERE id = ?',
      args: [id]
    }], false);
    const rows = result[0].rows || [];
    return rows.length > 0 ? rows[0] : null;
  },

  async createTimeslot({ name, colorSlot, iconSlot }) {
    const db = getDatabase();
    const id = generateId();
    await db.execAsync([{
      sql: 'INSERT INTO timeslots (id, name, color_slot, icon_slot) VALUES (?, ?, ?, ?)',
      args: [id, name, colorSlot, iconSlot]
    }], false);
    return await this.getTimeslotById(id);
  },

  async updateTimeslot(id, { name, colorSlot, iconSlot }) {
    const db = getDatabase();
    await db.execAsync([{
      sql: 'UPDATE timeslots SET name = ?, color_slot = ?, icon_slot = ? WHERE id = ?',
      args: [name, colorSlot, iconSlot, id]
    }], false);
    return await this.getTimeslotById(id);
  },

  async deleteTimeslot(id) {
    const db = getDatabase();
    await db.execAsync([{
      sql: 'DELETE FROM timeslots WHERE id = ?',
      args: [id]
    }], false);
    return true;
  },

  async getTimeslotRoles(timeslotId) {
    const db = getDatabase();
    const result = await db.execAsync([{
      sql: `SELECT r.* FROM roles r
            INNER JOIN timeslot_roles tr ON r.id = tr.role_id
            WHERE tr.timeslot_id = ?
            ORDER BY r.start_time ASC`,
      args: [timeslotId]
    }], false);
    return result[0].rows || [];
  },

  async saveTimeslotRoles(timeslotId, roleIds) {
    const db = getDatabase();
    await db.execAsync([{
      sql: 'DELETE FROM timeslot_roles WHERE timeslot_id = ?',
      args: [timeslotId]
    }], false);
    for (const roleId of roleIds) {
      await db.execAsync([{
        sql: 'INSERT INTO timeslot_roles (timeslot_id, role_id) VALUES (?, ?)',
        args: [timeslotId, roleId]
      }], false);
    }
  },
};
