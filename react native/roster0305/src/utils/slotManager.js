import { COLOR_SLOTS } from '../constants/colorSlots';
import { ICON_SLOTS } from '../constants/iconSlots';
import { WORKER_COLOR_SLOTS } from '../constants/workerColorSlots';
import { ROLE_COLOR_SLOTS } from '../constants/roleColorSlots';
import { TEAM_COLOR_SLOTS } from '../constants/teamColorSlots';
import { SKILL_COLOR_SLOTS } from '../constants/skillColorSlots';
import { SHIFT_COLOR_SLOTS } from '../constants/shiftColorSlots';

// ─── Legacy (backward compat) ─────────────────────────────────────────────────

export function getColorForSlot(slot) {
  const colorSlot = COLOR_SLOTS.find(cs => cs.slot === slot);
  return colorSlot ? colorSlot.color : COLOR_SLOTS[0].color;
}

export function getIconForSlot(slot) {
  const iconSlot = ICON_SLOTS.find(is => is.slot === slot);
  return iconSlot ? iconSlot : ICON_SLOTS[0];
}

export function getColorSlotConfig(slot) {
  return COLOR_SLOTS.find(cs => cs.slot === slot) || COLOR_SLOTS[0];
}

export function getAllColorSlots() {
  return COLOR_SLOTS;
}

export function getAllIconSlots() {
  return ICON_SLOTS;
}

// ─── Worker ───────────────────────────────────────────────────────────────────

export function getAllWorkerColorSlots() {
  return WORKER_COLOR_SLOTS;
}

/** Returns [colorA, colorB] gradient pair for the given worker slot */
export function getWorkerGradientForSlot(slot) {
  const s = WORKER_COLOR_SLOTS.find(cs => cs.slot === slot);
  return s ? [s.colorA, s.colorB] : [WORKER_COLOR_SLOTS[0].colorA, WORKER_COLOR_SLOTS[0].colorB];
}

/** Returns the representative single color (colorA) for a worker slot */
export function getWorkerColorForSlot(slot) {
  const s = WORKER_COLOR_SLOTS.find(cs => cs.slot === slot);
  return s ? s.colorA : WORKER_COLOR_SLOTS[0].colorA;
}

// ─── Role ─────────────────────────────────────────────────────────────────────

export function getAllRoleColorSlots() {
  return ROLE_COLOR_SLOTS;
}

/** Returns [colorA, colorB] gradient pair for the given role slot */
export function getRoleGradientForSlot(slot) {
  const s = ROLE_COLOR_SLOTS.find(cs => cs.slot === slot);
  return s ? [s.colorA, s.colorB] : [ROLE_COLOR_SLOTS[0].colorA, ROLE_COLOR_SLOTS[0].colorB];
}

/** Returns the representative single color (colorA) for a role slot */
export function getRoleColorForSlot(slot) {
  const s = ROLE_COLOR_SLOTS.find(cs => cs.slot === slot);
  return s ? s.colorA : ROLE_COLOR_SLOTS[0].colorA;
}

// ─── Team (gradient) ─────────────────────────────────────────────────────────

export function getAllTeamColorSlots() {
  return TEAM_COLOR_SLOTS;
}

/** Returns [colorA, colorB] gradient pair for the given team slot */
export function getTeamGradientForSlot(slot) {
  const s = TEAM_COLOR_SLOTS.find(cs => cs.slot === slot);
  return s ? [s.colorA, s.colorB] : [TEAM_COLOR_SLOTS[0].colorA, TEAM_COLOR_SLOTS[0].colorB];
}

/** Returns the representative single color (colorA) for a team slot */
export function getTeamColorForSlot(slot) {
  const s = TEAM_COLOR_SLOTS.find(cs => cs.slot === slot);
  return s ? s.colorA : TEAM_COLOR_SLOTS[0].colorA;
}

// ─── Skill ────────────────────────────────────────────────────────────────────

export function getAllSkillColorSlots() {
  return SKILL_COLOR_SLOTS;
}

/** Returns [colorA, colorB] gradient pair for the given skill slot */
export function getSkillGradientForSlot(slot) {
  const s = SKILL_COLOR_SLOTS.find(cs => cs.slot === slot);
  return s ? [s.colorA, s.colorB] : [SKILL_COLOR_SLOTS[0].colorA, SKILL_COLOR_SLOTS[0].colorB];
}

/** Returns the representative single color (colorA) for a skill slot */
export function getSkillColorForSlot(slot) {
  const s = SKILL_COLOR_SLOTS.find(cs => cs.slot === slot);
  return s ? s.colorA : SKILL_COLOR_SLOTS[0].colorA;
}

// ─── Shift ────────────────────────────────────────────────────────────────────

export function getAllShiftColorSlots() {
  return SHIFT_COLOR_SLOTS;
}

/** Returns [colorA, colorB] gradient pair for the given shift slot */
export function getShiftGradientForSlot(slot) {
  const s = SHIFT_COLOR_SLOTS.find(cs => cs.slot === slot);
  return s ? [s.colorA, s.colorB] : [SHIFT_COLOR_SLOTS[0].colorA, SHIFT_COLOR_SLOTS[0].colorB];
}

/** Returns the representative single color (colorA) for a shift slot */
export function getShiftColorForSlot(slot) {
  const s = SHIFT_COLOR_SLOTS.find(cs => cs.slot === slot);
  return s ? s.colorA : SHIFT_COLOR_SLOTS[0].colorA;
}
