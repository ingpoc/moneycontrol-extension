// ============================================
// ENHANCED EXTRACTOR - Unified Extraction v2.0
// ============================================
// Unified extraction layer with DOM + future JSON support
// Schema matches eternal.json structure for compatibility

window.ENHANCED_EXTRACTOR = {
  version: '2.0',

  // ============================================
  // MAIN EXTRACTION
  // ============================================

  extractStockData: function() {
    console.log('[ENHANCED_EXTRACTOR v2.0] Starting extraction...');

    // Try to use PRO_EXTRACTOR first (more comprehensive)
    if (window.PRO_EXTRACTOR && window.PRO_EXTRACTOR.extractStockData) {
      try {
        var proData = window.PRO_EXTRACTOR.extractStockData();
        console.log('[ENHANCED_EXTRACTOR] Using PRO_EXTRACTOR data');
        return this.unifySchema(proData);
      } catch (e) {
        console.warn('[ENHANCED_EXTRACTOR] PRO_EXTRACTOR failed:', e);
      }
    }

    // Fallback to basic extraction
    console.log('[ENHANCED_EXTRACTOR] Using basic DOM extraction');
    return this.extractBasicData();
  },

  // ============================================
  // UNIFIED SCHEMA
  // ============================================

  unifySchema: function(data) {
    // Ensure data matches the unified schema structure
    var unified = {
      // Basics
      name: data.name || '',
      url: data.url || window.location.href,
      timestamp: data.timestamp || Date.now(),
      sector: data.sector || this.extractSector(),
      marketCap: data.marketCap || this.extractMarketCap(),

      // Valuation
      valuation: {
        pe: data.valuation?.pe || data.pe || 0,
        sectorPE: data.valuation?.sectorPE || data.sectorPE || 0,
        pb: data.valuation?.pb || data.pb || 0,
        eps: data.valuation?.eps || data.eps || 0,
        peg: data.valuation?.peg || data.peg || 0,
        evEbitda: data.valuation?.evEbitda || this.extractEV_EBITDA() || 0
      },

      // Profitability
      profitability: {
        roe: data.profitability?.roe || data.roe || 0,
        roce: data.profitability?.roce || data.roce || 0,
        npm: data.profitability?.npm || data.npm || 0,
        opm: data.profitability?.opm || this.extractOPM() || 0,
        cashFlow: data.profitability?.cashFlow || this.extractCashFlow() || 0
      },

      // Growth (5-year CAGR where available)
      growth: {
        revenueCAGR: data.growth?.revenueCAGR || [],
        profitCAGR: data.growth?.profitCAGR || [],
        quarterlyRevenue: data.growth?.quarterlyRevenue || [],
        quarterlyProfit: data.growth?.quarterlyProfit || [],
        // Backward compatibility
        revenueGrowth: data.revenueGrowth || data.salesGrowth || data.growth?.revenueGrowth || 0,
        netProfitGrowth: data.profitGrowth || data.netProfitGrowth || data.growth?.netProfitGrowth || 0
      },

      // Financial Health
      financial: {
        deRatio: data.financial?.deRatio || data.ratios?.deRatio || data.deRatio || 0,
        currentRatio: data.financial?.currentRatio || this.extractCurrentRatio() || 0,
        interestCoverage: data.financial?.interestCoverage || this.extractInterestCoverage() || 0,
        debtToEBITDA: data.financial?.debtToEBITDA || this.extractDebtToEBITDA() || 0
      },

      // MC Pro Enhanced
      mcPro: data.mcPro || {
        mcScore: 0,
        piotroskiScore: 0,
        swot: { s: 0, w: 0, o: 0, t: 0 },
        technicalRating: '',
        analyst: {
          buyPct: 0,
          holdPct: 0,
          sellPct: 0,
          targetHigh: 0,
          targetMean: 0,
          targetLow: 0
        },
        shareholding: {
          fiiTrend: 'flat',
          diiTrend: 'flat'
        }
      },

      // Legacy fields for backward compatibility
      price: data.price || this.extractPrice() || 0,
      ltp: data.ltp || data.price || this.extractPrice() || 0
    };

    // Flatten some fields for backward compatibility
    unified.pe = unified.valuation.pe;
    unified.pb = unified.valuation.pb;
    unified.peg = unified.valuation.peg;
    unified.roe = unified.profitability.roe;
    unified.roce = unified.profitability.roce;
    unified.deRatio = unified.financial.deRatio;
    unified.salesGrowth = unified.growth.revenueGrowth;
    unified.profitGrowth = unified.growth.netProfitGrowth;
    unified.npm = unified.profitability.npm;

    // Calculate PEG if not available
    if (unified.valuation.peg === 0 && unified.valuation.pe > 0 && unified.growth.netProfitGrowth > 0) {
      unified.valuation.peg = unified.valuation.pe / unified.growth.netProfitGrowth;
      unified.peg = unified.valuation.peg;
    }

    console.log('[ENHANCED_EXTRACTOR] Unified schema for:', unified.name);
    return unified;
  },

  // ============================================
  // BASIC EXTRACTION (Fallback)
  // ============================================

  extractBasicData: function() {
    return this.unifySchema({
      name: this.extractCompanyName(),
      url: window.location.href,
      timestamp: Date.now()
    });
  },

  extractCompanyName: function() {
    const selectors = [
      'h1.pcstname',
      '.company_name h1',
      '.stock-details h1',
      '.company-name',
      '.stock-name',
      'h1'
    ];

    for (let selector of selectors) {
      const el = document.querySelector(selector);
      if (el && el.textContent.trim()) {
        return el.textContent.trim().split('\n')[0].trim();
      }
    }
    return '';
  },

  extractPrice: function() {
    // Look for price in various locations
    const priceSelectors = [
      '.price-value',
      '.stock-price',
      '[data-field="price"]',
      '.current-price'
    ];

    for (let selector of priceSelectors) {
      const el = document.querySelector(selector);
      if (el) {
        const price = parseFloat(el.textContent.replace(/[₹,\s]/g, ''));
        if (!isNaN(price)) return price;
      }
    }
    return 0;
  },

  extractSector: function() {
    // Try to extract sector from page
    const sectorSelectors = [
      '[data-field="sector"]',
      '.sector-info',
      '.company-sector'
    ];

    for (let selector of sectorSelectors) {
      const el = document.querySelector(selector);
      if (el) return el.textContent.trim();
    }
    return 'Unknown';
  },

  extractMarketCap: function() {
    const mcSelectors = [
      '[data-field="marketCap"]',
      '.market-cap',
      '.mcap-value'
    ];

    for (let selector of mcSelectors) {
      const el = document.querySelector(selector);
      if (el) {
        const mc = el.textContent.trim();
        // Convert "Cr" to number
        const match = mc.match(/([\d.]+)\s*(Cr|Lac)/);
        if (match) {
          const value = parseFloat(match[1]);
          return match[2] === 'Cr' ? value * 100 : value;
        }
      }
    }
    return 0;
  },

  extractEV_EBITDA: function() {
    // Look in ratios table
    const tables = document.querySelectorAll('table');
    for (let table of tables) {
      const rows = table.querySelectorAll('tr');
      for (let row of rows) {
        const text = row.textContent;
        if (text.toLowerCase().includes('ev/ebitda') || text.toLowerCase().includes('enterprise value')) {
          const match = text.match(/([\d.]+)/);
          if (match) return parseFloat(match[1]);
        }
      }
    }
    return 0;
  },

  extractOPM: function() {
    return this.extractFromRatiosTable('OPM') || this.extractFromRatiosTable('Operating Profit Margin');
  },

  extractCashFlow: function() {
    return this.extractFromRatiosTable('OCF') || this.extractFromRatiosTable('Operating Cash Flow');
  },

  extractCurrentRatio: function() {
    return this.extractFromRatiosTable('Current Ratio');
  },

  extractInterestCoverage: function() {
    return this.extractFromRatiosTable('Interest Coverage') || this.extractFromRatiosTable('Interest Cover');
  },

  extractDebtToEBITDA: function() {
    return this.extractFromRatiosTable('Debt/EBITDA') || this.extractFromRatiosTable('D/EBITDA');
  },

  extractFromRatiosTable: function(label) {
    const tables = document.querySelectorAll('table');
    for (let table of tables) {
      const rows = table.querySelectorAll('tr');
      for (let row of rows) {
        const cells = row.querySelectorAll('td, th');
        let labelFound = false;
        let labelIndex = -1;

        for (let i = 0; i < cells.length; i++) {
          const cellText = cells[i].textContent.trim();
          if (cellText.toLowerCase().includes(label.toLowerCase()) ||
              cellText.replace(/[%()]/g, '').trim().toLowerCase() === label.toLowerCase()) {
            labelFound = true;
            labelIndex = i;
            break;
          }
        }

        if (labelFound && labelIndex >= 0 && labelIndex + 1 < cells.length) {
          const valueCell = cells[labelIndex + 1];
          const value = this.extractNumericValue(valueCell.textContent);
          if (value !== null) return value;
        }
      }
    }
    return null;
  },

  extractNumericValue: function(text) {
    if (!text) return null;
    const cleaned = text.replace(/,/g, '').replace(/[₹$%]/g, '').trim();
    const match = cleaned.match(/(-?\d+(?:\.\d+)?)/);
    if (match) return parseFloat(match[1]);
    return null;
  }
};

console.log('[ENHANCED_EXTRACTOR v2.0] Loaded');
