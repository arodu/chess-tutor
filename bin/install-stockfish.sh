#!/usr/bin/env bash
# Download an official Stockfish (GPLv3) release for Linux into bin/stockfish.
# Usage: bin/install-stockfish.sh [version]   (default: sf_19)
set -euo pipefail

VERSION="${1:-sf_19}"
ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
DEST="${ROOT_DIR}/bin/stockfish"
TMP_DIR="$(mktemp -d)"

cleanup() {
    rm -rf "${TMP_DIR}"
}
trap cleanup EXIT

case "$(uname -m)" in
    x86_64|amd64)
        ARCH="x86-64"
        ;;
    aarch64|arm64)
        ARCH="arm64"
        ;;
    *)
        echo "Unsupported architecture: $(uname -m)" >&2
        exit 1
        ;;
esac

URL="https://github.com/official-stockfish/Stockfish/releases/download/${VERSION}/stockfish-linux-${ARCH}-universal.tar.gz"

echo "Downloading Stockfish ${VERSION} (${ARCH})..."
curl -fL --retry 3 -o "${TMP_DIR}/stockfish.tar.gz" "${URL}"

tar -xzf "${TMP_DIR}/stockfish.tar.gz" -C "${TMP_DIR}"
BINARY="$(find "${TMP_DIR}" -type f -name 'stockfish-*' | head -n 1)"
if [ -z "${BINARY}" ]; then
    echo "Could not find the Stockfish binary inside the downloaded archive." >&2
    exit 1
fi

mkdir -p "${ROOT_DIR}/bin"
install -m 755 "${BINARY}" "${DEST}"
echo "Stockfish installed at ${DEST}"
"${DEST}" <<< $'uci\nquit' | head -n 1
