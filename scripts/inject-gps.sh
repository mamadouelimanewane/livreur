#!/bin/bash
# inject-gps.sh - Injecte les permissions GPS dans AndroidManifest.xml
# Appelé depuis le workflow CI après npx cap add/sync android

set -e

MANIFEST=$(find android -name "AndroidManifest.xml" -path "*/main/*" 2>/dev/null | head -1)

if [ -z "$MANIFEST" ]; then
    echo "ERROR: AndroidManifest.xml not found"
    find android -name "*.xml" 2>/dev/null | head -10
    exit 0
fi

echo "Found manifest: $MANIFEST"

if grep -q "ACCESS_FINE_LOCATION" "$MANIFEST"; then
    echo "GPS permissions already present ✓"
    grep "uses-permission" "$MANIFEST"
    exit 0
fi

# Python patch (portable, no sed escaping issues)
python3 << PYTHON
manifest_path = "$MANIFEST"
with open(manifest_path) as f:
    xml = f.read()

perms = [
    "ACCESS_FINE_LOCATION",
    "ACCESS_COARSE_LOCATION", 
    "ACCESS_NETWORK_STATE"
]

injection = ""
for p in perms:
    injection += f'\n    <uses-permission android:name="android.permission.{p}" />'

xml = xml.replace(
    '<uses-permission android:name="android.permission.INTERNET" />',
    '<uses-permission android:name="android.permission.INTERNET" />' + injection
)

with open(manifest_path, "w") as f:
    f.write(xml)

print("GPS permissions injected successfully!")
print("  - ACCESS_FINE_LOCATION")
print("  - ACCESS_COARSE_LOCATION")
print("  - ACCESS_NETWORK_STATE")
PYTHON

echo "Final manifest permissions:"
grep "uses-permission" "$MANIFEST"
