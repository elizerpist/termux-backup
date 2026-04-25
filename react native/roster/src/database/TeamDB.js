import { getDatabase } from './initDB';
import { generateId } from '../utils/idGenerator';

export const TeamDB = {
  async createTeam(name, colorSlot) {
    const db = getDatabase();
    const id = generateId();
    await db.execAsync([{
      sql: `INSERT INTO teams (id, name, color_slot, sort_order) VALUES (?, ?, ?, ?)`,
      args: [id, name, colorSlot, Date.now()],
    }], false);
    return id;
  },

  async getAllTeams() {
    const db = getDatabase();
    const result = await db.execAsync([{
      sql: `SELECT id, name, color_slot, sort_order FROM teams ORDER BY sort_order, created_at`,
      args: [],
    }], true);
    return result[0].rows || [];
  },

  async deleteTeam(id) {
    const db = getDatabase();
    // Remove all worker assignments to this team first
    await db.execAsync([{ sql: `DELETE FROM worker_teams WHERE team_id = ?`, args: [id] }], false);
    await db.execAsync([{ sql: `DELETE FROM teams WHERE id = ?`, args: [id] }], false);
  },

  // Returns { workerId: teamId } map for all workers in teams
  async getWorkerTeamMap() {
    const db = getDatabase();
    const result = await db.execAsync([{
      sql: `SELECT worker_id, team_id FROM worker_teams`,
      args: [],
    }], true);
    const map = {};
    (result[0].rows || []).forEach(r => { map[r.worker_id] = r.team_id; });
    return map;
  },

  // Assign worker to a team (replaces any existing assignment — one team per worker)
  async setWorkerTeam(workerId, teamId) {
    const db = getDatabase();
    if (teamId === null) {
      await db.execAsync([{
        sql: `DELETE FROM worker_teams WHERE worker_id = ?`,
        args: [workerId],
      }], false);
    } else {
      await db.execAsync([{
        sql: `INSERT OR REPLACE INTO worker_teams (worker_id, team_id) VALUES (?, ?)`,
        args: [workerId, teamId],
      }], false);
    }
  },

  async updateTeamName(id, name) {
    const db = getDatabase();
    await db.execAsync([{ sql: `UPDATE teams SET name = ? WHERE id = ?`, args: [name, id] }], false);
  },

  async updateTeamColor(id, colorSlot) {
    const db = getDatabase();
    await db.execAsync([{ sql: `UPDATE teams SET color_slot = ? WHERE id = ?`, args: [colorSlot, id] }], false);
  },

  // Move all workers from sourceId to targetId, then delete sourceId
  async mergeTeams(sourceId, targetId) {
    const db = getDatabase();
    await db.execAsync([{
      sql: `UPDATE worker_teams SET team_id = ? WHERE team_id = ?`,
      args: [targetId, sourceId],
    }], false);
    await db.execAsync([{
      sql: `DELETE FROM teams WHERE id = ?`,
      args: [sourceId],
    }], false);
  },

  // Swap sort_order of two teams (reorder without moving workers)
  async swapTeams(id1, id2) {
    const db = getDatabase();
    const result = await db.execAsync([{
      sql: `SELECT id, sort_order FROM teams WHERE id IN (?, ?)`,
      args: [id1, id2],
    }], true);
    const rows = result[0].rows || [];
    const t1 = rows.find(r => r.id === id1);
    const t2 = rows.find(r => r.id === id2);
    if (!t1 || !t2) return;
    await db.execAsync([
      { sql: `UPDATE teams SET sort_order = ? WHERE id = ?`, args: [t2.sort_order, id1] },
      { sql: `UPDATE teams SET sort_order = ? WHERE id = ?`, args: [t1.sort_order, id2] },
    ], false);
  },
};
