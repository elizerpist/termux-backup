import { getDatabase } from './initDB';
import { generateId } from '../utils/idGenerator';
import { RoleDB } from './RoleDB';
import { ShiftDB } from './ShiftDB';

export const WorkerDB = {
  /**
   * Get all workers with their assigned skills
   */
  async getAllWorkers() {
    try {
      const db = getDatabase();
      const workersResult = await db.execAsync([{
        sql: 'SELECT * FROM workers ORDER BY created_at DESC',
        args: []
      }], true);

      if (workersResult[0].error) throw workersResult[0].error;
      const workers = workersResult[0].rows || [];

      // Fetch skills for each worker
      const workersWithSkills = await Promise.all(
        workers.map(async (worker) => {
          const skillsResult = await db.execAsync([{
            sql: `SELECT s.* FROM skills s
                  INNER JOIN worker_skills ws ON s.id = ws.skill_id
                  WHERE ws.worker_id = ?`,
            args: [worker.id]
          }], true);

          const skills = skillsResult[0].rows || [];

          const rolesResult = await db.execAsync([{
            sql: `SELECT r.* FROM roles r
                  INNER JOIN worker_roles wr ON r.id = wr.role_id
                  WHERE wr.worker_id = ?
                  ORDER BY r.start_time ASC`,
            args: [worker.id]
          }], true);
          const roles = rolesResult[0].rows || [];

          const shiftsResult = await db.execAsync([{
            sql: `SELECT s.* FROM shifts s
                  INNER JOIN worker_shifts ws ON s.id = ws.shift_id
                  WHERE ws.worker_id = ?`,
            args: [worker.id]
          }], true);
          const shifts = shiftsResult[0].rows || [];

          return {
            ...worker,
            skills,
            roles,
            shifts
          };
        })
      );

      return workersWithSkills;
    } catch (error) {
      console.error('Error getting all workers:', error);
      throw error;
    }
  },

  /**
   * Get a single worker by ID with their skills
   */
  async getWorkerById(id) {
    try {
      const db = getDatabase();
      const workerResult = await db.execAsync([{
        sql: 'SELECT * FROM workers WHERE id = ?',
        args: [id]
      }], true);

      if (workerResult[0].error) throw workerResult[0].error;
      const workers = workerResult[0].rows || [];

      if (workers.length === 0) {
        return null;
      }

      const worker = workers[0];
      const skillsResult = await db.execAsync([{
        sql: `SELECT s.* FROM skills s
              INNER JOIN worker_skills ws ON s.id = ws.skill_id
              WHERE ws.worker_id = ?`,
        args: [id]
      }], true);

      const skills = skillsResult[0].rows || [];

      const rolesResult = await db.execAsync([{
        sql: `SELECT r.* FROM roles r
              INNER JOIN worker_roles wr ON r.id = wr.role_id
              WHERE wr.worker_id = ?
              ORDER BY r.start_time ASC`,
        args: [id]
      }], true);
      const roles = rolesResult[0].rows || [];

      const shiftsResult2 = await db.execAsync([{
        sql: `SELECT s.* FROM shifts s
              INNER JOIN worker_shifts ws ON s.id = ws.shift_id
              WHERE ws.worker_id = ?`,
        args: [id]
      }], true);
      const shifts = shiftsResult2[0].rows || [];

      return {
        ...worker,
        skills,
        roles,
        shifts
      };
    } catch (error) {
      console.error('Error getting worker by ID:', error);
      throw error;
    }
  },

  /**
   * Create a new worker
   * @param {Object} data - { name, colorSlot, iconSlot, skillIds }
   */
  async createWorker({ firstName = null, lastName = null, colorSlot, iconSlot, skillIds = [], roleIds = [], shiftIds = [], photoUri = null }) {
    try {
      const db = getDatabase();
      const id = generateId();
      const autoName = [firstName, lastName].filter(Boolean).join(' ') || 'Névtelen';

      await db.execAsync([{
        sql: 'INSERT INTO workers (id, name, first_name, last_name, color_slot, icon_slot, photo_uri) VALUES (?, ?, ?, ?, ?, ?, ?)',
        args: [id, autoName, firstName || null, lastName || null, colorSlot, iconSlot, photoUri]
      }], false);

      for (const skillId of skillIds) {
        await db.execAsync([{
          sql: 'INSERT INTO worker_skills (worker_id, skill_id) VALUES (?, ?)',
          args: [id, skillId]
        }], false);
      }

      await RoleDB.saveWorkerRoles(id, roleIds);
      await ShiftDB.saveWorkerShifts(id, shiftIds);

      return await this.getWorkerById(id);
    } catch (error) {
      console.error('Error creating worker:', error);
      throw error;
    }
  },

  /**
   * Update an existing worker
   * @param {string} id - Worker ID
   * @param {Object} data - { name, colorSlot, iconSlot, skillIds }
   */
  async updateWorker(id, { firstName = null, lastName = null, colorSlot, iconSlot, skillIds, roleIds = [], shiftIds = [], photoUri = null }) {
    try {
      const db = getDatabase();
      const autoName = [firstName, lastName].filter(Boolean).join(' ') || 'Névtelen';

      await db.execAsync([{
        sql: 'UPDATE workers SET name = ?, first_name = ?, last_name = ?, color_slot = ?, icon_slot = ?, photo_uri = ? WHERE id = ?',
        args: [autoName, firstName || null, lastName || null, colorSlot, iconSlot, photoUri, id]
      }], false);

      await db.execAsync([{
        sql: 'DELETE FROM worker_skills WHERE worker_id = ?',
        args: [id]
      }], false);

      for (const skillId of skillIds) {
        await db.execAsync([{
          sql: 'INSERT INTO worker_skills (worker_id, skill_id) VALUES (?, ?)',
          args: [id, skillId]
        }], false);
      }

      await RoleDB.saveWorkerRoles(id, roleIds);
      await ShiftDB.saveWorkerShifts(id, shiftIds);

      return await this.getWorkerById(id);
    } catch (error) {
      console.error('Error updating worker:', error);
      throw error;
    }
  },

  /**
   * Delete a worker (cascade deletes worker_skills associations)
   */
  async deleteWorker(id) {
    try {
      const db = getDatabase();
      // Free all schedule entries assigned to this worker before deletion
      await db.execAsync([{
        sql: 'UPDATE schedule_entries SET worker_id = NULL WHERE worker_id = ?',
        args: [id]
      }], false);
      await db.execAsync([{
        sql: 'DELETE FROM workers WHERE id = ?',
        args: [id]
      }], false);
      return true;
    } catch (error) {
      console.error('Error deleting worker:', error);
      throw error;
    }
  },

  /**
   * Check if a worker has a specific skill (dynamic check)
   * @param {string} workerId - Worker ID
   * @param {string} skillId - Skill ID
   * @returns {Promise<boolean>} - True if worker has the skill
   */
  async workerHasSkill(workerId, skillId) {
    try {
      const db = getDatabase();
      const result = await db.execAsync([{
        sql: `SELECT COUNT(*) as count FROM worker_skills
              WHERE worker_id = ? AND skill_id = ?`,
        args: [workerId, skillId]
      }], true);

      const count = result[0].rows[0]?.count || 0;
      return count > 0;
    } catch (error) {
      console.error('Error checking worker skill:', error);
      return false;
    }
  }
};
