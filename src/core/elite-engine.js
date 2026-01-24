// ============================================
// ELITE ENGINE - Multi-Signal Elite Criteria v2.0
// ============================================
// Replaces simple MC Score check with multi-signal validation
// Supports conservative/balanced/aggressive criteria sets

window.ELITE_ENGINE = {
  version: '2.0',

  // Current active criteria set (loaded from settings)
  activeCriteriaSet: 'balanced',

  // ============================================
  // CRITERIA SETS
  // ============================================

  criteriaSets: {
    conservative: {
      name: 'Conservative',
      description: 'Strict quality focus, lower risk tolerance',
      // Mandatory thresholds
      mcScoreMin: 70,
      roeMin: 15,
      deRatioMax: 0.5,
      pegMax: 1.0,
      piotroskiMin: 7,
      buyConsensusMin: 70,
      // Disqualifiers
      maxTechnicalRating: 'BEARISH',
      allowHighRiskFlags: false
    },
    balanced: {
      name: 'Balanced',
      description: 'Balanced growth and quality',
      mcScoreMin: 60,
      roeMin: 12,
      deRatioMax: 1.0,
      pegMax: 1.5,
      piotroskiMin: 6,
      buyConsensusMin: 60,
      maxTechnicalRating: 'VERY_BEARISH',
      allowHighRiskFlags: false
    },
    aggressive: {
      name: 'Aggressive',
      description: 'Growth-focused, higher risk tolerance',
      mcScoreMin: 50,
      roeMin: 10,
      deRatioMax: 2.0,
      pegMax: 2.0,
      piotroskiMin: 5,
      buyConsensusMin: 50,
      maxTechnicalRating: 'VERY_BEARISH',
      allowHighRiskFlags: true
    }
  },

  // ============================================
  // ELITE CHECK - Multi-Signal Validation
  // ============================================

  isElite: function(stock, criteriaSetName) {
    criteriaSetName = criteriaSetName || this.activeCriteriaSet;
    var criteria = this.criteriaSets[criteriaSetName];

    if (!criteria) {
      console.warn('[ELITE_ENGINE] Unknown criteria set:', criteriaSetName);
      return { isElite: false, error: 'Unknown criteria set' };
    }

    // Initialize result
    var result = {
      isElite: false,
      criteriaSet: criteriaSetName,
      confidenceScore: 0,
      mandatoryChecks: [],
      bonusSignals: [],
      failedChecks: [],
      summary: ''
    };

    // ============================================
    // MANDATORY CHECKS (ALL must pass)
    // ============================================

    var mandatoryPassed = 0;
    var mandatoryTotal = 7;

    // Check 1: MC Score
    var mcScore = (stock.mcPro && stock.mcPro.mcScore) || 0;
    var mcScorePass = mcScore >= criteria.mcScoreMin;
    result.mandatoryChecks.push({
      name: 'MC Score',
      value: mcScore,
      threshold: criteria.mcScoreMin,
      passed: mcScorePass
    });
    if (mcScorePass) mandatoryPassed++;

    // Check 2: ROE
    var roe = stock.roe || stock.profitability?.roe || 0;
    var roePass = roe >= criteria.roeMin;
    result.mandatoryChecks.push({
      name: 'ROE',
      value: roe,
      threshold: criteria.roeMin,
      passed: roePass
    });
    if (roePass) mandatoryPassed++;

    // Check 3: D/E Ratio
    var deRatio = stock.deRatio || stock.ratios?.deRatio || 0;
    var dePass = deRatio <= criteria.deRatioMax;
    result.mandatoryChecks.push({
      name: 'D/E Ratio',
      value: deRatio,
      threshold: criteria.deRatioMax,
      passed: dePass
    });
    if (dePass) mandatoryPassed++;

    // Check 4: PEG
    var peg = stock.peg || stock.valuation?.peg || 999;
    var pegPass = peg > 0 && peg <= criteria.pegMax;
    result.mandatoryChecks.push({
      name: 'PEG',
      value: peg,
      threshold: criteria.pegMax,
      passed: pegPass
    });
    if (pegPass) mandatoryPassed++;

    // Check 5: Piotroski Score
    var piotroski = (stock.mcPro && stock.mcPro.piotroskiScore) || 0;
    var piotroskiPass = piotroski >= criteria.piotroskiMin;
    result.mandatoryChecks.push({
      name: 'Piotroski',
      value: piotroski,
      threshold: criteria.piotroskiMin,
      passed: piotroskiPass
    });
    if (piotroskiPass) mandatoryPassed++;

    // Check 6: Analyst Consensus
    var buyPct = (stock.mcPro && stock.mcPro.analyst && stock.mcPro.analyst.buyPct) || 0;
    var buyPass = buyPct >= criteria.buyConsensusMin;
    result.mandatoryChecks.push({
      name: 'Buy Consensus',
      value: buyPct,
      threshold: criteria.buyConsensusMin,
      passed: buyPass
    });
    if (buyPass) mandatoryPassed++;

    // Check 7: No high-risk flags
    var hasHighRiskFlags = this.hasHighRiskFlags(stock);
    var riskPass = !hasHighRiskFlags || criteria.allowHighRiskFlags;
    result.mandatoryChecks.push({
      name: 'Risk Flags',
      value: hasHighRiskFlags ? 'HIGH' : 'NONE',
      threshold: 'NONE',
      passed: riskPass
    });
    if (riskPass) mandatoryPassed++;

    // Collect failed checks
    result.mandatoryChecks.forEach(function(check) {
      if (!check.passed) {
        result.failedChecks.push(check.name);
      }
    });

    // ============================================
    // BONUS SIGNALS (Adds to confidence)
    // ============================================

    var bonusCount = 0;

    // Bonus 1: Zero/Near-Zero Debt
    if (deRatio <= 0.1) {
      result.bonusSignals.push({
        name: 'Zero Debt',
        value: deRatio,
        points: 1
      });
      bonusCount++;
    }

    // Bonus 2: Growth Goose (50%+ profit growth)
    var profitGrowth = stock.profitGrowth || stock.growth?.netProfitGrowth || 0;
    if (profitGrowth >= 50) {
      result.bonusSignals.push({
        name: 'Growth Goose',
        value: profitGrowth + '%',
        points: 1
      });
      bonusCount++;
    }

    // Bonus 3: Market Leader (high MC Score)
    if (mcScore >= 80) {
      result.bonusSignals.push({
        name: 'Market Leader',
        value: mcScore,
        points: 1
      });
      bonusCount++;
    }

    // Bonus 4: FII Accumulation
    var fiiTrend = (stock.mcPro && stock.mcPro.shareholding && stock.mcPro.shareholding.fiiTrend) || 'flat';
    if (fiiTrend === 'up') {
      result.bonusSignals.push({
        name: 'FII Accumulation',
        value: fiiTrend,
        points: 1
      });
      bonusCount++;
    }

    // Bonus 5: DII Accumulation
    var diiTrend = (stock.mcPro && stock.mcPro.shareholding && stock.mcPro.shareholding.diiTrend) || 'flat';
    if (diiTrend === 'up') {
      result.bonusSignals.push({
        name: 'DII Accumulation',
        value: diiTrend,
        points: 1
      });
      bonusCount++;
    }

    // Bonus 6: Very Bullish Technical
    var techRating = (stock.mcPro && stock.mcPro.technicalRating) || '';
    if (techRating === 'VERY_BULLISH') {
      result.bonusSignals.push({
        name: 'Very Bullish',
        value: techRating,
        points: 1
      });
      bonusCount++;
    }

    // Bonus 7: Strong Buy Consensus (80%+)
    if (buyPct >= 80) {
      result.bonusSignals.push({
        name: 'Strong Buy',
        value: buyPct + '%',
        points: 1
      });
      bonusCount++;
    }

    // Bonus 8: High Piotroski (8+)
    if (piotroski >= 8) {
      result.bonusSignals.push({
        name: 'High Piotroski',
        value: piotroski,
        points: 1
      });
      bonusCount++;
    }

    // ============================================
    // CALCULATE CONFIDENCE SCORE
    // ============================================

    // Base score from mandatory checks (70% weight)
    var mandatoryScore = (mandatoryPassed / mandatoryTotal) * 70;

    // Bonus score (30% weight, max 8 bonus points = 30)
    var bonusScore = Math.min(bonusCount, 8) * 3.75;

    result.confidenceScore = Math.round(mandatoryScore + bonusScore);

    // ============================================
    // FINAL ELITE DECISION
    // ============================================

    result.isElite = result.failedChecks.length === 0;

    // Generate summary
    if (result.isElite) {
      result.summary = this.generateSummary(result, criteria);
    } else {
      result.summary = 'Failed: ' + result.failedChecks.join(', ');
    }

    return result;
  },

  // ============================================
  // HELPER: Check for high-risk flags
  // ============================================

  hasHighRiskFlags: function(stock) {
    if (!stock.riskFlags || stock.riskFlags.length === 0) {
      return false;
    }

    // Check for HIGH severity flags
    for (var i = 0; i < stock.riskFlags.length; i++) {
      if (stock.riskFlags[i].severity === 'HIGH') {
        return true;
      }
    }

    return false;
  },

  // ============================================
  // HELPER: Generate summary text
  // ============================================

  generateSummary: function(result, criteria) {
    var parts = [];

    // Criteria set
    parts.push(criteria.name);

    // Mandatory checks passed
    var mandatoryPassed = result.mandatoryChecks.filter(function(c) {
      return c.passed;
    }).length;
    parts.push(mandatoryPassed + '/' + result.mandatoryChecks.length + ' checks');

    // Bonus signals
    if (result.bonusSignals.length > 0) {
      parts.push(result.bonusSignals.length + ' bonuses');
    }

    // Confidence score
    parts.push(result.confidenceScore + '% confidence');

    return parts.join(' | ');
  },

  // ============================================
  // SETTINGS MANAGEMENT
  // ============================================

  setCriteriaSet: function(criteriaSetName) {
    if (this.criteriaSets[criteriaSetName]) {
      this.activeCriteriaSet = criteriaSetName;
      console.log('[ELITE_ENGINE] Criteria set changed to:', criteriaSetName);
      return true;
    }
    return false;
  },

  getCriteriaSet: function() {
    return this.activeCriteriaSet;
  },

  getAvailableCriteriaSets: function() {
    return Object.keys(this.criteriaSets).map(function(key) {
      var set = window.ELITE_ENGINE.criteriaSets[key];
      return {
        key: key,
        name: set.name,
        description: set.description
      };
    });
  },

  // ============================================
  // BATCH PROCESSING
  // ============================================

  // Filter Elite stocks from an array
  filterElite: function(stocks, criteriaSetName) {
    var self = this;
    var criteriaSetName = criteriaSetName || this.activeCriteriaSet;

    return stocks.filter(function(stock) {
      var result = self.isElite(stock, criteriaSetName);
      stock.eliteResult = result;
      return result.isElite;
    });
  },

  // Sort by confidence score
  sortByConfidence: function(stocks, descending) {
    descending = descending !== undefined ? descending : true;
    return stocks.sort(function(a, b) {
      var scoreA = (a.eliteResult && a.eliteResult.confidenceScore) || 0;
      var scoreB = (b.eliteResult && b.eliteResult.confidenceScore) || 0;
      return descending ? scoreB - scoreA : scoreA - scoreB;
    });
  }
};

// ============================================
// LEGACY COMPATIBILITY
// ============================================

// Bridge for existing SCANNER_ENGINE.isEliteByMCPro() calls
// Maps to ELITE_ENGINE with balanced criteria
window.isEliteByMCPro = function(stock) {
  var result = window.ELITE_ENGINE.isElite(stock, 'balanced');
  return result.isElite;
};

console.log('[ELITE_ENGINE v2.0] Loaded with criteria set:', window.ELITE_ENGINE.activeCriteriaSet);
