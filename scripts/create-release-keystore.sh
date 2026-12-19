#!/usr/bin/env bash
set -euo pipefail
umask 077

KEYSTORE="${1:-$HOME/reelvault-release.jks}"
ALIAS="${2:-reelvault}"

if [ -e "$KEYSTORE" ]; then
  echo "Refusing to overwrite existing keystore: $KEYSTORE" >&2
  exit 1
fi

keytool -genkeypair -v \
  -keystore "$KEYSTORE" \
  -alias "$ALIAS" \
  -keyalg RSA -keysize 2048 -validity 10000 \
  -dname "CN=ReelVault"

[ -s "$KEYSTORE" ] || { echo "Keystore was not created" >&2; exit 1; }
chmod 600 "$KEYSTORE"

base64 -w0 "$KEYSTORE" > "$KEYSTORE.base64"
chmod 600 "$KEYSTORE.base64"

echo
echo "Keystore: $KEYSTORE"
echo "Base64 copy for the RELEASE_KEYSTORE_BASE64 secret: $KEYSTORE.base64"
echo "For local release builds set ORG_GRADLE_PROJECT_RELEASE_STORE_FILE=$KEYSTORE, ORG_GRADLE_PROJECT_RELEASE_KEY_ALIAS=$ALIAS, and ORG_GRADLE_PROJECT_RELEASE_STORE_PASSWORD / ORG_GRADLE_PROJECT_RELEASE_KEY_PASSWORD to the passwords you just chose."
echo "Back up the .jks file somewhere safe. If you lose it, installed copies of the app can no longer be updated."
