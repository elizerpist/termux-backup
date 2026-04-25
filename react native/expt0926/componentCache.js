import React from 'react';

/**
 * Singleton Component Cache System
 * Pre-renders and caches all components to prevent re-renders
 */
class ComponentCache {
  constructor() {
    this.cache = new Map();
    this.initialized = false;
  }

  // Initialize cache with all components
  initialize(components) {
    if (this.initialized) return;
    
    console.log('🔄 Initializing component cache...');
    
    // Pre-render and cache all components
    Object.entries(components).forEach(([key, component]) => {
      this.cache.set(key, component);
    });
    
    this.initialized = true;
    console.log('✅ Component cache initialized with', this.cache.size, 'components');
  }

  // Get cached component or create new one
  get(key, fallbackComponent) {
    if (this.cache.has(key)) {
      return this.cache.get(key);
    }
    
    // Create and cache new component if not exists
    if (fallbackComponent) {
      this.cache.set(key, fallbackComponent);
      return fallbackComponent;
    }
    
    return null;
  }

  // Update cache with new component
  update(key, component) {
    this.cache.set(key, component);
  }

  // Clear specific cache entry
  clear(key) {
    this.cache.delete(key);
  }

  // Clear all cache
  clearAll() {
    this.cache.clear();
    this.initialized = false;
  }

  // Get cache stats
  getStats() {
    return {
      size: this.cache.size,
      keys: Array.from(this.cache.keys()),
      initialized: this.initialized
    };
  }
}

// Export singleton instance
export const componentCache = new ComponentCache();

/**
 * HOC to cache React components
 */
export const withCache = (Component, cacheKey) => {
  return React.memo((props) => {
    const cacheKeyWithProps = `${cacheKey}_${JSON.stringify(props)}`;
    
    // Try to get from cache first
    let cachedComponent = componentCache.get(cacheKeyWithProps);
    
    if (!cachedComponent) {
      // Create new component and cache it
      cachedComponent = <Component {...props} />;
      componentCache.update(cacheKeyWithProps, cachedComponent);
    }
    
    return cachedComponent;
  });
};

/**
 * Static component factory - creates components that never re-render
 */
export const createStaticComponent = (Component, props, cacheKey) => {
  const key = cacheKey || `static_${Component.name}_${Date.now()}`;
  
  return componentCache.get(key, <Component {...props} />);
};

export default componentCache;