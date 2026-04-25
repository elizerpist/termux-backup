import { useState, useEffect, useCallback } from 'react';
import { PatternDB } from '../database/PatternDB';

export function usePatterns() {
  const [patterns, setPatterns] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  const refreshPatterns = useCallback(async () => {
    try {
      setLoading(true);
      setError(null);
      const data = await PatternDB.getAllPatterns();
      setPatterns(data);
    } catch (err) {
      console.error('Error refreshing patterns:', err);
      setError(err);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    refreshPatterns();
  }, [refreshPatterns]);

  return {
    patterns,
    loading,
    error,
    refreshPatterns,
  };
}
