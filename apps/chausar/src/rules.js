export const TRACK_SIZE = 52;
export const HOME_STEPS = 57;
const SAFE_SQUARES = new Set([1,6,8,14,19,21,27,32,34,40,45,47]);

export function canMoveToken(steps, roll) {
  if (!Number.isInteger(roll) || roll < 1 || roll > 6 || steps >= HOME_STEPS) return false;
  if (steps === -1) return roll === 6;
  return steps >= 0 && steps + roll <= HOME_STEPS;
}
export function nextTokenSteps(steps, roll) {
  if (!canMoveToken(steps, roll)) throw new RangeError('Illegal Chausar move');
  return steps === -1 ? 0 : steps + roll;
}
export function isSafeSquare(trackIndex) {
  return SAFE_SQUARES.has(((trackIndex % TRACK_SIZE) + TRACK_SIZE) % TRACK_SIZE);
}
export function isWinner(tokenSteps) {
  return Array.isArray(tokenSteps) && tokenSteps.length === 4 && tokenSteps.every(step => step === HOME_STEPS);
}
