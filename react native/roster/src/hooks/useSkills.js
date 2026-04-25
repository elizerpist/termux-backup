import { useState, useEffect, useCallback } from 'react';
import { SkillDB } from '../database/SkillDB';

/**
 * Custom hook for managing skills data
 * @returns {Object} { skills, loading, refreshSkills, error }
 */
export function useSkills() {
  const [skills, setSkills] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  const refreshSkills = useCallback(async () => {
    try {
      setLoading(true);
      setError(null);
      const data = await SkillDB.getAllSkills();
      setSkills(data);
    } catch (err) {
      console.error('Error refreshing skills:', err);
      setError(err);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    refreshSkills();
  }, [refreshSkills]);

  return {
    skills,
    loading,
    error,
    refreshSkills
  };
}
