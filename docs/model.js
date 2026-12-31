'use strict';

// Classic script for offline use; the tests import the same implementation.
const Neural = (() => {
  function random(seed) {
    let state = seed >>> 0;
    return () => {
      state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
      return state / 4294967296;
    };
  }

  function dataset(kind, seed, noise, testFraction) {
    const rand = random(seed);
    const train = [], test = [];
    // Independent draws per class; hold out the same proportion of both.
    for (const label of [0, 1]) {
      for (let i = 0; i < 120; i++) {
        const a = Math.PI * rand();
        let x, y;
        if (kind === 'moons') {
          x = (Math.cos(a) - 0.5) * (label ? -1 : 1);
          y = (Math.sin(a) - 0.25) * (label ? -1 : 1);
        } else if (kind === 'rings') {
          const radius = label ? 1.15 : 0.48;
          x = radius * Math.cos(2 * a);
          y = radius * Math.sin(2 * a);
        } else if (kind === 'xor') {
          const sign = a > Math.PI / 2 ? 1 : -1;
          x = sign * (0.1 + rand() * 1.1);
          y = sign * (label ? -1 : 1) * (0.1 + rand() * 1.1);
        } else throw new Error('Unknown dataset');
        const r = noise * Math.sqrt(-2 * Math.log(1 - rand()));
        const angle = rand() * 2 * Math.PI;
        const split = i < Math.round(120 * testFraction) ? test : train;
        split.push({ x: x + r * Math.cos(angle), y: y + r * Math.sin(angle), label });
      }
    }
    return { train, test };
  }

  class Network {
    constructor(width, seed) {
      const rand = random(seed ^ 0x9e3779b9);
      this.width = width;
      this.epoch = 0;
      // Each unit has two input weights, one bias and one output weight.
      // Last scalar: output bias.
      this.weights = new Float64Array(4 * width + 1);
      this.first = new Float64Array(this.weights.length);
      this.second = new Float64Array(this.weights.length);
      for (let i = 0; i < width * 4; i++) {
        if (i % 4 !== 2) this.weights[i] = (rand() * 2 - 1) * Math.sqrt(6 / (width + (i % 4 === 3 ? 1 : 2)));
      }
    }

    activation(x, y, unit) {
      const i = unit * 4, w = this.weights;
      return Math.tanh(x * w[i] + y * w[i + 1] + w[i + 2]);
    }

    logit(x, y) {
      const w = this.weights;
      let z = w[w.length - 1];
      for (let u = 0; u < this.width; u++) z += this.activation(x, y, u) * w[4 * u + 3];
      return z;
    }

    predict(x, y) {
      return 1 / (1 + Math.exp(-this.logit(x, y)));
    }

    evaluate(points) {
      let loss = 0, correct = 0;
      for (const { x, y, label } of points) {
        const z = this.logit(x, y);
        loss += Math.max(0, z) - label * z + Math.log1p(Math.exp(-Math.abs(z)));
        correct += Number(z >= 0) === label ? 1 : 0;
      }
      return { loss: loss / points.length, accuracy: correct / points.length };
    }

    gradient(points) {
      const g = new Float64Array(this.weights.length);
      for (const { x, y, label } of points) {
        const delta = (this.predict(x, y) - label) / points.length;
        g[g.length - 1] += delta;
        for (let u = 0; u < this.width; u++) {
          const i = 4 * u, h = this.activation(x, y, u);
          const d = delta * this.weights[i + 3] * (1 - h * h);
          g[i] += x * d;
          g[i + 1] += y * d;
          g[i + 2] += d;
          g[i + 3] += delta * h;
        }
      }
      return g;
    }

    step(points, rate) {
      const g = this.gradient(points);
      this.epoch++;
      const c1 = 1 - 0.9 ** this.epoch, c2 = 1 - 0.999 ** this.epoch;
      for (let i = 0; i < g.length; i++) {
        this.first[i] = 0.9 * this.first[i] + 0.1 * g[i];
        this.second[i] = 0.999 * this.second[i] + 0.001 * g[i] ** 2;
        this.weights[i] -= rate * (this.first[i] / c1) / (Math.sqrt(this.second[i] / c2) + 1e-8);
      }
    }
  }
  return { dataset, Network };
})();

if (typeof module !== 'undefined') module.exports = Neural;
