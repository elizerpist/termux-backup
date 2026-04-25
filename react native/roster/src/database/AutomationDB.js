import { getDatabase } from './initDB';
import { generateId } from '../utils/idGenerator';

export const AutomationDB = {
  /**
   * Get all rules with their associated worker and role IDs.
   * rule_type: 'ac' | 'sar' | 'tbr' | 'wlr' | 'orr'
   */
  async getRules() {
    const db = getDatabase();
    const rulesResult = await db.execAsync([{
      sql: `SELECT * FROM automation_rules ORDER BY created_at ASC`,
      args: []
    }], false);
    const rules = rulesResult[0].rows || [];

    return Promise.all(rules.map(async (rule) => {
      const wResult = await db.execAsync([{
        sql: `SELECT worker_id FROM rule_workers WHERE rule_id = ?`,
        args: [rule.id]
      }], false);
      const rResult = await db.execAsync([{
        sql: `SELECT role_id FROM rule_roles WHERE rule_id = ?`,
        args: [rule.id]
      }], false);
      return {
        ...rule,
        parameters: rule.parameters ? JSON.parse(rule.parameters) : {},
        workerIds: (wResult[0].rows || []).map(r => r.worker_id),
        roleIds: (rResult[0].rows || []).map(r => r.role_id),
      };
    }));
  },

  async createRule(name, ruleType, workerIds = [], roleIds = [], parameters = {}) {
    const db = getDatabase();
    const id = generateId();
    await db.execAsync([{
      sql: `INSERT INTO automation_rules (id, name, rule_type, is_active, parameters) VALUES (?, ?, ?, 1, ?)`,
      args: [id, name, ruleType, JSON.stringify(parameters)]
    }], false);

    for (const workerId of workerIds) {
      await db.execAsync([{
        sql: `INSERT OR IGNORE INTO rule_workers (rule_id, worker_id) VALUES (?, ?)`,
        args: [id, workerId]
      }], false);
    }

    for (const roleId of roleIds) {
      await db.execAsync([{
        sql: `INSERT OR IGNORE INTO rule_roles (rule_id, role_id) VALUES (?, ?)`,
        args: [id, roleId]
      }], false);
    }

    return id;
  },

  async toggleRule(ruleId) {
    const db = getDatabase();
    await db.execAsync([{
      sql: `UPDATE automation_rules SET is_active = CASE WHEN is_active = 1 THEN 0 ELSE 1 END WHERE id = ?`,
      args: [ruleId]
    }], false);
  },

  async deleteRule(ruleId) {
    const db = getDatabase();
    await db.execAsync([{ sql: `DELETE FROM rule_workers WHERE rule_id = ?`, args: [ruleId] }], false);
    await db.execAsync([{ sql: `DELETE FROM rule_roles WHERE rule_id = ?`, args: [ruleId] }], false);
    await db.execAsync([{ sql: `DELETE FROM automation_rules WHERE id = ?`, args: [ruleId] }], false);
  },

  /**
   * Get availability records for a worker in a given month (0-indexed).
   * Returns array of { date, availability_type }.
   */
  async getAvailability(workerId, year, month) {
    const db = getDatabase();
    const monthStr = String(month + 1).padStart(2, '0');
    const startDate = `${year}-${monthStr}-01`;
    const endDate = `${year}-${monthStr}-31`;
    const result = await db.execAsync([{
      sql: `SELECT date, availability_type FROM worker_availability
            WHERE worker_id = ? AND date >= ? AND date <= ?
            ORDER BY date ASC`,
      args: [workerId, startDate, endDate]
    }], false);
    return result[0].rows || [];
  },

  /**
   * Set or update availability for a worker on a specific date.
   * availability_type: 'available' | 'preferred' | 'unavailable'
   */
  async setAvailability(workerId, date, availabilityType) {
    const db = getDatabase();
    const id = generateId();
    await db.execAsync([{
      sql: `INSERT INTO worker_availability (id, worker_id, date, availability_type)
            VALUES (?, ?, ?, ?)
            ON CONFLICT(worker_id, date) DO UPDATE SET availability_type = excluded.availability_type`,
      args: [id, workerId, date, availabilityType]
    }], false);
  },

  async clearAvailability(workerId, date) {
    const db = getDatabase();
    await db.execAsync([{
      sql: `DELETE FROM worker_availability WHERE worker_id = ? AND date = ?`,
      args: [workerId, date]
    }], false);
  },

  /**
   * Get all unavailable dates for a set of workers within a date range.
   * Returns { workerId: Set<dateStr> }
   */
  async getUnavailableDates(workerIds, startDate, endDate) {
    if (!workerIds.length) return {};
    const db = getDatabase();
    const placeholders = workerIds.map(() => '?').join(',');
    const result = await db.execAsync([{
      sql: `SELECT worker_id, date FROM worker_availability
            WHERE worker_id IN (${placeholders}) AND date >= ? AND date <= ?
            AND availability_type = 'unavailable'`,
      args: [...workerIds, startDate, endDate]
    }], false);
    const rows = result[0].rows || [];
    const map = {};
    rows.forEach(r => {
      if (!map[r.worker_id]) map[r.worker_id] = new Set();
      map[r.worker_id].add(r.date);
    });
    return map;
  },

  /**
   * Get active AC rules: returns array of { workerIds, roleIds }
   * Used by AutoAssignScreen to further restrict eligible workers.
   */
  async getActiveACRules() {
    const rules = await this.getRules();
    return rules.filter(r => r.rule_type === 'ac' && r.is_active);
  },

  /**
   * Get active WAP (Worker Availability Preferences) rules.
   * Returns array of rules with parameters: { use_vacation, use_dayoff, use_preferred }
   */
  async getActiveWAPRules() {
    const rules = await this.getRules();
    return rules.filter(r => r.rule_type === 'wap' && r.is_active);
  },

  /**
   * Get active TBR (Time Between Rule) rules.
   * parameters: { min_hours_between: number }
   * workerIds / roleIds narrow scope; empty arrays = applies to all.
   */
  async getActiveTBRRules() {
    const rules = await this.getRules();
    return rules.filter(r => r.rule_type === 'tbr' && r.is_active);
  },

  /**
   * Get active WLR (Worker Load Rule) rules.
   * parameters: { max_hours_per_month: number }
   * workerIds narrow scope; empty = applies to all.
   */
  async getActiveWLRRules() {
    const rules = await this.getRules();
    return rules.filter(r => r.rule_type === 'wlr' && r.is_active);
  },

  /**
   * Get active MSD (Max Shifts per Day) rules.
   * parameters: { max_shifts_per_day: number }
   * workerIds narrow scope; empty = applies to all.
   */
  async getActiveMSDRules() {
    const rules = await this.getRules();
    return rules.filter(r => r.rule_type === 'msd' && r.is_active);
  },
};
