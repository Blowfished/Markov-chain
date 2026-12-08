'use strict';

var assert = require('assert');
var Markov = require('./markov.js');

var EPSILON = 1e-12;
var passed = 0;
var failed = 0;

function test(name, fn) {
  try {
    fn();
    console.log('PASS:', name);
    passed += 1;
  } catch (err) {
    console.error('FAIL:', name);
    console.error('  ', err && err.stack ? err.stack : err);
    failed += 1;
  }
}

function assertClose(actual, expected, message) {
  assert(
    Math.abs(actual - expected) < EPSILON,
    (message ? message + ': ' : '') + 'expected ' + expected + ', got ' + actual
  );
}

function assertRowsSumToOne(chain) {
  for (var i = 0; i < chain.stateCount; i++) {
    var rowSum = chain.probabilities[i].reduce(function (acc, p) {
      return acc + p;
    }, 0);
    if (chain.rowTotals[i] > 0) {
      assertClose(
        rowSum,
        1,
        'Row "' + chain.states[i] + '" with outgoing transitions should sum to 1'
      );
      assertClose(
        chain.probRowTotals[i],
        1,
        'probRowTotals["' + chain.states[i] + '"] should be 1'
      );
    } else {
      assert.strictEqual(
        rowSum,
        0,
        'Row "' + chain.states[i] + '" with no outgoing transitions should sum to 0'
      );
      assert.strictEqual(chain.probRowTotals[i], 0);
    }
  }
}

// 1. Primary verification case from specification
test('Primary example: a,b,c,g,e,d,c,f,a,a,d,b,c', function () {
  var input = 'a,b,c,g,e,d,c,f,a,a,d,b,c';
  var chain = Markov.buildMarkovChain(input);

  assert.strictEqual(chain.stateCount, 7, 'Should have 7 states');
  assert.strictEqual(chain.transitionCount, 12, 'Should have 12 transitions');
  assert.deepStrictEqual(chain.states, ['a', 'b', 'c', 'd', 'e', 'f', 'g']);
  assert.strictEqual(chain.terminalStates.length, 0);

  // a -> a, b, d: 1/3 each
  assertClose(Markov.getProbability(chain, 'a', 'a'), 1 / 3, 'a -> a');
  assertClose(Markov.getProbability(chain, 'a', 'b'), 1 / 3, 'a -> b');
  assertClose(Markov.getProbability(chain, 'a', 'd'), 1 / 3, 'a -> d');
  assert.strictEqual(Markov.getProbability(chain, 'a', 'c'), 0, 'a -> c');
  assert.strictEqual(Markov.getProbability(chain, 'a', 'e'), 0, 'a -> e');
  assert.strictEqual(Markov.getProbability(chain, 'a', 'f'), 0, 'a -> f');
  assert.strictEqual(Markov.getProbability(chain, 'a', 'g'), 0, 'a -> g');

  // b -> c: 1
  assertClose(Markov.getProbability(chain, 'b', 'c'), 1, 'b -> c');
  assert.strictEqual(Markov.getCount(chain, 'b', 'c'), 2, 'b -> c count');

  // c -> f, g: 0.5 each
  assertClose(Markov.getProbability(chain, 'c', 'f'), 0.5, 'c -> f');
  assertClose(Markov.getProbability(chain, 'c', 'g'), 0.5, 'c -> g');
  assert.strictEqual(Markov.getProbability(chain, 'c', 'a'), 0, 'c -> a');

  // d -> b, c: 0.5 each
  assertClose(Markov.getProbability(chain, 'd', 'b'), 0.5, 'd -> b');
  assertClose(Markov.getProbability(chain, 'd', 'c'), 0.5, 'd -> c');

  // e -> d: 1, f -> a: 1, g -> e: 1
  assertClose(Markov.getProbability(chain, 'e', 'd'), 1, 'e -> d');
  assertClose(Markov.getProbability(chain, 'f', 'a'), 1, 'f -> a');
  assertClose(Markov.getProbability(chain, 'g', 'e'), 1, 'g -> e');

  // Verify every row with outgoing transitions sums to 1
  assertRowsSumToOne(chain);
});

// 2. Parsing: commas, spaces, newlines, empty entries, multi-character, case-sensitive
test('Parsing mixed separators, multi-character names, and case sensitivity', function () {
  var tokens = Markov.parseSequence('  sunny, rainy\ncloudy   , , Sunny\trainy , ');
  assert.deepStrictEqual(tokens, ['sunny', 'rainy', 'cloudy', 'Sunny', 'rainy']);

  var chain = Markov.buildMarkovChain(tokens);
  assert.strictEqual(chain.stateCount, 4, 'Sunny and sunny must be distinct');
  assert.strictEqual(chain.transitionCount, 4);
  assertClose(Markov.getProbability(chain, 'sunny', 'rainy'), 1);
  assertClose(Markov.getProbability(chain, 'Sunny', 'rainy'), 1);
  assertClose(Markov.getProbability(chain, 'rainy', 'cloudy'), 1);
  assertClose(Markov.getProbability(chain, 'cloudy', 'Sunny'), 1);
  assertRowsSumToOne(chain);
});

// 3. Validation: fewer than 2 states
test('Validation rejects empty or single-state sequences', function () {
  assert.deepStrictEqual(Markov.parseSequence('   , , \n  '), []);
  assert.throws(function () {
    Markov.buildMarkovChain('');
  }, /at least 2 states/i);
  assert.throws(function () {
    Markov.buildMarkovChain('onlyOne');
  }, /at least 2 states/i);
  assert.throws(function () {
    Markov.buildMarkovChain(', onlyOne , \n');
  }, /at least 2 states/i);
});

// 4. Terminal state (no outgoing transitions)
test('Terminal state has zero row and stops simulation cleanly', function () {
  var chain = Markov.buildMarkovChain('start, mid, end');
  assert.strictEqual(chain.stateCount, 3);
  assert.strictEqual(chain.transitionCount, 2);
  assert.deepStrictEqual(chain.terminalStates, ['end']);

  var endIdx = chain.indexByState['end'];
  assert.strictEqual(chain.hasOutgoing[endIdx], false);
  assert.strictEqual(chain.rowTotals[endIdx], 0);
  assert.deepStrictEqual(chain.counts[endIdx], [0, 0, 0]);
  assert.deepStrictEqual(chain.probabilities[endIdx], [0, 0, 0]);
  assertRowsSumToOne(chain);

  // Walk from start -> mid -> end, requesting 5 steps, should stop early after 2 steps
  var walk = Markov.simulateWalk(chain, 'start', 5, function () {
    return 0.5;
  });
  assert.deepStrictEqual(walk.path, ['start', 'mid', 'end']);
  assert.strictEqual(walk.stepsCompleted, 2);
  assert.strictEqual(walk.stoppedEarly, true);
  assert.strictEqual(walk.stoppedAt, 'end');

  // Starting directly at terminal state should stop at 0 steps
  var terminalWalk = Markov.simulateWalk(chain, 'end', 3, function () {
    return 0.5;
  });
  assert.deepStrictEqual(terminalWalk.path, ['end']);
  assert.strictEqual(terminalWalk.stepsCompleted, 0);
  assert.strictEqual(terminalWalk.stoppedEarly, true);
  assert.strictEqual(terminalWalk.stoppedAt, 'end');

  // Requesting exactly 2 steps reaches 'end' on the last step without stopping early
  var exactWalk = Markov.simulateWalk(chain, 'start', 2, function () {
    return 0.5;
  });
  assert.deepStrictEqual(exactWalk.path, ['start', 'mid', 'end']);
  assert.strictEqual(exactWalk.stepsCompleted, 2);
  assert.strictEqual(exactWalk.stoppedEarly, false);
});

// 5. Self-loops and two-way pairs
test('Single unique state self-loop and bidirectional pair', function () {
  var single = Markov.buildMarkovChain('x, x, x');
  assert.strictEqual(single.stateCount, 1);
  assert.strictEqual(single.transitionCount, 2);
  assertClose(Markov.getProbability(single, 'x', 'x'), 1);
  assertRowsSumToOne(single);

  var pair = Markov.buildMarkovChain('a, b, a, b, b');
  assertClose(Markov.getProbability(pair, 'a', 'b'), 1);
  assertClose(Markov.getProbability(pair, 'b', 'a'), 0.5);
  assertClose(Markov.getProbability(pair, 'b', 'b'), 0.5);
  assertRowsSumToOne(pair);
});

// 6. Deterministic simulator sampling
test('Simulator samples transitions according to cumulative probabilities', function () {
  var chain = Markov.buildMarkovChain('a,b,c,g,e,d,c,f,a,a,d,b,c');
  // From 'a': sorted targets are a (0..1/3), b (1/3..2/3), d (2/3..1)
  // Step 1 (r=0.0): a -> a
  // Step 2 (r=0.5): a -> b
  // Step 3 (r=0.9): b -> c (prob 1)
  // Step 4 (r=0.1): c -> f (0..0.5)
  // Step 5 (r=0.2): f -> a (prob 1)
  // Step 6 (r=0.8): a -> d (2/3..1)
  var rolls = [0.0, 0.5, 0.9, 0.1, 0.2, 0.8];
  var cursor = 0;
  var rng = function () {
    return rolls[cursor++];
  };

  var result = Markov.simulateWalk(chain, 'a', 6, rng);
  assert.deepStrictEqual(result.path, ['a', 'a', 'b', 'c', 'f', 'a', 'd']);
  assert.strictEqual(result.stepsCompleted, 6);
  assert.strictEqual(result.stoppedEarly, false);
});

// 7. Prototype keys & HTML special characters as state names
test('Handles prototype property names and HTML strings safely', function () {
  var chain = Markov.buildMarkovChain('__proto__, constructor, toString, <script>, __proto__');
  assert.strictEqual(chain.stateCount, 4);
  assert.strictEqual(chain.transitionCount, 4);
  assertClose(Markov.getProbability(chain, '__proto__', 'constructor'), 1);
  assertClose(Markov.getProbability(chain, 'constructor', 'toString'), 1);
  assertClose(Markov.getProbability(chain, 'toString', '<script>'), 1);
  assertClose(Markov.getProbability(chain, '<script>', '__proto__'), 1);
  assertRowsSumToOne(chain);
});

// 8. Stress test with 25 states
test('25-state chain maintains row probability sum = 1 for all non-terminal rows', function () {
  var seq = [];
  for (var i = 0; i < 120; i++) {
    seq.push('S' + String((i * 7 + (i % 5)) % 25));
  }
  var chain = Markov.buildMarkovChain(seq);
  assert.strictEqual(chain.stateCount, 25);
  assert.strictEqual(chain.transitionCount, 119);
  assertRowsSumToOne(chain);
});

// 9. State distribution v_n = v_0 * P^n on primary example
test('State distribution computes v_0, v_1, v_2, ..., v_n accurately', function () {
  var chain = Markov.buildMarkovChain('a,b,c,g,e,d,c,f,a,a,d,b,c');
  var dist = Markov.computeStateDistribution(chain, 'a', 10);

  assert.strictEqual(dist.distributions.length, 11);
  assert.deepStrictEqual(dist.absorbingSubstituted, []);

  // v_0 = [1, 0, 0, 0, 0, 0, 0]
  assert.deepStrictEqual(dist.distributions[0], [1, 0, 0, 0, 0, 0, 0]);

  // v_1 = [1/3, 1/3, 0, 1/3, 0, 0, 0]
  assertClose(dist.distributions[1][0], 1 / 3, 'v_1[a]');
  assertClose(dist.distributions[1][1], 1 / 3, 'v_1[b]');
  assertClose(dist.distributions[1][2], 0, 'v_1[c]');
  assertClose(dist.distributions[1][3], 1 / 3, 'v_1[d]');

  // v_2 = [1/9, 5/18, 1/2, 1/9, 0, 0, 0]
  assertClose(dist.distributions[2][0], 1 / 9, 'v_2[a]');
  assertClose(dist.distributions[2][1], 5 / 18, 'v_2[b]');
  assertClose(dist.distributions[2][2], 0.5, 'v_2[c]');
  assertClose(dist.distributions[2][3], 1 / 9, 'v_2[d]');
  assertClose(dist.distributions[2][4], 0, 'v_2[e]');

  // Every step sums to 1
  for (var k = 0; k <= 10; k++) {
    assertClose(dist.rowSums[k], 1, 'v_' + k + ' sum');
  }

  // steps = 0 returns just v_0
  var zeroDist = Markov.computeStateDistribution(chain, 'c', 0);
  assert.strictEqual(zeroDist.distributions.length, 1);
  assert.strictEqual(zeroDist.distributions[0][chain.indexByState['c']], 1);
});

// 10. State distribution treats terminal states as absorbing without mutating chain
test('State distribution treats no-outgoing states as staying in themselves only for distribution', function () {
  var chain = Markov.buildMarkovChain('a, b, end');
  var endIdx = chain.indexByState['end'];
  var aIdx = chain.indexByState['a'];
  var bIdx = chain.indexByState['b'];

  var dist = Markov.computeStateDistribution(chain, 'a', 4);
  assert.deepStrictEqual(dist.absorbingSubstituted, ['end']);

  // Step 0: a=1; Step 1: b=1; Step 2..4: end=1 (stays in itself)
  assertClose(dist.distributions[0][aIdx], 1);
  assertClose(dist.distributions[1][bIdx], 1);
  assertClose(dist.distributions[2][endIdx], 1);
  assertClose(dist.distributions[3][endIdx], 1);
  assertClose(dist.distributions[4][endIdx], 1);

  for (var k = 0; k <= 4; k++) {
    assertClose(dist.rowSums[k], 1, 'Step ' + k + ' sum');
  }

  // Confirm original chain transition matrix was NOT mutated
  assert.deepStrictEqual(chain.probabilities[endIdx], [0, 0, 0]);
  assert.strictEqual(chain.probRowTotals[endIdx], 0);
});

// 11. Sentence mode character extraction & Markov chain construction
test('Sentence mode extracts letters, punctuation, and other characters cleanly', function () {
  // Default includes punctuation, digits, and symbols
  assert.deepStrictEqual(
    Markov.parseSentenceLetters('Hello, World? 123!'),
    ['h', 'e', 'l', 'l', 'o', ',', 'w', 'o', 'r', 'l', 'd', '?', '1', '2', '3', '!']
  );

  // Can still opt into letters-only mode via includePunctuation: false
  assert.deepStrictEqual(
    Markov.parseSentenceLetters('Hello, World! 123', { includePunctuation: false }),
    ['h', 'e', 'l', 'l', 'o', 'w', 'o', 'r', 'l', 'd']
  );

  assert.deepStrictEqual(
    Markov.parseSentenceLetters("Don't stop!", { ignoreCase: false }),
    ['D', 'o', 'n', "'", 't', 's', 't', 'o', 'p', '!']
  );

  assert.deepStrictEqual(
    Markov.parseSentenceLetters('  hi,   there? ', { ignoreCase: true, includeSpaces: true }),
    ['h', 'i', ',', '\u2423', 't', 'h', 'e', 'r', 'e', '?']
  );

  assert.deepStrictEqual(
    Markov.parseSentenceLetters('12345 !@#', { includePunctuation: false }),
    []
  );
  assert.deepStrictEqual(Markov.parseSentenceLetters('   \t\n  '), []);

  var chars = Markov.parseSentenceLetters(Markov.EXAMPLE_SENTENCE);
  var chain = Markov.buildMarkovChain(chars);
  assert.strictEqual(chain.transitionCount, chars.length - 1);
  assert.strictEqual(chain.indexByState['.'] !== undefined, true);
  assertRowsSumToOne(chain);
});

// 12. Number sequences: numerical ordering, separated numbers, and digit streams
test('Number sequences sort numerically and handle separated numbers and digit streams', function () {
  // Separated integers, negatives, and decimals
  var tokens = Markov.parseNumberSequence('10, -2, 1.5, 2, -10, 0, 10', 'auto');
  assert.deepStrictEqual(tokens, ['10', '-2', '1.5', '2', '-10', '0', '10']);

  var chain = Markov.buildMarkovChain(tokens);
  assert.deepStrictEqual(chain.states, ['-10', '-2', '0', '1.5', '2', '10']);
  assertClose(Markov.getProbability(chain, 10, -2), 1);
  assertClose(Markov.getProbability(chain, -2, 1.5), 1);
  assertRowsSumToOne(chain);

  // Raw JS array of numbers works directly across APIs
  var numChain = Markov.buildMarkovChain([1, 2, 10, 2, 1]);
  assert.deepStrictEqual(numChain.states, ['1', '2', '10']);
  assertClose(Markov.getProbability(numChain, 2, 10), 0.5);
  assertClose(Markov.getProbability(numChain, 2, 1), 0.5);
  var walk = Markov.simulateWalk(numChain, 1, 2, function () {
    return 0.1;
  });
  assert.strictEqual(walk.path[0], '1');
  assert.strictEqual(walk.path[1], '2');
  var dist = Markov.computeStateDistribution(numChain, 1, 2);
  assertClose(dist.distributions[2][numChain.indexByState['1']], 0.5);
  assertClose(dist.distributions[2][numChain.indexByState['10']], 0.5);

  // Auto mode splits an unbroken digit stream (or decimal digit stream like pi)
  assert.deepStrictEqual(
    Markov.parseNumberSequence('314159', 'auto'),
    ['3', '1', '4', '1', '5', '9']
  );
  assert.deepStrictEqual(
    Markov.parseNumberSequence('3.14159', 'auto'),
    ['3', '1', '4', '1', '5', '9']
  );

  // Digits mode extracts every digit even across spaces/punctuation
  assert.deepStrictEqual(
    Markov.parseNumberSequence('3.14 15 92', 'digits'),
    ['3', '1', '4', '1', '5', '9', '2']
  );

  // Invalid non-numeric input throws in Numbers mode
  assert.throws(function () {
    Markov.parseNumberSequence('1, two, 3', 'auto');
  }, /Invalid number/i);
  assert.throws(function () {
    Markov.parseNumberSequence('abc', 'auto');
  }, /Invalid number/i);
});

// 13. Converged / stationary state vector tests
test('Converged state vector matches exact analytical stationary distribution', function () {
  var chain = Markov.buildMarkovChain('a,b,c,g,e,d,c,f,a,a,d,b,c');
  var fromA = Markov.computeStationaryDistribution(chain, 'a');
  var fromG = Markov.computeStationaryDistribution(chain, 'g');

  assert.strictEqual(fromA.status, 'converged');
  assert.strictEqual(fromA.converged, true);
  assert.strictEqual(fromA.dependsOnStart, false);
  assert.strictEqual(fromA.closedClassCount, 1);
  assert(fromA.residual < 1e-9, 'Residual should be tiny, got ' + fromA.residual);
  assertClose(fromA.sum, 1, 'Stationary vector sum');

  // Exact analytical solution for pi = pi * P:
  // [6/37, 5/37, 8/37, 6/37, 4/37, 4/37, 4/37]
  var expected = [6 / 37, 5 / 37, 8 / 37, 6 / 37, 4 / 37, 4 / 37, 4 / 37];
  for (var i = 0; i < expected.length; i++) {
    assert(
      Math.abs(fromA.vector[i] - expected[i]) < 1e-8,
      'State ' + chain.states[i] + ': expected ' + expected[i] + ', got ' + fromA.vector[i]
    );
    assert(
      Math.abs(fromG.vector[i] - expected[i]) < 1e-8,
      'Start from g should reach identical limit for ' + chain.states[i]
    );
  }
});

test('Converged state vector handles absorbing and periodic chains accurately', function () {
  // Absorbing chain: a -> b -> end
  var absChain = Markov.buildMarkovChain('a, b, end');
  var absLimit = Markov.computeStationaryDistribution(absChain, 'a');
  assert.strictEqual(absLimit.status, 'converged');
  assert.strictEqual(absLimit.converged, true);
  assert.deepStrictEqual(absLimit.absorbingSubstituted, ['end']);
  assertClose(absLimit.vector[absChain.indexByState['a']], 0);
  assertClose(absLimit.vector[absChain.indexByState['b']], 0);
  assertClose(absLimit.vector[absChain.indexByState['end']], 1);
  // Original probability matrix remains unmutated
  assert.deepStrictEqual(absChain.probabilities[absChain.indexByState['end']], [0, 0, 0]);

  // Periodic 2-cycle: a <-> b
  var cycle2 = Markov.buildMarkovChain('a, b, a, b, a');
  var stat2 = Markov.computeStationaryDistribution(cycle2, 'a');
  assert.strictEqual(stat2.status, 'periodic');
  assert.strictEqual(stat2.converged, false);
  assert.strictEqual(stat2.period, 2);
  assert(stat2.residual < 1e-9);
  assertClose(stat2.vector[0], 0.5);
  assertClose(stat2.vector[1], 0.5);

  // Periodic 3-cycle: 1 -> 2 -> 3 -> 1
  var cycle3 = Markov.buildMarkovChain('1, 2, 3, 1, 2, 3, 1');
  var stat3 = Markov.computeStationaryDistribution(cycle3, 1);
  assert.strictEqual(stat3.status, 'periodic');
  assert.strictEqual(stat3.period, 3);
  assert(stat3.residual < 1e-9);
  for (var j = 0; j < 3; j++) {
    assert(Math.abs(stat3.vector[j] - 1 / 3) < 1e-8);
  }
});

// 14. Sentence walk formatting
test('Sentence mode walk formats path as readable text with spaces restored', function () {
  assert.strictEqual(
    Markov.formatWalkAsSentence(['s', 'h', 'e', 's', 'e', 'l', 'l', 's']),
    'shesells'
  );
  assert.strictEqual(
    Markov.formatWalkAsSentence(['S', 'h', 'e', Markov.SPACE_SYMBOL, 's', 'e', 'l', 'l', 's']),
    'She sells'
  );
  assert.strictEqual(
    Markov.formatWalkAsSentence([
      'H', 'i', ',', Markov.SPACE_SYMBOL, 'o', 'k', '?'
    ]),
    'Hi, ok?'
  );
  assert.strictEqual(Markov.formatWalkAsSentence([]), '');
  assert.strictEqual(Markov.formatWalkAsSentence(null), '');

  var tokens = Markov.parseSentenceLetters('hi to hi', {
    ignoreCase: true,
    includeSpaces: true
  });
  var chain = Markov.buildMarkovChain(tokens);
  var walk = Markov.simulateWalk(chain, 'h', 5, function () {
    return 0;
  });
  var sentence = Markov.formatWalkAsSentence(walk.path);
  assert.strictEqual(sentence.indexOf(Markov.SPACE_SYMBOL), -1);
  assert.strictEqual(sentence.length, walk.path.length);
  assert.strictEqual(sentence, 'hi hi ');
});

// 15. Most probable (greedy) path simulation
test('Most probable walk deterministically chooses highest-probability next state', function () {
  // Transitions:
  // a -> b (3x), a -> c (1x)  => best from a is b (no tie)
  // b -> c (2x), b -> a (1x)  => best from b is c (no tie)
  // c -> a (2x)               => best from c is a (no tie)
  var chain = Markov.buildMarkovChain(['a', 'b', 'c', 'a', 'b', 'c', 'a', 'b', 'a', 'c', 'a']);
  var greedy = Markov.simulateMostProbableWalk(chain, 'a', 6);
  assert.deepStrictEqual(greedy.path, ['a', 'b', 'c', 'a', 'b', 'c', 'a']);
  assert.strictEqual(greedy.stepsCompleted, 6);
  assert.strictEqual(greedy.stoppedEarly, false);
  assert.strictEqual(greedy.tieCount, 0);

  // Tie-breaking is deterministic (sorted state order) and records tieCount
  var tieChain = Markov.buildMarkovChain(['a', 'c', 'a', 'b', 'a']);
  var tieWalk = Markov.simulateMostProbableWalk(tieChain, 'a', 4);
  // From a: b (1) and c (1) tie -> picks b; from b -> a; from a -> b; from b -> a
  assert.deepStrictEqual(tieWalk.path, ['a', 'b', 'a', 'b', 'a']);
  assert.strictEqual(tieWalk.tieCount, 2);

  // Stops early cleanly on a terminal state in a sentence
  var tokens = Markov.parseSentenceLetters('cat, cat, cat.', {
    ignoreCase: true,
    includeSpaces: true,
    includePunctuation: true
  });
  var sentChain = Markov.buildMarkovChain(tokens);
  // c -> a (3), a -> t (3), t -> , (2) vs . (1) => picks ',' -> ' ' -> 'c'
  var sentWalk = Markov.simulateMostProbableWalk(sentChain, 'c', 9);
  assert.strictEqual(Markov.formatWalkAsSentence(sentWalk.path), 'cat, cat, ');
  assert.strictEqual(sentWalk.stoppedEarly, false);

  // Starting from terminal '.' stops immediately
  var termWalk = Markov.simulateMostProbableWalk(sentChain, '.', 5);
  assert.deepStrictEqual(termWalk.path, ['.']);
  assert.strictEqual(termWalk.stepsCompleted, 0);
  assert.strictEqual(termWalk.stoppedEarly, true);
  assert.strictEqual(termWalk.stoppedAt, '.');
});

// 16. Sorting converged state vector from most to least common
test('sortStationaryIndices orders states from most to least common with deterministic ties', function () {
  var chain = Markov.buildMarkovChain('a,b,c,g,e,d,c,f,a,a,d,b,c');
  var stationary = Markov.computeStationaryDistribution(chain, 'a');
  var originalVector = stationary.vector.slice();

  var order = Markov.sortStationaryIndices(stationary.vector);
  var sortedStates = order.map(function (idx) {
    return stationary.states[idx];
  });

  // Analytical probabilities: c=8/37, a=6/37, d=6/37, b=5/37, e=4/37, f=4/37, g=4/37
  assert.deepStrictEqual(sortedStates, ['c', 'a', 'd', 'b', 'e', 'f', 'g']);
  assert.deepStrictEqual(stationary.vector, originalVector, 'Input vector should not be mutated');

  // Floating-point ties within tolerance preserve original index order
  var noisyTieOrder = Markov.sortStationaryIndices([0.2, 0.5, 0.5 + 1e-11, 0.0]);
  assert.deepStrictEqual(noisyTieOrder, [1, 2, 0, 3]);
});

// 17. Order-k model: context counts on a small string
test('buildOrderKModel builds sparse context counts accurately on small strings', function () {
  var tokens = Markov.parseSentenceLetters('ababc');
  var model = Markov.buildOrderKModel(tokens, 2);

  assert.strictEqual(model.order, 2);
  assert.strictEqual(model.tokenCount, 5);
  assert.strictEqual(model.transitionCount, 3);
  assert.strictEqual(model.contextCount, 2);
  assert.deepStrictEqual(model.contexts, ['ab', 'ba']);
  assert.strictEqual(Object.getPrototypeOf(model.transitions), null);

  // 'ab' -> 'a' (1), 'c' (1); 'ba' -> 'b' (1)
  assert.strictEqual(model.transitions['ab'].total, 2);
  assert.strictEqual(model.transitions['ab'].counts['a'], 1);
  assert.strictEqual(model.transitions['ab'].counts['c'], 1);
  assert.deepStrictEqual(model.transitions['ab'].nextTokens, ['a', 'c']);

  assert.strictEqual(model.transitions['ba'].total, 1);
  assert.strictEqual(model.transitions['ba'].counts['b'], 1);
  assert.deepStrictEqual(model.transitions['ba'].nextTokens, ['b']);
  assert.strictEqual(model.transitions['bc'], undefined);

  // 1 of 2 contexts ('ba') has only 1 possible next character
  assert.strictEqual(model.singleContinuationCount, 1);
  assertClose(model.singleContinuationRate, 0.5, 'singleContinuationRate');

  // Order 3 on 'banana': all 3 contexts have a single continuation
  var bananaModel = Markov.buildOrderKModel(Markov.parseSentenceLetters('banana'), 3);
  assert.strictEqual(bananaModel.contextCount, 3);
  assert.strictEqual(bananaModel.transitions['ban'].counts['a'], 1);
  assert.strictEqual(bananaModel.transitions['ana'].counts['n'], 1);
  assert.strictEqual(bananaModel.transitions['nan'].counts['a'], 1);
  assert.strictEqual(bananaModel.singleContinuationCount, 3);
  assertClose(bananaModel.singleContinuationRate, 1, 'banana singleContinuationRate');
});

// 18. Order-k model: k = 1 counts match buildMarkovChain
test('buildOrderKModel with k = 1 matches buildMarkovChain counts exactly', function () {
  var tokens = Markov.parseSentenceLetters(Markov.EXAMPLE_SENTENCE, {
    ignoreCase: true,
    includePunctuation: true,
    includeSpaces: true
  });
  var chain = Markov.buildMarkovChain(tokens);
  var model = Markov.buildOrderKModel(tokens, 1, { includeSpaces: true });

  assert.strictEqual(model.transitionCount, chain.transitionCount);

  for (var i = 0; i < chain.stateCount; i++) {
    var fromState = chain.states[i];
    var rowTotal = chain.rowTotals[i];
    var entry = model.transitions[fromState];

    if (rowTotal === 0) {
      assert.strictEqual(
        entry,
        undefined,
        'Terminal state "' + fromState + '" should not appear in sparse transitions map'
      );
    } else {
      assert(entry, 'Expected context "' + fromState + '" in order-1 model');
      assert.strictEqual(entry.total, rowTotal, 'Row total mismatch for "' + fromState + '"');
      for (var j = 0; j < chain.stateCount; j++) {
        var toState = chain.states[j];
        var expectedCount = Markov.getCount(chain, fromState, toState);
        var actualCount = entry.counts[toState] || 0;
        assert.strictEqual(
          actualCount,
          expectedCount,
          'Count mismatch for "' + fromState + '" -> "' + toState + '"'
        );
      }
    }
  }
});

// 19. Order-k generation: deterministic sampling with a fake rng
test('generateOrderK samples deterministically in proportion to counts with a fake rng', function () {
  // 'ababcaba' -> contexts:
  // 'ab': 'a' (2), 'c' (1) [total 3: [0, 2/3) => 'a', [2/3, 1) => 'c']
  // 'ba': 'b' (1)
  // 'bc': 'a' (1)
  // 'ca': 'b' (1)
  var tokens = Markov.parseSentenceLetters('ababcaba');
  var model = Markov.buildOrderKModel(tokens, 2);

  var rolls = [0.1, 0.0, 0.8, 0.0, 0.0, 0.5];
  var cursor = 0;
  var rng = function () {
    return rolls[cursor++];
  };

  var res = Markov.generateOrderK(model, 'ab', 6, rng);
  assert.deepStrictEqual(res.path, ['a', 'b', 'a', 'b', 'c', 'a', 'b', 'a']);
  assert.strictEqual(res.text, 'ababcaba');
  assert.strictEqual(res.lengthGenerated, 6);
  assert.strictEqual(res.restarts, 0);
  assert.strictEqual(res.randomStart, false);
  assert.strictEqual(cursor, 6);

  // Blank/null startContext selects a random context using rng
  var randRolls = [0.6, 0.0, 0.9];
  var rCursor = 0;
  var randRng = function () {
    return randRolls[rCursor++];
  };
  // model.contexts sorted: ['ab', 'ba', 'bc', 'ca'] -> floor(0.6 * 4) = 2 => 'bc'
  // Step 1 (0.0): 'bc' -> 'a' (window 'ca')
  // Step 2 (0.9): 'ca' -> 'b' (window 'ab')
  var randRes = Markov.generateOrderK(model, '', 2, randRng);
  assert.deepStrictEqual(randRes.startContext, ['b', 'c']);
  assert.strictEqual(randRes.randomStart, true);
  assert.strictEqual(randRes.text, 'bcab');
  assert.strictEqual(randRes.restarts, 0);

  // Unseen startContext throws a clear error
  assert.throws(function () {
    Markov.generateOrderK(model, 'zz', 5, function () {
      return 0;
    });
  }, /not seen/i);
});

// 20. Order-k generation: dead-end restart with and without spaces
test('generateOrderK handles dead-end contexts by restarting and reporting restart count', function () {
  // Without spaces: 'abc' at k = 2 has only 'ab' -> 'c'; 'bc' is a dead end
  var noSpaceModel = Markov.buildOrderKModel(['a', 'b', 'c'], 2);
  var resNoSpace = Markov.generateOrderK(noSpaceModel, 'ab', 4, function () {
    return 0;
  });
  // 'ab' -> 'c' (1), dead end 'bc' -> restart 'ab' (2,3), 'ab' -> 'c' (4)
  assert.strictEqual(resNoSpace.restarts, 1);
  assert.strictEqual(resNoSpace.lengthGenerated, 4);
  assert.deepStrictEqual(resNoSpace.path, ['a', 'b', 'c', 'a', 'b', 'c']);
  assert.strictEqual(resNoSpace.text, 'abcabc');

  // With spaces enabled: dead end appends SPACE_SYMBOL before restarting
  var spaceModel = Markov.buildOrderKModel(['a', 'b', 'c'], 2, { includeSpaces: true });
  var resSpace = Markov.generateOrderK(spaceModel, 'ab', 9, function () {
    return 0;
  });
  // 'ab' -> 'c' (1), restart #1 -> '␣','a','b' (2,3,4), 'ab' -> 'c' (5),
  // restart #2 -> '␣','a','b' (6,7,8), 'ab' -> 'c' (9)
  assert.strictEqual(resSpace.restarts, 2);
  assert.strictEqual(resSpace.lengthGenerated, 9);
  assert.strictEqual(resSpace.path[3], Markov.SPACE_SYMBOL);
  assert.strictEqual(resSpace.path[7], Markov.SPACE_SYMBOL);
  assert.strictEqual(resSpace.text, 'abc abc abc');

  // Sentence with spaces parsed via parseSentenceLetters auto-enables space insertion on dead end
  var sentTokens = Markov.parseSentenceLetters('cat dog', {
    ignoreCase: true,
    includeSpaces: true
  });
  var sentModel = Markov.buildOrderKModel(sentTokens, 2);
  assert.strictEqual(sentModel.includeSpaces, true);
  // Start at 'do' -> 'g' (dead end 'og'), restart picks index 1 ('ca') when r = 0.25 (5 contexts)
  var sentRes = Markov.generateOrderK(sentModel, 'do', 5, function () {
    return 0.25;
  });
  assert.strictEqual(sentRes.restarts, 1);
  assert.strictEqual(sentRes.lengthGenerated, 5);
  assert.strictEqual(sentRes.path[3], Markov.SPACE_SYMBOL);
  assert.strictEqual(sentRes.text, 'dog cat');
});

// 21. Order-k model: rejects inputs that are too short or invalid k
test('buildOrderKModel throws clear errors when input is too short or order is invalid', function () {
  assert.throws(function () {
    Markov.buildOrderKModel([], 1);
  }, /more than 1/i);

  assert.throws(function () {
    Markov.buildOrderKModel(['a'], 1);
  }, /more than 1/i);

  assert.throws(function () {
    Markov.buildOrderKModel(['a', 'b', 'c'], 3);
  }, /more than 3/i);

  assert.throws(function () {
    Markov.buildOrderKModel(['a', 'b'], 4);
  }, /more than 4/i);

  assert.throws(function () {
    Markov.buildOrderKModel(['a', 'b', 'c', 'd'], 0);
  }, /positive integer/i);

  assert.throws(function () {
    Markov.buildOrderKModel(['a', 'b', 'c', 'd'], 2.5);
  }, /positive integer/i);

  // Exact minimum length (k + 1) succeeds
  var minModel = Markov.buildOrderKModel(['a', 'b', 'c', 'd'], 3);
  assert.strictEqual(minModel.contextCount, 1);
  assert.strictEqual(minModel.transitions['abc'].counts['d'], 1);
});

console.log('\nSummary: ' + passed + ' passed, ' + failed + ' failed.');
if (failed > 0) {
  process.exit(1);
}
