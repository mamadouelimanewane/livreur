#!/bin/bash
# Script appelé dans le CI APRÈS npx cap add/sync android
# Injecte les permissions GPS dans AndroidManifest.xml

MANIFEST=$(find android -name "AndroidManifest.xml" -path "*/main/*" | head -1)

if [ -z "$MANIFEST" ]; then
  echo "ERROR: AndroidManifest.xml not found"
  find android -name "*.xml" 2>/dev/null | head -5
  exit 0
fi

echo "Found: $MANIFEST"

if grep -q "ACCESS_FINE_LOCATION" "$MANIFEST"; then
  echo "GPS permissions already present ✓"
else
  python3 -c "
import re, sys
with open('$MANIFEST') as f:
    xml = f.read()

GPS_PERMS = '''    <uses-permission android:name=\"android.permission.ACCESS_FINE_LOCATION\" />
    <uses-permission android:name=\"android.permission.ACCESS_COARSE_LOCATION\" />
    <uses-permission android:name=\"android.permission.ACCESS_NETWORK_STATE\" />'''

xml = xml.replace(
    '<uses-permission android:name=\"android.permission.INTERNET\" />',
    '<uses-permission android:name=\"android.permission.INTERNET\" />\n' + GPS_PERMS
)

with open('$MANIFEST', 'w') as f:
    f.write(xml)
print('GPS permissions injected ✓')
"
fi

echo "--- Final permissions ---"
grep "uses-permission" "$MANIFEST"
