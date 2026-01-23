// ============================================
// SCANNER ENGINE - Core extraction logic
// ============================================
// Industrial-Grade Multi-Dimensional Stock Scoring System v2.0
// Patent-pending architecture for composite fundamental analysis

window.SCANNER_ENGINE = {
  version: '2.0',

  config: {
    // Growth thresholds (Phase 1: Lowered for quality compounding stocks)
    profitThreshold: 50,      // Was 80, lowered to catch quality compounders
    salesThreshold: 20,       // Was 15, stricter for revenue quality
    npmThreshold: 5,
    eliteProfitThreshold: 80, // Was 100, more inclusive

    // Phase 1: Quality & Valuation thresholds
    roeThreshold: 15,         // Minimum ROE for quality filter
    peSanityMax: 50,          // Max PE to avoid bubble stocks
    peSanityMin: 5,           // Min PE (validity check)
    consistencyYears: 3,      // Years of consistent growth required

    // Phase 2: Scoring weights (0-100 scale)
    weights: {
      growth: 40,     // Growth metrics weight
      quality: 30,    // Quality (ROE, D/E) weight
      valuation: 20,  // Valuation sanity weight
      technical: 10   // Technical/consensus weight
    },

    // Phase 2: Risk flagging thresholds
    riskFlags: {
      deRatioMax: 2.0,        // Red flag if D/E > 2
      decliningROE: true,     // Flag declining ROE trend
      negativeCashFlow: true, // Flag negative OCF
      pegMax: 2.0             // PEG > 2 is overvalued
    }
  },

  // Extract value from text
  extractValue: function(text, label) {
    var regex = new RegExp(label + '[^0-9.-]*([0-9.-]+)', 'i');
    var match = text.match(regex);
    if (match && match[1]) {
      var val = parseFloat(match[1]);
      return isNaN(val) ? 0 : val;
    }
    return 0;
  },

  // Detect scanner type
  detectScanner: function() {
    var url = window.location.href;
    if (url.indexOf('quarterly-profit-growth') > -1) return 'profitGrowth';
    if (url.indexOf('quarterly-sales-growth') > -1) return 'salesGrowth';
    if (url.indexOf('triple-dhamaka') > -1) return 'tripleDhamaka';
    if (url.indexOf('increasing-net-profit-margins') > -1) return 'increasingNPM';
    return null;
  },

  // Extract all stocks from page
  extractStocks: function() {
    var stocks = [];
    var links = document.querySelectorAll('a[href*="/india/stockpricequote/"]');

    for (var i = 0; i < links.length; i++) {
      var link = links[i];
      var heading = link.querySelector('h3') || link.querySelector('h2');
      if (!heading) continue;

      var name = heading.textContent.trim();
      var text = link.textContent;

      var stock = {
        name: name,
        url: link.href,
        profitGrowth: this.extractValue(text, 'Profit Growth'),
        salesGrowth: this.extractValue(text, 'Sales Growth'),
        npm: this.extractValue(text, 'NPM'),
        pe: this.extractValue(text, 'PE'),
        bv: this.extractValue(text, 'BV'),
        // Phase 1: Additional metrics (with defaults if not found on scanner page)
        roe: this.extractValue(text, 'ROE') || 0,
        deRatio: this.extractValue(text, 'D/E') || 0,
        pb: this.extractValue(text, 'P/B') || 0,
        peg: 0, // Calculated later
        roce: this.extractValue(text, 'ROCE') || 0,
        consistencyScore: 0, // Calculated from historical data
        trend: 'Unknown',
        scannerCount: 1, // Will be updated when merging results
        scannedFrom: this.detectScanner(),
        timestamp: new Date().toISOString()
      };

      // Calculate PEG if we have PE and profit growth
      if (stock.pe > 0 && stock.profitGrowth > 0) {
        stock.peg = stock.pe / stock.profitGrowth;
      }

      // Default ROE to 0 if not available (will be filtered out in tier 2)
      if (stock.roe === 0) {
        stock.roe = 0; // Will fail ROE threshold
      }

      stocks.push(stock);
    }

    return stocks;
  },

  // Apply tier filters (Phase 3: Two-stage filtering for scanner-only vs full data)
  // skipQualityCheck: true = scanner-only mode (no ROE data yet)
  // skipQualityCheck: false/undefined = full mode (after detail fetching with ROE)
  applyFilters: function(stocks, skipQualityCheck) {
    var self = this;

    // Calculate composite scores for all stocks first
    stocks = stocks.map(function(s) {
      return self.calculateCompositeScore(s);
    });

    // Tier 1 - Basic growth + PE sanity (always applied)
    var tier1 = stocks.filter(function(s) {
      return s.profitGrowth >= this.config.profitThreshold &&
             s.pe >= this.config.peSanityMin &&
             s.pe <= this.config.peSanityMax;
    }.bind(this));

    // Tier 2 candidates - In skipQualityCheck mode, ALL Tier 1 stocks are candidates
    // After detail fetching, apply full quality filters
    var tier2 = tier1.filter(function(s) {
      if (skipQualityCheck) {
        // Scanner-only mode: No ROE data, pass all Tier 1 as candidates
        return true;
      }
      // Full mode: Apply quality filters (requires detail fetching)
      return s.salesGrowth >= this.config.salesThreshold &&
             s.npm >= this.config.npmThreshold &&
             s.roe >= this.config.roeThreshold;
    }.bind(this));

    // Tier 3 (Elite) - Composite score based
    // In skipQualityCheck mode, use lower threshold since we don't have full quality data
    var eliteThreshold = skipQualityCheck ? 60 : 75;
    var tier3 = tier2.filter(function(s) {
      return s.compositeScore >= eliteThreshold;
    }.bind(this));

    // Sort by composite score
    tier3.sort(function(a, b) { return b.compositeScore - a.compositeScore; });

    return {
      all: stocks,
      tier1: tier1,
      tier2: tier2,
      tier3: tier3,
      needsDetailFetch: skipQualityCheck // Flag if this needs detail fetching
    };
  },

  // ============================================
  // PHASE 1: ENHANCED SCORING
  // ============================================

  // Calculate composite score (0-100) for a stock
  calculateCompositeScore: function(stock) {
    var scores = {
      growth: this.calculateGrowthScore(stock),
      quality: this.calculateQualityScore(stock),
      valuation: this.calculateValuationScore(stock),
      technical: this.calculateTechnicalScore(stock)
    };

    var weights = this.config.weights;
    var compositeScore =
      (scores.growth * weights.growth / 100) +
      (scores.quality * weights.quality / 100) +
      (scores.valuation * weights.valuation / 100) +
      (scores.technical * weights.technical / 100);

    stock.compositeScore = Math.round(compositeScore);
    stock.scores = scores;
    stock.riskFlags = this.identifyRiskFlags(stock);

    return stock;
  },

  // Calculate growth score (0-40)
  calculateGrowthScore: function(stock) {
    var score = 0;
    var maxScore = 40;

    // Profit growth (15 points)
    if (stock.profitGrowth >= 100) score += 15;
    else if (stock.profitGrowth >= 80) score += 12;
    else if (stock.profitGrowth >= 50) score += 8;
    else if (stock.profitGrowth >= 20) score += 4;

    // Sales growth (12 points)
    if (stock.salesGrowth >= 30) score += 12;
    else if (stock.salesGrowth >= 20) score += 10;
    else if (stock.salesGrowth >= 15) score += 6;
    else if (stock.salesGrowth >= 10) score += 3;

    // NPM stability (8 points)
    if (stock.npm >= 10) score += 8;
    else if (stock.npm >= 7) score += 6;
    else if (stock.npm >= 5) score += 4;
    else if (stock.npm >= 3) score += 2;

    // Consistency bonus (5 points) - if historical data available
    if (stock.consistencyScore >= 0.8) score += 5;
    else if (stock.consistencyScore >= 0.6) score += 3;

    return Math.min(score, maxScore);
  },

  // Calculate quality score (0-30)
  calculateQualityScore: function(stock) {
    var score = 0;
    var maxScore = 30;

    // ROE quality (15 points) - CRITICAL
    if (stock.roe >= 20) score += 15;
    else if (stock.roe >= 15) score += 12;
    else if (stock.roe >= 12) score += 8;
    else if (stock.roe >= 10) score += 4;
    else if (stock.roe >= 5) score += 2;

    // Debt/Equity ratio (10 points)
    if (stock.deRatio && stock.deRatio <= 0.5) score += 10;
    else if (stock.deRatio && stock.deRatio <= 1.0) score += 8;
    else if (stock.deRatio && stock.deRatio <= 1.5) score += 5;
    else if (stock.deRatio && stock.deRatio <= 2.0) score += 2;

    // ROCE / Capital efficiency (5 points)
    if (stock.roce >= 15) score += 5;
    else if (stock.roce >= 12) score += 4;
    else if (stock.roce >= 10) score += 2;

    return Math.min(score, maxScore);
  },

  // Calculate valuation score (0-20)
  calculateValuationScore: function(stock) {
    var score = 0;
    var maxScore = 20;

    // PEG ratio sanity (10 points)
    if (stock.peg && stock.peg <= 1.0) score += 10;
    else if (stock.peg && stock.peg <= 1.5) score += 8;
    else if (stock.peg && stock.peg <= 2.0) score += 4;

    // PE sanity check (5 points)
    if (stock.pe > 0 && stock.pe <= 20) score += 5;
    else if (stock.pe > 20 && stock.pe <= 35) score += 3;
    else if (stock.pe > 35 && stock.pe <= 50) score += 1;

    // P/B ratio (5 points)
    if (stock.pb && stock.pb <= 2) score += 5;
    else if (stock.pb && stock.pb <= 3) score += 3;
    else if (stock.pb && stock.pb <= 5) score += 1;

    return Math.min(score, maxScore);
  },

  // Calculate technical score (0-10)
  calculateTechnicalScore: function(stock) {
    var score = 0;
    var maxScore = 10;

    // Multi-scanner presence (5 points) - Phase 2
    if (stock.scannerCount >= 3) score += 5;
    else if (stock.scannerCount >= 2) score += 3;

    // Trend/consensus (5 points)
    if (stock.trend === 'Bullish' || stock.trend === 'Very Bullish') score += 5;
    else if (stock.trend === 'Neutral') score += 2;

    return Math.min(score, maxScore);
  },

  // Identify risk flags for a stock
  identifyRiskFlags: function(stock) {
    var flags = [];

    // Debt risk
    if (stock.deRatio > this.config.riskFlags.deRatioMax) {
      flags.push({
        type: 'HIGH_DEBT',
        severity: 'HIGH',
        message: 'D/E ratio ' + stock.deRatio.toFixed(2) + ' exceeds threshold'
      });
    }

    // PE bubble risk
    if (stock.pe > this.config.peSanityMax) {
      flags.push({
        type: 'HIGH_PE',
        severity: 'MEDIUM',
        message: 'PE ' + stock.pe.toFixed(1) + ' may indicate overvaluation'
      });
    }

    // Low ROE warning
    if (stock.roe < this.config.roeThreshold) {
      flags.push({
        type: 'LOW_ROE',
        severity: 'MEDIUM',
        message: 'ROE ' + stock.roe.toFixed(1) + '% below quality threshold'
      });
    }

    // PEG overvaluation
    if (stock.peg > this.config.riskFlags.pegMax) {
      flags.push({
        type: 'HIGH_PEG',
        severity: 'MEDIUM',
        message: 'PEG ' + stock.peg.toFixed(2) + ' suggests overvaluation vs growth'
      });
    }

    return flags;
  },

  // ============================================
  // PHASE 2: MULTI-SCANNER FUSION & UTILS
  // ============================================

  // Merge results from multiple scanners and update scanner counts
  mergeScannerResults: function(allResults) {
    var stockMap = {};
    var scannerNames = ['profitGrowth', 'salesGrowth', 'tripleDhamaka', 'increasingNPM'];

    scannerNames.forEach(function(scannerName) {
      var result = allResults[scannerName];
      if (!result) return;

      result.all.forEach(function(stock) {
        var key = stock.name.toLowerCase().replace(/\s+/g, '');
        if (!stockMap[key]) {
          stockMap[key] = stock;
          stockMap[key].scannerCount = 0;
          stockMap[key].scanners = [];
        }
        stockMap[key].scannerCount++;
        stockMap[key].scanners.push(scannerName);
      });
    });

    // Convert map back to array
    var mergedStocks = Object.keys(stockMap).map(function(key) {
      return stockMap[key];
    });

    return mergedStocks;
  },

  // Calculate sector-relative score (Phase 2)
  calculateSectorRelativeScore: function(stock, sectorAverage) {
    var score = 50; // Base score

    // Compare PE to sector
    if (sectorAverage.pe && stock.pe > 0) {
      var peRatio = stock.pe / sectorAverage.pe;
      if (peRatio < 0.8) score += 10;      // Undervalued
      else if (peRatio < 1.0) score += 5;  // Slightly undervalued
      else if (peRatio > 1.5) score -= 10; // Overvalued
    }

    // Compare ROE to sector
    if (sectorAverage.roe && stock.roe > 0) {
      var roeRatio = stock.roe / sectorAverage.roe;
      if (roeRatio > 1.2) score += 10;     // Above average ROE
      else if (roeRatio > 1.0) score += 5;
      else if (roeRatio < 0.8) score -= 10;
    }

    return Math.max(0, Math.min(100, score));
  },

  // Generate enhanced CSV with all new metrics
  generateCSV: function(results) {
    var csv = 'Tier,Company,Composite,Profit%,Sales%,NPM%,ROE%,PE,PEG,PB,D/E,Scanners,RiskFlags,URL\n';

    // Tier 3 (Elite) - sorted by composite score
    results.tier3.forEach(function(s) {
      var riskFlags = s.riskFlags ? s.riskFlags.map(function(f) { return f.type; }).join(';') : '';
      var scanners = s.scanners ? s.scanners.join('+') : s.scannedFrom;
      csv += 'Elite,' + s.name + ',' + s.compositeScore + ',' +
             s.profitGrowth + ',' + s.salesGrowth + ',' + s.npm + ',' +
             s.roe + ',' + s.pe + ',' + s.peg.toFixed(2) + ',' +
             s.pb + ',' + s.deRatio + ',' + scanners + ',' +
             '"' + riskFlags + '",' + s.url + '\n';
    });

    // Tier 2 (Quality)
    var tier2Only = results.tier2.filter(function(s) {
      return s.compositeScore < 75;
    });

    tier2Only.forEach(function(s) {
      var riskFlags = s.riskFlags ? s.riskFlags.map(function(f) { return f.type; }).join(';') : '';
      var scanners = s.scanners ? s.scanners.join('+') : s.scannedFrom;
      csv += 'Quality,' + s.name + ',' + s.compositeScore + ',' +
             s.profitGrowth + ',' + s.salesGrowth + ',' + s.npm + ',' +
             s.roe + ',' + s.pe + ',' + s.peg.toFixed(2) + ',' +
             s.pb + ',' + s.deRatio + ',' + scanners + ',' +
             '"' + riskFlags + '",' + s.url + '\n';
    });

    return csv;
  }
};
