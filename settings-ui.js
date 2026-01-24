// ============================================
// SETTINGS UI - Configuration Panel v2.0
// ============================================
// Edit thresholds, elite criteria, weights, position sizing

window.SETTINGS_UI = {
  version: '2.0',

  // Default settings
  settings: {
    version: '2.0',

    // Scanner thresholds
    scanner: {
      profitThreshold: 50,
      salesThreshold: 20,
      npmThreshold: 5,
      roeThreshold: 12
    },

    // Elite criteria
    elite: {
      criteriaSet: 'balanced'
    },

    // Scoring weights
    weights: {
      growth: 30,
      quality: 25,
      valuation: 15,
      technical: 10,
      mcPro: 20
    },

    // Position sizing
    sizing: {
      eliteBaseAllocation: 5,
      tier2BaseAllocation: 3,
      maxPositionSize: 8
    }
  },

  // ============================================
  // INITIALIZATION
  // ============================================

  init: function() {
    this.loadSettings();
    this.setupEventHandlers();
    this.renderSettings();
  },

  setupEventHandlers: function() {
    var self = this;

    // Open settings modal
    document.getElementById('settingsBtn').addEventListener('click', function() {
      self.openModal();
    });

    // Close modal
    document.getElementById('closeSettingsBtn').addEventListener('click', function() {
      self.closeModal();
    });

    // Save settings
    document.getElementById('saveSettingsBtn').addEventListener('click', function() {
      self.saveSettings();
    });

    // Reset to defaults
    document.getElementById('resetSettingsBtn').addEventListener('click', function() {
      self.resetToDefaults();
    });

    // Elite criteria selector
    document.getElementById('eliteCriteriaSelect').addEventListener('change', function() {
      self.settings.elite.criteriaSet = this.value;
    });
  },

  // ============================================
  // MODAL MANAGEMENT
  // ============================================

  openModal: function() {
    var modal = document.getElementById('settingsModal');
    modal.removeAttribute('hidden');
    this.renderSettings();
  },

  closeModal: function() {
    var modal = document.getElementById('settingsModal');
    modal.setAttribute('hidden', '');
  },

  // ============================================
  // LOAD/SAVE SETTINGS
  // ============================================

  loadSettings: function() {
    var self = this;
    chrome.storage.local.get(['scannerSettings'], function(result) {
      if (result.scannerSettings) {
        self.settings = result.scannerSettings;
      }
      self.applySettings();
    });
  },

  saveSettings: function() {
    var self = this;

    // Read values from form
    this.readFormValues();

    // Save to chrome.storage
    chrome.storage.local.set({ scannerSettings: this.settings }, function() {
      self.applySettings();
      self.closeModal();

      // Show notification
      self.showNotification('Settings saved successfully');
    });
  },

  readFormValues: function() {
    // Scanner thresholds
    this.settings.scanner.profitThreshold = parseFloat(document.getElementById('profitThresholdInput').value) || 50;
    this.settings.scanner.salesThreshold = parseFloat(document.getElementById('salesThresholdInput').value) || 20;
    this.settings.scanner.npmThreshold = parseFloat(document.getElementById('npmThresholdInput').value) || 5;
    this.settings.scanner.roeThreshold = parseFloat(document.getElementById('roeThresholdInput').value) || 12;

    // Scoring weights
    this.settings.weights.growth = parseFloat(document.getElementById('growthWeightInput').value) || 30;
    this.settings.weights.quality = parseFloat(document.getElementById('qualityWeightInput').value) || 25;
    this.settings.weights.valuation = parseFloat(document.getElementById('valuationWeightInput').value) || 15;
    this.settings.weights.technical = parseFloat(document.getElementById('technicalWeightInput').value) || 10;
    this.settings.weights.mcPro = parseFloat(document.getElementById('mcProWeightInput').value) || 20;

    // Position sizing
    this.settings.sizing.eliteBaseAllocation = parseFloat(document.getElementById('eliteAllocInput').value) || 5;
    this.settings.sizing.tier2BaseAllocation = parseFloat(document.getElementById('tier2AllocInput').value) || 3;
    this.settings.sizing.maxPositionSize = parseFloat(document.getElementById('maxPosInput').value) || 8;
  },

  resetToDefaults: function() {
    this.settings = {
      version: '2.0',
      scanner: {
        profitThreshold: 50,
        salesThreshold: 20,
        npmThreshold: 5,
        roeThreshold: 12
      },
      elite: {
        criteriaSet: 'balanced'
      },
      weights: {
        growth: 30,
        quality: 25,
        valuation: 15,
        technical: 10,
        mcPro: 20
      },
      sizing: {
        eliteBaseAllocation: 5,
        tier2BaseAllocation: 3,
        maxPositionSize: 8
      }
    };
    this.renderSettings();
  },

  // ============================================
  // APPLY SETTINGS TO ALL ENGINES
  // ============================================

  applySettings: function() {
    // Update SCANNER_ENGINE config
    if (window.SCANNER_ENGINE) {
      window.SCANNER_ENGINE.config.profitThreshold = this.settings.scanner.profitThreshold;
      window.SCANNER_ENGINE.config.salesThreshold = this.settings.scanner.salesThreshold;
      window.SCANNER_ENGINE.config.npmThreshold = this.settings.scanner.npmThreshold;
      window.SCANNER_ENGINE.config.roeThreshold = this.settings.scanner.roeThreshold;
      window.SCANNER_ENGINE.config.weights = this.settings.weights;
    }

    // Update ELITE_ENGINE criteria set
    if (window.ELITE_ENGINE) {
      window.ELITE_ENGINE.setCriteriaSet(this.settings.elite.criteriaSet);
    }

    // Update POSITION_SIZER config
    if (window.POSITION_SIZER) {
      window.POSITION_SIZER.updateConfig(this.settings.sizing);
    }

    console.log('[SETTINGS_UI] Settings applied');
  },

  // ============================================
  // RENDER SETTINGS
  // ============================================

  renderSettings: function() {
    // Scanner thresholds
    document.getElementById('profitThresholdInput').value = this.settings.scanner.profitThreshold;
    document.getElementById('salesThresholdInput').value = this.settings.scanner.salesThreshold;
    document.getElementById('npmThresholdInput').value = this.settings.scanner.npmThreshold;
    document.getElementById('roeThresholdInput').value = this.settings.scanner.roeThreshold;

    // Scoring weights
    document.getElementById('growthWeightInput').value = this.settings.weights.growth;
    document.getElementById('qualityWeightInput').value = this.settings.weights.quality;
    document.getElementById('valuationWeightInput').value = this.settings.weights.valuation;
    document.getElementById('technicalWeightInput').value = this.settings.weights.technical;
    document.getElementById('mcProWeightInput').value = this.settings.weights.mcPro;

    // Position sizing
    document.getElementById('eliteAllocInput').value = this.settings.sizing.eliteBaseAllocation;
    document.getElementById('tier2AllocInput').value = this.settings.sizing.tier2BaseAllocation;
    document.getElementById('maxPosInput').value = this.settings.sizing.maxPositionSize;

    // Elite criteria
    document.getElementById('eliteCriteriaSelect').value = this.settings.elite.criteriaSet;

    // Total weights display
    var totalWeights = this.settings.weights.growth + this.settings.weights.quality +
                      this.settings.weights.valuation + this.settings.weights.technical +
                      this.settings.weights.mcPro;
    var weightsTotalEl = document.getElementById('weightsTotal');
    if (weightsTotalEl) {
      weightsTotalEl.textContent = totalWeights + '%';
      weightsTotalEl.style.color = totalWeights === 100 ? 'var(--success)' : 'var(--warning)';
    }
  },

  // ============================================
  // NOTIFICATION
  // ============================================

  showNotification: function(message) {
    var notification = document.getElementById('settingsNotification');
    if (notification) {
      notification.textContent = message;
      notification.style.display = 'block';
      setTimeout(function() {
        notification.style.display = 'none';
      }, 3000);
    }
  },

  // ============================================
  // PUBLIC API
  // ============================================

  getSettings: function() {
    return JSON.parse(JSON.stringify(this.settings));
  },

  updateSettings: function(newSettings) {
    for (var key in newSettings) {
      if (this.settings.hasOwnProperty(key)) {
        if (typeof newSettings[key] === 'object') {
          for (var subKey in newSettings[key]) {
            this.settings[key][subKey] = newSettings[key][subKey];
          }
        } else {
          this.settings[key] = newSettings[key];
        }
      }
    }
    this.applySettings();
  }
};

// Initialize when DOM is ready
if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', function() {
    window.SETTINGS_UI.init();
  });
} else {
  window.SETTINGS_UI.init();
}

console.log('[SETTINGS_UI v2.0] Loaded');
