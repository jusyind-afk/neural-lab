const { test } = require('node:test');
const assert = require('node:assert/strict');
const { Network, dataset } = require('../docs/model.js');

test('central differences agree with backprop for every weight and bias', () => {
  const net = new Network(7, 23);
  const points = dataset('moons', 12, 0.13, 0.25).train.slice(11);
  for (let i = 0; i < 9; i++) net.step(points, 0.03);
  const analytic = net.gradient(points);
  const eps = 1e-5;
  for (let i = 0; i < net.weights.length; i++) {
    const value = net.weights[i];
    net.weights[i] = value + eps;
    const plus = net.evaluate(points).loss;
    net.weights[i] = value - eps;
    const minus = net.evaluate(points).loss;
    net.weights[i] = value;
    const numeric = (plus - minus) / (2 * eps);
    assert.ok(Math.abs(numeric - analytic[i]) < 1e-8, `parameter ${i}`);
  }
});

test('splits are balanced, disjoint and seeded independently of the model', () => {
  const data = dataset('xor', 42, 0.1, 0.3);
  assert.deepEqual(data, dataset('xor', 42, 0.1, 0.3));
  assert.notDeepEqual(data, dataset('xor', 43, 0.1, 0.3));
  assert.equal(data.train.length, 168);
  assert.equal(data.test.length, 72);
  assert.equal(data.test.filter(p => p.label).length, 36);
  assert.equal(new Set([...data.train, ...data.test].map(p => JSON.stringify(p))).size, 240);
  assert.deepEqual(new Network(8, 42), new Network(8, 42));
});

test('loss stays finite for saturated logits', () => {
  const net = new Network(2, 1);
  for (const sign of [-1, 1]) {
    net.weights.fill(0);
    net.weights[8] = sign * 1000;
    assert.equal(net.evaluate([{x: 0, y: 0, label: Number(sign < 0)}]).loss, 1000);
  }
});

for (const kind of ['xor', 'moons', 'rings']) {
  test(`Adam learns ${kind} and generalizes to held-out points`, () => {
    for (const seed of [7, 42, 91]) {
      const { train, test } = dataset(kind, seed, 0.1, 0.25);
      const net = new Network(8, seed);
      const initial = net.evaluate(train).loss;
      for (let i = 0; i < 500; i++) net.step(train, 0.03);
      const end = net.evaluate(train), held = net.evaluate(test);
      assert.ok(end.loss < initial * 0.18, `${seed}: ${end.loss}`);
      assert.ok(held.accuracy >= 0.93, `${seed}: ${held.accuracy}`);
    }
  });
}
