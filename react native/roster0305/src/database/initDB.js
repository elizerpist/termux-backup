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

    // Automation rules tables
    await db.execAsync([{
      sql: `CREATE TABLE IF NOT EXISTS automation_rules (
        id TEXT PRIMARY KEY,
        name TEXT NOT NULL,
        rule_type TEXT NOT NULL,
        is_active INTEGER DEFAULT 1,
        parameters TEXT,
        created_at TEXT DEFAULT CURRENT_TIMESTAMP
      );`,
      args: []
    }], false);

    await db.execAsync([{
      sql: `CREATE TABLE IF NOT EXISTS rule_workers (
        rule_id TEXT NOT NULL,
        worker_id TEXT NOT NULL,
        PRIMARY KEY (rule_id, worker_id)
      );`,
      args: []
    }], false);

    await db.execAsync([{
      sql: `CREATE TABLE IF NOT EXISTS rule_roles (
        rule_id TEXT NOT NULL,
        role_id TEXT NOT NULL,
        PRIMARY KEY (rule_id, role_id)
      );`,
      args: []
    }], false);

    await db.execAsync([{
      sql: `CREATE TABLE IF NOT EXISTS worker_availability (
        id TEXT PRIMARY KEY,
        worker_id TEXT NOT NULL,
        date TEXT NOT NULL,
        availability_type TEXT NOT NULL,
        UNIQUE (worker_id, date)
      );`,
      args: []
    }], false);

    // Migration: Add photo_uri to workers table if missing
    try {
      const workersInfo = await db.execAsync([{
        sql: 'PRAGMA table_info(workers);',
        args: []
      }], true);
      const workerCols = (workersInfo[0].rows || []).map(c => c.name);
      if (!workerCols.includes('photo_uri')) {
        await db.execAsync([{
          sql: "ALTER TABLE workers ADD COLUMN photo_uri TEXT;",
          args: []
        }], false);
        console.log('Migration completed: photo_uri added to workers');
      }
      if (!workerCols.includes('first_name')) {
        await db.execAsync([{
          sql: "ALTER TABLE workers ADD COLUMN first_name TEXT;",
          args: []
        }], false);
        await db.execAsync([{
          sql: "ALTER TABLE workers ADD COLUMN last_name TEXT;",
          args: []
        }], false);
        console.log('Migration completed: first_name and last_name added to workers');
      }
    } catch (photoMigrationError) {
      console.error('photo_uri migration error (non-fatal):', photoMigrationError);
    }

    // Migration: Add is_empty to skills table if missing
    try {
      const skillsInfo = await db.execAsync([{
        sql: 'PRAGMA table_info(skills);',
        args: []
      }], true);
      const skillCols = (skillsInfo[0].rows || []).map(c => c.name);
      if (!skillCols.includes('is_empty')) {
        await db.execAsync([{
          sql: "ALTER TABLE skills ADD COLUMN is_empty INTEGER DEFAULT 0;",
          args: []
        }], false);
        console.log('Migration completed: is_empty added to skills');
      }
    } catch (skillMigrationError) {
      console.error('skills is_empty migration error (non-fatal):', skillMigrationError);
    }

    // Migration: Add time_locked to skills table if missing
    try {
      const skillsInfo2 = await db.execAsync([{
        sql: 'PRAGMA table_info(skills);',
        args: []
      }], true);
      const skillCols2 = (skillsInfo2[0].rows || []).map(c => c.name);
      if (!skillCols2.includes('time_locked')) {
        await db.execAsync([{
          sql: "ALTER TABLE skills ADD COLUMN time_locked INTEGER DEFAULT 0;",
          args: []
        }], false);
        console.log('Migration completed: time_locked added to skills');
      }
    } catch (timeLockErr) {
      console.error('skills time_locked migration error (non-fatal):', timeLockErr);
    }

    // Migration: Create teams and worker_teams tables if missing
    try {
      await db.execAsync([{
        sql: `CREATE TABLE IF NOT EXISTS teams (
          id TEXT PRIMARY KEY,
          name TEXT NOT NULL,
          color_slot INTEGER NOT NULL DEFAULT 0,
          created_at TEXT DEFAULT CURRENT_TIMESTAMP
        );`,
        args: []
      }], false);
      await db.execAsync([{
        sql: `CREATE TABLE IF NOT EXISTS worker_teams (
          worker_id TEXT PRIMARY KEY,
          team_id TEXT NOT NULL,
          FOREIGN KEY (worker_id) REFERENCES workers(id) ON DELETE CASCADE,
          FOREIGN KEY (team_id) REFERENCES teams(id) ON DELETE CASCADE
        );`,
        args: []
      }], false);
    } catch (teamsMigrationError) {
      console.error('teams migration error (non-fatal):', teamsMigrationError);
    }

    // Migration: Add sort_order to teams table if missing
    try {
      const teamsOrderInfo = await db.execAsync([{ sql: 'PRAGMA table_info(teams);', args: [] }], true);
      const teamOrderCols = (teamsOrderInfo[0].rows || []).map(c => c.name);
      if (!teamOrderCols.includes('sort_order')) {
        await db.execAsync([{ sql: 'ALTER TABLE teams ADD COLUMN sort_order INTEGER DEFAULT 0;', args: [] }], false);
        await db.execAsync([{ sql: 'UPDATE teams SET sort_order = rowid;', args: [] }], false);
        console.log('Migration completed: sort_order added to teams');
      }
    } catch (teamSortErr) {
      console.error('teams sort_order migration error (non-fatal):', teamSortErr);
    }

    // shift_roles: roles assigned directly to a shift (not through a skill folder)
    try {
      await db.execAsync([{
        sql: `CREATE TABLE IF NOT EXISTS shift_roles (
          shift_id TEXT NOT NULL,
          role_id TEXT NOT NULL,
          PRIMARY KEY (shift_id, role_id),
          FOREIGN KEY (shift_id) REFERENCES shifts(id) ON DELETE CASCADE,
          FOREIGN KEY (role_id) REFERENCES roles(id) ON DELETE CASCADE
        );`,
        args: []
      }], false);
    } catch (shiftRolesErr) {
      console.error('shift_roles migration error (non-fatal):', shiftRolesErr);
    }

    // list_column_assignments: persist which worker is pinned to each list view column
    try {
      await db.execAsync([{
        sql: `CREATE TABLE IF NOT EXISTS list_column_assignments (
          col_index INTEGER PRIMARY KEY,
          worker_id TEXT
        );`,
        args: []
      }], false);
    } catch (lcaMigrationError) {
      console.error('list_column_assignments migration error (non-fatal):', lcaMigrationError);
    }

    // day_column_layouts: persist user-defined column ordering from DayBreakdownModal
    try {
      await db.execAsync([{
        sql: `CREATE TABLE IF NOT EXISTS day_column_layouts (
          date TEXT PRIMARY KEY,
          layout_json TEXT NOT NULL
        );`,
        args: []
      }], false);
    } catch (dclError) {
      console.error('day_column_layouts migration error (non-fatal):', dclError);
    }

    // parent_shift_id: tag entries created via addShiftEntries so they render as one pill
    try {
      await db.execAsync([{ sql: `ALTER TABLE schedule_entries ADD COLUMN parent_shift_id TEXT;`, args: [] }], false);
    } catch (_) { /* column already exists on re-init */ }

    // Migration v1: one-time reset — clear all catalogue items (roles, skills, shifts) and derived data.
    // Catalogue is now drag-and-drop only; users build their catalogue fresh from scratch.
    try {
      const versionResult = await db.execAsync([{ sql: 'PRAGMA user_version;', args: [] }], true);
      const currentVersion = (versionResult[0].rows?.[0] || {}).user_version ?? 0;
      if (currentVersion < 1) {
        await db.execAsync([
          { sql: 'DELETE FROM schedule_entries;', args: [] },
          { sql: 'DELETE FROM pattern_entries;', args: [] },
          { sql: 'DELETE FROM patterns;', args: [] },
          { sql: 'DELETE FROM worker_shifts;', args: [] },
          { sql: 'DELETE FROM worker_roles;', args: [] },
          { sql: 'DELETE FROM worker_skills;', args: [] },
          { sql: 'DELETE FROM shift_roles;', args: [] },
          { sql: 'DELETE FROM shift_skills;', args: [] },
          { sql: 'DELETE FROM shift_timeslots;', args: [] },
          { sql: 'DELETE FROM skill_roles;', args: [] },
          { sql: 'DELETE FROM timeslot_roles;', args: [] },
          { sql: 'DELETE FROM timeslots;', args: [] },
          { sql: 'DELETE FROM shifts;', args: [] },
          { sql: 'DELETE FROM skills;', args: [] },
          { sql: 'DELETE FROM roles;', args: [] },
        ], false);
        await db.execAsync([{ sql: 'PRAGMA user_version = 1;', args: [] }], false);
        console.log('Migration v1 complete: catalogue reset to empty state');
      }
    } catch (v1Err) {
      console.error('v1 catalogue reset migration error (non-fatal):', v1Err);
    }

    // Migration v2: reset workers + teams; nickname (name) auto-computed from first+last going forward.
    try {
      const v2Result = await db.execAsync([{ sql: 'PRAGMA user_version;', args: [] }], true);
      const v2Version = (v2Result[0].rows?.[0] || {}).user_version ?? 0;
      if (v2Version < 2) {
        await db.execAsync([
          { sql: 'DELETE FROM schedule_entries;', args: [] },
          { sql: 'DELETE FROM worker_availability;', args: [] },
          { sql: 'DELETE FROM worker_skills;', args: [] },
          { sql: 'DELETE FROM worker_roles;', args: [] },
          { sql: 'DELETE FROM worker_shifts;', args: [] },
          { sql: 'DELETE FROM worker_teams;', args: [] },
          { sql: 'DELETE FROM workers;', args: [] },
          { sql: 'DELETE FROM teams;', args: [] },
        ], false);
        await db.execAsync([{ sql: 'PRAGMA user_version = 2;', args: [] }], false);
        console.log('Migration v2 complete: workers and teams reset');
      }
    } catch (v2Err) {
      console.error('v2 reset migration error (non-fatal):', v2Err);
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
