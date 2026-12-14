const test = require('node:test'), assert = require('node:assert/strict');
const U = require('../www/wheel.js');

test('weight: canonical kg shows as lbs and comes back as kg', () => {
  assert.equal(U.toD('w', 99, 'lbs'), 218); assert.equal(U.toD('w', 99, 'kg'), 99);
  assert.equal(U.fromD('w', 218, 'lbs'), 98.9); assert.equal(U.fromD('w', 99, 'lbs'), 44.9);
  assert.equal(U.fromD('w', 70.5, 'kg'), 70.5);
});
test('height: cm <-> total inches', () => {
  assert.equal(U.toD('h', 180, 'ft'), 71); assert.equal(U.fromD('h', 71, 'ft'), 180); assert.equal(U.toD('h', 180, 'cm'), 180);
});
test('wheel ranges are rebuilt per unit and cover the canonical range', () => {
  const kg = U.list('w', 'kg'), lb = U.list('w', 'lbs'), ft = U.list('h', 'ft');
  assert.equal(kg[0], 30); assert.equal(kg.at(-1), 250); assert.equal(kg[1] - kg[0], 0.5);
  assert.equal(lb[0], 66); assert.equal(lb.at(-1), 551); assert.equal(lb[1] - lb[0], 1);
  assert.equal(ft[0], 47); assert.equal(ft.at(-1), 91);
  assert.equal(U.list('a')[0], 12); assert.equal(U.list('p').at(-1), 60);
});
test('round trip keeps every lbs wheel value within the kg range', () => {
  for (const d of U.list('w', 'lbs')) { const c = U.fromD('w', d, 'lbs'); assert.ok(c >= 29.9 && c <= 250, d); assert.ok(Math.abs(U.toD('w', c, 'lbs') - d) <= 1); }
});
test('unknown units fall back to metric', () => { assert.equal(U.toD('a', 30, 'lbs'), 30); assert.equal(U.toD('w', 80, undefined), 80); });
