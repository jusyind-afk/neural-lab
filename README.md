# Neural Lab

[Open the live demo](https://jusyind-afk.github.io/neural-lab/) · [简体中文](README.zh-CN.md)

Train a small neural network in your browser. Watch the boundary bend around two moons, separate an XOR pattern, or close around an inner ring. Every point, gradient and prediction is computed locally in vanilla JavaScript.

![A partially trained classifier separating two moons, with held-out points and loss curves](preview.png)

## Try it

Open `docs/index.html` in a modern browser, even offline. There is no install, build step, CDN or backend. For GitHub Pages, publish the `docs/` directory from the default branch.

The opening view is a real run paused after 160 epochs: Moons, seed 42, noise 0.10, 25% test, 8 hidden units, learning rate 0.030. Press **Play** to continue, **Step** for one update, or **Reset** to replay from epoch zero. Changing the data, seed, split or width resets the run. The learning rate changes in place.

1. Choose **Rings** and set hidden units to **1**. Run training. A single tanh unit can only put a straight line between classes, if it draws a boundary at all.
2. Switch to **8** units without changing the seed. The network can combine several directions to wrap around the inner ring.
3. Increase noise. Compare solid training loss with dashed test loss. Hiding test points changes the display only.

Circles and diamonds encode true labels. The field shows the predicted probability of class 1; its dark contour marks 50%. Tap, hover or focus the map and use arrow keys to inspect a prediction. Focus a hidden-layer tile to see its output weight.

## How it works

- A seeded generator produces 120 samples per class with independent Gaussian coordinate noise. The test fraction is reserved separately within each class. Only training samples contribute gradients. Initialization uses a separate seeded stream.
- The model maps two coordinates through a dense layer of 1–12 tanh units and a sigmoid output. It has `4 × width + 1` parameters. The loss is mean binary cross-entropy, evaluated from logits for numerical stability. Accuracy uses a 0.5 threshold.
- Each epoch computes a full-batch gradient by backpropagation and takes one bias-corrected Adam step (β₁ = 0.9, β₂ = 0.999, ε = 10⁻⁸). Runs stop at 2,000 epochs. The Canvas renderer samples a 151 × 115 grid and interpolates contour crossings; the probe evaluates the model directly.

## Tests

From the project root with Node.js 20 or newer, run `node --test`. The suite checks all weights and biases against central differences, extreme logits, deterministic splitting and convergence on all three datasets. Across seeds 7, 42 and 91, each 500-epoch test requires training loss below 18% of its starting value and held-out accuracy of at least 93%.

## Limits

These are small synthetic datasets, not benchmarks. A single split is noisy, and repeatedly choosing settings based on test results makes that split a validation set. The contour grid can miss narrow features; the probe is more precise. Training runs on the main thread, so animation speed varies by device. Reloading discards the run.
