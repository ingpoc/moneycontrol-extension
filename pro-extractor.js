// ============================================
// MONEYCONTROL PRO DATA EXTRACTOR
// ============================================
// Comprehensive extraction from Moneycontrol Pro stock pages
// Uses specific element mappings based on actual page structure

window.PRO_EXTRACTOR = {
  version: '2.0',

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
      growth: {}
    };

    // Get company name
    const nameSelectors = [
      '.company-name',
      '.stock-name',
      'h1',
      '.company_title'
    ];
    for (let selector of nameSelectors) {
      const el = document.querySelector(selector);
      if (el && el.textContent.trim()) {
        data.name = el.textContent.trim();
        break;
      }
    }

    // ===== VALUATION METRICS =====
    // TTM PE
    data.valuation.pe = this.extractMetric([
      { table: 'Valuation Metrics Table', label: 'TTM PE' },
      { table: 'Overview Table', label: 'TTM PE' }
    ]);

    // Sector PE
    data.valuation.sectorPE = this.extractMetric([
      { table: 'Valuation Metrics Table', label: 'Sector PE' },
      { table: 'Overview Table', label: 'Sector PE' }
    ]);

    // P/B
    data.valuation.pb = this.extractMetric([
      { table: 'Valuation Metrics Table', label: 'P/B' },
      { table: 'Overview Table', label: 'P/B' }
    ]);

    // TTM EPS
    data.valuation.eps = this.extractMetric([
      { table: 'Valuation Metrics Table', label: 'TTM EPS' },
      { table: 'Overview Table', label: 'TTM EPS' }
    ]);

    // ===== PROFITABILITY METRICS =====
    // Helper: Find value by label
    const findValue = (label) => {
      const allText = document.body.textContent;
      const idx = allText.indexOf(label);
      if (idx === -1) return null;
      const after = allText.substring(idx + label.length);
      const match = after.match(/([0-9.-]+)/);
      return match ? parseFloat(match[1]) : null;
    };

    // ROE
    data.profitability.roe = findValue('ROE');
    if (data.profitability.roe === null) {
      // Try with percentage pattern
      const roeText = document.body.textContent;
      const roeMatch = roeText.match(/ROE\s*\(\s*%\s*\)\s*([0-9.]+)/);
      if (roeMatch) data.profitability.roe = parseFloat(roeMatch[1]);
    }

    // ROCE
    data.profitability.roce = findValue('ROCE');
    if (data.profitability.roce === null) {
      const roceText = document.body.textContent;
      const roceMatch = roceText.match(/ROCE\s*\(\s*%\s*\)\s*([0-9.]+)/);
      if (roceMatch) data.profitability.roce = parseFloat(roceMatch[1]);
    }

    // NPM
    data.profitability.npm = findValue('NPM');
    if (data.profitability.npm === null) {
      const npmText = document.body.textContent;
      const npmMatch = npmText.match(/NPM\s*\(\s*%\s*\)\s*([0-9.]+)/);
      if (npmMatch) data.profitability.npm = parseFloat(npmMatch[1]);
    }

    // ===== RATIOS =====
    // D/E Ratio
    data.ratios.deRatio = findValue('D/E');
    if (data.ratios.deRatio === null) {
      const deText = document.body.textContent;
      const deMatch = deText.match(/D\/E\s*[:]\s*([0-9.]+)/);
      if (deMatch) data.ratios.deRatio = parseFloat(deMatch[1]);
    }

    // ===== HOLDING PATTERNS =====
    // Promoter Holding
    data.holding.promoter = this.extractMetric([
      { table: 'Shareholding Pattern', label: 'Prmtr Hldng (%)' },
      { table: 'Ownership', label: 'Promoter' }
    ]);

    // FII Holding
    data.holding.fii = this.extractMetric([
      { table: 'Shareholding Pattern', label: 'FII Hldng (%)' }
    ]);

    // DII Holding
    data.holding.dii = this.extractMetric([
      { table: 'Shareholding Pattern', label: 'DII Hldng (%)' }
    ]);

    // ===== GROWTH METRICS =====
    // Revenue Growth
    data.growth.revenueGrowth = findValue('Revenue');
    if (data.growth.revenueGrowth === null) {
      // Try percentage pattern
      const revMatch = document.body.textContent.match(/Revenue\s*([0-9.]+)%/);
      if (revMatch) data.growth.revenueGrowth = parseFloat(revMatch[1]);
    }

    // Net Profit Growth
    data.growth.netProfitGrowth = findValue('NetProfit');
    if (data.growth.netProfitGrowth === null) {
      const npMatch = document.body.textContent.match(/NetProfit\s*([0-9.]+)%/);
      if (npMatch) data.growth.netProfitGrowth = parseFloat(npMatch[1]);
    }

    // ===== CALCULATED METRICS =====
    // PEG Ratio
    if (data.valuation.pe > 0 && data.growth.revenueGrowth > 0) {
      data.valuation.peg = data.valuation.pe / data.growth.revenueGrowth;
    }

    // PEG using Profit Growth (more common for high-growth stocks)
    if (data.valuation.pe > 0 && data.growth.netProfitGrowth > 0) {
      data.valuation.pegProfit = data.valuation.pe / data.growth.netProfitGrowth;
    }

    // Price to Book relative to Sector PE
    if (data.valuation.sectorPE > 0 && data.valuation.pb > 0) {
      data.valuation.pbVsSector = data.valuation.pb / data.valuation.sectorPE;
    }

    // PE relative to Sector
    if (data.valuation.sectorPE > 0) {
      data.valuation.peVsSector = data.valuation.pe / data.valuation.sectorPE;
    }

    console.log('[PRO_EXTRACTOR] Extracted data for:', data.name);
    console.log('[PRO_EXTRACTOR] Valuation:', data.valuation);
    console.log('[PRO_EXTRACTOR] Profitability:', data.profitability);
    console.log('[PRO_EXTRACTOR] Ratios:', data.ratios);
    console.log('[PRO_EXTRACTOR] Holding:', data.holding);
    console.log('[PRO_EXTRACTOR] Growth:', data.growth);

    return data;
  },

  // Helper: Extract metric by finding table and label
  extractMetric: function(patterns) {
    for (let pattern of patterns) {
      // Find the table
      let table = null;
      if (pattern.table) {
        const tables = document.querySelectorAll('table');
        for (let t of tables) {
          if (t.textContent.includes(pattern.table)) {
            table = t;
            break;
          }
        }
      }

      if (table) {
        // Find the row with the label
        const rows = table.querySelectorAll('tr');
        for (let row of rows) {
          const cells = row.querySelectorAll('td, th');
          for (let i = 0; i < cells.length; i++) {
            if (cells[i].textContent.includes(pattern.label)) {
              // Get the value from the next cell
              if (i + 1 < cells.length) {
                const valueText = cells[i + 1].textContent
                  .trim()
                  .replace(/,/g, '')
                  .replace(/[^\d.-]/g, '');
                const value = parseFloat(valueText);
                if (!isNaN(value) && valueText.length > 0) {
                  return value;
                }
              }
            }
          }
        }
      }
    }
    return 0;
  }
};
