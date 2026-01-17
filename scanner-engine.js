// ============================================
// SCANNER ENGINE - Core extraction logic
// ============================================

window.SCANNER_ENGINE = {
  version: '1.0',

  config: {
    profitThreshold: 80,
    salesThreshold: 15,
    npmThreshold: 5,
    eliteProfitThreshold: 100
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
        scannedFrom: this.detectScanner(),
        timestamp: new Date().toISOString()
      };

      stocks.push(stock);
    }

    return stocks;
  },

  // Apply tier filters
  applyFilters: function(stocks) {
    var tier1 = stocks.filter(function(s) {
      return s.profitGrowth >= this.config.profitThreshold;
    }.bind(this));

    var tier2 = tier1.filter(function(s) {
      return s.salesGrowth >= this.config.salesThreshold &&
             s.npm >= this.config.npmThreshold;
    }.bind(this));

    var tier3 = tier2.filter(function(s) {
      return s.profitGrowth >= this.config.eliteProfitThreshold;
    }.bind(this));

    return {
      all: stocks,
      tier1: tier1,
      tier2: tier2,
      tier3: tier3
    };
  },

  // Generate CSV
  generateCSV: function(results) {
    var csv = 'Tier,Company,Profit%,Sales%,NPM%,PE,BV,Scanner,URL\n';

    results.tier3.forEach(function(s) {
      csv += 'Elite,' + s.name + ',' + s.profitGrowth + ',' + s.salesGrowth + ',' +
             s.npm + ',' + s.pe + ',' + s.bv + ',' + s.scannedFrom + ',' + s.url + '\n';
    });

    var tier2Only = results.tier2.filter(function(s) {
      return s.profitGrowth < this.config.eliteProfitThreshold;
    }.bind(this));

    tier2Only.forEach(function(s) {
      csv += 'Quality,' + s.name + ',' + s.profitGrowth + ',' + s.salesGrowth + ',' +
             s.npm + ',' + s.pe + ',' + s.bv + ',' + s.scannedFrom + ',' + s.url + '\n';
    });

    return csv;
  }
};
