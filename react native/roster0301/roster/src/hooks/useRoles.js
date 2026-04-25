import { useState, useEffect, useCallback } from 'react';
import { RoleDB } from '../database/RoleDB';

export function useRoles() {
  const [roles, setRoles] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  const refreshRoles = useCallback(async () => {
    try {
      setLoading(true);
      setError(null);
      const data = await RoleDB.getAllRoles();
      setRoles(data);
    } catch (err) {
      console.error('Error refreshing roles:', err);
      setError(err);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    refreshRoles();
  }, [refreshRoles]);

  return { roles, loading, error, refreshRoles };
}
