import { useState, useEffect, useCallback } from 'react';
import { TimeslotDB } from '../database/TimeslotDB';

export function useTimeslots() {
  const [timeslots, setTimeslots] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  const refreshTimeslots = useCallback(async () => {
    try {
      setLoading(true);
      setError(null);
      const data = await TimeslotDB.getAllTimeslots();
      setTimeslots(data);
    } catch (err) {
      console.error('Error refreshing timeslots:', err);
      setError(err);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    refreshTimeslots();
  }, [refreshTimeslots]);

  return { timeslots, loading, error, refreshTimeslots };
}
