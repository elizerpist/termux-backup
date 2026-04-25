import { getDatabase } from './initDB';
import { generateId } from '../utils/idGenerator';

export const RoleDB = {
  async getAllRoles() {
    const db = getDatabase();
    const result = await db.execAsync([{
      sql: 'SELECT * FROM roles ORDER BY created_at ASC',
      args: []
    }], false);
    return result[0].rows || [];
  },

  async getRoleById(id) {
    const db = getDatabase();
    const result = await db.execAsync([{
      sql: 'SELECT * FROM roles WHERE id = ?',
      args: [id]
    }], false);
    const rows = result[0].rows || [];
    return rows.length > 0 ? rows[0] : null;
  },

  async createRole({ name, startTime, endTime, colorSlot, iconSlot }) {
    const db = getDatabase();
    const id = generateId();
    await db.execAsync([{
      sql: 'INSERT INTO roles (id, name, start_time, end_time, color_slot, icon_slot) VALUES (?, ?, ?, ?, ?, ?)',
      args: [id, name, startTime, endTime, colorSlot, iconSlot]
    }], false);
    return await this.getRoleById(id);
  },

  async updateRole(id, { name, startTime, endTime, colorSlot, iconSlot }) {
    const db = getDatabase();
    await db.execAsync([{
      sql: 'UPDATE roles SET name = ?, start_time = ?, end_time = ?, color_slot = ?, icon_slot = ? WHERE id = ?',
      args: [name, startTime, endTime, colorSlot, iconSlot, id]
    }], false);
    return await this.getRoleById(id);
  },

  async deleteRole(id) {
    const db = getDatabase();
    await db.execAsync([{
      sql: 'DELETE FROM roles WHERE id = ?',
      args: [id]
    }], false);
    return true;
  },

  // Get all roles assigned to a skill
  async getSkillRoles(skillId) {
    const db = getDatabase();
    const result = await db.execAsync([{
      sql: `SELECT r.* FROM roles r
            INNER JOIN skill_roles sr ON r.id = sr.role_id
            WHERE sr.skill_id = ?
            ORDER BY r.start_time ASC`,
      args: [skillId]
    }], false);
    return result[0].rows || [];
  },

  // Save skill-role assignments (replace all)
  async saveSkillRoles(skillId, roleIds) {
    const db = getDatabase();
    await db.execAsync([{
      sql: 'DELETE FROM skill_roles WHERE skill_id = ?',
      args: [skillId]
    }], false);
    for (const roleId of roleIds) {
      await db.execAsync([{
        sql: 'INSERT INTO skill_roles (skill_id, role_id) VALUES (?, ?)',
        args: [skillId, roleId]
      }], false);
    }
  },

  // Get all roles assigned to a worker
  async getWorkerRoles(workerId) {
    const db = getDatabase();
    const result = await db.execAsync([{
      sql: `SELECT r.* FROM roles r
            INNER JOIN worker_roles wr ON r.id = wr.role_id
            WHERE wr.worker_id = ?
            ORDER BY r.start_time ASC`,
      args: [workerId]
    }], false);
    return result[0].rows || [];
  },

  // Save worker-role assignments (replace all)
  async saveWorkerRoles(workerId, roleIds) {
    const db = getDatabase();
    await db.execAsync([{
      sql: 'DELETE FROM worker_roles WHERE worker_id = ?',
      args: [workerId]
    }], false);
    for (const roleId of roleIds) {
      await db.execAsync([{
        sql: 'INSERT INTO worker_roles (worker_id, role_id) VALUES (?, ?)',
        args: [workerId, roleId]
      }], false);
    }
  },
};
