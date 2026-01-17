#!/bin/bash
# health-check.sh for Chrome Extension
#
# Purpose: Fast health diagnosis - show the problem immediately
#
# For Chrome extensions:
# - No dev server to check
# - No database required
# - Health check = verify manifest.json exists
#
# Exit codes:
#   0 = healthy
#   1 = broken (shows error immediately)

set -e

ISSUES_FOUND=0

echo "=== Chrome Extension Health Check ==="

# ============================================================================
# Check extension files exist
# ============================================================================

echo ""
echo "Checking extension files..."

# 1. manifest.json (required)
if [ ! -f "manifest.json" ]; then
  echo "✗ manifest.json not found" >&2
  echo "" >&2
  echo "Fix: Create manifest.json with extension configuration" >&2
  ISSUES_FOUND=1
else
  echo "✓ manifest.json exists"
fi

# 2. Core files (warn if missing)
for file in popup.html popup.js content.js background.js scanner-engine.js; do
  if [ ! -f "$file" ]; then
    echo "⚠ $file not found (may need to be created)" >&2
  fi
done

# 3. Icons directory
if [ ! -d "icons" ]; then
  echo "⚠ icons/ directory not found" >&2
fi

# ============================================================================
# Check disk space
# ============================================================================

echo ""
echo "Checking disk space..."

disk_usage=$(df -h . | tail -1 | awk '{print $5}' | sed 's/%//')
if [ "$disk_usage" -gt 90 ]; then
  echo "✗ Disk space critically low: ${disk_usage}% used" >&2
  echo "Fix: Run 'docker system prune' or clean up node_modules" >&2
  ISSUES_FOUND=1
elif [ "$disk_usage" -gt 80 ]; then
  echo "⚠ Disk space warning: ${disk_usage}% used" >&2
else
  echo "✓ Disk space OK (${disk_usage}% used)"
fi

# ============================================================================
# Final result
# ============================================================================

echo ""
if [ $ISSUES_FOUND -eq 0 ]; then
  echo "✅ Extension structure healthy"
  exit 0
else
  echo "❌ Health check FAILED - fix above issues" >&2
  exit 1
fi
