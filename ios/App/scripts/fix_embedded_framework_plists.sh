#!/bin/bash
set -eu

FW_DIR="${CODESIGNING_FOLDER_PATH:-}/Frameworks"
if [ -z "${CODESIGNING_FOLDER_PATH:-}" ] || [ ! -d "$FW_DIR" ]; then
  echo "[FixFrameworkPlist] No Frameworks directory at '$FW_DIR'; skipping."
  exit 0
fi

for FW in "$FW_DIR"/*.framework; do
  [ -d "$FW" ] || continue
  PLIST="$FW/Info.plist"
  [ -f "$PLIST" ] || continue

  FW_NAME="$(basename "$FW" .framework)"
  BIN="$FW/$FW_NAME"
  CHANGED=0

  if [ -f "$BIN" ]; then
    BIN_MIN="$(/usr/bin/xcrun vtool -show-build "$BIN" 2>/dev/null | /usr/bin/awk '/minos/ {print $2; exit}' || true)"
    if [ -n "$BIN_MIN" ]; then
      CUR_MIN="$(/usr/libexec/PlistBuddy -c 'Print :MinimumOSVersion' "$PLIST" 2>/dev/null || echo '')"
      if /usr/bin/awk -v a="$CUR_MIN" -v b="$BIN_MIN" 'BEGIN {
        split(a, pa, "."); split(b, pb, ".");
        for (i = 1; i <= 3; i++) {
          va = pa[i] + 0; vb = pb[i] + 0;
          if (va < vb) exit 0;
          if (va > vb) exit 1;
        }
        exit 1;
      }'; then
        echo "[FixFrameworkPlist] $FW_NAME MinimumOSVersion: '${CUR_MIN}' -> '${BIN_MIN}'"
        /usr/libexec/PlistBuddy -c "Set :MinimumOSVersion $BIN_MIN" "$PLIST" 2>/dev/null || \
          /usr/libexec/PlistBuddy -c "Add :MinimumOSVersion string $BIN_MIN" "$PLIST"
        CHANGED=1
      fi
    fi
  fi

  if [ "${PLATFORM_NAME:-iphoneos}" = "iphoneos" ]; then
    if ! /usr/libexec/PlistBuddy -c 'Print :CFBundleSupportedPlatforms' "$PLIST" >/dev/null 2>&1; then
      echo "[FixFrameworkPlist] $FW_NAME adding CFBundleSupportedPlatforms=(iPhoneOS)"
      /usr/libexec/PlistBuddy -c 'Add :CFBundleSupportedPlatforms array' "$PLIST"
      /usr/libexec/PlistBuddy -c 'Add :CFBundleSupportedPlatforms:0 string iPhoneOS' "$PLIST"
      CHANGED=1
    fi
  fi

  if [ "$CHANGED" = "1" ] && [ "${CODE_SIGNING_ALLOWED:-NO}" = "YES" ] && [ -n "${EXPANDED_CODE_SIGN_IDENTITY:-}" ]; then
    echo "[FixFrameworkPlist] Re-signing $FW_NAME with $EXPANDED_CODE_SIGN_IDENTITY"
    /usr/bin/codesign --force --sign "$EXPANDED_CODE_SIGN_IDENTITY" \
      --preserve-metadata=identifier,entitlements,flags \
      --generate-entitlement-der "$FW"
  fi
done
