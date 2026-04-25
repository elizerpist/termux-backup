import { useState, useEffect, useCallback } from 'react';
import { WorkerDB } from '../database/WorkerDB';

/**
 * Custom hook for managing workers data
 * @returns {Object} { workers, loading, refreshWorkers, error }
 */
export function useWorkers() {
  const [workers, setWorkers] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  const refreshWorkers = useCallback(async () => {
    try {
      setError(null);
      const data = await WorkerDB.getAllWorkers();
      setWorkers(data);
    } catch (err) {
      console.error('Error refreshing workers:', err);
      setError(err);
    } finally {
      setLoading(false); // clears initial loading; subsequent calls are silent
    }
  }, []);

  useEffect(() => {
    refreshWorkers();
  }, [refreshWorkers]);

  return {
    workers,
    loading,
    error,
    refreshWorkers
  };
}
