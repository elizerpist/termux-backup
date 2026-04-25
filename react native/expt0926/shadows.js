// Centralized shadow system for the app

export const SHADOWS = {
  // Base shadow - used for all header states and components
  base: {
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 10 },
    shadowOpacity: 0.3,  // Erős opacity teszteléshez (0.15 -> 0.3)
    shadowRadius: 15,    // Csökkentett radius élesebb árnyékhoz
    elevation: 8,        // Nagyobb elevation Android-hoz
  },
  
  // No shadow - for elements that should not cast shadows
  none: {
    shadowColor: 'transparent',
    shadowOffset: { width: 0, height: 0 },
    shadowOpacity: 0,
    shadowRadius: 0,
    elevation: 0,
  }
};