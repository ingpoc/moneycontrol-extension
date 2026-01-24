// ============================================
// POSITION SIZER - Risk-Adjusted Position Sizing v2.0
// ============================================
// Calculates position sizes based on tier, conviction signals, and risk

window.POSITION_SIZER = {
  version: '2.0',

  // Configuration (can be overridden by SETTINGS_UI)
  config: {
    // Base allocation by tier (% of portfolio)
    eliteBaseAllocation: 5,
    tier2BaseAllocation: 3,
    tier1BaseAllocation: 2,

    // Maximum position size (% of portfolio)
    maxPositionSize: 8,

    // Convolution multipliers
    analystConsensusHighThreshold: 80,
    analystConsensusMediumThreshold: 60,
    piotroskiHighThreshold: 8,
    piotroskiMediumThreshold: 6,

    // Multipliers
    analystHighMultiplier: 1.2,
    analystMediumMultiplier: 1.1,
    piotroskiMultiplier: 1.1,
    fiiAccumulationMultiplier: 1.1,
    zeroDebtMultiplier: 1.1,

    // Risk caps
    highRiskCap: 0.5,
    moderateHighRiskCap: 0.7,
    moderateRiskCap: 0.85,

    // Risk rating mappings
    riskRatings: {
      'VERY_HIGH': 0.4,
      'HIGH': 0.5,
      'MODERATE_TO_HIGH': 0.7,
      'MODERATE': 0.85,
      'LOW': 1.0
    }
  },

  // ============================================
  // MAIN CALCULATION
  // ============================================

  calculate: function(stock, portfolioValue) {
    portfolioValue = portfolioValue || this.getPortfolioValue();

    // Get base allocation by tier
    var baseAllocation = this.getBaseAllocation(stock);

    // Apply conviction adjustments
    baseAllocation = this.applyConvictionAdjustments(stock, baseAllocation);

    // Apply risk cap
    baseAllocation = this.applyRiskCap(stock, baseAllocation);

    // Cap by max position size
    baseAllocation = Math.min(baseAllocation, this.config.maxPositionSize);

    // Calculate position details
    var targetAmount = (portfolioValue * baseAllocation / 100);
    var sharesToBuy = this.calculateShares(stock, targetAmount);

    return {
      targetAllocationPct: baseAllocation.toFixed(1),
      targetAmount: targetAmount.toFixed(0),
      sharesToBuy: sharesToBuy,
      reasoning: this.getReasoning(stock, baseAllocation),
      tierAllocation: this.getBaseAllocation(stock),
      riskRating: (stock.mcPro && stock.mcPro.riskRating) || 'UNKNOWN'
    };
  },

  // ============================================
  // BASE ALLOCATION BY TIER
  // ============================================

  getBaseAllocation: function(stock) {
    var tier = stock.tier || 'unknown';

    // Check if elite by ELITE_ENGINE result
    if (stock.eliteResult && stock.eliteResult.isElite) {
      return this.config.eliteBaseAllocation;
    }

    // Fallback to tier field
    if (tier === 'elite') {
      return this.config.eliteBaseAllocation;
    }
    if (tier === 'tier2') {
      return this.config.tier2BaseAllocation;
    }
    if (tier === 'tier1') {
      return this.config.tier1BaseAllocation;
    }

    // Check composite score
    var composite = stock.compositeScore || 0;
    if (composite >= 70) {
      return this.config.eliteBaseAllocation;
    }
    if (composite >= 60) {
      return this.config.tier2BaseAllocation;
    }

    return this.config.tier1BaseAllocation;
  },

  // ============================================
  // CONVICTION ADJUSTMENTS
  // ============================================

  applyConvictionAdjustments: function(stock, allocation) {
    var multiplier = 1;

    if (!stock.mcPro) {
      return allocation;
    }

    // 1. Analyst Consensus
    var buyPct = (stock.mcPro.analyst && stock.mcPro.analyst.buyPct) || 0;
    if (buyPct >= this.config.analystConsensusHighThreshold) {
      multiplier *= this.config.analystHighMultiplier;
    } else if (buyPct >= this.config.analystConsensusMediumThreshold) {
      multiplier *= this.config.analystMediumMultiplier;
    }

    // 2. Piotroski Score
    var piotroski = stock.mcPro.piotroskiScore || 0;
    if (piotroski >= this.config.piotroskiHighThreshold) {
      multiplier *= this.config.piotroskiMultiplier;
    }

    // 3. FII Accumulation
    var fiiTrend = (stock.mcPro.shareholding && stock.mcPro.shareholding.fiiTrend) || 'flat';
    if (fiiTrend === 'up') {
      multiplier *= this.config.fiiAccumulationMultiplier;
    }

    // 4. Zero/Near-Zero Debt
    var deRatio = stock.deRatio || stock.ratios?.deRatio || 999;
    if (deRatio <= 0.1) {
      multiplier *= this.config.zeroDebtMultiplier;
    }

    return allocation * multiplier;
  },

  // ============================================
  // RISK CAP
  // ============================================

  applyRiskCap: function(stock, allocation) {
    if (!stock.mcPro || !stock.mcPro.riskRating) {
      return allocation;
    }

    var riskRating = stock.mcPro.riskRating.toUpperCase();
    var cap = this.config.riskRatings[riskRating];

    if (cap === undefined) {
      // Try partial matching
      for (var key in this.config.riskRatings) {
        if (riskRating.indexOf(key) > -1 || key.indexOf(riskRating) > -1) {
          cap = this.config.riskRatings[key];
          break;
        }
      }
    }

    if (cap !== undefined) {
      return allocation * cap;
    }

    return allocation;
  },

  // ============================================
  // SHARES CALCULATION
  // ============================================

  calculateShares: function(stock, amount) {
    // Get price from stock data
    var price = stock.price || stock.ltp || 0;

    if (price <= 0) {
      return 0;
    }

    return Math.floor(amount / price);
  },

  // ============================================
  // REASONING GENERATION
  // ============================================

  getReasoning: function(stock, finalAllocation) {
    var reasons = [];
    var tier = stock.tier || 'unknown';

    // Base tier
    if (stock.eliteResult && stock.eliteResult.isElite) {
      reasons.push('Elite');
    } else if (tier === 'elite') {
      reasons.push('Elite tier');
    } else if (tier === 'tier2') {
      reasons.push('Quality tier');
    } else {
      var composite = stock.compositeScore || 0;
      reasons.push('Score: ' + composite);
    }

    // Conviction signals
    if (stock.mcPro) {
      var buyPct = (stock.mcPro.analyst && stock.mcPro.analyst.buyPct) || 0;
      if (buyPct >= 70) {
        reasons.push('Strong analyst consensus');
      }

      var piotroski = stock.mcPro.piotroskiScore || 0;
      if (piotroski >= 7) {
        reasons.push('High Piotroski');
      }

      var fiiTrend = (stock.mcPro.shareholding && stock.mcPro.shareholding.fiiTrend) || '';
      if (fiiTrend === 'up') {
        reasons.push('FII accumulation');
      }

      var riskRating = stock.mcPro.riskRating;
      if (riskRating) {
        reasons.push('Risk: ' + riskRating);
      }
    }

    // Debt check
    var deRatio = stock.deRatio || stock.ratios?.deRatio || 999;
    if (deRatio <= 0.1) {
      reasons.push('Zero debt');
    }

    return reasons.join(' + ');
  },

  // ============================================
  // PORTFOLIO VALUE
  // ============================================

  getPortfolioValue: function() {
    // Try to get from PORTFOLIO_UI
    if (window.PORTFOLIO_UI && window.PORTFOLIO_UI.getPortfolioData) {
      var portfolio = window.PORTFOLIO_UI.getPortfolioData();
      if (portfolio && portfolio.length > 0) {
        return portfolio.reduce(function(sum, h) {
          return sum + (h.curValue || 0);
        }, 0);
      }
    }

    // Try chrome.storage
    return new Promise(function(resolve) {
      chrome.storage.local.get(['portfolioData'], function(data) {
        if (data.portfolioData && data.portfolioData.length > 0) {
          var total = data.portfolioData.reduce(function(sum, h) {
            return sum + (h.curValue || 0);
          }, 0);
          resolve(total);
        } else {
          resolve(0);
        }
      });
    });
  },

  // ============================================
  // BATCH CALCULATION
  // ============================================

  // Calculate position sizes for multiple stocks
  calculateBatch: function(stocks, portfolioValue) {
    var self = this;
    return stocks.map(function(stock) {
      var result = self.calculate(stock, portfolioValue);
      stock.positionSize = result;
      return stock;
    });
  },

  // ============================================
  // CONFIG MANAGEMENT
  // ============================================

  updateConfig: function(newConfig) {
    for (var key in newConfig) {
      if (this.config.hasOwnProperty(key)) {
        this.config[key] = newConfig[key];
      }
    }
  },

  getConfig: function() {
    return JSON.parse(JSON.stringify(this.config));
  },

  // ============================================
  // VALIDATION
  // ============================================

  validateAllocation: function(allocationPct) {
    var errors = [];

    if (allocationPct <= 0) {
      errors.push('Allocation must be positive');
    }

    if (allocationPct > this.config.maxPositionSize) {
      errors.push('Allocation exceeds max position size of ' + this.config.maxPositionSize + '%');
    }

    return {
      valid: errors.length === 0,
      errors: errors
    };
  }
};

console.log('[POSITION_SIZER v2.0] Loaded');
