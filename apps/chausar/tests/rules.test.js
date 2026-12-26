import test from 'node:test';
import assert from 'node:assert/strict';
import { canMoveToken, nextTokenSteps, isSafeSquare, isWinner } from '../src/rules.js';

test('a goti can leave its courtyard only on a six',()=>{
  assert.equal(canMoveToken(-1,6),true);
  assert.equal(canMoveToken(-1,5),false);
});
test('moves must not overshoot the exact home count',()=>{
  assert.equal(canMoveToken(54,3),true);
  assert.equal(canMoveToken(54,4),false);
  assert.equal(canMoveToken(57,1),false);
});
test('entering the board starts on the player start square',()=>{
  assert.equal(nextTokenSteps(-1,6),0);
  assert.equal(nextTokenSteps(8,4),12);
});
test('illegal moves throw instead of mutating a token',()=>{
  assert.throws(()=>nextTokenSteps(-1,4),RangeError);
  assert.throws(()=>nextTokenSteps(56,2),RangeError);
});
test('safe squares wrap around the 52-space track',()=>{
  assert.equal(isSafeSquare(6),true);
  assert.equal(isSafeSquare(58),true);
  assert.equal(isSafeSquare(7),false);
});
test('winner requires all four gotis to be home',()=>{
  assert.equal(isWinner([57,57,57,57]),true);
  assert.equal(isWinner([57,57,56,57]),false);
  assert.equal(isWinner([57,57,57]),false);
});
