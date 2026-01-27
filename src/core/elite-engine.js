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
  },

  // ============================================
  // EVALUATE FROM JSON (eternal.json format)
  // ============================================

  evaluateFromJSON: function(stockJSON, criteriaSetName) {
    criteriaSetName = criteriaSetName || this.activeCriteriaSet;

    // Map JSON structure to expected stock object format
    var stock = this.mapJSONToStock(stockJSON);

    // Use the standard isElite function
    var result = this.isElite(stock, criteriaSetName);

    // Add JSON-specific metadata
    result.fromJSON = true;
    result.jsonSymbol = stockJSON.stock_symbol;
    result.jsonDate = stockJSON.metadata ? stockJSON.metadata.scraped_date : stockJSON.analysis_date;

    return result;
  },

  // ============================================
  // MAP JSON TO STOCK OBJECT
  // ============================================

  mapJSONToStock: function(json) {
    var companyInfo = json.company_info || {};
    var fundamental = json.fundamental_analysis || {};
    var valuation = json.valuation_metrics || {};
    var growth = json.growth_potential || {};
    var risk = json.risk_metrics || {};
    var market = json.market_conditions || {};
    var qualitative = json.qualitative_factors || {};

    // Extract ROE from various possible locations
    var roe = 0;
    if (fundamental.return_on_equity_roe) {
      roe = fundamental.return_on_equity_roe.fy2025_percent ||
            fundamental.return_on_equity_roe.fy2024_percent || 0;
    }

    // Extract D/E ratio
    var deRatio = 0;
    if (fundamental.debt_to_equity_ratio) {
      deRatio = fundamental.debt_to_equity_ratio.fy2025 ||
                fundamental.debt_to_equity_ratio.fy2024 || 0;
    }

    // Extract PEG
    var peg = 999;
    if (valuation.peg_ratio) {
      var pegVal = valuation.peg_ratio.calculated_estimate ||
                   valuation.peg_ratio.calculated || 0;
      peg = parseFloat(pegVal) || 999;
    }

    // Extract profit growth
    var profitGrowth = 0;
    if (fundamental.revenue_and_earnings && fundamental.revenue_and_earnings.growth_metrics) {
      profitGrowth = fundamental.revenue_and_earnings.growth_metrics.net_profit_growth_yoy_fy2025_percent || 0;
    }

    // Extract analyst data
    var buyPct = 0;
    var targetMean = 0;
    if (growth.analyst_forecasts) {
      if (growth.analyst_forecasts.recommendations) {
        buyPct = growth.analyst_forecasts.recommendations.buy_percent || 0;
      }
      if (growth.analyst_forecasts.price_targets) {
        targetMean = growth.analyst_forecasts.price_targets.mean_target || 0;
      }
    }

    // Extract FII/DII trends
    var fiiTrend = 'flat';
    var diiTrend = 'flat';
    if (market.institutional_activity && market.institutional_activity.recent_changes) {
      var changes = market.institutional_activity.recent_changes;
      if (changes.fii_trend) {
        fiiTrend = changes.fii_trend.toLowerCase().includes('increas') ? 'up' :
                   changes.fii_trend.toLowerCase().includes('decreas') ? 'down' : 'flat';
      }
      if (changes.dii_trend) {
        diiTrend = changes.dii_trend.toLowerCase().includes('increas') ? 'up' :
                   changes.dii_trend.toLowerCase().includes('decreas') ? 'down' : 'flat';
      }
    }

    // Extract technical rating
    var techRating = '';
    if (risk.technical_indicators) {
      techRating = (risk.technical_indicators.overall_rating || '').toUpperCase().replace(/\s+/g, '_');
    }

    // Extract Piotroski score (may not be in all JSONs)
    var piotroskiScore = 0;
    if (json.piotroski_score) {
      piotroskiScore = json.piotroski_score;
    }

    // Build stock object in format expected by isElite()
    return {
      name: companyInfo.name || json.stock_symbol || 'Unknown',
      mcPro: {
        mcScore: companyInfo.stock_score || 0,
        piotroskiScore: piotroskiScore,
        swot: qualitative.swot_analysis || {},
        technicalRating: techRating,
        analyst: {
          buyPct: buyPct,
          targetMean: targetMean
        },
        shareholding: {
          fiiTrend: fiiTrend,
          diiTrend: diiTrend
        }
      },
      roe: roe,
      deRatio: deRatio,
      peg: peg,
      profitGrowth: profitGrowth,
      valuation: valuation,
      ratios: {
        deRatio: deRatio
      },
      profitability: {
        roe: roe
      },
      growth: {
        netProfitGrowth: profitGrowth
      },
      // Additional fields for display
      currentPrice: json.current_price_info ? json.current_price_info.current_price : 0,
      marketCap: json.key_metrics ? json.key_metrics.market_cap_cr : 0,
      sector: companyInfo.sector,
      industry: companyInfo.industry,
      // Risk flags based on JSON data
      riskFlags: this.extractRiskFlags(json)
    };
  },

  // ============================================
  // EXTRACT RISK FLAGS FROM JSON
  // ============================================

  extractRiskFlags: function(json) {
    var flags = [];
    var risk = json.risk_metrics || {};
    var companyInfo = json.company_info || {};

    // High PE warning
    if (json.valuation_metrics && json.valuation_metrics.pe_ratio_price_to_earnings) {
      var pe = json.valuation_metrics.pe_ratio_price_to_earnings.current_fy2025 || 0;
      var sectorPE = json.valuation_metrics.pe_ratio_price_to_earnings.sector_average || 0;
      if (pe > 0 && sectorPE > 0 && pe > sectorPE * 2) {
        flags.push({ type: 'HIGH_PE', severity: 'MEDIUM', message: 'PE ratio 2x sector average' });
      }
    }

    // High Beta warning
    if (risk.beta && risk.beta.value > 1.5) {
      flags.push({ type: 'HIGH_BETA', severity: 'MEDIUM', message: 'High volatility (Beta: ' + risk.beta.value + ')' });
    }

    // FII selling pressure
    var market = json.market_conditions || {};
    if (market.institutional_activity && market.institutional_activity.recent_changes) {
      var fiiTrend = market.institutional_activity.recent_changes.fii_trend || '';
      if (fiiTrend.toLowerCase().includes('decreas')) {
        flags.push({ type: 'FII_SELLING', severity: 'MEDIUM', message: 'FII decreasing shareholding' });
      }
    }

    // Zero promoter holding
    if (market.institutional_activity && market.institutional_activity.shareholding_pattern_latest) {
      var promoter = market.institutional_activity.shareholding_pattern_latest.promoter_percent || 0;
      if (promoter === 0) {
        flags.push({ type: 'ZERO_PROMOTER', severity: 'MEDIUM', message: 'Zero promoter holding' });
      }
    }

    // Low margins
    if (json.fundamental_analysis && json.fundamental_analysis.profit_margins) {
      var npm = json.fundamental_analysis.profit_margins.fy2025 ?
                json.fundamental_analysis.profit_margins.fy2025.net_profit_margin_percent : 0;
      if (npm > 0 && npm < 5) {
        flags.push({ type: 'LOW_MARGIN', severity: 'LOW', message: 'Low profit margins (' + npm + '%)' });
      }
    }

    return flags;
  },

  // ============================================
  // BATCH EVALUATE JSON FILES
  // ============================================

  evaluateAllJSONs: function(jsonArray, criteriaSetName) {
    var self = this;
    criteriaSetName = criteriaSetName || this.activeCriteriaSet;

    return jsonArray.map(function(json) {
      var result = self.evaluateFromJSON(json, criteriaSetName);
      return {
        stock: json,
        eliteResult: result
      };
    }).filter(function(item) {
      return item.eliteResult.isElite;
    }).sort(function(a, b) {
      return b.eliteResult.confidenceScore - a.eliteResult.confidenceScore;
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
