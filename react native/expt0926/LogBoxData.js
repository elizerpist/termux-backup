/**
 * Mock LogBoxData implementation
 * This file prevents LogBoxData import errors without modifying React Native internals
 * It provides empty implementations of LogBox functions to satisfy any imports
 */

// Mock functions that might be called by React Native
export const symbolicateLogNow = () => {};
export const symbolicateLogLazy = () => {};
export const retrySymbolicateLogNow = () => {};
export const addLog = () => {};
export const addException = () => {};
export const clear = () => {};
export const dismiss = () => {};
export const checkWarningFilter = () => false;
export const checkIgnoreFilter = () => false;
export const isMessageIgnored = () => false;
export const isLogBoxErrorMessage = () => false;

// Mock data structures
export const logs = [];
export const exceptions = [];
export const warnings = [];
export const errors = [];

// Mock configuration
export const isInstalled = false;
export const isDisabled = false;

// Default export as empty object
export default {};