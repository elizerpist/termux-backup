/**
 * Central color distributor for all entity types.
 * All UI elements should import from here — changing a slot file immediately
 * propagates to every component that uses these functions.
 *
 * Every getter returns [colorA, colorB] for gradient rendering.
 * Use colorA as the representative "single color" fallback.
 */
import {
  getWorkerGradientForSlot, getWorkerColorForSlot,
  getRoleGradientForSlot,   getRoleColorForSlot,
  getSkillGradientForSlot,  getSkillColorForSlot,
  getShiftGradientForSlot,  getShiftColorForSlot,
  getTeamGradientForSlot,   getTeamColorForSlot,
} from './slotManager';

// ─── Worker ──────────────────────────────────────────────────────────────────
export const workerGradient   = (colorSlot) => getWorkerGradientForSlot(colorSlot ?? 0);
export const workerColorA     = (colorSlot) => getWorkerColorForSlot(colorSlot ?? 0);

// ─── Role ─────────────────────────────────────────────────────────────────────
export const roleGradient     = (colorSlot) => getRoleGradientForSlot(colorSlot ?? 0);
export const roleColorA       = (colorSlot) => getRoleColorForSlot(colorSlot ?? 0);

// ─── Skill ────────────────────────────────────────────────────────────────────
export const skillGradient    = (colorSlot) => getSkillGradientForSlot(colorSlot ?? 0);
export const skillColorA      = (colorSlot) => getSkillColorForSlot(colorSlot ?? 0);

// ─── Shift ────────────────────────────────────────────────────────────────────
export const shiftGradient    = (colorSlot) => getShiftGradientForSlot(colorSlot ?? 0);
export const shiftColorA      = (colorSlot) => getShiftColorForSlot(colorSlot ?? 0);

// ─── Team ─────────────────────────────────────────────────────────────────────
export const teamGradient     = (colorSlot) => getTeamGradientForSlot(colorSlot ?? 0);
export const teamColorA       = (colorSlot) => getTeamColorForSlot(colorSlot ?? 0);

/**
 * Universal entry pill color router for schedule entries.
 * Picks the right entity type based on entry fields.
 * Returns [colorA, colorB] gradient pair.
 */
export const entryGradient = (entry) => {
  if (entry.parent_shift_id) {
    return getShiftGradientForSlot(entry.groupColorSlot ?? entry.color_slot ?? 0);
  }
  if (entry.source_type === 'skill' && entry.source_id) {
    return getSkillGradientForSlot(
      entry.groupColorSlot ?? entry.skill_color_slot ?? entry.color_slot ?? 0
    );
  }
  return getRoleGradientForSlot(entry.color_slot ?? 0);
};

/** Returns colorA of the entry's gradient (convenient single-color fallback) */
export const entryColorA = (entry) => entryGradient(entry)[0];
