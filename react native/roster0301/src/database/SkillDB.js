import { getDatabase } from './initDB';
import { generateId } from '../utils/idGenerator';

export const SkillDB = {
  /**
   * Get all skills
   */
  async getAllSkills() {
    try {
      const db = getDatabase();
      const result = await db.execAsync([{
        sql: 'SELECT * FROM skills ORDER BY created_at DESC',
        args: []
      }], true);

      if (result[0].error) throw result[0].error;
      const skills = result[0].rows || [];

      // Fetch all skill-role associations in one query
      const rolesResult = await db.execAsync([{
        sql: `SELECT sr.skill_id, r.id, r.name, r.start_time, r.end_time, r.color_slot, r.icon_slot
              FROM skill_roles sr
              JOIN roles r ON sr.role_id = r.id
              ORDER BY r.start_time ASC`,
        args: []
      }], true);
      const allSkillRoles = rolesResult[0].rows || [];

      return skills.map(skill => ({
        ...skill,
        roles: allSkillRoles.filter(r => r.skill_id === skill.id)
      }));
    } catch (error) {
      console.error('Error getting all skills:', error);
      throw error;
    }
  },

  /**
   * Get a single skill by ID
   */
  async getSkillById(id) {
    try {
      const db = getDatabase();
      const result = await db.execAsync([{
        sql: 'SELECT * FROM skills WHERE id = ?',
        args: [id]
      }], true);

      if (result[0].error) throw result[0].error;

      const skills = result[0].rows || [];
      return skills.length > 0 ? skills[0] : null;
    } catch (error) {
      console.error('[SkillDB] Error getting skill by ID:', error);
      throw error;
    }
  },

  /**
   * Create a new skill
   * @param {Object} data - { name, startTime, endTime, colorSlot, iconSlot, isEmpty }
   */
  async createSkill({ name, startTime, endTime, colorSlot, iconSlot, isEmpty = 0, timeLocked = 0 }) {
    try {
      const db = getDatabase();
      const id = generateId();

      await db.execAsync([{
        sql: `INSERT INTO skills (id, name, start_time, end_time, color_slot, icon_slot, is_empty, time_locked)
              VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
        args: [id, name, startTime, endTime, colorSlot, iconSlot, isEmpty ? 1 : 0, timeLocked ? 1 : 0]
      }], false);

      return await this.getSkillById(id);
    } catch (error) {
      console.error('[SkillDB] Error creating skill:', error);
      throw error;
    }
  },

  /**
   * Update an existing skill
   * @param {string} id - Skill ID
   * @param {Object} data - { name, startTime, endTime, colorSlot, iconSlot, isEmpty }
   */
  async updateSkill(id, { name, startTime, endTime, colorSlot, iconSlot, isEmpty = 0, timeLocked = 0 }) {
    try {
      const db = getDatabase();

      await db.execAsync([{
        sql: `UPDATE skills
              SET name = ?, start_time = ?, end_time = ?, color_slot = ?, icon_slot = ?, is_empty = ?, time_locked = ?
              WHERE id = ?`,
        args: [name, startTime, endTime, colorSlot, iconSlot, isEmpty ? 1 : 0, timeLocked ? 1 : 0, id]
      }], false);

      return await this.getSkillById(id);
    } catch (error) {
      console.error('Error updating skill:', error);
      throw error;
    }
  },

  /**
   * Delete a skill (cascade deletes worker_skills associations)
   */
  async deleteSkill(id) {
    try {
      const db = getDatabase();
      await db.execAsync([{
        sql: 'DELETE FROM skills WHERE id = ?',
        args: [id]
      }], false);
      return true;
    } catch (error) {
      console.error('Error deleting skill:', error);
      throw error;
    }
  }
};
