import { COLOR_SLOTS } from '../constants/colorSlots';
import { ICON_SLOTS } from '../constants/iconSlots';

/**
 * Get color for a given slot number
 * @param {number} slot - Slot number (1, 2, or 3)
 * @returns {string} Hex color code
 */
export function getColorForSlot(slot) {
  const colorSlot = COLOR_SLOTS.find(cs => cs.slot === slot);
  return colorSlot ? colorSlot.color : COLOR_SLOTS[0].color;
}

/**
 * Get icon configuration for a given slot number
 * @param {number} slot - Slot number (1, 2, or 3)
 * @returns {Object} Icon configuration { iconName, iconLibrary }
 */
export function getIconForSlot(slot) {
  const iconSlot = ICON_SLOTS.find(is => is.slot === slot);
  return iconSlot ? iconSlot : ICON_SLOTS[0];
}

/**
 * Get color slot configuration
 * @param {number} slot - Slot number
 * @returns {Object} Color slot configuration
 */
export function getColorSlotConfig(slot) {
  return COLOR_SLOTS.find(cs => cs.slot === slot) || COLOR_SLOTS[0];
}

/**
 * Get all available color slots
 * @returns {Array} Array of color slot configurations
 */
export function getAllColorSlots() {
  return COLOR_SLOTS;
}

/**
 * Get all available icon slots
 * @returns {Array} Array of icon slot configurations
 */
export function getAllIconSlots() {
  return ICON_SLOTS;
}
