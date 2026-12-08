(function (root, factory) {
  'use strict';
  var api = factory();
  if (typeof module !== 'undefined' && module.exports) {
    module.exports = api;
  }
  if (root) {
    root.Markov = api;
  }
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';

  var EXAMPLE_SEQUENCE = 'a,b,c,g,e,d,c,f,a,a,d,b,c';
  var EXAMPLE_NUMBERS = '1, 2, 3, 2, 10, 3, 1, 2, 10, 1, 1, 3, 2';
  var EXAMPLE_DIGITS = '3.141592653589793238462643383279';
  var EXAMPLE_SENTENCE = 'She sells seashells by the seashore.';
  var SPACE_SYMBOL = '\u2423';
  var NUMERIC_TOKEN_RE = /^[+-]?(?:\d+(?:\.\d+)?|\.\d+)$/;

  /**
   * Parse raw text input into an ordered list of state names.
   * Splits on commas and/or whitespace (spaces, tabs, newlines),
   * trims whitespace, preserves case, and ignores empty entries.
   *
   * @param {string} input
   * @returns {string[]}
   */
  function parseSequence(input) {
    if (typeof input !== 'string') {
      return [];
    }
    var trimmed = input.trim();
    if (trimmed.length === 0) {
      return [];
    }
    var parts = trimmed.split(/[,\s]+/);
    var result = [];
    for (var i = 0; i < parts.length; i++) {
      var token = parts[i].trim();
      if (token.length > 0) {
        result.push(token);
      }
    }
    return result;
  }

  /**
   * Extract a sequence of characters from an English sentence/text for
   * character-level Markov chain analysis.
   *
   * @param {string} text
   * @param {object} [options]
   * @param {boolean} [options.ignoreCase=true] Convert letters to lowercase
   * @param {boolean} [options.includeSpaces=false] Include collapsed word spaces as '␣'
   * @param {boolean} [options.includePunctuation=true] Include punctuation, digits, and other symbols
   * @returns {string[]}
   */
  function parseSentenceLetters(text, options) {
    if (typeof text !== 'string') {
      return [];
    }
    var opts = options || {};
    var ignoreCase = opts.ignoreCase !== undefined ? Boolean(opts.ignoreCase) : true;
    var includeSpaces = Boolean(opts.includeSpaces);
    var includePunctuation =
      opts.includePunctuation !== undefined ? Boolean(opts.includePunctuation) : true;
    var letterRe = /\p{L}/u;
    var otherCharRe = /[\p{P}\p{N}\p{S}]/u;
    var spaceRe = /\s/;
    var chars = Array.from(text);
    var result = [];

    for (var i = 0; i < chars.length; i++) {
      var ch = chars[i];
      if (letterRe.test(ch)) {
        result.push(ignoreCase ? ch.toLowerCase() : ch);
      } else if (includePunctuation && otherCharRe.test(ch)) {
        result.push(ch);
      } else if (includeSpaces && spaceRe.test(ch)) {
        if (result.length > 0 && result[result.length - 1] !== SPACE_SYMBOL) {
          result.push(SPACE_SYMBOL);
        }
      }
    }

    if (includeSpaces && result.length > 0 && result[result.length - 1] === SPACE_SYMBOL) {
      result.pop();
    }

    return result;
  }

  /**
   * Parse a sequence of numbers from text.
   *
   * Modes:
   * - 'auto' (default): parses comma/whitespace-separated numbers when multiple
   *   tokens are present; if a single unbroken numeric string with 2+ digits is
   *   given (e.g. "314159265" or "3.14159265"), splits into individual digits.
   * - 'separated': parses signed integer/decimal numbers separated by commas,
   *   semicolons, or whitespace.
   * - 'digits': extracts every individual digit (0-9) in order.
   *
   * @param {string} input
   * @param {string} [mode='auto']
   * @returns {string[]}
   */
  function parseNumberSequence(input, mode) {
    if (typeof input !== 'string') {
      return [];
    }
    var trimmed = input.trim();
    if (trimmed.length === 0) {
      return [];
    }

    var parseMode = mode === 'separated' || mode === 'digits' ? mode : 'auto';

    if (parseMode === 'digits') {
      var digitMatches = trimmed.match(/\d/g);
      return digitMatches ? digitMatches : [];
    }

    var parts = trimmed.split(/[,\s;]+/).filter(function (token) {
      return token.length > 0;
    });

    if (parseMode === 'auto' && parts.length === 1) {
      var single = parts[0];
      if (NUMERIC_TOKEN_RE.test(single)) {
        var singleDigits = single.match(/\d/g);
        if (singleDigits && singleDigits.length >= 2) {
          return singleDigits;
        }
        return [single];
      }
      throw new Error(
        'Invalid number "' +
          single +
          '". Enter numbers separated by commas/spaces (e.g. 1, 2, 10, 3) or a digit sequence (e.g. 314159265).'
      );
    }

    var numbers = [];
    for (var i = 0; i < parts.length; i++) {
      var part = parts[i];
      if (!NUMERIC_TOKEN_RE.test(part)) {
        throw new Error(
          'Invalid number "' +
            part +
            '". Use Numbers mode for numeric values, or switch to Sequence mode for text states.'
        );
      }
      numbers.push(part);
    }
    return numbers;
  }

  /**
   * Check whether a state string represents a finite number literal.
   */
  function isNumericState(value) {
    return NUMERIC_TOKEN_RE.test(value);
  }

  /**
   * Deterministic comparison for sorting state names.
   * Numeric states sort in numerical order (before non-numeric states);
   * non-numeric states sort in case-sensitive code-point order.
   */
  function compareStates(a, b) {
    var aNum = isNumericState(a);
    var bNum = isNumericState(b);
    if (aNum && bNum) {
      var diff = Number(a) - Number(b);
      if (diff !== 0) return diff;
    } else if (aNum) {
      return -1;
    } else if (bNum) {
      return 1;
    }
    if (a < b) return -1;
    if (a > b) return 1;
    return 0;
  }

  /**
   * Build a first-order Markov chain from an observed sequence of states.
   *
   * @param {string[]|string} sequenceOrInput
   * @returns {object}
   */
  function buildMarkovChain(sequenceOrInput) {
    var sequence = Array.isArray(sequenceOrInput)
      ? sequenceOrInput.slice()
      : parseSequence(sequenceOrInput);

    if (sequence.length < 2) {
      throw new Error('Please enter at least 2 states to build a Markov chain.');
    }

    // Collect unique states safely (immune to prototype keys like __proto__, constructor)
    var seen = Object.create(null);
    var states = [];
    for (var i = 0; i < sequence.length; i++) {
      var s = String(sequence[i]);
      if (!seen[s]) {
        seen[s] = true;
        states.push(s);
      }
    }
    states.sort(compareStates);

    var n = states.length;
    var indexByState = Object.create(null);
    for (var idx = 0; idx < n; idx++) {
      indexByState[states[idx]] = idx;
    }

    // Initialize count matrix and row totals
    var counts = new Array(n);
    var rowTotals = new Array(n);
    for (var r = 0; r < n; r++) {
      var row = new Array(n);
      for (var c = 0; c < n; c++) {
        row[c] = 0;
      }
      counts[r] = row;
      rowTotals[r] = 0;
    }

    // Count consecutive transitions
    var transitionCount = sequence.length - 1;
    for (var t = 0; t < transitionCount; t++) {
      var fromIdx = indexByState[String(sequence[t])];
      var toIdx = indexByState[String(sequence[t + 1])];
      counts[fromIdx][toIdx] += 1;
      rowTotals[fromIdx] += 1;
    }

    // Compute probabilities, row probability sums, terminal states, and edge list
    var probabilities = new Array(n);
    var probRowTotals = new Array(n);
    var hasOutgoing = new Array(n);
    var terminalStates = [];
    var edges = [];

    for (var iRow = 0; iRow < n; iRow++) {
      var probRow = new Array(n);
      var total = rowTotals[iRow];
      var probSum = 0;

      if (total === 0) {
        hasOutgoing[iRow] = false;
        terminalStates.push(states[iRow]);
        for (var jZero = 0; jZero < n; jZero++) {
          probRow[jZero] = 0;
        }
      } else {
        hasOutgoing[iRow] = true;
        for (var jCol = 0; jCol < n; jCol++) {
          var cnt = counts[iRow][jCol];
          var prob = cnt / total;
          probRow[jCol] = prob;
          probSum += prob;
          if (cnt > 0) {
            edges.push({
              from: states[iRow],
              to: states[jCol],
              fromIndex: iRow,
              toIndex: jCol,
              count: cnt,
              probability: prob
            });
          }
        }
      }

      probabilities[iRow] = probRow;
      probRowTotals[iRow] = probSum;
    }

    return {
      sequence: sequence,
      sequenceLength: sequence.length,
      states: states,
      stateCount: n,
      transitionCount: transitionCount,
      indexByState: indexByState,
      counts: counts,
      rowTotals: rowTotals,
      probabilities: probabilities,
      probRowTotals: probRowTotals,
      hasOutgoing: hasOutgoing,
      terminalStates: terminalStates,
      edges: edges
    };
  }

  /**
   * Look up transition count from one state to another.
   */
  function getCount(chain, fromState, toState) {
    var i = chain.indexByState[String(fromState)];
    var j = chain.indexByState[String(toState)];
    if (i === undefined || j === undefined) {
      return 0;
    }
    return chain.counts[i][j];
  }

  /**
   * Look up transition probability from one state to another.
   */
  function getProbability(chain, fromState, toState) {
    var i = chain.indexByState[String(fromState)];
    var j = chain.indexByState[String(toState)];
    if (i === undefined || j === undefined) {
      return 0;
    }
    return chain.probabilities[i][j];
  }

  /**
   * Sample the next state index from a row of probabilities.
   * Returns -1 if the state has no outgoing transitions.
   */
  function sampleNextIndex(chain, currentIndex, rng) {
    if (chain.rowTotals[currentIndex] === 0) {
      return -1;
    }
    var randomFn = typeof rng === 'function' ? rng : Math.random;
    var r = randomFn();
    if (r < 0) r = 0;
    if (r >= 1) r = 1 - Number.EPSILON;

    var probRow = chain.probabilities[currentIndex];
    var cumulative = 0;
    var lastNonZero = -1;

    for (var j = 0; j < probRow.length; j++) {
      var p = probRow[j];
      if (p > 0) {
        lastNonZero = j;
        cumulative += p;
        if (r < cumulative) {
          return j;
        }
      }
    }

    return lastNonZero;
  }

  /**
   * Pick the next state index with the highest transition probability from currentIndex.
   * Ties are broken deterministically by choosing the first state in sorted state order.
   * Returns -1 if the state has no outgoing transitions.
   */
  function mostProbableNextIndex(chain, currentIndex) {
    if (chain.rowTotals[currentIndex] === 0) {
      return -1;
    }

    var countRow = chain.counts[currentIndex];
    var bestIndex = -1;
    var bestCount = 0;

    for (var j = 0; j < countRow.length; j++) {
      if (countRow[j] > bestCount) {
        bestCount = countRow[j];
        bestIndex = j;
      }
    }

    return bestIndex;
  }

  /**
   * Simulate a random walk starting from startState for up to `steps` transitions.
   * Stops immediately if a state with no outgoing transitions is reached.
   *
   * @param {object} chain
   * @param {string} startState
   * @param {number} steps
   * @param {function} [rng] Optional random number generator returning [0, 1)
   * @returns {object}
   */
  function simulateWalk(chain, startState, steps, rng) {
    var startKey = String(startState);
    var startIndex = chain.indexByState[startKey];
    if (startIndex === undefined) {
      throw new Error('Start state "' + startKey + '" is not in the Markov chain.');
    }

    var stepCount = Number(steps);
    if (!Number.isInteger(stepCount) || stepCount < 0) {
      throw new Error('Number of steps must be a non-negative integer.');
    }

    var path = [chain.states[startIndex]];
    var currentIndex = startIndex;

    for (var s = 0; s < stepCount; s++) {
      if (chain.rowTotals[currentIndex] === 0) {
        return {
          path: path,
          stepsRequested: stepCount,
          stepsCompleted: s,
          stoppedEarly: true,
          stoppedAt: chain.states[currentIndex],
          stopReason: 'no-outgoing'
        };
      }
      var nextIndex = sampleNextIndex(chain, currentIndex, rng);
      currentIndex = nextIndex;
      path.push(chain.states[currentIndex]);
    }

    return {
      path: path,
      stepsRequested: stepCount,
      stepsCompleted: stepCount,
      stoppedEarly: false,
      stoppedAt: null,
      stopReason: null
    };
  }

  /**
   * Generate a deterministic greedy walk starting from startState for up to `steps`
   * transitions by always selecting the highest-probability next state.
   * Ties are broken deterministically in sorted state order.
   * Stops immediately if a state with no outgoing transitions is reached.
   *
   * @param {object} chain
   * @param {string} startState
   * @param {number} steps
   * @returns {object}
   */
  function simulateMostProbableWalk(chain, startState, steps) {
    var startKey = String(startState);
    var startIndex = chain.indexByState[startKey];
    if (startIndex === undefined) {
      throw new Error('Start state "' + startKey + '" is not in the Markov chain.');
    }

    var stepCount = Number(steps);
    if (!Number.isInteger(stepCount) || stepCount < 0) {
      throw new Error('Number of steps must be a non-negative integer.');
    }

    var path = [chain.states[startIndex]];
    var currentIndex = startIndex;
    var tieCount = 0;

    for (var s = 0; s < stepCount; s++) {
      if (chain.rowTotals[currentIndex] === 0) {
        return {
          path: path,
          stepsRequested: stepCount,
          stepsCompleted: s,
          stoppedEarly: true,
          stoppedAt: chain.states[currentIndex],
          stopReason: 'no-outgoing',
          tieCount: tieCount
        };
      }
      var nextIndex = mostProbableNextIndex(chain, currentIndex);
      var bestCount = chain.counts[currentIndex][nextIndex];
      var tied = 0;
      for (var j = 0; j < chain.stateCount; j++) {
        if (chain.counts[currentIndex][j] === bestCount) {
          tied += 1;
        }
      }
      if (tied > 1) {
        tieCount += 1;
      }
      currentIndex = nextIndex;
      path.push(chain.states[currentIndex]);
    }

    return {
      path: path,
      stepsRequested: stepCount,
      stepsCompleted: stepCount,
      stoppedEarly: false,
      stoppedAt: null,
      stopReason: null,
      tieCount: tieCount
    };
  }

  /**
   * Build a sparse order-k character/token Markov model mapping each k-token
   * context to its observed next-token counts. Does not allocate an n x n matrix.
   *
   * @param {string[]} tokens
   * @param {number} k Positive integer order
   * @param {object} [options]
   * @param {boolean} [options.includeSpaces] Whether spaces are enabled (defaults to detecting SPACE_SYMBOL in tokens)
   * @returns {object}
   */
  function buildOrderKModel(tokens, k, options) {
    if (!Array.isArray(tokens)) {
      throw new Error('Tokens must be an array.');
    }

    var order = Number(k);
    if (!Number.isInteger(order) || order < 1) {
      throw new Error('Order k must be a positive integer.');
    }

    if (tokens.length <= order) {
      throw new Error(
        'Please provide more than ' +
          order +
          ' character' +
          (order === 1 ? '' : 's') +
          ' (at least ' +
          (order + 1) +
          ') to build an order-' +
          order +
          ' model (found ' +
          tokens.length +
          ').'
      );
    }

    var opts = options || {};
    var normalized = new Array(tokens.length);
    var hasSpaceToken = false;
    for (var tIdx = 0; tIdx < tokens.length; tIdx++) {
      var tok = String(tokens[tIdx]);
      normalized[tIdx] = tok;
      if (tok === SPACE_SYMBOL) {
        hasSpaceToken = true;
      }
    }

    var includeSpaces =
      opts.includeSpaces !== undefined ? Boolean(opts.includeSpaces) : hasSpaceToken;

    var transitions = Object.create(null);
    var contexts = [];
    var transitionCount = normalized.length - order;

    for (var i = 0; i < transitionCount; i++) {
      var ctxTokens = normalized.slice(i, i + order);
      var ctxKey = ctxTokens.join('');
      var nextTok = normalized[i + order];

      var entry = transitions[ctxKey];
      if (!entry) {
        entry = {
          tokens: ctxTokens,
          counts: Object.create(null),
          nextTokens: [],
          total: 0
        };
        transitions[ctxKey] = entry;
        contexts.push(ctxKey);
      }

      if (entry.counts[nextTok] === undefined) {
        entry.counts[nextTok] = 1;
        entry.nextTokens.push(nextTok);
      } else {
        entry.counts[nextTok] += 1;
      }
      entry.total += 1;
    }

    contexts.sort(compareStates);

    var singleContinuationCount = 0;
    for (var cIdx = 0; cIdx < contexts.length; cIdx++) {
      var ctxEntry = transitions[contexts[cIdx]];
      ctxEntry.nextTokens.sort(compareStates);
      if (ctxEntry.nextTokens.length === 1) {
        singleContinuationCount += 1;
      }
    }

    var contextCount = contexts.length;
    var singleContinuationRate =
      contextCount > 0 ? singleContinuationCount / contextCount : 0;

    return {
      order: order,
      tokenCount: normalized.length,
      transitionCount: transitionCount,
      transitions: transitions,
      contexts: contexts,
      contextCount: contextCount,
      singleContinuationCount: singleContinuationCount,
      singleContinuationRate: singleContinuationRate,
      includeSpaces: includeSpaces
    };
  }

  function clampRandom(randomFn) {
    var r = randomFn();
    if (r < 0) r = 0;
    if (r >= 1) r = 1 - Number.EPSILON;
    return r;
  }

  function pickRandomContext(model, randomFn) {
    var r = clampRandom(randomFn);
    var idx = Math.floor(r * model.contexts.length);
    if (idx >= model.contexts.length) {
      idx = model.contexts.length - 1;
    }
    return model.contexts[idx];
  }

  function sampleNextFromOrderKEntry(entry, randomFn) {
    var target = clampRandom(randomFn) * entry.total;
    var cumulative = 0;
    var nextTokens = entry.nextTokens;
    var lastToken = nextTokens[nextTokens.length - 1];

    for (var i = 0; i < nextTokens.length; i++) {
      var tok = nextTokens[i];
      cumulative += entry.counts[tok];
      if (target < cumulative) {
        return tok;
      }
    }

    return lastToken;
  }

  /**
   * Generate `length` new tokens from an order-k model, sampling next tokens
   * in proportion to observed counts. If a dead-end context (no continuation)
   * is reached, optionally appends a space token (when spaces are enabled),
   * restarts from a random context, and tracks how many restarts occurred.
   *
   * @param {object} model Model returned by buildOrderKModel
   * @param {string|string[]|null|undefined} startContext Initial k-token context, or null/empty for random
   * @param {number} length Number of new tokens to generate
   * @param {function} [rng] Optional random number generator returning [0, 1)
   * @returns {object}
   */
  function generateOrderK(model, startContext, length, rng) {
    if (!model || !model.transitions || !Array.isArray(model.contexts) || model.contexts.length === 0) {
      throw new Error('Invalid order-k Markov model.');
    }

    var newCount = Number(length);
    if (!Number.isInteger(newCount) || newCount < 0) {
      throw new Error('Length must be a non-negative integer.');
    }

    var randomFn = typeof rng === 'function' ? rng : Math.random;
    var startTokens;
    var randomStart = false;

    if (
      startContext === undefined ||
      startContext === null ||
      startContext === '' ||
      (Array.isArray(startContext) && startContext.length === 0)
    ) {
      randomStart = true;
      var randomKey = pickRandomContext(model, randomFn);
      startTokens = model.transitions[randomKey].tokens.slice();
    } else {
      startTokens = Array.isArray(startContext)
        ? startContext.map(String)
        : Array.from(String(startContext));

      if (startTokens.length !== model.order) {
        throw new Error(
          'Start context must contain ' +
            model.order +
            ' character' +
            (model.order === 1 ? '' : 's') +
            ' (received ' +
            startTokens.length +
            ').'
        );
      }

      var startKey = startTokens.join('');
      if (!model.transitions[startKey]) {
        throw new Error(
          'Start context "' + formatWalkAsSentence(startTokens) + '" was not seen in the input.'
        );
      }
    }

    var path = startTokens.slice();
    var windowTokens = startTokens.slice();
    var restarts = 0;
    var generated = 0;
    var includeSpaces = Boolean(model.includeSpaces);

    while (generated < newCount) {
      var key = windowTokens.join('');
      var entry = model.transitions[key];

      if (!entry) {
        restarts += 1;
        var restartKey = pickRandomContext(model, randomFn);
        var restartTokens = model.transitions[restartKey].tokens;

        if (
          includeSpaces &&
          path[path.length - 1] !== SPACE_SYMBOL &&
          restartTokens[0] !== SPACE_SYMBOL
        ) {
          path.push(SPACE_SYMBOL);
          generated += 1;
          if (generated >= newCount) {
            break;
          }
        }

        for (var rIdx = 0; rIdx < restartTokens.length && generated < newCount; rIdx++) {
          path.push(restartTokens[rIdx]);
          generated += 1;
        }
        windowTokens = restartTokens.slice();
        continue;
      }

      var nextToken = sampleNextFromOrderKEntry(entry, randomFn);
      path.push(nextToken);
      generated += 1;
      windowTokens.shift();
      windowTokens.push(nextToken);
    }

    return {
      path: path,
      text: formatWalkAsSentence(path),
      startContext: startTokens.slice(),
      randomStart: randomStart,
      lengthRequested: newCount,
      lengthGenerated: generated,
      restarts: restarts
    };
  }

  /**
   * Format a simulated walk path from Sentence mode as readable text,
   * converting space state symbols ('␣') back into regular spaces.
   *
   * @param {string[]} path
   * @returns {string}
   */
  function formatWalkAsSentence(path) {
    if (!Array.isArray(path) || path.length === 0) {
      return '';
    }
    var out = '';
    for (var i = 0; i < path.length; i++) {
      var token = String(path[i]);
      out += token === SPACE_SYMBOL ? ' ' : token;
    }
    return out;
  }

  /**
   * Build an effective stochastic transition matrix without mutating chain.probabilities.
   * Any state with no outgoing transitions is treated as staying in itself (P(i -> i) = 1).
   */
  function buildEffectiveMatrix(chain) {
    var n = chain.stateCount;
    var effectiveP = new Array(n);
    var absorbingSubstituted = [];

    for (var i = 0; i < n; i++) {
      var row = new Array(n);
      if (chain.rowTotals[i] === 0) {
        absorbingSubstituted.push(chain.states[i]);
        for (var jZero = 0; jZero < n; jZero++) {
          row[jZero] = jZero === i ? 1 : 0;
        }
      } else {
        for (var j = 0; j < n; j++) {
          row[j] = chain.probabilities[i][j];
        }
      }
      effectiveP[i] = row;
    }

    return {
      effectiveP: effectiveP,
      absorbingSubstituted: absorbingSubstituted
    };
  }

  /**
   * Multiply a row vector v by matrix P: returns v * P.
   */
  function multiplyVectorMatrix(vec, matrix) {
    var n = vec.length;
    var next = new Array(n);
    for (var col = 0; col < n; col++) {
      next[col] = 0;
    }
    for (var r = 0; r < n; r++) {
      var mass = vec[r];
      if (mass === 0) continue;
      var pRow = matrix[r];
      for (var c = 0; c < n; c++) {
        var p = pRow[c];
        if (p !== 0) {
          next[c] += mass * p;
        }
      }
    }
    return next;
  }

  function maxAbsDiff(a, b) {
    var maxDiff = 0;
    for (var i = 0; i < a.length; i++) {
      var d = Math.abs(a[i] - b[i]);
      if (d > maxDiff) maxDiff = d;
    }
    return maxDiff;
  }

  function sumVector(vec) {
    var sum = 0;
    for (var i = 0; i < vec.length; i++) {
      sum += vec[i];
    }
    return sum;
  }

  /**
   * Count closed communicating classes in a stochastic matrix.
   * When there is only 1 closed class, the stationary distribution is unique
   * and independent of the starting state.
   */
  function countClosedClasses(effectiveP) {
    var n = effectiveP.length;
    var reachable = new Array(n);

    for (var start = 0; start < n; start++) {
      var visited = new Array(n);
      for (var k = 0; k < n; k++) visited[k] = false;
      visited[start] = true;
      var queue = [start];
      var head = 0;
      while (head < queue.length) {
        var u = queue[head++];
        var row = effectiveP[u];
        for (var v = 0; v < n; v++) {
          if (row[v] > 0 && !visited[v]) {
            visited[v] = true;
            queue.push(v);
          }
        }
      }
      reachable[start] = visited;
    }

    var assigned = new Array(n);
    for (var a = 0; a < n; a++) assigned[a] = false;
    var closedCount = 0;

    for (var i = 0; i < n; i++) {
      if (assigned[i]) continue;
      var isClosed = true;
      for (var j = 0; j < n; j++) {
        if (reachable[i][j]) {
          if (reachable[j][i]) {
            assigned[j] = true;
          } else {
            isClosed = false;
          }
        }
      }
      if (isClosed) {
        closedCount += 1;
      }
    }

    return closedCount;
  }

  /**
   * Compute state probability distributions v_k = v_0 * P^k for k = 0..steps.
   * For this calculation only, any state with no outgoing transitions is treated
   * as staying in itself (self-loop probability 1) so the chain remains stochastic.
   *
   * @param {object} chain
   * @param {string} startState
   * @param {number} steps Non-negative integer
   * @returns {object}
   */
  function computeStateDistribution(chain, startState, steps) {
    var startKey = String(startState);
    var startIndex = chain.indexByState[startKey];
    if (startIndex === undefined) {
      throw new Error('Start state "' + startKey + '" is not in the Markov chain.');
    }

    var stepCount = Number(steps);
    if (!Number.isInteger(stepCount) || stepCount < 0) {
      throw new Error('Number of steps must be a non-negative integer.');
    }

    var n = chain.stateCount;
    var eff = buildEffectiveMatrix(chain);
    var effectiveP = eff.effectiveP;
    var absorbingSubstituted = eff.absorbingSubstituted;

    // Initial distribution v_0
    var current = new Array(n);
    for (var k = 0; k < n; k++) {
      current[k] = k === startIndex ? 1 : 0;
    }

    var distributions = [current];
    var rowSums = [1];

    for (var step = 1; step <= stepCount; step++) {
      var next = multiplyVectorMatrix(current, effectiveP);
      distributions.push(next);
      rowSums.push(sumVector(next));
      current = next;
    }

    return {
      states: chain.states.slice(),
      startState: startKey,
      steps: stepCount,
      distributions: distributions,
      finalDistribution: distributions[stepCount],
      rowSums: rowSums,
      absorbingSubstituted: absorbingSubstituted
    };
  }

  /**
   * Compute the limiting / stationary state vector v_inf = lim_{n->inf} v_0 * P^n.
   * States with no outgoing transitions are treated as staying in themselves (P(i -> i) = 1)
   * for this calculation only.
   *
   * If the chain is periodic (oscillates rather than converging pointwise), falls back
   * to lazy power iteration (P_lazy = (I + P) / 2) to compute the exact long-run
   * stationary distribution pi satisfying pi = pi * P and reports the detected period.
   *
   * @param {object} chain
   * @param {string} [startState] Optional start state (defaults to uniform initial vector)
   * @param {object} [options]
   * @param {number} [options.tolerance=1e-10]
   * @param {number} [options.maxIterations=10000]
   * @returns {object}
   */
  function computeStationaryDistribution(chain, startState, options) {
    var opts = options || {};
    var tolerance = typeof opts.tolerance === 'number' ? opts.tolerance : 1e-10;
    var maxIterations = typeof opts.maxIterations === 'number' ? opts.maxIterations : 10000;

    var n = chain.stateCount;
    var initial = new Array(n);
    var startKey = null;

    if (startState !== undefined && startState !== null) {
      startKey = String(startState);
      var startIndex = chain.indexByState[startKey];
      if (startIndex === undefined) {
        throw new Error('Start state "' + startKey + '" is not in the Markov chain.');
      }
      for (var i = 0; i < n; i++) {
        initial[i] = i === startIndex ? 1 : 0;
      }
    } else {
      for (var u = 0; u < n; u++) {
        initial[u] = 1 / n;
      }
    }

    var eff = buildEffectiveMatrix(chain);
    var effectiveP = eff.effectiveP;
    var absorbingSubstituted = eff.absorbingSubstituted;
    var closedClassCount = countClosedClasses(effectiveP);
    var dependsOnStart = closedClassCount > 1;

    // 1. Direct power iteration: v_{k+1} = v_k * P
    var current = initial.slice();
    for (var iter = 1; iter <= maxIterations; iter++) {
      var next = multiplyVectorMatrix(current, effectiveP);
      if (maxAbsDiff(next, current) < tolerance) {
        var check = multiplyVectorMatrix(next, effectiveP);
        return {
          states: chain.states.slice(),
          startState: startKey,
          converged: true,
          status: 'converged',
          period: 1,
          iterations: iter,
          vector: next,
          sum: sumVector(next),
          residual: maxAbsDiff(check, next),
          dependsOnStart: dependsOnStart,
          closedClassCount: closedClassCount,
          absorbingSubstituted: absorbingSubstituted
        };
      }
      current = next;
    }

    // 2. Did not converge directly: check for periodic oscillation
    var detectedPeriod = null;
    var maxPeriodCheck = Math.min(Math.max(n, 2), 64);
    var probe = current.slice();
    for (var p = 1; p <= maxPeriodCheck; p++) {
      probe = multiplyVectorMatrix(probe, effectiveP);
      if (p >= 2 && maxAbsDiff(probe, current) < 1e-7) {
        detectedPeriod = p;
        break;
      }
    }

    // 3. Lazy power iteration: v_{k+1} = 0.5 * v_k + 0.5 * (v_k * P)
    // Guaranteed to converge to the exact stationary distribution for periodic chains.
    var lazy = initial.slice();
    var lazyMax = maxIterations * 2;
    var lazyIter = lazyMax;
    var lazyConverged = false;

    for (var lIter = 1; lIter <= lazyMax; lIter++) {
      var stepped = multiplyVectorMatrix(lazy, effectiveP);
      var lazyNext = new Array(n);
      for (var idx = 0; idx < n; idx++) {
        lazyNext[idx] = 0.5 * lazy[idx] + 0.5 * stepped[idx];
      }
      if (maxAbsDiff(lazyNext, lazy) < tolerance) {
        lazy = lazyNext;
        lazyIter = lIter;
        lazyConverged = true;
        break;
      }
      lazy = lazyNext;
    }

    var lazyCheck = multiplyVectorMatrix(lazy, effectiveP);
    var lazyResidual = maxAbsDiff(lazyCheck, lazy);

    var status;
    var converged;
    if (detectedPeriod !== null) {
      status = 'periodic';
      converged = false;
    } else if (lazyConverged && lazyResidual < 1e-7) {
      status = 'converged';
      converged = true;
    } else {
      status = 'not-converged';
      converged = false;
    }

    return {
      states: chain.states.slice(),
      startState: startKey,
      converged: converged,
      status: status,
      period: detectedPeriod,
      iterations: lazyIter,
      vector: lazy,
      sum: sumVector(lazy),
      residual: lazyResidual,
      dependsOnStart: dependsOnStart,
      closedClassCount: closedClassCount,
      absorbingSubstituted: absorbingSubstituted
    };
  }

  /**
   * Return state indices sorted by stationary probability from most to least common.
   * Ties within tolerance (default 1e-9) are broken deterministically by original state order.
   * @param {number[]} vector
   * @param {number} [tolerance=1e-9]
   * @returns {number[]}
   */
  function sortStationaryIndices(vector, tolerance) {
    var tol = typeof tolerance === 'number' ? tolerance : 1e-9;
    var indices = [];
    for (var i = 0; i < vector.length; i++) {
      indices.push(i);
    }
    indices.sort(function (a, b) {
      var diff = vector[b] - vector[a];
      if (Math.abs(diff) > tol) {
        return diff > 0 ? 1 : -1;
      }
      return a - b;
    });
    return indices;
  }

  /**
   * Format a probability for clean display (e.g. 0, 1, 0.5, 0.333).
   */
  function formatProbability(p, decimals) {
    var d = typeof decimals === 'number' ? decimals : 3;
    if (p === 0) return '0';
    if (p === 1) return '1';
    var threshold = Math.pow(10, -d) / 2;
    if (p > 0 && p < threshold) {
      return '<' + Math.pow(10, -d).toFixed(d);
    }
    return String(Number(p.toFixed(d)));
  }

  return {
    EXAMPLE_SEQUENCE: EXAMPLE_SEQUENCE,
    EXAMPLE_NUMBERS: EXAMPLE_NUMBERS,
    EXAMPLE_DIGITS: EXAMPLE_DIGITS,
    EXAMPLE_SENTENCE: EXAMPLE_SENTENCE,
    SPACE_SYMBOL: SPACE_SYMBOL,
    parseSequence: parseSequence,
    parseNumberSequence: parseNumberSequence,
    parseSentenceLetters: parseSentenceLetters,
    buildMarkovChain: buildMarkovChain,
    buildOrderKModel: buildOrderKModel,
    getCount: getCount,
    getProbability: getProbability,
    sampleNextIndex: sampleNextIndex,
    mostProbableNextIndex: mostProbableNextIndex,
    simulateWalk: simulateWalk,
    simulateMostProbableWalk: simulateMostProbableWalk,
    generateOrderK: generateOrderK,
    formatWalkAsSentence: formatWalkAsSentence,
    computeStateDistribution: computeStateDistribution,
    computeStationaryDistribution: computeStationaryDistribution,
    sortStationaryIndices: sortStationaryIndices,
    formatProbability: formatProbability
  };
});
