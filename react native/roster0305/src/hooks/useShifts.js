import { useState, useEffect, useCallback } from 'react';
import { ShiftDB } from '../database/ShiftDB';

export function useShifts() {
  const [shifts, setShifts] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  const refreshShifts = useCallback(async () => {
    try {
      setLoading(true);
      setError(null);
      const data = await ShiftDB.getAllShifts();
      setShifts(data);
    } catch (err) {
      console.error('Error refreshing shifts:', err);
      setError(err);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    refreshShifts();
  }, [refreshShifts]);

  return { shifts, loading, error, refreshShifts };
}
