(function () {
  'use strict';

  var SVG_NS = 'http://www.w3.org/2000/svg';
  var THEME_STORAGE_KEY = 'markov-visualizer-theme';

  // DOM references
  var themeToggleBtn = document.getElementById('theme-toggle-btn');
  var themeToggleIcon = document.getElementById('theme-toggle-icon');
  var themeToggleLabel = document.getElementById('theme-toggle-label');

  var modeSequenceBtn = document.getElementById('mode-sequence-btn');
  var modeNumbersBtn = document.getElementById('mode-numbers-btn');
  var modeSentenceBtn = document.getElementById('mode-sentence-btn');
  var numberOptionsEl = document.getElementById('number-options');
  var numberModeRadios = document.querySelectorAll('input[name="number-parse-mode"]');
  var sentenceOptionsEl = document.getElementById('sentence-options');
  var sentenceOrderSelect = document.getElementById('sentence-order');
  var sentenceIgnoreCase = document.getElementById('sentence-ignore-case');
  var sentenceIncludePunctuation = document.getElementById('sentence-include-punctuation');
  var sentenceIncludeSpaces = document.getElementById('sentence-include-spaces');
  var inputHeading = document.getElementById('input-heading');
  var inputHelper = document.getElementById('input-helper');

  var sequenceInput = document.getElementById('sequence-input');
  var generateBtn = document.getElementById('generate-btn');
  var exampleBtn = document.getElementById('example-btn');
  var clearBtn = document.getElementById('clear-btn');
  var inputError = document.getElementById('input-error');

  var resultsSection = document.getElementById('results-section');
  var summarySection = document.getElementById('summary-section');
  var graphSection = document.getElementById('graph-section');
  var countMatrixSection = document.getElementById('count-matrix-section');
  var probMatrixSection = document.getElementById('prob-matrix-section');
  var distributionSection = document.getElementById('distribution-section');
  var statStates = document.getElementById('stat-states');
  var statTransitions = document.getElementById('stat-transitions');
  var statObservations = document.getElementById('stat-observations');
  var statTerminal = document.getElementById('stat-terminal');
  var terminalNotice = document.getElementById('terminal-notice');

  var graphSvg = document.getElementById('markov-graph');
  var resetLayoutBtn = document.getElementById('reset-layout-btn');

  var countMatrixContainer = document.getElementById('count-matrix-container');
  var probMatrixContainer = document.getElementById('prob-matrix-container');

  var distAbsorbingNotice = document.getElementById('dist-absorbing-notice');
  var distForm = document.getElementById('dist-form');
  var distStartSelect = document.getElementById('dist-start');
  var distStepsInput = document.getElementById('dist-steps');
  var distError = document.getElementById('dist-error');
  var distOutput = document.getElementById('dist-output');
  var convergedSortDesc = document.getElementById('converged-sort-desc');
  var convergedBadge = document.getElementById('converged-badge');
  var convergedMeta = document.getElementById('converged-meta');
  var convergedTableContainer = document.getElementById('converged-table-container');
  var convergedBars = document.getElementById('converged-bars');
  var distSummary = document.getElementById('dist-summary');
  var distTableContainer = document.getElementById('dist-table-container');

  var simHeading = document.getElementById('sim-heading');
  var simHelper = document.getElementById('sim-helper');
  var orderKStatsEl = document.getElementById('order-k-stats');
  var statOrderKContexts = document.getElementById('stat-order-k-contexts');
  var statOrderKContextsHint = document.getElementById('stat-order-k-contexts-hint');
  var statOrderKSinglePct = document.getElementById('stat-order-k-single-pct');
  var statOrderKSingleHint = document.getElementById('stat-order-k-single-hint');
  var simSentenceOptionsEl = document.getElementById('sim-sentence-options');
  var simMostProbable = document.getElementById('sim-most-probable');
  var simForm = document.getElementById('sim-form');
  var simStartSelectField = document.getElementById('sim-start-select-field');
  var simStartSelect = document.getElementById('sim-start');
  var simStartContextField = document.getElementById('sim-start-context-field');
  var simStartContextInput = document.getElementById('sim-start-context');
  var simStepsLabel = document.getElementById('sim-steps-label');
  var simStepsInput = document.getElementById('sim-steps');
  var simError = document.getElementById('sim-error');
  var simOutput = document.getElementById('sim-output');
  var simStatus = document.getElementById('sim-status');
  var simPath = document.getElementById('sim-path');

  // Application state
  var currentChain = null;
  var currentOrderKModel = null;
  var currentOrderKOptions = null;
  var currentChainMode = null; // 'sequence' | 'numbers' | 'sentence' | null
  var currentOrder = 1;
  var hasGeneratedSentence = false;
  var lastStationary = null;
  var graphState = null;
  var inputMode = 'sequence'; // 'sequence' | 'numbers' | 'sentence'

  /* ------------------------------------------------------------------------
   * Utility helpers (no innerHTML anywhere)
   * --------------------------------------------------------------------- */

  function clearChildren(el) {
    while (el.firstChild) {
      el.removeChild(el.firstChild);
    }
  }

  function createEl(tag, className, text) {
    var el = document.createElement(tag);
    if (className) el.className = className;
    if (text !== undefined && text !== null) el.textContent = String(text);
    return el;
  }

  function createSvgEl(tag, attrs) {
    var el = document.createElementNS(SVG_NS, tag);
    if (attrs) {
      var keys = Object.keys(attrs);
      for (var i = 0; i < keys.length; i++) {
        el.setAttribute(keys[i], String(attrs[keys[i]]));
      }
    }
    return el;
  }

  function showError(container, message) {
    container.textContent = message;
    container.hidden = false;
  }

  function hideError(container) {
    container.textContent = '';
    container.hidden = true;
  }

  function truncateLabel(text, maxChars) {
    if (text.length <= maxChars) return text;
    return text.slice(0, maxChars - 1) + '\u2026';
  }

  /* ------------------------------------------------------------------------
   * Dark / Light Theme
   * --------------------------------------------------------------------- */

  function readSavedTheme() {
    try {
      var saved = window.localStorage.getItem(THEME_STORAGE_KEY);
      if (saved === 'dark' || saved === 'light') {
        return saved;
      }
    } catch (e) {
      // Ignore storage errors under restricted file:// contexts
    }
    if (
      window.matchMedia &&
      window.matchMedia('(prefers-color-scheme: dark)').matches
    ) {
      return 'dark';
    }
    return 'light';
  }

  function saveTheme(theme) {
    try {
      window.localStorage.setItem(THEME_STORAGE_KEY, theme);
    } catch (e) {
      // Ignore storage errors
    }
  }

  function applyTheme(theme) {
    var isDark = theme === 'dark';
    document.documentElement.setAttribute('data-theme', isDark ? 'dark' : 'light');
    themeToggleBtn.setAttribute('aria-pressed', isDark ? 'true' : 'false');
    themeToggleBtn.setAttribute(
      'aria-label',
      isDark ? 'Switch to light mode' : 'Switch to dark mode'
    );
    themeToggleIcon.textContent = isDark ? '\u2600' : '\u263E';
    themeToggleLabel.textContent = isDark ? 'Light mode' : 'Dark mode';
  }

  function initTheme() {
    applyTheme(readSavedTheme());
    themeToggleBtn.addEventListener('click', function () {
      var current = document.documentElement.getAttribute('data-theme');
      var next = current === 'dark' ? 'light' : 'dark';
      applyTheme(next);
      saveTheme(next);
    });
  }

  /* ------------------------------------------------------------------------
   * Input Mode (Sequence vs Numbers vs Sentence)
   * --------------------------------------------------------------------- */

  function getNumberParseMode() {
    for (var i = 0; i < numberModeRadios.length; i++) {
      if (numberModeRadios[i].checked) {
        return numberModeRadios[i].value;
      }
    }
    return 'auto';
  }

  function getSentenceOrder() {
    var val = Number(sentenceOrderSelect.value);
    if (!Number.isInteger(val) || val < 1) return 1;
    if (val > 8) return 8;
    return val;
  }

  function clearActiveModels() {
    currentChain = null;
    currentOrderKModel = null;
    currentOrderKOptions = null;
    currentChainMode = null;
    currentOrder = 1;
    lastStationary = null;
    graphState = null;
  }

  function setOrderKLayout(isOrderK) {
    summarySection.hidden = isOrderK;
    graphSection.hidden = isOrderK;
    countMatrixSection.hidden = isOrderK;
    probMatrixSection.hidden = isOrderK;
    distributionSection.hidden = isOrderK;

    orderKStatsEl.hidden = !isOrderK;
    simStartSelectField.hidden = isOrderK;
    simStartContextField.hidden = !isOrderK;

    if (isOrderK) {
      simHeading.textContent = 'Order-k Text Generator';
      simSentenceOptionsEl.hidden = true;
      simStepsLabel.textContent = 'Characters';
      simStepsInput.setAttribute('max', '5000');
    } else {
      simHeading.textContent = 'Random Walk Simulator';
      simStepsLabel.textContent = 'Steps';
      simStepsInput.setAttribute('max', '500');
      var currentStepVal = Number(simStepsInput.value);
      if (Number.isInteger(currentStepVal) && currentStepVal > 500) {
        simStepsInput.value = '500';
      }
    }
  }

  function setInputMode(mode) {
    if (mode === 'numbers' || mode === 'sentence') {
      inputMode = mode;
    } else {
      inputMode = 'sequence';
    }

    var isSequence = inputMode === 'sequence';
    var isNumbers = inputMode === 'numbers';
    var isSentence = inputMode === 'sentence';

    modeSequenceBtn.classList.toggle('is-active', isSequence);
    modeSequenceBtn.setAttribute('aria-pressed', isSequence ? 'true' : 'false');
    modeNumbersBtn.classList.toggle('is-active', isNumbers);
    modeNumbersBtn.setAttribute('aria-pressed', isNumbers ? 'true' : 'false');
    modeSentenceBtn.classList.toggle('is-active', isSentence);
    modeSentenceBtn.setAttribute('aria-pressed', isSentence ? 'true' : 'false');

    numberOptionsEl.hidden = !isNumbers;
    sentenceOptionsEl.hidden = !isSentence;
    sequenceInput.classList.toggle('is-sentence-mode', isSentence);

    if (!isSentence) {
      hasGeneratedSentence = false;
      if (currentOrderKModel) {
        clearActiveModels();
        setOrderKLayout(false);
        resultsSection.hidden = true;
      } else {
        setOrderKLayout(false);
      }
    }

    clearChildren(inputHelper);
    if (isSentence) {
      inputHeading.textContent = 'English Sentence (Character Transitions)';
      inputHelper.appendChild(
        document.createTextNode(
          'Type or paste any English sentence or paragraph. Every character (letters, punctuation like commas or question marks, digits, and optionally spaces) becomes a state and consecutive characters form the Markov transitions.'
        )
      );
      sequenceInput.setAttribute(
        'placeholder',
        'Example: She sells seashells by the seashore.'
      );
    } else if (isNumbers) {
      inputHeading.textContent = 'Number Sequence';
      inputHelper.appendChild(
        document.createTextNode(
          'Enter numbers separated by commas, spaces, or newlines (e.g. '
        )
      );
      inputHelper.appendChild(createEl('code', '', '1, 2, 10, 3, 2, 1'));
      inputHelper.appendChild(
        document.createTextNode('), or a continuous stream of digits (e.g. ')
      );
      inputHelper.appendChild(createEl('code', '', '3.1415926535'));
      inputHelper.appendChild(
        document.createTextNode('). States are ordered numerically.')
      );
      sequenceInput.setAttribute(
        'placeholder',
        'Example: 1, 2, 3, 2, 10, 3, 1, 2, 10  or  3.14159265358979323846'
      );
    } else {
      inputHeading.textContent = 'Observed State Sequence';
      inputHelper.appendChild(
        document.createTextNode(
          'Separate states with commas, spaces, or newlines. Supports words, letters, and numbers (e.g. '
        )
      );
      inputHelper.appendChild(createEl('code', '', 'sunny, rainy'));
      inputHelper.appendChild(document.createTextNode(' or '));
      inputHelper.appendChild(createEl('code', '', '1, 2, 10, 3'));
      inputHelper.appendChild(document.createTextNode('); state names are case-sensitive.'));
      sequenceInput.setAttribute(
        'placeholder',
        'Example: a,b,c,g,e,d,c,f,a,a,d,b,c  or  1, 2, 10, 3, 2, 1'
      );
    }

    hideError(inputError);
  }

  /* ------------------------------------------------------------------------
   * Summary rendering
   * --------------------------------------------------------------------- */

  function renderSummary(chain) {
    statStates.textContent = String(chain.stateCount);
    statTransitions.textContent = String(chain.transitionCount);
    statObservations.textContent = String(chain.sequenceLength);
    statTerminal.textContent = String(chain.terminalStates.length);

    if (chain.terminalStates.length > 0) {
      statTerminal.classList.add('has-warning');
      clearChildren(terminalNotice);

      var lead = document.createElement('strong');
      lead.textContent =
        chain.terminalStates.length === 1
          ? 'No outgoing transitions: '
          : 'States with no outgoing transitions: ';
      terminalNotice.appendChild(lead);

      var explanation = document.createTextNode(
        'The following state' +
          (chain.terminalStates.length === 1 ? ' has' : 's have') +
          ' no observed outgoing transitions (matrix rows shown as all zeros; random walks stop here): '
      );
      terminalNotice.appendChild(explanation);

      var chipList = createEl('span', 'terminal-chip-list');
      for (var i = 0; i < chain.terminalStates.length; i++) {
        chipList.appendChild(createEl('span', 'terminal-chip', chain.terminalStates[i]));
      }
      terminalNotice.appendChild(chipList);
      terminalNotice.hidden = false;
    } else {
      statTerminal.classList.remove('has-warning');
      clearChildren(terminalNotice);
      terminalNotice.hidden = true;
    }
  }

  /* ------------------------------------------------------------------------
   * Matrix rendering (Count & Probability)
   * --------------------------------------------------------------------- */

  function renderMatrixTable(container, chain, mode) {
    clearChildren(container);

    var table = createEl('table', 'matrix-table');
    var thead = document.createElement('thead');
    var headerRow = document.createElement('tr');

    var corner = createEl('th', 'corner-header', 'From \\ To');
    corner.setAttribute('scope', 'col');
    headerRow.appendChild(corner);

    var n = chain.stateCount;
    for (var col = 0; col < n; col++) {
      var colTh = createEl('th', 'col-header-state', chain.states[col]);
      colTh.setAttribute('scope', 'col');
      colTh.setAttribute('title', 'To: ' + chain.states[col]);
      headerRow.appendChild(colTh);
    }

    var totalTh = createEl('th', 'total-col-header', 'Row Total');
    totalTh.setAttribute('scope', 'col');
    headerRow.appendChild(totalTh);

    thead.appendChild(headerRow);
    table.appendChild(thead);

    var tbody = document.createElement('tbody');

    for (var row = 0; row < n; row++) {
      var tr = document.createElement('tr');
      var isTerminal = !chain.hasOutgoing[row];
      if (isTerminal) {
        tr.classList.add('row-terminal');
      }

      var rowTh = createEl('th', 'row-header');
      rowTh.setAttribute('scope', 'row');
      rowTh.setAttribute('title', 'From: ' + chain.states[row]);

      var rowHeaderInner = createEl('div', 'row-header-inner');
      rowHeaderInner.appendChild(createEl('span', 'row-header-state', chain.states[row]));
      if (isTerminal) {
        rowHeaderInner.appendChild(createEl('span', 'badge badge-terminal', 'No outgoing'));
      }
      rowTh.appendChild(rowHeaderInner);
      tr.appendChild(rowTh);

      var rowTotal = chain.rowTotals[row];

      for (var c = 0; c < n; c++) {
        var td = document.createElement('td');
        var cnt = chain.counts[row][c];
        var prob = chain.probabilities[row][c];

        if (mode === 'count') {
          td.textContent = String(cnt);
          if (cnt > 0) {
            td.classList.add('cell-nonzero');
            td.style.setProperty('--heat-alpha', (0.06 + prob * 0.22).toFixed(3));
            td.setAttribute(
              'title',
              chain.states[row] + ' \u2192 ' + chain.states[c] + ': ' + cnt + ' of ' + rowTotal
            );
          } else {
            td.classList.add('cell-zero');
          }
        } else {
          td.textContent = Markov.formatProbability(prob, 3);
          if (prob > 0) {
            td.classList.add('cell-nonzero');
            td.style.setProperty('--heat-alpha', (0.07 + prob * 0.28).toFixed(3));
            td.setAttribute(
              'title',
              chain.states[row] +
                ' \u2192 ' +
                chain.states[c] +
                ': ' +
                cnt +
                '/' +
                rowTotal +
                ' (' +
                prob.toFixed(6) +
                ')'
            );
          } else {
            td.classList.add('cell-zero');
            if (isTerminal) {
              td.setAttribute('title', 'No outgoing transitions from ' + chain.states[row]);
            }
          }
        }

        tr.appendChild(td);
      }

      var totalTd = createEl('td', 'total-cell');
      if (mode === 'count') {
        totalTd.textContent = String(rowTotal);
      } else {
        totalTd.textContent = Markov.formatProbability(chain.probRowTotals[row], 3);
      }
      tr.appendChild(totalTd);

      tbody.appendChild(tr);
    }

    table.appendChild(tbody);
    container.appendChild(table);
  }

  /* ------------------------------------------------------------------------
   * Interactive SVG Directed Graph
   * --------------------------------------------------------------------- */

  function computeInitialLayout(chain) {
    var n = chain.stateCount;
    var maxLen = 0;
    for (var i = 0; i < n; i++) {
      if (chain.states[i].length > maxLen) {
        maxLen = chain.states[i].length;
      }
    }

    var nodeRadius = maxLen <= 2 ? 26 : maxLen <= 5 ? 30 : 34;
    var viewWidth;
    var viewHeight;
    var nodes = [];

    if (n === 1) {
      viewWidth = 860;
      viewHeight = 360;
      nodes.push({
        index: 0,
        state: chain.states[0],
        x: viewWidth / 2,
        y: viewHeight / 2 + 24,
        isTerminal: !chain.hasOutgoing[0]
      });
    } else if (n === 2) {
      viewWidth = 860;
      viewHeight = 380;
      nodes.push({
        index: 0,
        state: chain.states[0],
        x: viewWidth / 2 - 165,
        y: viewHeight / 2,
        isTerminal: !chain.hasOutgoing[0]
      });
      nodes.push({
        index: 1,
        state: chain.states[1],
        x: viewWidth / 2 + 165,
        y: viewHeight / 2,
        isTerminal: !chain.hasOutgoing[1]
      });
    } else {
      var minSpacing = nodeRadius * 2.85 + 26;
      var circleRadius = Math.max(155, Math.ceil((n * minSpacing) / (2 * Math.PI)));
      var pad = nodeRadius + 90;

      viewWidth = Math.max(860, Math.ceil(circleRadius * 2 + pad * 2));
      viewHeight = Math.max(480, Math.ceil(circleRadius * 2 + pad * 2));

      var cx = viewWidth / 2;
      var cy = viewHeight / 2;

      for (var k = 0; k < n; k++) {
        var angle = -Math.PI / 2 + (2 * Math.PI * k) / n;
        nodes.push({
          index: k,
          state: chain.states[k],
          x: cx + circleRadius * Math.cos(angle),
          y: cy + circleRadius * Math.sin(angle),
          isTerminal: !chain.hasOutgoing[k]
        });
      }
    }

    return {
      viewWidth: viewWidth,
      viewHeight: viewHeight,
      nodeRadius: nodeRadius,
      nodes: nodes
    };
  }

  function clientToSvgPoint(svg, clientX, clientY) {
    var ctm = svg.getScreenCTM();
    if (!ctm) return { x: 0, y: 0 };
    var pt = svg.createSVGPoint();
    pt.x = clientX;
    pt.y = clientY;
    var transformed = pt.matrixTransform(ctm.inverse());
    return { x: transformed.x, y: transformed.y };
  }

  function computeCentroid(nodes) {
    var sx = 0;
    var sy = 0;
    for (var i = 0; i < nodes.length; i++) {
      sx += nodes[i].x;
      sy += nodes[i].y;
    }
    return {
      x: sx / nodes.length,
      y: sy / nodes.length
    };
  }

  function updateEdgeGeometry(edgeItem, nodes, nodeRadius, centroid) {
    var edge = edgeItem.edge;
    var fromNode = nodes[edge.fromIndex];
    var toNode = nodes[edge.toIndex];
    var pathEl = edgeItem.pathEl;
    var labelGroup = edgeItem.labelGroup;

    if (edge.fromIndex === edge.toIndex) {
      // Self-loop oriented away from graph centroid
      var vx = fromNode.x - centroid.x;
      var vy = fromNode.y - centroid.y;
      var vLen = Math.hypot(vx, vy);
      var ux = vLen > 1 ? vx / vLen : 0;
      var uy = vLen > 1 ? vy / vLen : -1;
      var baseAngle = Math.atan2(uy, ux);

      var spread = 0.44;
      var ctrlSpread = 0.68;
      var startAngle = baseAngle - spread;
      var endAngle = baseAngle + spread;
      var ctrlDist = nodeRadius * 3.2;

      var sx = fromNode.x + Math.cos(startAngle) * nodeRadius;
      var sy = fromNode.y + Math.sin(startAngle) * nodeRadius;
      var ex = fromNode.x + Math.cos(endAngle) * (nodeRadius + 2.5);
      var ey = fromNode.y + Math.sin(endAngle) * (nodeRadius + 2.5);

      var c1x = fromNode.x + Math.cos(baseAngle - ctrlSpread) * ctrlDist;
      var c1y = fromNode.y + Math.sin(baseAngle - ctrlSpread) * ctrlDist;
      var c2x = fromNode.x + Math.cos(baseAngle + ctrlSpread) * ctrlDist;
      var c2y = fromNode.y + Math.sin(baseAngle + ctrlSpread) * ctrlDist;

      var dLoop =
        'M ' +
        sx.toFixed(2) +
        ' ' +
        sy.toFixed(2) +
        ' C ' +
        c1x.toFixed(2) +
        ' ' +
        c1y.toFixed(2) +
        ', ' +
        c2x.toFixed(2) +
        ' ' +
        c2y.toFixed(2) +
        ', ' +
        ex.toFixed(2) +
        ' ' +
        ey.toFixed(2);

      pathEl.setAttribute('d', dLoop);
      pathEl.removeAttribute('visibility');

      var apexX = 0.125 * sx + 0.375 * c1x + 0.375 * c2x + 0.125 * ex;
      var apexY = 0.125 * sy + 0.375 * c1y + 0.375 * c2y + 0.125 * ey;
      var lx = apexX + ux * 14;
      var ly = apexY + uy * 14;
      labelGroup.setAttribute('transform', 'translate(' + lx.toFixed(2) + ', ' + ly.toFixed(2) + ')');
      labelGroup.removeAttribute('visibility');
      return;
    }

    var dx = toNode.x - fromNode.x;
    var dy = toNode.y - fromNode.y;
    var dist = Math.hypot(dx, dy);

    if (dist < nodeRadius * 2 + 4) {
      pathEl.setAttribute('visibility', 'hidden');
      labelGroup.setAttribute('visibility', 'hidden');
      return;
    }

    pathEl.removeAttribute('visibility');
    labelGroup.removeAttribute('visibility');

    var tx = dx / dist;
    var ty = dy / dist;

    if (edgeItem.hasReverse) {
      var nx = -ty;
      var ny = tx;
      var curveOffset = Math.min(68, Math.max(40, dist * 0.24));

      var mx = (fromNode.x + toNode.x) / 2;
      var my = (fromNode.y + toNode.y) / 2;
      var cx = mx + nx * curveOffset;
      var cy = my + ny * curveOffset;

      var sdx = cx - fromNode.x;
      var sdy = cy - fromNode.y;
      var sLen = Math.hypot(sdx, sdy) || 1;
      var sx2 = fromNode.x + (sdx / sLen) * nodeRadius;
      var sy2 = fromNode.y + (sdy / sLen) * nodeRadius;

      var edx = cx - toNode.x;
      var edy = cy - toNode.y;
      var eLen = Math.hypot(edx, edy) || 1;
      var ex2 = toNode.x + (edx / eLen) * (nodeRadius + 2.5);
      var ey2 = toNode.y + (edy / eLen) * (nodeRadius + 2.5);

      var dQuad =
        'M ' +
        sx2.toFixed(2) +
        ' ' +
        sy2.toFixed(2) +
        ' Q ' +
        cx.toFixed(2) +
        ' ' +
        cy.toFixed(2) +
        ' ' +
        ex2.toFixed(2) +
        ' ' +
        ey2.toFixed(2);

      pathEl.setAttribute('d', dQuad);

      var qx = 0.25 * sx2 + 0.5 * cx + 0.25 * ex2;
      var qy = 0.25 * sy2 + 0.5 * cy + 0.25 * ey2;
      labelGroup.setAttribute('transform', 'translate(' + qx.toFixed(2) + ', ' + qy.toFixed(2) + ')');
    } else {
      var sx1 = fromNode.x + tx * nodeRadius;
      var sy1 = fromNode.y + ty * nodeRadius;
      var ex1 = toNode.x - tx * (nodeRadius + 2.5);
      var ey1 = toNode.y - ty * (nodeRadius + 2.5);

      var dLine =
        'M ' +
        sx1.toFixed(2) +
        ' ' +
        sy1.toFixed(2) +
        ' L ' +
        ex1.toFixed(2) +
        ' ' +
        ey1.toFixed(2);

      pathEl.setAttribute('d', dLine);

      var lx1 = (sx1 + ex1) / 2;
      var ly1 = (sy1 + ey1) / 2;
      labelGroup.setAttribute('transform', 'translate(' + lx1.toFixed(2) + ', ' + ly1.toFixed(2) + ')');
    }
  }

  function updateAllEdges(state) {
    var centroid = computeCentroid(state.nodes);
    for (var i = 0; i < state.edgeItems.length; i++) {
      updateEdgeGeometry(state.edgeItems[i], state.nodes, state.nodeRadius, centroid);
    }
  }

  function renderGraph(chain) {
    clearChildren(graphSvg);

    var layout = computeInitialLayout(chain);
    graphSvg.setAttribute('viewBox', '0 0 ' + layout.viewWidth + ' ' + layout.viewHeight);
    graphSvg.style.minWidth =
      chain.stateCount > 12 ? Math.min(layout.viewWidth, 980) + 'px' : '';

    // Defs: crisp arrowhead marker styled via CSS variables for light/dark theme support
    var defs = createSvgEl('defs');
    var marker = createSvgEl('marker', {
      id: 'markov-arrow',
      viewBox: '0 0 10 10',
      refX: '9',
      refY: '5',
      markerWidth: '9',
      markerHeight: '9',
      markerUnits: 'userSpaceOnUse',
      orient: 'auto'
    });
    var arrowPath = createSvgEl('path', {
      class: 'graph-arrow-head',
      d: 'M 0 1.2 L 9.5 5 L 0 8.8 z'
    });
    marker.appendChild(arrowPath);
    defs.appendChild(marker);
    graphSvg.appendChild(defs);

    var edgesLayer = createSvgEl('g', { class: 'graph-edges-layer' });
    var labelsLayer = createSvgEl('g', { class: 'graph-labels-layer' });
    var nodesLayer = createSvgEl('g', { class: 'graph-nodes-layer' });

    graphSvg.appendChild(edgesLayer);
    graphSvg.appendChild(labelsLayer);
    graphSvg.appendChild(nodesLayer);

    var edgeLookup = Object.create(null);
    for (var e = 0; e < chain.edges.length; e++) {
      var ed = chain.edges[e];
      edgeLookup[ed.fromIndex + '->' + ed.toIndex] = true;
    }

    var edgeItems = [];
    for (var i = 0; i < chain.edges.length; i++) {
      var edge = chain.edges[i];
      var hasReverse =
        edge.fromIndex !== edge.toIndex &&
        Boolean(edgeLookup[edge.toIndex + '->' + edge.fromIndex]);

      var edgeGroup = createSvgEl('g', { class: 'graph-edge-group' });
      var strokeWidth = (1.35 + edge.probability * 1.65).toFixed(2);
      var pathEl = createSvgEl('path', {
        class: 'graph-edge-path',
        'stroke-width': strokeWidth,
        'marker-end': 'url(#markov-arrow)'
      });

      var edgeTitle = createSvgEl('title');
      edgeTitle.textContent =
        edge.from +
        ' \u2192 ' +
        edge.to +
        ': ' +
        Markov.formatProbability(edge.probability, 3) +
        ' (' +
        edge.count +
        '/' +
        chain.rowTotals[edge.fromIndex] +
        ')';
      edgeGroup.appendChild(edgeTitle);
      edgeGroup.appendChild(pathEl);
      edgesLayer.appendChild(edgeGroup);

      var labelTextStr = Markov.formatProbability(edge.probability, 3);
      var pillWidth = Math.max(26, labelTextStr.length * 7.2 + 10);
      var pillHeight = 18;

      var labelGroup = createSvgEl('g', { class: 'graph-edge-label-group' });
      var labelBg = createSvgEl('rect', {
        class: 'graph-edge-label-bg',
        x: (-pillWidth / 2).toFixed(2),
        y: (-pillHeight / 2).toFixed(2),
        width: pillWidth.toFixed(2),
        height: pillHeight,
        rx: '4',
        ry: '4'
      });
      var labelText = createSvgEl('text', { class: 'graph-edge-label' });
      labelText.textContent = labelTextStr;

      labelGroup.appendChild(labelBg);
      labelGroup.appendChild(labelText);
      labelsLayer.appendChild(labelGroup);

      edgeItems.push({
        edge: edge,
        hasReverse: hasReverse,
        pathEl: pathEl,
        labelGroup: labelGroup
      });
    }

    graphState = {
      viewWidth: layout.viewWidth,
      viewHeight: layout.viewHeight,
      nodeRadius: layout.nodeRadius,
      nodes: layout.nodes,
      edgeItems: edgeItems
    };

    var maxChars = layout.nodeRadius >= 34 ? 8 : layout.nodeRadius >= 30 ? 6 : 4;

    for (var nIdx = 0; nIdx < layout.nodes.length; nIdx++) {
      (function (nodeData) {
        var nodeGroup = createSvgEl('g', {
          class: nodeData.isTerminal ? 'graph-node is-terminal' : 'graph-node',
          transform: 'translate(' + nodeData.x.toFixed(2) + ', ' + nodeData.y.toFixed(2) + ')'
        });

        var titleEl = createSvgEl('title');
        titleEl.textContent =
          nodeData.state +
          (nodeData.isTerminal
            ? ' (no outgoing transitions)'
            : ' (' + chain.rowTotals[nodeData.index] + ' outgoing)');
        nodeGroup.appendChild(titleEl);

        var circle = createSvgEl('circle', {
          class: 'graph-node-circle',
          r: layout.nodeRadius
        });
        nodeGroup.appendChild(circle);

        var text = createSvgEl('text', { class: 'graph-node-label' });
        text.textContent = truncateLabel(nodeData.state, maxChars);
        nodeGroup.appendChild(text);

        var dragInfo = null;

        nodeGroup.addEventListener('pointerdown', function (e) {
          if (e.button !== undefined && e.button !== 0) return;
          e.preventDefault();
          nodeGroup.setPointerCapture(e.pointerId);
          nodeGroup.classList.add('is-dragging');
          nodesLayer.appendChild(nodeGroup);

          var pt = clientToSvgPoint(graphSvg, e.clientX, e.clientY);
          dragInfo = {
            pointerId: e.pointerId,
            offsetX: nodeData.x - pt.x,
            offsetY: nodeData.y - pt.y
          };
        });

        nodeGroup.addEventListener('pointermove', function (e) {
          if (!dragInfo || e.pointerId !== dragInfo.pointerId) return;
          var pt = clientToSvgPoint(graphSvg, e.clientX, e.clientY);
          var margin = layout.nodeRadius + 12;
          nodeData.x = Math.max(margin, Math.min(layout.viewWidth - margin, pt.x + dragInfo.offsetX));
          nodeData.y = Math.max(margin, Math.min(layout.viewHeight - margin, pt.y + dragInfo.offsetY));

          nodeGroup.setAttribute(
            'transform',
            'translate(' + nodeData.x.toFixed(2) + ', ' + nodeData.y.toFixed(2) + ')'
          );
          updateAllEdges(graphState);
        });

        function endDrag(e) {
          if (!dragInfo || e.pointerId !== dragInfo.pointerId) return;
          dragInfo = null;
          nodeGroup.classList.remove('is-dragging');
          if (nodeGroup.hasPointerCapture && nodeGroup.hasPointerCapture(e.pointerId)) {
            nodeGroup.releasePointerCapture(e.pointerId);
          }
        }

        nodeGroup.addEventListener('pointerup', endDrag);
        nodeGroup.addEventListener('pointercancel', endDrag);

        nodesLayer.appendChild(nodeGroup);
      })(layout.nodes[nIdx]);
    }

    updateAllEdges(graphState);
  }

  /* ------------------------------------------------------------------------
   * State Distribution (v_n = v_0 * P^n)
   * --------------------------------------------------------------------- */

  function populateStateSelect(selectEl, chain) {
    var previousValue = selectEl.value;
    clearChildren(selectEl);

    for (var i = 0; i < chain.stateCount; i++) {
      var state = chain.states[i];
      var option = document.createElement('option');
      option.value = state;
      option.textContent = chain.hasOutgoing[i] ? state : state + ' (no outgoing)';
      selectEl.appendChild(option);
    }

    if (previousValue && chain.indexByState[previousValue] !== undefined) {
      selectEl.value = previousValue;
    } else if (chain.stateCount > 0) {
      selectEl.value = chain.states[0];
    }
  }

  function populateStateDistribution(chain) {
    populateStateSelect(distStartSelect, chain);
    hideError(distError);

    if (chain.terminalStates.length > 0) {
      clearChildren(distAbsorbingNotice);
      var strong = createEl('strong', '', 'Absorbing fallback active (distribution only): ');
      distAbsorbingNotice.appendChild(strong);
      distAbsorbingNotice.appendChild(
        document.createTextNode(
          'Because ' +
            (chain.terminalStates.length === 1 ? 'this state has' : 'these states have') +
            ' no outgoing transitions, ' +
            (chain.terminalStates.length === 1 ? 'it is' : 'they are') +
            ' treated as staying in ' +
            (chain.terminalStates.length === 1 ? 'itself' : 'themselves') +
            ' (P(i \u2192 i) = 1) for the v_n = v_0 \u00B7 P^n calculation only: '
        )
      );
      var chipList = createEl('span', 'terminal-chip-list');
      for (var i = 0; i < chain.terminalStates.length; i++) {
        chipList.appendChild(createEl('span', 'terminal-chip', chain.terminalStates[i]));
      }
      distAbsorbingNotice.appendChild(chipList);
      distAbsorbingNotice.hidden = false;
    } else {
      clearChildren(distAbsorbingNotice);
      distAbsorbingNotice.hidden = true;
    }

    runStateDistribution();
  }

  function runStateDistribution() {
    if (!currentChain) return;
    hideError(distError);

    var startState = distStartSelect.value;
    var rawSteps = distStepsInput.value.trim();
    var steps = Number(rawSteps);

    if (rawSteps === '' || !Number.isInteger(steps) || steps < 0 || steps > 200) {
      showError(distError, 'Please enter a whole number of steps between 0 and 200.');
      lastStationary = null;
      distOutput.hidden = true;
      return;
    }

    var result;
    var stationary;
    try {
      result = Markov.computeStateDistribution(currentChain, startState, steps);
      stationary = Markov.computeStationaryDistribution(currentChain, startState);
    } catch (err) {
      showError(distError, err.message);
      lastStationary = null;
      distOutput.hidden = true;
      return;
    }

    lastStationary = stationary;
    renderConvergedVector(stationary, currentChain);

    clearChildren(distSummary);
    distSummary.appendChild(document.createTextNode('Distribution from '));
    var v0 = document.createElement('code');
    v0.textContent = 'v';
    v0.appendChild(createEl('sub', '', '0'));
    distSummary.appendChild(v0);
    distSummary.appendChild(document.createTextNode(' to '));
    var vn = document.createElement('code');
    vn.textContent = 'v';
    vn.appendChild(createEl('sub', '', String(steps)));
    distSummary.appendChild(vn);
    distSummary.appendChild(
      document.createTextNode(
        ' starting at "' + startState + '" (' + (steps + 1) + ' step' + (steps === 0 ? '' : 's') + ' shown).'
      )
    );

    renderDistributionTable(distTableContainer, result, currentChain);
    distOutput.hidden = false;
  }

  function renderConvergedVector(stationary, chain) {
    convergedBadge.className = 'badge';
    if (stationary.status === 'converged') {
      convergedBadge.classList.add('badge-success');
      convergedBadge.textContent = 'Converged';
    } else if (stationary.status === 'periodic') {
      convergedBadge.classList.add('badge-terminal');
      convergedBadge.textContent = 'Periodic (period ' + stationary.period + ')';
    } else {
      convergedBadge.classList.add('badge-terminal');
      convergedBadge.textContent = 'Approximate';
    }

    var residualStr =
      stationary.residual === 0
        ? '0'
        : stationary.residual < 1e-12
          ? '<1e-12'
          : stationary.residual.toExponential(1);

    if (stationary.status === 'converged') {
      var scopeText = stationary.dependsOnStart
        ? 'Limit depends on start state ("' + stationary.startState + '").'
        : 'Unique stationary distribution (independent of start state).';
      convergedMeta.textContent =
        'Converged in ' +
        stationary.iterations +
        ' step' +
        (stationary.iterations === 1 ? '' : 's') +
        '. ' +
        scopeText +
        ' Max residual ||v\u221E\u00B7P \u2212 v\u221E||: ' +
        residualStr +
        '.';
    } else if (stationary.status === 'periodic') {
      convergedMeta.textContent =
        'This chain oscillates with period ' +
        stationary.period +
        ' rather than converging to a single pointwise limit. Showing the long-run average stationary vector \u03C0 satisfying \u03C0 = \u03C0 \u00B7 P (residual: ' +
        residualStr +
        ').';
    } else {
      convergedMeta.textContent =
        'Did not fully converge within the iteration limit; showing best estimate after ' +
        stationary.iterations +
        ' iterations (residual: ' +
        residualStr +
        ').';
    }

    // Compact row-vector table
    clearChildren(convergedTableContainer);
    var table = createEl('table', 'matrix-table');
    var thead = document.createElement('thead');
    var hRow = document.createElement('tr');
    var corner = createEl('th', 'corner-header', 'Vector');
    corner.setAttribute('scope', 'col');
    hRow.appendChild(corner);

    var n = stationary.states.length;
    var order;
    if (convergedSortDesc && convergedSortDesc.checked) {
      order = Markov.sortStationaryIndices(stationary.vector);
    } else {
      order = [];
      for (var o = 0; o < n; o++) {
        order.push(o);
      }
    }

    for (var col = 0; col < n; col++) {
      var colIdx = order[col];
      var th = createEl('th', 'col-header-state', stationary.states[colIdx]);
      th.setAttribute('scope', 'col');
      th.setAttribute(
        'title',
        chain.hasOutgoing[colIdx]
          ? 'State: ' + stationary.states[colIdx]
          : stationary.states[colIdx] + ' (no outgoing transitions; treated as absorbing here)'
      );
      hRow.appendChild(th);
    }

    var sumTh = createEl('th', 'total-col-header', 'Sum');
    sumTh.setAttribute('scope', 'col');
    hRow.appendChild(sumTh);
    thead.appendChild(hRow);
    table.appendChild(thead);

    var tbody = document.createElement('tbody');

    // Probability row
    var probRow = document.createElement('tr');
    probRow.classList.add('row-final-step');
    var probLabelTh = createEl('th', 'row-header');
    probLabelTh.setAttribute('scope', 'row');
    if (stationary.status === 'periodic') {
      probLabelTh.appendChild(createEl('span', 'row-header-state', '\u03C0'));
    } else {
      var vInf = createEl('span', 'row-header-state', 'v');
      vInf.appendChild(createEl('sub', '', '\u221E'));
      probLabelTh.appendChild(vInf);
    }
    probRow.appendChild(probLabelTh);

    for (var j = 0; j < n; j++) {
      var probIdx = order[j];
      var p = stationary.vector[probIdx];
      var td = document.createElement('td');
      td.textContent = Markov.formatProbability(p, 4);
      if (p > 1e-12) {
        td.classList.add('cell-nonzero');
        td.style.setProperty('--heat-alpha', (0.07 + p * 0.28).toFixed(3));
        td.setAttribute(
          'title',
          stationary.states[probIdx] + ': ' + p.toFixed(8) + ' (' + (p * 100).toFixed(2) + '%)'
        );
      } else {
        td.classList.add('cell-zero');
        td.textContent = '0';
      }
      probRow.appendChild(td);
    }
    probRow.appendChild(createEl('td', 'total-cell', Markov.formatProbability(stationary.sum, 4)));
    tbody.appendChild(probRow);

    // Percentage row
    var pctRow = document.createElement('tr');
    var pctLabelTh = createEl('th', 'row-header', 'Share');
    pctLabelTh.setAttribute('scope', 'row');
    pctRow.appendChild(pctLabelTh);
    for (var k = 0; k < n; k++) {
      var pk = stationary.vector[order[k]];
      var pctTd = document.createElement('td');
      if (pk > 1e-12) {
        pctTd.textContent = (pk * 100).toFixed(2) + '%';
      } else {
        pctTd.textContent = '0%';
        pctTd.classList.add('cell-zero');
      }
      pctRow.appendChild(pctTd);
    }
    pctRow.appendChild(createEl('td', 'total-cell', (stationary.sum * 100).toFixed(0) + '%'));
    tbody.appendChild(pctRow);

    table.appendChild(tbody);
    convergedTableContainer.appendChild(table);

    // Visual probability bars
    clearChildren(convergedBars);
    for (var b = 0; b < n; b++) {
      var barIdx = order[b];
      var probVal = stationary.vector[barIdx];
      var isZero = probVal <= 1e-12;
      var barRow = createEl('div', 'conv-bar-row');

      var stateSpan = createEl('span', 'conv-bar-state', stationary.states[barIdx]);
      stateSpan.setAttribute('title', stationary.states[barIdx]);
      barRow.appendChild(stateSpan);

      var track = createEl('div', 'conv-bar-track');
      var fill = createEl('div', 'conv-bar-fill');
      fill.style.width = isZero ? '0%' : Math.max(0.5, probVal * 100).toFixed(2) + '%';
      track.appendChild(fill);
      barRow.appendChild(track);

      var valSpan = createEl(
        'span',
        isZero ? 'conv-bar-val is-zero' : 'conv-bar-val',
        isZero
          ? '0 (0.00%)'
          : Markov.formatProbability(probVal, 4) + ' (' + (probVal * 100).toFixed(2) + '%)'
      );
      barRow.appendChild(valSpan);

      convergedBars.appendChild(barRow);
    }
  }

  function renderDistributionTable(container, result, chain) {
    clearChildren(container);

    var table = createEl('table', 'matrix-table');
    var thead = document.createElement('thead');
    var headerRow = document.createElement('tr');

    var corner = createEl('th', 'corner-header', 'Step');
    corner.setAttribute('scope', 'col');
    headerRow.appendChild(corner);

    var n = result.states.length;
    for (var col = 0; col < n; col++) {
      var colTh = createEl('th', 'col-header-state', result.states[col]);
      colTh.setAttribute('scope', 'col');
      var isTerm = !chain.hasOutgoing[col];
      colTh.setAttribute(
        'title',
        isTerm
          ? result.states[col] + ' (no outgoing transitions; treated as staying in itself here)'
          : 'State: ' + result.states[col]
      );
      headerRow.appendChild(colTh);
    }

    var sumTh = createEl('th', 'total-col-header', 'Sum');
    sumTh.setAttribute('scope', 'col');
    headerRow.appendChild(sumTh);

    thead.appendChild(headerRow);
    table.appendChild(thead);

    var tbody = document.createElement('tbody');
    var totalRows = result.distributions.length;

    for (var step = 0; step < totalRows; step++) {
      var tr = document.createElement('tr');
      if (step === totalRows - 1) {
        tr.classList.add('row-final-step');
      }

      var stepTh = createEl('th', 'row-header');
      stepTh.setAttribute('scope', 'row');
      stepTh.setAttribute('title', 'Step ' + step);

      var stepLabel = createEl('span', 'row-header-state', 'v');
      stepLabel.appendChild(createEl('sub', '', String(step)));
      stepTh.appendChild(stepLabel);
      tr.appendChild(stepTh);

      var vec = result.distributions[step];
      for (var j = 0; j < n; j++) {
        var p = vec[j];
        var td = document.createElement('td');
        td.textContent = Markov.formatProbability(p, 4);
        if (p > 0) {
          td.classList.add('cell-nonzero');
          td.style.setProperty('--heat-alpha', (0.07 + p * 0.28).toFixed(3));
          td.setAttribute(
            'title',
            'Step ' +
              step +
              ', P(' +
              result.states[j] +
              ') = ' +
              p.toFixed(6) +
              ' (' +
              (p * 100).toFixed(2) +
              '%)'
          );
        } else {
          td.classList.add('cell-zero');
        }
        tr.appendChild(td);
      }

      var sumTd = createEl('td', 'total-cell', Markov.formatProbability(result.rowSums[step], 4));
      tr.appendChild(sumTd);

      tbody.appendChild(tr);
    }

    table.appendChild(tbody);
    container.appendChild(table);
  }

  /* ------------------------------------------------------------------------
   * Random Walk Simulator
   * --------------------------------------------------------------------- */

  function populateSimulator(chain) {
    populateStateSelect(simStartSelect, chain);
    hideError(simError);
    simOutput.hidden = true;
    clearChildren(simStatus);
    clearChildren(simPath);

    var isSentence = currentChainMode === 'sentence';
    simSentenceOptionsEl.hidden = !isSentence;
    simPath.classList.toggle('is-sentence-output', isSentence);
    simPath.setAttribute(
      'aria-label',
      isSentence ? 'Simulated sentence' : 'Simulated state walk'
    );

    if (isSentence) {
      var hasSpaces = chain.indexByState[Markov.SPACE_SYMBOL] !== undefined;
      simHelper.textContent = hasSpaces
        ? 'Choose a starting character and number of transitions to generate a simulated sentence using the estimated probabilities.'
        : 'Choose a starting character and number of transitions to generate a simulated sentence using the estimated probabilities. Enable "Include spaces between words" above to include word spacing.';
    } else {
      simHelper.textContent =
        'Choose a starting state and number of transitions to sample a path using the estimated probabilities.';
    }
  }

  function populateOrderKSimulator(model) {
    setOrderKLayout(true);
    hideError(simError);
    simOutput.hidden = true;
    clearChildren(simStatus);
    clearChildren(simPath);

    statOrderKContexts.textContent = String(model.contextCount);
    statOrderKContextsHint.textContent =
      'Unique ' +
      model.order +
      '-character context' +
      (model.contextCount === 1 ? '' : 's') +
      ' (' +
      model.transitionCount +
      ' transition' +
      (model.transitionCount === 1 ? '' : 's') +
      ')';

    var singlePct = model.singleContinuationRate * 100;
    statOrderKSinglePct.textContent = singlePct.toFixed(1) + '%';
    statOrderKSinglePct.classList.toggle('has-warning', singlePct >= 80);
    statOrderKSingleHint.textContent =
      model.singleContinuationCount +
      ' of ' +
      model.contextCount +
      ' contexts have only 1 possible next character (high means mostly copying the input).';

    simStartContextInput.setAttribute(
      'placeholder',
      'Blank for random (uses last ' + model.order + ' chars)'
    );

    simPath.classList.add('is-sentence-output');
    simPath.setAttribute('aria-label', 'Generated order-' + model.order + ' text');

    simHelper.textContent = model.includeSpaces
      ? 'Generate up to 5000 characters by sampling each next character from the previous ' +
        model.order +
        ' characters. Leave Start context blank for a random context, or type seed text to use its last ' +
        model.order +
        ' characters.'
      : 'Generate up to 5000 characters by sampling each next character from the previous ' +
        model.order +
        ' characters. Leave Start context blank for a random context, or enable "Include spaces between words" above for word spacing.';
  }

  function runOrderKSimulation() {
    if (!currentOrderKModel) return;
    hideError(simError);

    var rawSteps = simStepsInput.value.trim();
    var steps = Number(rawSteps);

    if (!rawSteps || !Number.isInteger(steps) || steps < 1 || steps > 5000) {
      showError(simError, 'Please enter a whole number of characters between 1 and 5000.');
      simOutput.hidden = true;
      return;
    }

    var k = currentOrderKModel.order;
    var rawStart = simStartContextInput.value;
    var startContext = null;

    if (rawStart.trim().length > 0) {
      var normalizedStart = Markov.parseSentenceLetters(rawStart, currentOrderKOptions);
      if (normalizedStart.length === 0) {
        showError(
          simError,
          'Start context contains no valid characters under the current sentence options. Leave it blank for a random context.'
        );
        simOutput.hidden = true;
        return;
      }
      if (normalizedStart.length < k) {
        showError(
          simError,
          'Start context needs at least ' +
            k +
            ' valid characters after normalisation (found ' +
            normalizedStart.length +
            '). Leave it blank for a random context.'
        );
        simOutput.hidden = true;
        return;
      }
      startContext = normalizedStart.slice(normalizedStart.length - k);
    }

    var result;
    try {
      result = Markov.generateOrderK(currentOrderKModel, startContext, steps);
    } catch (err) {
      showError(simError, err.message);
      simOutput.hidden = true;
      return;
    }

    clearChildren(simStatus);
    clearChildren(simPath);

    var banner = createEl(
      'div',
      result.restarts > 0
        ? 'sim-status-banner alert-warning'
        : 'sim-status-banner alert-success'
    );

    var startDisplay = Markov.formatWalkAsSentence(result.startContext);
    var startDesc = result.randomStart
      ? 'random context "' + startDisplay + '"'
      : 'context "' + startDisplay + '"';

    if (result.restarts > 0) {
      banner.textContent =
        'Generated ' +
        result.lengthGenerated +
        ' character' +
        (result.lengthGenerated === 1 ? '' : 's') +
        ' (order ' +
        k +
        ') starting from ' +
        startDesc +
        '. Restarted ' +
        result.restarts +
        ' time' +
        (result.restarts === 1 ? '' : 's') +
        ' after reaching a dead-end context.';
    } else {
      banner.textContent =
        'Generated ' +
        result.lengthGenerated +
        ' character' +
        (result.lengthGenerated === 1 ? '' : 's') +
        ' (order ' +
        k +
        ') starting from ' +
        startDesc +
        ' (0 restarts).';
    }
    simStatus.appendChild(banner);

    simPath.classList.add('is-sentence-output');
    simPath.setAttribute('aria-label', 'Generated order-' + k + ' text');
    simPath.appendChild(createEl('p', 'sim-sentence-text', result.text));

    simOutput.hidden = false;
  }

  function runSimulation() {
    if (currentOrderKModel) {
      runOrderKSimulation();
      return;
    }
    if (!currentChain) return;
    hideError(simError);

    var startState = simStartSelect.value;
    var rawSteps = simStepsInput.value.trim();
    var steps = Number(rawSteps);

    if (!rawSteps || !Number.isInteger(steps) || steps < 1 || steps > 500) {
      showError(simError, 'Please enter a whole number of steps between 1 and 500.');
      simOutput.hidden = true;
      return;
    }

    var isSentence = currentChainMode === 'sentence';
    var useMostProbable = isSentence && simMostProbable.checked;

    var result;
    try {
      result = useMostProbable
        ? Markov.simulateMostProbableWalk(currentChain, startState, steps)
        : Markov.simulateWalk(currentChain, startState, steps);
    } catch (err) {
      showError(simError, err.message);
      simOutput.hidden = true;
      return;
    }

    clearChildren(simStatus);
    clearChildren(simPath);

    var banner = createEl(
      'div',
      result.stoppedEarly
        ? 'sim-status-banner alert-warning'
        : 'sim-status-banner alert-success'
    );

    if (useMostProbable) {
      var statusText;
      if (result.stoppedEarly) {
        statusText =
          'Most probable path stopped early after ' +
          result.stepsCompleted +
          ' of ' +
          result.stepsRequested +
          ' steps: state "' +
          result.stoppedAt +
          '" has no outgoing transitions.';
      } else {
        statusText =
          'Generated most probable path (' +
          result.stepsCompleted +
          ' transition' +
          (result.stepsCompleted === 1 ? '' : 's') +
          ') starting from "' +
          result.path[0] +
          '".';
      }
      if (result.tieCount > 0) {
        statusText += ' Ties for highest probability were broken in state order.';
      }
      banner.textContent = statusText;
    } else if (result.stoppedEarly) {
      banner.textContent =
        'Stopped early after ' +
        result.stepsCompleted +
        ' of ' +
        result.stepsRequested +
        ' steps: state "' +
        result.stoppedAt +
        '" has no outgoing transitions.';
    } else {
      banner.textContent =
        'Simulated ' +
        result.stepsCompleted +
        ' transition' +
        (result.stepsCompleted === 1 ? '' : 's') +
        ' starting from "' +
        result.path[0] +
        '".';
    }
    simStatus.appendChild(banner);

    simPath.classList.toggle('is-sentence-output', isSentence);
    simPath.setAttribute(
      'aria-label',
      isSentence ? 'Simulated sentence' : 'Simulated state walk'
    );

    if (isSentence) {
      var sentenceText = Markov.formatWalkAsSentence(result.path);
      simPath.appendChild(createEl('p', 'sim-sentence-text', sentenceText));
    } else {
      for (var i = 0; i < result.path.length; i++) {
        if (i > 0) {
          simPath.appendChild(createEl('span', 'walk-arrow', '\u2192'));
        }

        var stepEl = createEl('span', 'walk-step');
        if (i === 0) stepEl.classList.add('is-start');
        if (result.stoppedEarly && i === result.path.length - 1) {
          stepEl.classList.add('is-stopped');
        }

        stepEl.appendChild(createEl('span', 'walk-step-idx', String(i)));
        stepEl.appendChild(document.createTextNode(result.path[i]));
        simPath.appendChild(stepEl);
      }
    }

    simOutput.hidden = false;
  }

  /* ------------------------------------------------------------------------
   * Main generation flow & event bindings
   * --------------------------------------------------------------------- */

  function generateFromInput() {
    hideError(inputError);
    var tokens;

    if (inputMode === 'sentence') {
      hasGeneratedSentence = true;
      var order = getSentenceOrder();
      var parseOpts = {
        ignoreCase: sentenceIgnoreCase.checked,
        includePunctuation: sentenceIncludePunctuation.checked,
        includeSpaces: sentenceIncludeSpaces.checked
      };
      tokens = Markov.parseSentenceLetters(sequenceInput.value, parseOpts);

      if (order > 1) {
        if (tokens.length <= order) {
          clearActiveModels();
          resultsSection.hidden = true;
          var okUnit = sentenceIncludePunctuation.checked ? 'character' : 'letter';
          showError(
            inputError,
            'Order ' +
              order +
              ' requires more than ' +
              order +
              ' ' +
              okUnit +
              's (at least ' +
              (order + 1) +
              ', found ' +
              tokens.length +
              ').'
          );
          return;
        }

        try {
          var orderKModel = Markov.buildOrderKModel(tokens, order, {
            includeSpaces: parseOpts.includeSpaces
          });
          clearActiveModels();
          currentOrderKModel = orderKModel;
          currentOrderKOptions = parseOpts;
          currentChainMode = 'sentence';
          currentOrder = order;
        } catch (orderErr) {
          clearActiveModels();
          resultsSection.hidden = true;
          showError(inputError, orderErr.message);
          return;
        }

        populateOrderKSimulator(currentOrderKModel);
        resultsSection.hidden = false;
        return;
      }

      if (tokens.length < 2) {
        clearActiveModels();
        resultsSection.hidden = true;
        var sentenceUnit = sentenceIncludePunctuation.checked ? 'character' : 'letter';
        showError(
          inputError,
          tokens.length === 0
            ? 'Please enter an English sentence containing at least 2 ' + sentenceUnit + 's.'
            : 'Found only 1 ' +
                sentenceUnit +
                ' ("' +
                tokens[0] +
                '"). Please enter a sentence with at least 2 ' +
                sentenceUnit +
                's to observe transitions.'
        );
        return;
      }
    } else if (inputMode === 'numbers') {
      var numParseMode = getNumberParseMode();
      try {
        tokens = Markov.parseNumberSequence(sequenceInput.value, numParseMode);
      } catch (parseErr) {
        clearActiveModels();
        resultsSection.hidden = true;
        showError(inputError, parseErr.message);
        return;
      }

      if (tokens.length < 2) {
        clearActiveModels();
        resultsSection.hidden = true;
        var unit = numParseMode === 'digits' ? 'digit' : 'number';
        showError(
          inputError,
          tokens.length === 0
            ? 'Please enter at least 2 ' + unit + 's.'
            : 'Found only 1 ' +
                unit +
                ' ("' +
                tokens[0] +
                '"). Please enter at least 2 ' +
                unit +
                's to observe transitions.'
        );
        return;
      }
    } else {
      tokens = Markov.parseSequence(sequenceInput.value);

      if (tokens.length < 2) {
        clearActiveModels();
        resultsSection.hidden = true;
        showError(
          inputError,
          tokens.length === 0
            ? 'Please enter at least 2 states separated by commas, spaces, or newlines.'
            : 'Found only 1 state ("' +
                tokens[0] +
                '"). Please enter at least 2 states to observe transitions.'
        );
        return;
      }
    }

    try {
      var chain = Markov.buildMarkovChain(tokens);
      clearActiveModels();
      currentChain = chain;
      currentChainMode = inputMode;
      currentOrder = 1;
    } catch (err) {
      clearActiveModels();
      resultsSection.hidden = true;
      showError(inputError, err.message);
      return;
    }

    setOrderKLayout(false);
    renderSummary(currentChain);
    renderGraph(currentChain);
    renderMatrixTable(countMatrixContainer, currentChain, 'count');
    renderMatrixTable(probMatrixContainer, currentChain, 'probability');
    populateStateDistribution(currentChain);
    populateSimulator(currentChain);

    resultsSection.hidden = false;
  }

  // Initialize theme and default mode
  initTheme();
  setInputMode('sequence');

  modeSequenceBtn.addEventListener('click', function () {
    setInputMode('sequence');
  });

  modeNumbersBtn.addEventListener('click', function () {
    setInputMode('numbers');
  });

  modeSentenceBtn.addEventListener('click', function () {
    setInputMode('sentence');
  });

  for (var rIdx = 0; rIdx < numberModeRadios.length; rIdx++) {
    numberModeRadios[rIdx].addEventListener('change', function () {
      if (inputMode === 'numbers' && sequenceInput.value.trim().length > 0 && currentChain) {
        generateFromInput();
      }
    });
  }

  sentenceOrderSelect.addEventListener('change', function () {
    if (inputMode !== 'sentence') return;
    if (
      sequenceInput.value.trim().length > 0 &&
      (currentChainMode === 'sentence' || hasGeneratedSentence)
    ) {
      generateFromInput();
    } else if (getSentenceOrder() === 1) {
      setOrderKLayout(false);
      if (currentOrderKModel) {
        clearActiveModels();
        resultsSection.hidden = true;
      }
    }
  });

  sentenceIgnoreCase.addEventListener('change', function () {
    if (
      inputMode === 'sentence' &&
      sequenceInput.value.trim().length > 0 &&
      (currentChainMode === 'sentence' || hasGeneratedSentence)
    ) {
      generateFromInput();
    }
  });

  sentenceIncludePunctuation.addEventListener('change', function () {
    if (
      inputMode === 'sentence' &&
      sequenceInput.value.trim().length > 0 &&
      (currentChainMode === 'sentence' || hasGeneratedSentence)
    ) {
      generateFromInput();
    }
  });

  sentenceIncludeSpaces.addEventListener('change', function () {
    if (
      inputMode === 'sentence' &&
      sequenceInput.value.trim().length > 0 &&
      (currentChainMode === 'sentence' || hasGeneratedSentence)
    ) {
      generateFromInput();
    }
  });

  generateBtn.addEventListener('click', generateFromInput);

  exampleBtn.addEventListener('click', function () {
    if (inputMode === 'sentence') {
      sequenceInput.value = Markov.EXAMPLE_SENTENCE;
    } else if (inputMode === 'numbers') {
      sequenceInput.value =
        getNumberParseMode() === 'digits' ? Markov.EXAMPLE_DIGITS : Markov.EXAMPLE_NUMBERS;
    } else {
      sequenceInput.value = Markov.EXAMPLE_SEQUENCE;
    }
    generateFromInput();
  });

  clearBtn.addEventListener('click', function () {
    sequenceInput.value = '';
    simStartContextInput.value = '';
    hasGeneratedSentence = false;
    clearActiveModels();
    setOrderKLayout(false);
    hideError(inputError);
    resultsSection.hidden = true;
    sequenceInput.focus();
  });

  sequenceInput.addEventListener('keydown', function (e) {
    if ((e.metaKey || e.ctrlKey) && e.key === 'Enter') {
      e.preventDefault();
      generateFromInput();
    }
  });

  resetLayoutBtn.addEventListener('click', function () {
    if (currentChain) {
      renderGraph(currentChain);
    }
  });

  distForm.addEventListener('submit', function (e) {
    e.preventDefault();
    runStateDistribution();
  });

  distStartSelect.addEventListener('change', function () {
    if (currentChain) {
      runStateDistribution();
    }
  });

  convergedSortDesc.addEventListener('change', function () {
    if (currentChain && lastStationary) {
      renderConvergedVector(lastStationary, currentChain);
    }
  });

  simForm.addEventListener('submit', function (e) {
    e.preventDefault();
    runSimulation();
  });

  simMostProbable.addEventListener('change', function () {
    if (currentChain && currentChainMode === 'sentence' && !simOutput.hidden) {
      runSimulation();
    }
  });
})();
