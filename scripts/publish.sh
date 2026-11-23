#!/usr/bin/env bash
# Publish dsh-conversation-toolkit-dyb to npm (macOS / Linux counterpart of
# scripts/publish.ps1).
#
# Usage: scripts/publish.sh [--registry URL] [--dry-run] [--skip-git-check]
#
# Messages are ASCII-only so they read the same in every terminal and locale.
set -euo pipefail

REGISTRY="https://registry.npmjs.org"
DRY_RUN=0
SKIP_GIT_CHECK=0

usage() {
	cat <<'EOF'
Usage: scripts/publish.sh [options]

  --registry URL     npm registry to publish to (default: https://registry.npmjs.org)
  --dry-run          run every check and `npm pack --dry-run`, but skip `npm publish`
  --skip-git-check   do not warn about a dirty working tree
  -h, --help         show this help
EOF
}

while [ "$#" -gt 0 ]; do
	case "$1" in
		--registry)
			[ "$#" -ge 2 ] || { echo "missing value for --registry" >&2; exit 2; }
			REGISTRY="$2"
			shift 2
			;;
		--registry=*)
			REGISTRY="${1#--registry=}"
			shift
			;;
		--dry-run)
			DRY_RUN=1
			shift
			;;
		--skip-git-check)
			SKIP_GIT_CHECK=1
			shift
			;;
		-h|--help)
			usage
			exit 0
			;;
		*)
			echo "unknown argument: $1" >&2
			usage >&2
			exit 2
			;;
	esac
done

PACKAGE_DIR="$(cd "$(dirname "$0")/.." && pwd)"
cd "$PACKAGE_DIR"
echo "==> package dir: $PACKAGE_DIR"

# 1. Metadata and required files. Use node so this works with the node that
#    runs DSH and does not depend on jq.
node --input-type=module - <<'EOF'
import fs from "node:fs";

const manifest = JSON.parse(fs.readFileSync("package.json", "utf8"));
if (JSON.stringify(manifest).includes("<OWNER>")) {
	throw new Error("package.json still contains the <OWNER> placeholder: set repository/homepage/bugs to real URLs first.");
}
if (manifest.private === true) throw new Error("package.json is still private: true; npm refuses to publish it.");
if (!manifest.dsh?.bundle?.patch) throw new Error("package.json has no dsh.bundle.patch; DSH will not treat it as a bundle.");
for (const file of ["client.js", "index.js", "cordis.patch.yml", "LICENSE"]) {
	if (!fs.existsSync(file)) throw new Error(`${file} is missing.`);
}
console.log(`==> metadata ok: ${manifest.name}@${manifest.version}`);
EOF

# 2. Git state (optional).
if [ "$SKIP_GIT_CHECK" -eq 0 ]; then
	if [ -d .git ]; then
		if [ -n "$(git status --porcelain)" ]; then
			echo "==> WARNING: uncommitted changes:" >&2
			git status --short >&2
		else
			echo "==> git working tree clean"
		fi
	else
		echo "==> WARNING: not a git repository (see PUBLISH.md step 3)." >&2
	fi
fi

# 3. Tarball self-check.
echo "==> npm pack --dry-run"
npm pack --dry-run

# 4. Login state.
echo "==> npm whoami --registry $REGISTRY"
if ! npm whoami --registry "$REGISTRY" >/dev/null 2>&1; then
	echo "not logged in: run 'npm login --registry $REGISTRY' first." >&2
	exit 1
fi
echo "==> logged in as $(npm whoami --registry "$REGISTRY")"

# 5. Publish.
if [ "$DRY_RUN" -eq 1 ]; then
	echo "==> --dry-run: skipping npm publish"
else
	echo "==> npm publish --registry $REGISTRY"
	npm publish --registry "$REGISTRY"

	# 6. Read back the published version (CDN lag is common; a mismatch is a
	#    warning, not a failure).
	sleep 3
	NAME="$(node -p 'JSON.parse(require("node:fs").readFileSync("package.json","utf8")).name')"
	VERSION="$(node -p 'JSON.parse(require("node:fs").readFileSync("package.json","utf8")).version')"
	PUBLISHED="$(npm view "$NAME" version --registry "$REGISTRY" 2>/dev/null || true)"
	echo "==> registry latest: ${PUBLISHED:-<unknown>}"
	if [ "$PUBLISHED" != "$VERSION" ]; then
		echo "WARNING: registry version differs from the local one; CDN lag is common, run 'npm view' again in a minute." >&2
	fi
	echo
	echo "Next:"
	echo "  1) add the 'dsh-plugin' topic to the GitHub repository"
	echo "  2) dsh plugin --profile web add $NAME --registry $REGISTRY"
	echo "  3) refresh the page and open Settings > General to confirm the '$NAME' row"
fi
