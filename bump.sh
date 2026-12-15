#!/bin/sh
# Usage: ./bump.sh 1.6  -> sets the version, the release date/time (Paris) and cache-busting params.
set -e
V="$1"; [ -n "$V" ] || { echo "usage: ./bump.sh <version>"; exit 1; }
D=$(TZ=Europe/Paris date +%Y-%m-%dT%H:%M:%S%:z)
printf "// Updated by bump.sh at each release.\nself.APP_VERSION = '%s';\nself.APP_BUILD = '%s';\n" "$V" "$D" > version.js
sed -i -E "s/\?v=[0-9.]+/?v=$V/g" index.html
echo "version $V - $D"
