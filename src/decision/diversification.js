// ============================================
// DIVERSIFICATION - Sector Analysis v2.0
// ============================================
// Sector concentration analysis with Herfindahl index

window.DIVERSIFICATION = {
  version: '2.0',

  // Configuration
  config: {
    maxSectorConcentration: 30, // % - alert if sector exceeds this
    maxHerfindahlIndex: 0.25,   // - alert if portfolio is too concentrated
    minSectors: 3               // Minimum number of sectors for diversification
  },

  // ============================================
  // MAIN CHECK
  // ============================================

  check: function(portfolio) {
    if (!portfolio || portfolio.length === 0) {
      return {
        sectorBreakdown: {},
        alerts: [],
        herfindahlIndex: 0,
        summary: 'No portfolio data'
      };
    }

    // Calculate sector weights
    var analysis = this.analyzeSectors(portfolio);

    // Generate alerts
    var alerts = this.generateAlerts(analysis);

    return {
      sectorBreakdown: analysis.sectorBreakdown,
      alerts: alerts,
      herfindahlIndex: analysis.herfindahlIndex,
      sectorCount: Object.keys(analysis.sectorBreakdown).length,
      summary: this.generateSummary(analysis, alerts)
    };
  },

  // ============================================
  // ANALYZE SECTORS
  // ============================================

  analyzeSectors: function(portfolio) {
    var sectorWeights = {};
    var totalValue = 0;

    // Sum values by sector
    portfolio.forEach(function(holding) {
      var stock = this.getStockData(holding.instrument);
      var sector = stock?.sector || this.extractSectorFromName(holding.instrument) || 'Unknown';

      var value = holding.curValue || 0;
      sectorWeights[sector] = (sectorWeights[sector] || 0) + value;
      totalValue += value;
    }.bind(this));

    // Convert to percentages
    var sectorBreakdown = {};
    for (var sector in sectorWeights) {
      sectorBreakdown[sector] = {
        value: sectorWeights[sector],
        weight: (sectorWeights[sector] / totalValue * 100).toFixed(1),
        holdings: this.getSectorHoldings(portfolio, sector)
      };
    }

    // Calculate Herfindahl Index
    var herfindahlIndex = this.calculateHerfindahl(sectorWeights, totalValue);

    return {
      sectorBreakdown: sectorBreakdown,
      herfindahlIndex: herfindahlIndex,
      totalValue: totalValue
    };
  },

  // ============================================
  // GET SECTOR HOLDINGS
  // ============================================

  getSectorHoldings: function(portfolio, sector) {
    return portfolio.filter(function(holding) {
      var stock = this.getStockData(holding.instrument);
      var stockSector = stock?.sector || this.extractSectorFromName(holding.instrument) || 'Unknown';
      return stockSector === sector;
    }.bind(this)).map(function(h) {
      return {
        name: h.instrument,
        value: h.curValue,
        weight: ((h.curValue / this.getTotalPortfolioValue(portfolio)) * 100).toFixed(1)
      };
    }.bind(this));
  },

  // ============================================
  // CALCULATE HERFINDAHL INDEX
  // ============================================

  calculateHerfindahl: function(sectorWeights, totalValue) {
    var sum = 0;

    for (var sector in sectorWeights) {
      var weight = sectorWeights[sector] / totalValue;
      sum += weight * weight;
    }

    return parseFloat(sum.toFixed(4));
  },

  // ============================================
  // GENERATE ALERTS
  // ============================================

  generateAlerts: function(analysis) {
    var alerts = [];

    // Alert 1: Sector concentration (>30%)
    for (var sector in analysis.sectorBreakdown) {
      var weight = parseFloat(analysis.sectorBreakdown[sector].weight);
      if (weight > this.config.maxSectorConcentration) {
        alerts.push({
          type: 'SECTOR_CONCENTRATION',
          severity: weight > 50 ? 'HIGH' : 'MEDIUM',
          sector: sector,
          weight: weight,
          message: sector + ': ' + weight + '% (> ' + this.config.maxSectorConcentration + '% concentrated)'
        });
      }
    }

    // Alert 2: High Herfindahl Index (poor diversification)
    if (analysis.herfindahlIndex > this.config.maxHerfindahlIndex) {
      alerts.push({
        type: 'LOW_DIVERSIFICATION',
        severity: analysis.herfindahlIndex > 0.4 ? 'HIGH' : 'MEDIUM',
        herfindahlIndex: analysis.herfindahlIndex,
        message: 'Herfindahl Index: ' + (analysis.herfindahlIndex * 100).toFixed(1) + '% (portfolio is concentrated)'
      });
    }

    // Alert 3: Too few sectors
    var sectorCount = Object.keys(analysis.sectorBreakdown).length;
    if (sectorCount < this.config.minSectors) {
      alerts.push({
        type: 'INSUFFICIENT_SECTORS',
        severity: 'MEDIUM',
        sectorCount: sectorCount,
        message: 'Only ' + sectorCount + ' sector(s) (minimum ' + this.config.minSectors + ' recommended)'
      });
    }

    return alerts;
  },

  // ============================================
  // GENERATE SUMMARY
  // ============================================

  generateSummary: function(analysis, alerts) {
    var sectorCount = Object.keys(analysis.sectorBreakdown).length;

    if (alerts.length === 0) {
      return 'Well diversified across ' + sectorCount + ' sectors';
    }

    var highSeverity = alerts.filter(function(a) { return a.severity === 'HIGH'; }).length;
    var mediumSeverity = alerts.filter(function(a) { return a.severity === 'MEDIUM'; }).length;

    return highSeverity + ' high, ' + mediumSeverity + ' medium alerts across ' + sectorCount + ' sectors';
  },

  // ============================================
  // EXTRACT SECTOR FROM NAME
  // ============================================

  extractSectorFromName: function(name) {
    var nameLower = name.toLowerCase();

    // Known sector patterns
    var sectorPatterns = {
      'IT Services': ['infosys', 'tcs', 'wipro', 'hcl', 'tech mah', 'tata elxsi', 'lTIMindtree'],
      'Pharma': ['sun pharma', 'dr reddy', 'cipla', 'aurbindo', 'divi', 'torrent pharma', 'lupin'],
      'Banking': ['hdfc bank', 'icici bank', 'axis bank', 'kotak', 'sbi', 'bank', 'indusind'],
      'Financials': ['bajaj finance', 'cholamandalam', 'shriram finance', 'mahindra finance'],
      'Automotive': ['maruti', 'tata motor', 'mahindra', 'eicher', 'balkrishna', 'mrf'],
      'Oil & Gas': ['reliance', 'ongc', 'oil india', 'gas', 'petroleum'],
      'Consumer': ['itc', 'hindustan unilever', 'nestle', 'britannia', 'colgate', 'dabur', 'marico'],
      'Infrastructure': ['lt', 'dlf', 'godrej prop', 'oberoi', 'brigade'],
      'Metals & Mining': ['tata steel', 'jspl', 'hindalco', 'coal india', 'nmdc'],
      'Power': ['nhevcl', 'power grid', 'tata power', 'adani power', 'sjvn']
    };

    for (var sector in sectorPatterns) {
      var patterns = sectorPatterns[sector];
      for (var i = 0; i < patterns.length; i++) {
        if (nameLower.indexOf(patterns[i]) > -1) {
          return sector;
        }
      }
    }

    return 'Unknown';
  },

  // ============================================
  // GET STOCK DATA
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
  // GET TOTAL PORTFOLIO VALUE
  // ============================================

  getTotalPortfolioValue: function(portfolio) {
    return portfolio.reduce(function(sum, h) {
      return sum + (h.curValue || 0);
    }, 0);
  },

  // ============================================
  // RECOMMENDATIONS
  // ============================================

  getRecommendations: function(analysis) {
    var recommendations = [];

    // If highly concentrated, suggest diversification
    if (analysis.herfindahlIndex > 0.4) {
      recommendations.push({
        type: 'DIVERSIFY',
        priority: 'HIGH',
        message: 'Consider adding stocks from new sectors to reduce concentration risk'
      });
    }

    // If sector concentration is high
    for (var sector in analysis.sectorBreakdown) {
      var weight = parseFloat(analysis.sectorBreakdown[sector].weight);
      if (weight > 40) {
        recommendations.push({
          type: 'REDUCE_SECTOR',
          priority: 'MEDIUM',
          sector: sector,
          message: 'Consider reducing exposure to ' + sector + ' (currently ' + weight + '%)'
        });
      }
    }

    return recommendations;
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
  }
};

console.log('[DIVERSIFICATION v2.0] Loaded');
