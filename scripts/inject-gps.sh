#!/bin/bash
# inject-gps.sh v2 — Remplace AndroidManifest.xml par la version avec GPS complet
set -e

MANIFEST=$(find android -name "AndroidManifest.xml" -path "*/main/*" 2>/dev/null | head -1)

if [ -z "$MANIFEST" ]; then
    echo "ERROR: AndroidManifest.xml not found"
    find android -name "*.xml" 2>/dev/null | head -10
    exit 0
fi

echo "Found manifest: $MANIFEST"

# Injecter les permissions GPS directement avec Python
python3 << PYTHON
manifest_path = "$MANIFEST"
with open(manifest_path) as f:
    xml = f.read()

# Toutes les permissions nécessaires
perms_to_add = [
    'android.permission.ACCESS_FINE_LOCATION',
    'android.permission.ACCESS_COARSE_LOCATION',
    'android.permission.ACCESS_NETWORK_STATE',
    'android.permission.VIBRATE',
]

for perm in perms_to_add:
    tag = f'<uses-permission android:name="{perm}" />'
    if perm not in xml:
        xml = xml.replace(
            '<uses-permission android:name="android.permission.INTERNET" />',
            f'<uses-permission android:name="android.permission.INTERNET" />\n    {tag}'
        )
        print(f"  + Ajouté: {perm}")
    else:
        print(f"  ✓ Déjà présent: {perm}")

with open(manifest_path, "w") as f:
    f.write(xml)

print("GPS permissions OK!")
PYTHON

echo "--- Permissions finales ---"
grep "uses-permission" "$MANIFEST"
