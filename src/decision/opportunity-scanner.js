// ============================================
// OPPORTUNITY SCANNER - Buy Opportunities v2.0
// ============================================
// Finds Elite stocks NOT in portfolio → BUY candidates
// Integrates with POSITION_SIZER for allocation

window.OPPORTUNITY_SCANNER = {
  version: '2.0',

  // ============================================
  // MAIN: Find Buy Opportunities
  // ============================================

  findBuyOpportunities: function(portfolio, scannerResults) {
    if (!portfolio || !Array.isArray(portfolio)) {
      console.warn('[OPPORTUNITY_SCANNER] No portfolio provided');
      return [];
    }

    if (!scannerResults || !scannerResults.tier3) {
      console.warn('[OPPORTUNITY_SCANNER] No scanner results provided');
      return [];
    }

    // Get set of holdings (lowercase for comparison)
    var holdings = new Set(
      portfolio.map(function(h) {
        return h.instrument.toLowerCase().replace(/\s+/g, '').replace(/[.\-]/g, '');
      })
    );

    // Filter Elite stocks not in portfolio
    var opportunities = scannerResults.tier3
      .filter(function(stock) {
        var stockKey = stock.name.toLowerCase().replace(/\s+/g, '').replace(/[.\-]/g, '');
        return !holdings.has(stockKey);
      })
      .map(function(stock) {
        return this.enrichOpportunity(stock);
      }.bind(this))
      .sort(function(a, b) {
        // Sort by composite score, then by confidence
        var scoreA = a.compositeScore || 0;
        var scoreB = b.compositeScore || 0;
        if (scoreA !== scoreB) {
          return scoreB - scoreA;
        }
        return (b.confidenceScore || 0) - (a.confidenceScore || 0);
      });

    console.log('[OPPORTUNITY_SCANNER] Found ' + opportunities.length + ' buy opportunities');
    return opportunities;
  },

  // ============================================
  // ENRICH: Add action, upside, position size
  // ============================================

  enrichOpportunity: function(stock) {
    // Determine action
    stock.action = this.determineAction(stock);

    // Calculate upside
    stock.upside = this.calculateUpside(stock);

    // Calculate position size (async, will be updated)
    stock.positionSize = window.POSITION_SIZER.calculate(stock, 0);
    stock.positionSize.needsPortfolioValue = true;

    // Generate reasoning
    stock.reasoning = this.generateReason(stock);

    return stock;
  },

  // ============================================
  // DETERMINE ACTION
  // ============================================

  determineAction: function(stock) {
    var composite = stock.compositeScore || 0;
    var mcScore = (stock.mcPro && stock.mcPro.mcScore) || 0;
    var piotroski = (stock.mcPro && stock.mcPro.piotroskiScore) || 0;
    var buyPct = (stock.mcPro && stock.mcPro.analyst && stock.mcPro.analyst.buyPct) || 0;

    // Strong BUY: Multiple strong signals
    if (composite >= 85 || (mcScore >= 70 && piotroski >= 7 && buyPct >= 70)) {
      return 'STRONG BUY';
    }

    // BUY: Good fundamentals
    if (composite >= 70 || (mcScore >= 60 && piotroski >= 6)) {
      return 'BUY';
    }

    // WATCH: Potential but needs monitoring
    if (composite >= 60) {
      return 'WATCH';
    }

    return 'HOLD';
  },

  // ============================================
  // CALCULATE UPSIDE
  // ============================================

  calculateUpside: function(stock) {
    // Method 1: From analyst target price
    if (stock.mcPro && stock.mcPro.analyst && stock.mcPro.analyst.targetMean) {
      var currentPrice = stock.price || stock.ltp || 0;
      if (currentPrice > 0) {
        var targetPrice = stock.mcPro.analyst.targetMean;
        var upside = ((targetPrice - currentPrice) / currentPrice * 100);
        return {
          value: upside.toFixed(1),
          source: 'Analyst Target',
          targetPrice: targetPrice
        };
      }
    }

    // Method 2: From intrinsic value (PE-based)
    var pe = stock.pe || stock.valuation?.pe || 0;
    var sectorPE = stock.sectorPE || stock.valuation?.sectorPE || 0;
    var currentPrice = stock.price || stock.ltp || 0;

    if (pe > 0 && sectorPE > 0 && pe < sectorPE && currentPrice > 0) {
      // Stock is undervalued vs sector
      var fairValue = currentPrice * (sectorPE / pe);
      var upside = ((fairValue - currentPrice) / currentPrice * 100);
      return {
        value: upside.toFixed(1),
        source: 'PE Relative',
        targetPrice: fairValue.toFixed(1)
      };
    }

    // Method 3: PEG-based (for growth stocks)
    var peg = stock.peg || stock.valuation?.peg || 0;
    var profitGrowth = stock.profitGrowth || stock.growth?.netProfitGrowth || 0;

    if (peg > 0 && peg < 1 && profitGrowth >= 20 && currentPrice > 0) {
      // Undervalued relative to growth
      var fairValue = currentPrice * (1 / peg);
      var upside = ((fairValue - currentPrice) / currentPrice * 100);
      return {
        value: upside.toFixed(1),
        source: 'PEG Based',
        targetPrice: fairValue.toFixed(1)
      };
    }

    return {
      value: 'N/A',
      source: 'Not available',
      targetPrice: 0
    };
  },

  // ============================================
  // GENERATE REASON
  // ============================================

  generateReason: function(stock) {
    var reasons = [];

    // Composite score
    var composite = stock.compositeScore || 0;
    if (composite >= 80) {
      reasons.push('Exceptional score (' + composite + '/100)');
    } else if (composite >= 70) {
      reasons.push('Strong score (' + composite + '/100)');
    }

    // MC Pro signals
    if (stock.mcPro) {
      var mcScore = stock.mcPro.mcScore || 0;
      if (mcScore >= 70) {
        reasons.push('High MC Score');
      }

      var piotroski = stock.mcPro.piotroskiScore || 0;
      if (piotroski >= 7) {
        reasons.push('Strong fundamentals (Piotroski: ' + piotroski + ')');
      }

      var buyPct = (stock.mcPro.analyst && stock.mcPro.analyst.buyPct) || 0;
      if (buyPct >= 70) {
        reasons.push('Strong analyst consensus (' + buyPct + '% buy)');
      }

      var fiiTrend = (stock.mcPro.shareholding && stock.mcPro.shareholding.fiiTrend) || '';
      if (fiiTrend === 'up') {
        reasons.push('FII accumulation');
      }
    }

    // Quality signals
    var roe = stock.roe || stock.profitability?.roe || 0;
    if (roe >= 15) {
      reasons.push('High ROE (' + roe + '%)');
    }

    var deRatio = stock.deRatio || stock.ratios?.deRatio || 0;
    if (deRatio <= 0.5) {
      reasons.push('Low debt');
    }

    // Growth signals
    var profitGrowth = stock.profitGrowth || stock.growth?.netProfitGrowth || 0;
    if (profitGrowth >= 50) {
      reasons.push('Strong growth (' + profitGrowth + '%)');
    }

    return reasons.length > 0 ? reasons.join('. ') : 'Meets quality criteria';
  },

  // ============================================
  // PORTFOLIO OPTIMIZER
  // ============================================

  analyzePortfolio: function(portfolio, scannerResults) {
    return {
      buyOpportunities: this.findBuyOpportunities(portfolio, scannerResults),
      addPositions: this.findUnderweightHoldings(portfolio),
      reducePositions: this.findOverweightHoldings(portfolio),
      exitCandidates: this.findExitCandidates(portfolio, scannerResults),
      diversificationAlerts: window.DIVERSIFICATION ? window.DIVERSIFICATION.check(portfolio) : []
    };
  },

  // Find underweight Elite holdings (should add more)
  findUnderweightHoldings: function(portfolio) {
    var totalValue = portfolio.reduce(function(sum, h) { return sum + (h.curValue || 0); }, 0);

    return portfolio.filter(function(h) {
      var weight = (h.curValue / totalValue * 100);
      var stock = window.OPPORTUNITY_SCANNER.getStockData(h.instrument);

      // Check if elite and underweight
      var isElite = stock && (stock.tier === 'elite' || (stock.compositeScore || 0) >= 70);
      var isUnderweight = weight < 3; // Less than 3%

      return isElite && isUnderweight;
    }).map(function(h) {
      var weight = (h.curValue / totalValue * 100);
      return {
        instrument: h.instrument,
        action: 'ADD',
        currentWeight: weight.toFixed(1),
        suggestedWeight: '3-5%',
        currentValue: h.curValue,
        pnl: h.pnl
      };
    });
  },

  // Find overweight holdings (>10% of portfolio)
  findOverweightHoldings: function(portfolio) {
    var totalValue = portfolio.reduce(function(sum, h) { return sum + (h.curValue || 0); }, 0);

    return portfolio.filter(function(h) {
      var weight = (h.curValue / totalValue * 100);
      return weight > 10;
    }).map(function(h) {
      var weight = (h.curValue / totalValue * 100);
      return {
        instrument: h.instrument,
        action: 'REDUCE',
        currentWeight: weight.toFixed(1),
        suggestedWeight: '5-8%',
        currentValue: h.curValue,
        pnl: h.pnl,
        reason: 'Concentration risk: Position > 10%'
      };
    });
  },

  // Find exit candidates (not in any tier + losing position)
  findExitCandidates: function(portfolio, scannerResults) {
    if (!scannerResults) return [];

    // Build set of all scanner stocks
    var allScannerStocks = new Set();
    ['tier1', 'tier2', 'tier3'].forEach(function(tier) {
      if (scannerResults[tier]) {
        scannerResults[tier].forEach(function(s) {
          allScannerStocks.add(s.name.toLowerCase().replace(/\s+/g, '').replace(/[.\-]/g, ''));
        });
      }
    });

    return portfolio.filter(function(h) {
      var key = h.instrument.toLowerCase().replace(/\s+/g, '').replace(/[.\-]/g, '');
      var notInScanner = !allScannerStocks.has(key);
      var losingPosition = h.pnl < 0;
      return notInScanner && losingPosition;
    }).map(function(h) {
      return {
        instrument: h.instrument,
        action: 'EXIT',
        currentValue: h.curValue,
        pnl: h.pnl,
        reason: 'Not in scanner results + losing position'
      };
    });
  },

  // ============================================
  // HELPER: Get stock data from scanner results
  // ============================================

  getStockData: function(instrument) {
    if (!window.scanData) return null;

    var searchName = instrument.toLowerCase().replace(/\s+/g, '').replace(/[.\-]/g, '');

    for (var scanner in window.scanData) {
      if (window.scanData[scanner] && window.scanData[scanner].all) {
        var match = window.scanData[scanner].all.find(function(s) {
          var stockName = s.name.toLowerCase().replace(/\s+/g, '').replace(/[.\-]/g, '');
          return stockName === searchName || stockName.indexOf(searchName) > -1;
        });
        if (match) return match;
      }
    }
    return null;
  },

  // ============================================
  // UPDATE POSITION SIZES WITH PORTFOLIO VALUE
  // ============================================

  updatePositionSizes: function(opportunities, portfolioValue) {
    return opportunities.map(function(stock) {
      stock.positionSize = window.POSITION_SIZER.calculate(stock, portfolioValue);
      return stock;
    });
  }
};

console.log('[OPPORTUNITY_SCANNER v2.0] Loaded');
