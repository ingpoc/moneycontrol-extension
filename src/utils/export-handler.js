// ============================================
// EXPORT HANDLER - CSV Export
// ============================================
// Handles exporting scanner results to CSV with MC Pro metrics

var EXPORT_HANDLER = (function() {

  // ============================================
  // CSV Export
  // ============================================

  function exportToCSV() {
    // Enhanced CSV with MC Pro scores, SWOT, technical ratings, analyst consensus
    let csv = 'Tier,Company,Composite,MCScore,Piotroski,Profit%,Sales%,NPM%,ROE%,PE,PEG,PB,D/E,Technical,Buy%,Hold%,Sell%,Target,SWOT(S/W/O/T),Scanners,RiskFlags,URL\n';

    // Collect all unique stocks with their highest composite score
    const stockMap = {};

    for (let scanner in window.scanData) {
      if (window.scanData[scanner]) {
        // Add elite (tier3) stocks
        window.scanData[scanner].tier3.forEach(function(s) {
          const key = s.name.toLowerCase().replace(/\s+/g, '');
          if (!stockMap[key] || (stockMap[key].compositeScore || 0) < (s.compositeScore || 0)) {
            stockMap[key] = s;
          }
        });

        // Add tier2 stocks (if not already in elite)
        const tier2Only = window.scanData[scanner].tier2.filter(function(s) {
          return (s.compositeScore || 0) < 70;
        });

        tier2Only.forEach(function(s) {
          const key = s.name.toLowerCase().replace(/\s+/g, '');
          if (!stockMap[key] || (stockMap[key].compositeScore || 0) < (s.compositeScore || 0)) {
            stockMap[key] = s;
          }
        });
      }
    }

    // Convert to array and sort by composite score
    const allStocks = Object.values(stockMap).sort(function(a, b) {
      return (b.compositeScore || 0) - (a.compositeScore || 0);
    });

    // Generate CSV rows
    allStocks.forEach(function(s) {
      const tier = (s.compositeScore || 0) >= 70 ? 'Elite' : 'Quality';
      const composite = s.compositeScore || 0;
      const riskFlags = s.riskFlags ? s.riskFlags.map(function(f) { return f.type; }).join(';') : '';
      const scanners = s.scanners ? s.scanners.join('+') : (s.scannedFrom || '');
      const peg = s.peg ? s.peg.toFixed(2) : 'N/A';
      const pb = s.pb || 'N/A';
      const deRatio = s.deRatio || 'N/A';
      const roe = s.roe || 0;

      // MC Pro fields
      const mcPro = s.mcPro || {};
      const mcScore = mcPro.mcScore || '';
      const piotroski = mcPro.piotroskiScore || '';
      const technical = mcPro.technicalRating || '';
      const buyPct = (mcPro.analyst && mcPro.analyst.buyPct) || '';
      const holdPct = (mcPro.analyst && mcPro.analyst.holdPct) || '';
      const sellPct = (mcPro.analyst && mcPro.analyst.sellPct) || '';
      const target = (mcPro.analyst && mcPro.analyst.targetMean) ? '₹' + mcPro.analyst.targetMean.toLocaleString() : '';
      const swot = mcPro.swot ? `${mcPro.swot.s}/${mcPro.swot.w}/${mcPro.swot.o}/${mcPro.swot.t}` : '';

      csv += `${tier},${s.name},${composite},${mcScore},${piotroski},${s.profitGrowth},${s.salesGrowth},${s.npm},${roe},${s.pe},${peg},${pb},${deRatio},${technical},${buyPct},${holdPct},${sellPct},${target},${swot},${scanners},"${riskFlags}",${s.url}\n`;
    });

    downloadCSV(csv, 'moneycontrol-scan-mcpro-' + new Date().toISOString().split('T')[0] + '.csv');
  }

  function downloadCSV(csvContent, filename) {
    const blob = new Blob([csvContent], {type: 'text/csv'});
    const url = URL.createObjectURL(blob);

    // Create download link and click it (works in all contexts)
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  }

  // ============================================
  // Public API
  // ============================================

  return {
    exportToCSV: exportToCSV,
    downloadCSV: downloadCSV
  };

})();
