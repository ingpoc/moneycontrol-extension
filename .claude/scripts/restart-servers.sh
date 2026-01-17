#!/bin/bash
# restart-servers.sh for Chrome Extension
#
# Purpose: Build/restart development servers
#
# For Chrome extensions:
# - No dev server needed
# - Just reload extension in Chrome
#
# Usage:
#   ./restart-servers.sh

set -e

echo "=== Chrome Extension Reload ==="
echo ""
echo "⚠ Chrome extensions don't have dev servers"
echo ""
echo "To reload extension after changes:"
echo "1. Go to chrome://extensions/"
echo "2. Find 'Moneycontrol Stock Scanner Pro'"
echo "3. Click refresh icon 🔄"
echo ""
echo "✅ No servers to restart"
exit 0
