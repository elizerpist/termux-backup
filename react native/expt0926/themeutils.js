// Theme utility functions for dynamic color switching

export const THEME_COLORS = {
  TURQUOISE: '#06b6d4',
  PINK: '#ec4899',
  DARK: '#1f2937'
};

// Get the primary theme color based on the selected theme
export const getThemeColor = (themeSettings) => {
  if (!themeSettings || !themeSettings.theme) {
    return THEME_COLORS.TURQUOISE; // Default fallback
  }
  
  switch (themeSettings.theme) {
    case 'Pink':
      return THEME_COLORS.PINK;
    case 'Türkiz':
      return THEME_COLORS.TURQUOISE;
    case 'Sötét':
      return THEME_COLORS.DARK;
    default:
      return THEME_COLORS.TURQUOISE;
  }
};

// Get theme-specific variants for different UI elements
export const getThemeVariants = (themeSettings) => {
  const primaryColor = getThemeColor(themeSettings);
  
  return {
    primary: primaryColor,
    primaryLight: primaryColor + '20', // Add transparency
    primaryDark: primaryColor + 'CC', // Darker variant
    primaryFaded: primaryColor + '80', // Semi-transparent
    primaryVeryLight: primaryColor + '10', // Very light variant
  };
};

// Specific color functions for common UI elements
export const getFABColor = (themeSettings) => getThemeColor(themeSettings);
export const getBottomNavActiveColor = (themeSettings) => getThemeColor(themeSettings);
export const getCategoryButtonColor = (themeSettings) => getThemeColor(themeSettings);
export const getStageArrowColor = (themeSettings) => getThemeColor(themeSettings);
export const getMagnetStripColor = (themeSettings) => getThemeColor(themeSettings);
export const getPillAccentColor = (themeSettings) => getThemeColor(themeSettings);
export const getActionButtonColor = (themeSettings) => getThemeColor(themeSettings);

// Helper function to check if current theme is pink
export const isPinkTheme = (themeSettings) => {
  return themeSettings?.theme === 'Pink';
};

// Helper function to check if current theme is turquoise
export const isTurquoiseTheme = (themeSettings) => {
  return themeSettings?.theme === 'Türkiz';
};

// Helper function to check if current theme is dark
export const isDarkTheme = (themeSettings) => {
  return themeSettings?.theme === 'Sötét';
};

export default {
  getThemeColor,
  getThemeVariants,
  getFABColor,
  getBottomNavActiveColor,
  getCategoryButtonColor,
  getStageArrowColor,
  getMagnetStripColor,
  getPillAccentColor,
  getActionButtonColor,
  isPinkTheme,
  isTurquoiseTheme,
  isDarkTheme,
  THEME_COLORS
};