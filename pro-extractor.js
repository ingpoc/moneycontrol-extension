// ============================================
// MONEYCONTROL PRO DATA EXTRACTOR v3.0
// ============================================
// Complete extraction from Moneycontrol Pro stock pages
// Uses specific DOM selectors for MC Pro page structure

window.PRO_EXTRACTOR = {
  version: '3.0',

  // Main extraction function
  extractStockData: function() {
    const data = {
      name: '',
      url: window.location.href,
      timestamp: Date.now(),
      basic: {},
      valuation: {},
      profitability: {},
      ratios: {},
      holding: {},
      growth: {},
      mcPro: {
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
      }
    };

    // Get company name
    data.name = this.extractCompanyName();

    // ===== VALUATION METRICS =====
    data.valuation.pe = this.extractFromOverviewCard('TTM PE') || this.extractFromRatiosTable('TTM PE');
    data.valuation.sectorPE = this.extractFromOverviewCard('Sector PE') || this.extractFromRatiosTable('Sector PE');
    data.valuation.pb = this.extractFromOverviewCard('P/B') || this.extractFromRatiosTable('P/B');
    data.valuation.eps = this.extractFromOverviewCard('TTM EPS') || this.extractFromRatiosTable('TTM EPS');

    // ===== PROFITABILITY METRICS (Critical - using DOM selectors) =====
    data.profitability.roe = this.extractROE();
    data.profitability.roce = this.extractROCE();
    data.profitability.npm = this.extractNPM();

    // ===== RATIOS =====
    data.ratios.deRatio = this.extractDebtToEquity();

    // ===== HOLDING PATTERNS =====
    data.holding.promoter = this.extractShareholding('Promoter') || this.extractShareholding('Prmtr');
    data.holding.fii = this.extractShareholding('FII');
    data.holding.dii = this.extractShareholding('DII');

    // ===== GROWTH METRICS =====
    data.growth.revenueGrowth = this.extractGrowthMetric('Revenue');
    data.growth.netProfitGrowth = this.extractGrowthMetric('Net Profit') || this.extractGrowthMetric('NetProfit');

    // ===== MC PRO EXCLUSIVE METRICS =====
    data.mcPro.mcScore = this.extractMCScore();
    data.mcPro.piotroskiScore = this.extractPiotroskiScore();
    data.mcPro.swot = this.extractSWOT();
    data.mcPro.technicalRating = this.extractTechnicalRating();
    data.mcPro.analyst = this.extractAnalystConsensus();
    data.mcPro.shareholding = this.extractShareholdingTrends();

    // ===== CALCULATED METRICS =====
    if (data.valuation.pe > 0 && data.growth.revenueGrowth > 0) {
      data.valuation.peg = data.valuation.pe / data.growth.revenueGrowth;
    }
    if (data.valuation.pe > 0 && data.growth.netProfitGrowth > 0) {
      data.valuation.pegProfit = data.valuation.pe / data.growth.netProfitGrowth;
    }
    if (data.valuation.sectorPE > 0 && data.valuation.pb > 0) {
      data.valuation.pbVsSector = data.valuation.pb / data.valuation.sectorPE;
    }
    if (data.valuation.sectorPE > 0) {
      data.valuation.peVsSector = data.valuation.pe / data.valuation.sectorPE;
    }

    console.log('[PRO_EXTRACTOR v3.0] Extracted data for:', data.name);
    console.log('[PRO_EXTRACTOR] Valuation:', data.valuation);
    console.log('[PRO_EXTRACTOR] Profitability - ROE:', data.profitability.roe, 'ROCE:', data.profitability.roce);
    console.log('[PRO_EXTRACTOR] Ratios - D/E:', data.ratios.deRatio);
    console.log('[PRO_EXTRACTOR] MC Pro:', data.mcPro);

    return data;
  },

  // ============================================
  // COMPANY NAME EXTRACTION
  // ============================================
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

  // ============================================
  // ROE EXTRACTION (Critical)
  // ============================================
  extractROE: function() {
    // Strategy 1: Look in Ratios section table
    let roe = this.extractFromRatiosTable('ROE');
    if (roe && roe > 0) {
      console.log('[PRO_EXTRACTOR] ROE found in ratios table:', roe);
      return roe;
    }

    // Strategy 2: Look for "Return on Networth" or "Return on Equity"
    roe = this.extractFromRatiosTable('Return on Networth');
    if (roe && roe > 0) {
      console.log('[PRO_EXTRACTOR] ROE found as Return on Networth:', roe);
      return roe;
    }

    roe = this.extractFromRatiosTable('Return on Equity');
    if (roe && roe > 0) {
      console.log('[PRO_EXTRACTOR] ROE found as Return on Equity:', roe);
      return roe;
    }

    // Strategy 3: Look in key indicators section
    roe = this.extractFromKeyIndicators('ROE');
    if (roe && roe > 0) {
      console.log('[PRO_EXTRACTOR] ROE found in key indicators:', roe);
      return roe;
    }

    // Strategy 4: Look for ROE with % pattern in financials section
    roe = this.extractPercentageValue(['ROE', 'Return on Equity', 'Return on Networth']);
    if (roe && roe > 0) {
      console.log('[PRO_EXTRACTOR] ROE found via percentage pattern:', roe);
      return roe;
    }

    // Strategy 5: Look in MC Insights/Score breakdown
    roe = this.extractFromMCInsights('ROE');
    if (roe && roe > 0) {
      console.log('[PRO_EXTRACTOR] ROE found in MC Insights:', roe);
      return roe;
    }

    console.log('[PRO_EXTRACTOR] ROE not found');
    return 0;
  },

  // ============================================
  // ROCE EXTRACTION (Critical)
  // ============================================
  extractROCE: function() {
    // Strategy 1: Look in Ratios section table
    let roce = this.extractFromRatiosTable('ROCE');
    if (roce && roce > 0) {
      console.log('[PRO_EXTRACTOR] ROCE found in ratios table:', roce);
      return roce;
    }

    // Strategy 2: Look for full name
    roce = this.extractFromRatiosTable('Return on Capital Employed');
    if (roce && roce > 0) {
      console.log('[PRO_EXTRACTOR] ROCE found as full name:', roce);
      return roce;
    }

    // Strategy 3: Key indicators
    roce = this.extractFromKeyIndicators('ROCE');
    if (roce && roce > 0) {
      console.log('[PRO_EXTRACTOR] ROCE found in key indicators:', roce);
      return roce;
    }

    // Strategy 4: Percentage pattern
    roce = this.extractPercentageValue(['ROCE', 'Return on Capital Employed']);
    if (roce && roce > 0) {
      console.log('[PRO_EXTRACTOR] ROCE found via percentage pattern:', roce);
      return roce;
    }

    console.log('[PRO_EXTRACTOR] ROCE not found');
    return 0;
  },

  // ============================================
  // D/E EXTRACTION (Critical)
  // ============================================
  extractDebtToEquity: function() {
    // Strategy 1: Look in Ratios section table
    let de = this.extractFromRatiosTable('D/E');
    if (de !== null && de >= 0) {
      console.log('[PRO_EXTRACTOR] D/E found in ratios table:', de);
      return de;
    }

    // Strategy 2: Full name variations
    const variants = ['Debt to Equity', 'Debt/Equity', 'Debt Equity', 'DE Ratio'];
    for (let variant of variants) {
      de = this.extractFromRatiosTable(variant);
      if (de !== null && de >= 0) {
        console.log('[PRO_EXTRACTOR] D/E found as', variant + ':', de);
        return de;
      }
    }

    // Strategy 3: Key indicators
    de = this.extractFromKeyIndicators('D/E');
    if (de !== null && de >= 0) {
      console.log('[PRO_EXTRACTOR] D/E found in key indicators:', de);
      return de;
    }

    // Strategy 4: Overview card
    de = this.extractFromOverviewCard('D/E');
    if (de !== null && de >= 0) {
      console.log('[PRO_EXTRACTOR] D/E found in overview card:', de);
      return de;
    }

    console.log('[PRO_EXTRACTOR] D/E not found');
    return 0;
  },

  // ============================================
  // NPM EXTRACTION
  // ============================================
  extractNPM: function() {
    let npm = this.extractFromRatiosTable('NPM');
    if (npm && npm > 0) return npm;

    npm = this.extractFromRatiosTable('Net Profit Margin');
    if (npm && npm > 0) return npm;

    npm = this.extractFromKeyIndicators('NPM');
    if (npm && npm > 0) return npm;

    npm = this.extractPercentageValue(['NPM', 'Net Profit Margin']);
    if (npm && npm > 0) return npm;

    return 0;
  },

  // ============================================
  // MC SCORE EXTRACTION (New for MC Pro)
  // ============================================
  extractMCScore: function() {
    // Strategy 1: Look for circular score badge with XX/100 pattern
    const scorePatterns = [
      /(\d{1,3})\s*\/\s*100/,
      /MC\s*Score[:\s]*(\d{1,3})/i,
      /Quality\s*Score[:\s]*(\d{1,3})/i
    ];

    // Look in score elements
    const scoreElements = document.querySelectorAll('[class*="score"], [class*="Score"], [class*="rating"]');
    for (let el of scoreElements) {
      const text = el.textContent.trim();
      for (let pattern of scorePatterns) {
        const match = text.match(pattern);
        if (match && match[1]) {
          const score = parseInt(match[1], 10);
          if (score >= 0 && score <= 100) {
            console.log('[PRO_EXTRACTOR] MC Score found:', score);
            return score;
          }
        }
      }
    }

    // Strategy 2: Look for MC Score in specific sections
    const sections = document.querySelectorAll('.mc-score, .stock-score, .quality-score');
    for (let section of sections) {
      const value = this.extractNumericValue(section.textContent);
      if (value >= 0 && value <= 100) {
        console.log('[PRO_EXTRACTOR] MC Score found in section:', value);
        return value;
      }
    }

    // Strategy 3: Look for score in insights section
    const insightsScore = this.extractFromMCInsights('Score');
    if (insightsScore >= 0 && insightsScore <= 100) {
      console.log('[PRO_EXTRACTOR] MC Score found in insights:', insightsScore);
      return insightsScore;
    }

    console.log('[PRO_EXTRACTOR] MC Score not found');
    return 0;
  },

  // ============================================
  // PIOTROSKI SCORE EXTRACTION
  // ============================================
  extractPiotroskiScore: function() {
    // Look for Piotroski in insights section
    const piotroskiPatterns = [
      /Piotroski[:\s]*(\d)/i,
      /F[- ]?Score[:\s]*(\d)/i,
      /Piotroski\s*F[- ]?Score[:\s]*(\d)/i
    ];

    const insightsSections = document.querySelectorAll('[class*="insight"], [class*="Insight"], [class*="score"], .mc-insights');
    for (let section of insightsSections) {
      const text = section.textContent;
      for (let pattern of piotroskiPatterns) {
        const match = text.match(pattern);
        if (match && match[1]) {
          const score = parseInt(match[1], 10);
          if (score >= 0 && score <= 9) {
            console.log('[PRO_EXTRACTOR] Piotroski Score found:', score);
            return score;
          }
        }
      }
    }

    console.log('[PRO_EXTRACTOR] Piotroski Score not found');
    return 0;
  },

  // ============================================
  // SWOT EXTRACTION
  // ============================================
  extractSWOT: function() {
    const swot = { s: 0, w: 0, o: 0, t: 0 };

    // Look for SWOT boxes/badges with counts
    const swotSelectors = [
      '[class*="swot"]',
      '[class*="strength"]',
      '[class*="weakness"]',
      '[class*="opportunit"]',
      '[class*="threat"]'
    ];

    // Strategy 1: Look for colored boxes with counts
    const allElements = document.querySelectorAll('div, span');
    for (let el of allElements) {
      const text = el.textContent.trim();
      const className = (el.className || '').toLowerCase();

      // Check for Strengths (green)
      if (className.includes('strength') || text.match(/^Strengths?\s*[:\s]*\d+$/i)) {
        const match = text.match(/(\d+)/);
        if (match) swot.s = parseInt(match[1], 10);
      }
      // Check for Weaknesses (yellow/orange)
      if (className.includes('weakness') || text.match(/^Weaknesses?\s*[:\s]*\d+$/i)) {
        const match = text.match(/(\d+)/);
        if (match) swot.w = parseInt(match[1], 10);
      }
      // Check for Opportunities (blue)
      if (className.includes('opportunit') || text.match(/^Opportunities?\s*[:\s]*\d+$/i)) {
        const match = text.match(/(\d+)/);
        if (match) swot.o = parseInt(match[1], 10);
      }
      // Check for Threats (red)
      if (className.includes('threat') || text.match(/^Threats?\s*[:\s]*\d+$/i)) {
        const match = text.match(/(\d+)/);
        if (match) swot.t = parseInt(match[1], 10);
      }
    }

    // Strategy 2: Look for SWOT section with counts
    const swotSections = document.querySelectorAll('[class*="swot"], [class*="SWOT"]');
    for (let section of swotSections) {
      const items = section.querySelectorAll('div, span, li');
      let strengthCount = 0, weaknessCount = 0, opportunityCount = 0, threatCount = 0;

      for (let item of items) {
        const text = item.textContent.toLowerCase();
        if (text.includes('strength')) strengthCount++;
        else if (text.includes('weakness')) weaknessCount++;
        else if (text.includes('opportunit')) opportunityCount++;
        else if (text.includes('threat')) threatCount++;
      }

      if (strengthCount > 0 || weaknessCount > 0) {
        swot.s = swot.s || strengthCount;
        swot.w = swot.w || weaknessCount;
        swot.o = swot.o || opportunityCount;
        swot.t = swot.t || threatCount;
      }
    }

    console.log('[PRO_EXTRACTOR] SWOT:', swot);
    return swot;
  },

  // ============================================
  // TECHNICAL RATING EXTRACTION
  // ============================================
  extractTechnicalRating: function() {
    const ratingPatterns = [
      /VERY\s*BULLISH/i,
      /BULLISH/i,
      /NEUTRAL/i,
      /BEARISH/i,
      /VERY\s*BEARISH/i
    ];

    const ratingValues = ['VERY_BULLISH', 'BULLISH', 'NEUTRAL', 'BEARISH', 'VERY_BEARISH'];

    // Look in technicals section
    const technicalSections = document.querySelectorAll(
      '[class*="technical"], [class*="Technical"], [class*="TECHNICAL"]'
    );

    for (let section of technicalSections) {
      const text = section.textContent;
      for (let i = 0; i < ratingPatterns.length; i++) {
        if (ratingPatterns[i].test(text)) {
          console.log('[PRO_EXTRACTOR] Technical Rating found:', ratingValues[i]);
          return ratingValues[i];
        }
      }
    }

    // Look in badges/labels
    const badges = document.querySelectorAll('[class*="badge"], [class*="label"], [class*="rating"]');
    for (let badge of badges) {
      const text = badge.textContent.trim();
      for (let i = 0; i < ratingPatterns.length; i++) {
        if (ratingPatterns[i].test(text)) {
          console.log('[PRO_EXTRACTOR] Technical Rating found in badge:', ratingValues[i]);
          return ratingValues[i];
        }
      }
    }

    console.log('[PRO_EXTRACTOR] Technical Rating not found');
    return '';
  },

  // ============================================
  // ANALYST CONSENSUS EXTRACTION
  // ============================================
  extractAnalystConsensus: function() {
    const consensus = {
      buyPct: 0,
      holdPct: 0,
      sellPct: 0,
      targetHigh: 0,
      targetMean: 0,
      targetLow: 0
    };

    // Look for forecast/analyst sections
    const forecastSections = document.querySelectorAll(
      '[class*="forecast"], [class*="Forecast"], [class*="analyst"], [class*="Analyst"], [class*="consensus"]'
    );

    for (let section of forecastSections) {
      const text = section.textContent;

      // Extract Buy/Hold/Sell percentages
      const buyMatch = text.match(/Buy[:\s]*(\d+(?:\.\d+)?)\s*%/i);
      const holdMatch = text.match(/Hold[:\s]*(\d+(?:\.\d+)?)\s*%/i);
      const sellMatch = text.match(/Sell[:\s]*(\d+(?:\.\d+)?)\s*%/i);

      if (buyMatch) consensus.buyPct = parseFloat(buyMatch[1]);
      if (holdMatch) consensus.holdPct = parseFloat(holdMatch[1]);
      if (sellMatch) consensus.sellPct = parseFloat(sellMatch[1]);

      // Extract target prices
      const highMatch = text.match(/(?:High|Max)[:\s]*(?:Rs\.?|INR|₹)?\s*([0-9,]+(?:\.\d+)?)/i);
      const meanMatch = text.match(/(?:Mean|Average|Avg)[:\s]*(?:Rs\.?|INR|₹)?\s*([0-9,]+(?:\.\d+)?)/i);
      const lowMatch = text.match(/(?:Low|Min)[:\s]*(?:Rs\.?|INR|₹)?\s*([0-9,]+(?:\.\d+)?)/i);

      if (highMatch) consensus.targetHigh = parseFloat(highMatch[1].replace(/,/g, ''));
      if (meanMatch) consensus.targetMean = parseFloat(meanMatch[1].replace(/,/g, ''));
      if (lowMatch) consensus.targetLow = parseFloat(lowMatch[1].replace(/,/g, ''));
    }

    // Also look for target price pattern
    const targetPatterns = document.querySelectorAll('[class*="target"], [class*="Target"]');
    for (let el of targetPatterns) {
      const text = el.textContent;
      const priceMatch = text.match(/(?:Rs\.?|INR|₹)?\s*([0-9,]+(?:\.\d+)?)/);
      if (priceMatch && !consensus.targetMean) {
        consensus.targetMean = parseFloat(priceMatch[1].replace(/,/g, ''));
      }
    }

    console.log('[PRO_EXTRACTOR] Analyst Consensus:', consensus);
    return consensus;
  },

  // ============================================
  // SHAREHOLDING TRENDS EXTRACTION
  // ============================================
  extractShareholdingTrends: function() {
    const trends = {
      fiiTrend: 'flat',
      diiTrend: 'flat'
    };

    // Look for shareholding section
    const shareholdingSections = document.querySelectorAll(
      '[class*="shareholding"], [class*="Shareholding"], [class*="holding"]'
    );

    for (let section of shareholdingSections) {
      const text = section.textContent.toLowerCase();

      // Check FII trend
      if (text.includes('fii')) {
        if (text.includes('increased') || text.includes('↑') || text.includes('up')) {
          trends.fiiTrend = 'up';
        } else if (text.includes('decreased') || text.includes('↓') || text.includes('down')) {
          trends.fiiTrend = 'down';
        }
      }

      // Check DII trend
      if (text.includes('dii')) {
        if (text.includes('increased') || text.includes('↑') || text.includes('up')) {
          trends.diiTrend = 'up';
        } else if (text.includes('decreased') || text.includes('↓') || text.includes('down')) {
          trends.diiTrend = 'down';
        }
      }
    }

    // Also check for arrow indicators
    const arrows = document.querySelectorAll('[class*="arrow"], [class*="trend"]');
    for (let arrow of arrows) {
      const parent = arrow.closest('[class*="fii"], [class*="dii"]');
      if (parent) {
        const className = (arrow.className || '').toLowerCase();
        const isFII = (parent.className || '').toLowerCase().includes('fii');
        const isDII = (parent.className || '').toLowerCase().includes('dii');

        if (className.includes('up') || className.includes('positive')) {
          if (isFII) trends.fiiTrend = 'up';
          if (isDII) trends.diiTrend = 'up';
        } else if (className.includes('down') || className.includes('negative')) {
          if (isFII) trends.fiiTrend = 'down';
          if (isDII) trends.diiTrend = 'down';
        }
      }
    }

    console.log('[PRO_EXTRACTOR] Shareholding Trends:', trends);
    return trends;
  },

  // ============================================
  // HELPER: Extract from Ratios Table (Primary method for ROE/ROCE/D-E)
  // ============================================
  extractFromRatiosTable: function(label) {
    // Find all tables on the page
    const tables = document.querySelectorAll('table');

    for (let table of tables) {
      const rows = table.querySelectorAll('tr');

      for (let row of rows) {
        const cells = row.querySelectorAll('td, th');
        let labelFound = false;
        let labelIndex = -1;

        for (let i = 0; i < cells.length; i++) {
          const cellText = cells[i].textContent.trim();

          // Check if this cell contains the label
          if (cellText.toLowerCase().includes(label.toLowerCase()) ||
              cellText.replace(/[%()]/g, '').trim().toLowerCase() === label.toLowerCase()) {
            labelFound = true;
            labelIndex = i;
            break;
          }
        }

        if (labelFound && labelIndex >= 0 && labelIndex + 1 < cells.length) {
          // Get value from next cell (latest year column)
          const valueCell = cells[labelIndex + 1];
          const value = this.extractNumericValue(valueCell.textContent);
          if (value !== null) {
            return value;
          }
        }
      }
    }

    return null;
  },

  // ============================================
  // HELPER: Extract from Overview/Key Metrics Card
  // ============================================
  extractFromOverviewCard: function(label) {
    // Look for overview cards with label-value pairs
    const cards = document.querySelectorAll(
      '[class*="overview"], [class*="key"], [class*="metric"], [class*="valuation"]'
    );

    for (let card of cards) {
      const items = card.querySelectorAll('div, span, li, td');

      for (let i = 0; i < items.length; i++) {
        const text = items[i].textContent.trim();
        if (text.toLowerCase().includes(label.toLowerCase())) {
          // Check next sibling or child for value
          const nextEl = items[i + 1] || items[i].querySelector('span, strong, b');
          if (nextEl) {
            const value = this.extractNumericValue(nextEl.textContent);
            if (value !== null) return value;
          }
          // Or check same element for value pattern
          const value = this.extractNumericValue(text.replace(new RegExp(label, 'i'), ''));
          if (value !== null) return value;
        }
      }
    }

    return null;
  },

  // ============================================
  // HELPER: Extract from Key Indicators Section
  // ============================================
  extractFromKeyIndicators: function(label) {
    const indicatorSections = document.querySelectorAll(
      '[class*="indicator"], [class*="key"], [class*="fundamental"]'
    );

    for (let section of indicatorSections) {
      const text = section.textContent;
      const regex = new RegExp(label + '[\\s:]*([\\d.]+)', 'i');
      const match = text.match(regex);
      if (match && match[1]) {
        return parseFloat(match[1]);
      }
    }

    return null;
  },

  // ============================================
  // HELPER: Extract from MC Insights Section
  // ============================================
  extractFromMCInsights: function(label) {
    const insightsSections = document.querySelectorAll(
      '[class*="insight"], [class*="Insight"], [class*="mc-insight"]'
    );

    for (let section of insightsSections) {
      const text = section.textContent;
      const regex = new RegExp(label + '[\\s:]*([\\d.]+)', 'i');
      const match = text.match(regex);
      if (match && match[1]) {
        return parseFloat(match[1]);
      }
    }

    return null;
  },

  // ============================================
  // HELPER: Extract Percentage Value
  // ============================================
  extractPercentageValue: function(labels) {
    const allText = document.body.textContent;

    for (let label of labels) {
      // Pattern: "ROE: 15.5%" or "ROE (%) 15.5" or "ROE 15.5 %"
      const patterns = [
        new RegExp(label + '\\s*[:=]?\\s*([\\d.]+)\\s*%', 'i'),
        new RegExp(label + '\\s*\\(%\\)\\s*([\\d.]+)', 'i'),
        new RegExp(label + '\\s+([\\d.]+)\\s*%', 'i')
      ];

      for (let pattern of patterns) {
        const match = allText.match(pattern);
        if (match && match[1]) {
          return parseFloat(match[1]);
        }
      }
    }

    return null;
  },

  // ============================================
  // HELPER: Extract Shareholding Percentage
  // ============================================
  extractShareholding: function(type) {
    // Look in shareholding section
    const sections = document.querySelectorAll(
      '[class*="shareholding"], [class*="holding"], table'
    );

    for (let section of sections) {
      const rows = section.querySelectorAll('tr, div');

      for (let row of rows) {
        const text = row.textContent;
        if (text.toLowerCase().includes(type.toLowerCase())) {
          const match = text.match(/(\d+(?:\.\d+)?)\s*%/);
          if (match) {
            return parseFloat(match[1]);
          }
        }
      }
    }

    return 0;
  },

  // ============================================
  // HELPER: Extract Growth Metric
  // ============================================
  extractGrowthMetric: function(label) {
    // Look for growth metrics in financial sections
    const sections = document.querySelectorAll(
      '[class*="growth"], [class*="financial"], table'
    );

    for (let section of sections) {
      const text = section.textContent;
      const patterns = [
        new RegExp(label + '\\s*Growth[\\s:]*([\\d.-]+)\\s*%', 'i'),
        new RegExp(label + '[\\s:]*([\\d.-]+)\\s*%', 'i')
      ];

      for (let pattern of patterns) {
        const match = text.match(pattern);
        if (match && match[1]) {
          return parseFloat(match[1]);
        }
      }
    }

    return 0;
  },

  // ============================================
  // HELPER: Extract Numeric Value from Text
  // ============================================
  extractNumericValue: function(text) {
    if (!text) return null;

    // Clean the text
    const cleaned = text
      .replace(/,/g, '')
      .replace(/[₹$%]/g, '')
      .trim();

    // Extract first number
    const match = cleaned.match(/(-?\d+(?:\.\d+)?)/);
    if (match) {
      return parseFloat(match[1]);
    }

    return null;
  }
};
