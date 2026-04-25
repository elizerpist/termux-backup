import { useState, useEffect, useRef } from 'react';
import { ScheduleDB } from '../database/ScheduleDB';

export const useSchedule = (year, month) => {
  const [entries, setEntries] = useState({});
  const [loading, setLoading] = useState(true);
  const loadParamsRef = useRef({ year, month });
  loadParamsRef.current = { year, month };

  const loadEntries = async () => {
    const { year: y, month: m } = loadParamsRef.current;
    setLoading(true);
    try {
      const months = [-2, -1, 0, 1, 2].map(offset => new Date(y, m + offset, 1));
      const results = await Promise.all(
        months.map(d => ScheduleDB.getEntriesByMonth(d.getFullYear(), d.getMonth()))
      );
      const allEntries = Object.assign({}, ...results);
      const dateCount = Object.keys(allEntries).length;
      const totalPills = Object.values(allEntries).reduce((sum, arr) => sum + arr.length, 0);
      console.log(`loadEntries: ${dateCount} dates, ${totalPills} total pills`);
      setEntries(allEntries);
    } catch (error) {
      if (error.message?.includes('Database not initialized')) {
        setEntries({});
      } else {
        console.error('Error loading schedule entries:', error);
      }
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    const timer = setTimeout(loadEntries, 200);
    return () => clearTimeout(timer);
  }, [year, month]);

  /**
   * Fast targeted refresh — reloads only the single changed date.
   * ~5x faster than loadEntries() which reloads all 5 months.
   */
  const refreshDate = async (dateStr) => {
    try {
      const dateEntries = await ScheduleDB.getEntriesForDate(dateStr);
      setEntries(prev => ({ ...prev, [dateStr]: dateEntries }));
    } catch (error) {
      console.error('refreshDate error:', error);
      await loadEntries(); // fallback to full reload
    }
  };

  /**
   * Add a role directly to a date (force = skip duplicate check if true).
   */
  const addRoleToDate = async (date, roleId, force = false) => {
    try {
      if (force) {
        await ScheduleDB.addRoleEntry(date, roleId, 'role', null);
        await refreshDate(date);
      } else {
        const exists = await ScheduleDB.hasRoleEntry(date, roleId);
        if (!exists) {
          await ScheduleDB.addRoleEntry(date, roleId, 'role', null);
          await refreshDate(date);
        }
      }
    } catch (error) {
      console.error('Error adding role to date:', error);
    }
  };

  /**
   * Route drop item to the correct ScheduleDB method.
   * item: { type: 'role'|'skill'|'timeslot'|'shift', id }
   */
  const addItemToDate = async (date, item, force = false) => {
    try {
      switch (item.type) {
        case 'role':
          await addRoleToDate(date, item.id, force);
          break;
        case 'skill':
          await ScheduleDB.addSkillEntries(date, item.id);
          await refreshDate(date);
          break;
        case 'timeslot':
          await ScheduleDB.addTimeslotEntries(date, item.id);
          await refreshDate(date);
          break;
        case 'shift':
          await ScheduleDB.addShiftEntries(date, item.id);
          await refreshDate(date);
          break;
        default:
          console.warn('addItemToDate: unknown type', item.type);
      }
    } catch (error) {
      console.error('Error adding item to date:', error);
    }
  };

  const removeRoleFromDate = async (date, roleId) => {
    try {
      await ScheduleDB.removeRoleEntries(date, roleId);
      await refreshDate(date);
    } catch (error) {
      console.error('Error removing role from date:', error);
    }
  };

  const removeOneRoleFromDate = async (date, roleId) => {
    try {
      await ScheduleDB.removeOneEntry(date, roleId);
      await refreshDate(date);
    } catch (error) {
      console.error('Error removing one role from date:', error);
    }
  };

  const toggleRoleOnDate = async (date, roleId) => {
    try {
      const action = await ScheduleDB.toggleEntry(date, roleId);
      await refreshDate(date);
      return action;
    } catch (error) {
      console.error('Error toggling role on date:', error);
      return null;
    }
  };

  const getEntriesForDate = (date) => {
    return entries[date] || [];
  };

  return {
    entries,
    loading,
    addRoleToDate,
    addItemToDate,
    removeRoleFromDate,
    removeOneRoleFromDate,
    toggleRoleOnDate,
    getEntriesForDate,
    refreshEntries: loadEntries,
    // Legacy aliases for components still using skill naming
    addSkillToDate: addRoleToDate,
    removeSkillFromDate: removeRoleFromDate,
    removeOneSkillFromDate: removeOneRoleFromDate,
    toggleSkillOnDate: toggleRoleOnDate,
  };
};
