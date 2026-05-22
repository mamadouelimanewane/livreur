#!/bin/bash
# Patch AndroidManifest.xml pour ajouter les permissions GPS
MANIFEST="android/app/src/main/AndroidManifest.xml"

if [ ! -f "$MANIFEST" ]; then
  echo "AndroidManifest.xml non trouvé, recherche..."
  MANIFEST=$(find android -name "AndroidManifest.xml" 2>/dev/null | head -1)
fi

if [ -f "$MANIFEST" ]; then
  echo "Manifest trouvé : $MANIFEST"
  
  if ! grep -q "ACCESS_FINE_LOCATION" "$MANIFEST"; then
    sed -i 's|<uses-permission android:name="android.permission.INTERNET" />|<uses-permission android:name="android.permission.INTERNET" />\n    <uses-permission android:name="android.permission.ACCESS_FINE_LOCATION" />\n    <uses-permission android:name="android.permission.ACCESS_COARSE_LOCATION" />\n    <uses-permission android:name="android.permission.ACCESS_BACKGROUND_LOCATION" />\n    <uses-permission android:name="android.permission.ACCESS_NETWORK_STATE" />|' "$MANIFEST"
    echo "Permissions GPS ajoutées"
  else
    echo "Permissions GPS déjà présentes"
  fi
  
  grep "permission" "$MANIFEST"
else
  echo "ERREUR: AndroidManifest.xml introuvable"
  exit 1
fi
