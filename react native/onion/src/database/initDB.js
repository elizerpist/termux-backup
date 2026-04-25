import * as SQLite from 'expo-sqlite';

let db = null;

export async function initDatabase() {
  try {
    // openDatabase is synchronous, returns a database instance
    db = SQLite.openDatabase('onion.db');

    // execAsync takes an array of queries and returns a promise
    await db.execAsync([
      {
        sql: `CREATE TABLE IF NOT EXISTS workers (
          id TEXT PRIMARY KEY,
          name TEXT NOT NULL,
          color_slot INTEGER NOT NULL,
          icon_slot INTEGER NOT NULL,
          created_at TEXT DEFAULT CURRENT_TIMESTAMP
        );`,
        args: []
      }
    ], false);

    await db.execAsync([
      {
        sql: `CREATE TABLE IF NOT EXISTS skills (
          id TEXT PRIMARY KEY,
          name TEXT NOT NULL,
          start_time TEXT NOT NULL,
          end_time TEXT NOT NULL,
          color_slot INTEGER NOT NULL,
          icon_slot INTEGER NOT NULL,
          created_at TEXT DEFAULT CURRENT_TIMESTAMP
        );`,
        args: []
      }
    ], false);

    await db.execAsync([
      {
        sql: `CREATE TABLE IF NOT EXISTS worker_skills (
          worker_id TEXT NOT NULL,
          skill_id TEXT NOT NULL,
          PRIMARY KEY (worker_id, skill_id),
          FOREIGN KEY (worker_id) REFERENCES workers(id) ON DELETE CASCADE,
          FOREIGN KEY (skill_id) REFERENCES skills(id) ON DELETE CASCADE
        );`,
        args: []
      }
    ], false);

    await db.execAsync([
      {
        sql: `CREATE TABLE IF NOT EXISTS schedule_entries (
          id TEXT PRIMARY KEY,
          date TEXT NOT NULL,
          role_id TEXT NOT NULL,
          source_type TEXT NOT NULL DEFAULT 'role',
          source_id TEXT,
          worker_id TEXT,
          created_at TEXT DEFAULT CURRENT_TIMESTAMP,
          FOREIGN KEY (role_id) REFERENCES roles(id) ON DELETE CASCADE,
          FOREIGN KEY (worker_id) REFERENCES workers(id) ON DELETE SET NULL
        );`,
        args: []
      }
    ], false);

    // Create index for faster date queries
    await db.execAsync([
      {
        sql: `CREATE INDEX IF NOT EXISTS idx_schedule_date ON schedule_entries(date);`,
        args: []
      }
    ], false);

    await db.execAsync([
      {
        sql: `CREATE TABLE IF NOT EXISTS patterns (
          id TEXT PRIMARY KEY,
          name TEXT NOT NULL,
          type TEXT NOT NULL,
          is_yearly INTEGER DEFAULT 0
        );`,
        args: []
      }
    ], false);

    await db.execAsync([
      {
        sql: `CREATE TABLE IF NOT EXISTS pattern_entries (
          id TEXT PRIMARY KEY,
          pattern_id TEXT NOT NULL,
          entry_type TEXT NOT NULL DEFAULT 'role',
          reference_id TEXT NOT NULL,
          position INTEGER NOT NULL,
          is_active INTEGER DEFAULT 0,
          sort_order INTEGER DEFAULT 0,
          FOREIGN KEY (pattern_id) REFERENCES patterns(id) ON DELETE CASCADE
        );`,
        args: []
      }
    ], false);

    await db.execAsync([
      {
        sql: `CREATE TABLE IF NOT EXISTS roles (
          id TEXT PRIMARY KEY,
          name TEXT NOT NULL,
          start_time TEXT NOT NULL,
          end_time TEXT NOT NULL,
          color_slot INTEGER NOT NULL,
          icon_slot INTEGER NOT NULL,
          created_at TEXT DEFAULT CURRENT_TIMESTAMP
        );`,
        args: []
      }
    ], false);

    await db.execAsync([
      {
        sql: `CREATE TABLE IF NOT EXISTS worker_roles (
          worker_id TEXT NOT NULL,
          role_id TEXT NOT NULL,
          PRIMARY KEY (worker_id, role_id),
          FOREIGN KEY (worker_id) REFERENCES workers(id) ON DELETE CASCADE,
          FOREIGN KEY (role_id) REFERENCES roles(id) ON DELETE CASCADE
        );`,
        args: []
      }
    ], false);

    await db.execAsync([
      {
        sql: `CREATE TABLE IF NOT EXISTS skill_roles (
          skill_id TEXT NOT NULL,
          role_id TEXT NOT NULL,
          PRIMARY KEY (skill_id, role_id),
          FOREIGN KEY (skill_id) REFERENCES skills(id) ON DELETE CASCADE,
          FOREIGN KEY (role_id) REFERENCES roles(id) ON DELETE CASCADE
        );`,
        args: []
      }
    ], false);

    await db.execAsync([
      {
        sql: `CREATE TABLE IF NOT EXISTS timeslots (
          id TEXT PRIMARY KEY,
          name TEXT NOT NULL,
          color_slot INTEGER NOT NULL,
          icon_slot INTEGER NOT NULL,
          created_at TEXT DEFAULT CURRENT_TIMESTAMP
        );`,
        args: []
      }
    ], false);

    await db.execAsync([
      {
        sql: `CREATE TABLE IF NOT EXISTS timeslot_roles (
          timeslot_id TEXT NOT NULL,
          role_id TEXT NOT NULL,
          PRIMARY KEY (timeslot_id, role_id),
          FOREIGN KEY (timeslot_id) REFERENCES timeslots(id) ON DELETE CASCADE,
          FOREIGN KEY (role_id) REFERENCES roles(id) ON DELETE CASCADE
        );`,
        args: []
      }
    ], false);

    await db.execAsync([
      {
        sql: `CREATE TABLE IF NOT EXISTS shifts (
          id TEXT PRIMARY KEY,
          name TEXT NOT NULL,
          start_time TEXT NOT NULL DEFAULT '08:00',
          end_time TEXT NOT NULL DEFAULT '16:00',
          color_slot INTEGER NOT NULL,
          icon_slot INTEGER NOT NULL,
          created_at TEXT DEFAULT CURRENT_TIMESTAMP
        );`,
        args: []
      }
    ], false);

    await db.execAsync([
      {
        sql: `CREATE TABLE IF NOT EXISTS shift_timeslots (
          shift_id TEXT NOT NULL,
          timeslot_id TEXT NOT NULL,
          PRIMARY KEY (shift_id, timeslot_id),
          FOREIGN KEY (shift_id) REFERENCES shifts(id) ON DELETE CASCADE,
          FOREIGN KEY (timeslot_id) REFERENCES timeslots(id) ON DELETE CASCADE
        );`,
        args: []
      }
    ], false);

    await db.execAsync([
      {
        sql: `CREATE TABLE IF NOT EXISTS shift_skills (
          shift_id TEXT NOT NULL,
          skill_id TEXT NOT NULL,
          PRIMARY KEY (shift_id, skill_id),
          FOREIGN KEY (shift_id) REFERENCES shifts(id) ON DELETE CASCADE,
          FOREIGN KEY (skill_id) REFERENCES skills(id) ON DELETE CASCADE
        );`,
        args: []
      }
    ], false);

    await db.execAsync([
      {
        sql: `CREATE TABLE IF NOT EXISTS worker_shifts (
          worker_id TEXT NOT NULL,
          shift_id TEXT NOT NULL,
          PRIMARY KEY (worker_id, shift_id),
          FOREIGN KEY (worker_id) REFERENCES workers(id) ON DELETE CASCADE,
          FOREIGN KEY (shift_id) REFERENCES shifts(id) ON DELETE CASCADE
        );`,
        args: []
      }
    ], false);

    // Migration: Remove hourly_rate column if it exists (from older versions)
    try {
      // Check if hourly_rate column exists in skills table
      const tableInfo = await db.execAsync([{
        sql: `PRAGMA table_info(skills);`,
        args: []
      }], true);

      const columns = tableInfo[0].rows || [];
      const hasHourlyRate = columns.some(col => col.name === 'hourly_rate');

      if (hasHourlyRate) {
        console.log('Migrating skills table: removing hourly_rate column');

        // SQLite doesn't support DROP COLUMN directly, so we need to:
        // 1. Create new table without hourly_rate
        // 2. Copy data from old table
        // 3. Drop old table
        // 4. Rename new table

        await db.execAsync([{
          sql: `CREATE TABLE skills_new (
            id TEXT PRIMARY KEY,
            name TEXT NOT NULL,
            start_time TEXT NOT NULL,
            end_time TEXT NOT NULL,
            color_slot INTEGER NOT NULL,
            icon_slot INTEGER NOT NULL,
            created_at TEXT DEFAULT CURRENT_TIMESTAMP
          );`,
          args: []
        }], false);

        await db.execAsync([{
          sql: `INSERT INTO skills_new (id, name, start_time, end_time, color_slot, icon_slot, created_at)
                SELECT id, name, start_time, end_time, color_slot, icon_slot, created_at FROM skills;`,
          args: []
        }], false);

        await db.execAsync([{
          sql: `DROP TABLE skills;`,
          args: []
        }], false);

        await db.execAsync([{
          sql: `ALTER TABLE skills_new RENAME TO skills;`,
          args: []
        }], false);

        console.log('Migration completed: hourly_rate removed');
      }
    } catch (migrationError) {
      console.error('Migration error (non-fatal):', migrationError);
      // Don't throw - let the app continue even if migration fails
    }

    // Migration: Add start_time/end_time to shifts table if missing
    try {
      const shiftInfo = await db.execAsync([{
        sql: 'PRAGMA table_info(shifts);',
        args: []
      }], true);
      const shiftCols = (shiftInfo[0].rows || []).map(c => c.name);
      if (!shiftCols.includes('start_time')) {
        await db.execAsync([{
          sql: "ALTER TABLE shifts ADD COLUMN start_time TEXT NOT NULL DEFAULT '08:00';",
          args: []
        }], false);
        await db.execAsync([{
          sql: "ALTER TABLE shifts ADD COLUMN end_time TEXT NOT NULL DEFAULT '16:00';",
          args: []
        }], false);
        console.log('Migration completed: start_time/end_time added to shifts');
      }
    } catch (shiftMigrationError) {
      console.error('Shifts migration error (non-fatal):', shiftMigrationError);
    }

    // Migration: schedule_entries skill_id → role_id + source_type + source_id
    try {
      const seInfo = await db.execAsync([{
        sql: 'PRAGMA table_info(schedule_entries);',
        args: []
      }], true);
      const seCols = (seInfo[0].rows || []).map(c => c.name);
      if (seCols.includes('skill_id')) {
        console.log('Migrating schedule_entries: skill_id → role_id + source_type + source_id');
        // Drop old table — data loss is accepted for this breaking architectural change
        await db.execAsync([{ sql: 'DROP TABLE schedule_entries;', args: [] }], false);
        await db.execAsync([{
          sql: `CREATE TABLE schedule_entries (
            id TEXT PRIMARY KEY,
            date TEXT NOT NULL,
            role_id TEXT NOT NULL,
            source_type TEXT NOT NULL DEFAULT 'role',
            source_id TEXT,
            worker_id TEXT,
            created_at TEXT DEFAULT CURRENT_TIMESTAMP,
            FOREIGN KEY (role_id) REFERENCES roles(id) ON DELETE CASCADE,
            FOREIGN KEY (worker_id) REFERENCES workers(id) ON DELETE SET NULL
          );`,
          args: []
        }], false);
        await db.execAsync([{
          sql: 'CREATE INDEX IF NOT EXISTS idx_schedule_date ON schedule_entries(date);',
          args: []
        }], false);
        console.log('Migration completed: schedule_entries rebuilt');
      }
    } catch (seMigrationError) {
      console.error('schedule_entries migration error (non-fatal):', seMigrationError);
    }

    // Migration: pattern_entries skill_id → entry_type + reference_id
    try {
      const peInfo = await db.execAsync([{
        sql: 'PRAGMA table_info(pattern_entries);',
        args: []
      }], true);
      const peCols = (peInfo[0].rows || []).map(c => c.name);
      if (peCols.includes('skill_id')) {
        console.log('Migrating pattern_entries: skill_id → entry_type + reference_id');
        await db.execAsync([{
          sql: `CREATE TABLE pattern_entries_new (
            id TEXT PRIMARY KEY,
            pattern_id TEXT NOT NULL,
            entry_type TEXT NOT NULL DEFAULT 'role',
            reference_id TEXT NOT NULL,
            position INTEGER NOT NULL,
            is_active INTEGER DEFAULT 0,
            sort_order INTEGER DEFAULT 0,
            FOREIGN KEY (pattern_id) REFERENCES patterns(id) ON DELETE CASCADE
          );`,
          args: []
        }], false);
        // Migrate old skill entries: entry_type='skill', reference_id=skill_id
        await db.execAsync([{
          sql: `INSERT INTO pattern_entries_new (id, pattern_id, entry_type, reference_id, position, is_active, sort_order)
                SELECT id, pattern_id, 'skill', skill_id, position, is_active, sort_order FROM pattern_entries;`,
          args: []
        }], false);
        await db.execAsync([{ sql: 'DROP TABLE pattern_entries;', args: [] }], false);
        await db.execAsync([{ sql: 'ALTER TABLE pattern_entries_new RENAME TO pattern_entries;', args: [] }], false);
        console.log('Migration completed: pattern_entries rebuilt');
      }
    } catch (peMigrationError) {
      console.error('pattern_entries migration error (non-fatal):', peMigrationError);
    }

    return db;
  } catch (error) {
    console.error('Error initializing database:', error);
    throw error;
  }
}

export function getDatabase() {
  if (!db) {
    throw new Error('Database not initialized. Call initDatabase() first.');
  }
  return db;
}
