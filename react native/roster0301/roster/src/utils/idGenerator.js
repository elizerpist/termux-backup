/**
 * Generate a unique ID using timestamp + random string
 * This is compatible with React Native without external dependencies
 * @returns {string} Unique ID string
 */
export function generateId() {
  const timestamp = Date.now().toString(36);
  const randomPart = Math.random().toString(36).substring(2, 15);
  const randomPart2 = Math.random().toString(36).substring(2, 15);
  return `${timestamp}-${randomPart}${randomPart2}`;
}
