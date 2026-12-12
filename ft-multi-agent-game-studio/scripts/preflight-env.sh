#!/usr/bin/env bash
# FT Studio Step 0 — macOS / Linux 原生环境体检与批量幂等安装脚本（零 Node.js 前置依赖，纯 LF）
# 用法：
#   bash ./scripts/preflight-env.sh [--check-only] [--install] [--dry-run] [--json]

set -u

MODE="check-only"
DRY_RUN=0
JSON_OUT=0

for arg in "$@"; do
  case "$arg" in
    --check-only) MODE="check-only" ;;
    --install) MODE="install" ;;
    --dry-run) DRY_RUN=1 ;;
    --json) JSON_OUT=1 ;;
    -h|--help)
      echo "Usage: bash preflight-env.sh [--check-only] [--install] [--dry-run] [--json]"
      exit 0
      ;;
  esac
done

OS_RAW="$(uname -s 2>/dev/null || echo unknown)"
PLATFORM="linux"
if [ "$OS_RAW" = "Darwin" ]; then
  PLATFORM="macos"
fi

PKG_MGR="none"
if [ "$PLATFORM" = "macos" ] && command -v brew >/dev/null 2>&1; then
  PKG_MGR="brew"
elif command -v apt-get >/dev/null 2>&1; then
  PKG_MGR="apt-get"
elif command -v dnf >/dev/null 2>&1; then
  PKG_MGR="dnf"
elif command -v brew >/dev/null 2>&1; then
  PKG_MGR="brew"
fi

json_escape() {
  printf '%s' "$1" | sed -e 's/\\/\\\\/g' -e 's/"/\\"/g' | tr -d '\r\n'
}

extract_semver() {
  printf '%s' "$1" | grep -Eo '[0-9]+\.[0-9]+(\.[0-9]+)?' | head -n 1
}

version_ge() {
  local ver="$1" min_maj="$2" min_min="$3"
  if [ -z "$ver" ]; then return 1; fi
  local maj min
  maj="$(printf '%s' "$ver" | cut -d. -f1)"
  min="$(printf '%s' "$ver" | cut -d. -f2)"
  [ -n "$maj" ] && [ -n "$min" ] || return 1
  if [ "$maj" -gt "$min_maj" ]; then return 0; fi
  if [ "$maj" -lt "$min_maj" ]; then return 1; fi
  [ "$min" -ge "$min_min" ]
}

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
STUDIO_ROOT="$(cd "$SCRIPT_DIR/../../.." 2>/dev/null && pwd || pwd)"

probe_optional_native_cli() {
  local tool_id="$1"
  local ver_flag="$2"
  shift 2
  local names=("$@")
  local search_dirs=()
  if [ -n "${FT_TOOLS_BIN_DIR:-}" ]; then
    search_dirs+=("$FT_TOOLS_BIN_DIR/$tool_id" "$FT_TOOLS_BIN_DIR")
  fi
  search_dirs+=("$STUDIO_ROOT/tools-bin/$tool_id" "$STUDIO_ROOT/tools-bin" "$(pwd)/tools-bin/$tool_id" "$(pwd)/tools-bin")

  OPT_FOUND=0
  OPT_PATH=""
  OPT_VER=""
  OPT_SOURCE=""

  local d n cand out
  for d in "${search_dirs[@]}"; do
    [ -d "$d" ] || continue
    for n in "${names[@]}"; do
      cand="$d/$n"
      if [ -x "$cand" ]; then
        out="$("$cand" "$ver_flag" 2>&1 | head -n 1 || true)"
        OPT_FOUND=1
        OPT_PATH="$cand"
        OPT_VER="$(extract_semver "$out")"
        [ -z "$OPT_VER" ] && OPT_VER="detected"
        OPT_SOURCE="tools-bin"
        return 0
      fi
    done
  done

  for n in "${names[@]}"; do
    if command -v "$n" >/dev/null 2>&1; then
      cand="$(command -v "$n")"
      out="$("$cand" "$ver_flag" 2>&1 | head -n 1 || true)"
      OPT_FOUND=1
      OPT_PATH="$cand"
      OPT_VER="$(extract_semver "$out")"
      [ -z "$OPT_VER" ] && OPT_VER="detected"
      OPT_SOURCE="path"
      return 0
    fi
  done
  return 1
}

probe_all() {
  GIT_STATUS="missing"; GIT_VER=""; GIT_PATH=""
  if command -v git >/dev/null 2>&1; then
    GIT_PATH="$(command -v git)"
    GIT_VER="$(extract_semver "$(git --version 2>/dev/null)")"
    [ -n "$GIT_VER" ] && GIT_STATUS="ok"
  fi

  NODE_STATUS="missing"; NODE_VER=""; NODE_PATH=""
  if command -v node >/dev/null 2>&1; then
    NODE_PATH="$(command -v node)"
    NODE_VER="$(extract_semver "$(node -v 2>/dev/null)")"
    if version_ge "$NODE_VER" 20 0; then
      NODE_STATUS="ok"
    else
      NODE_STATUS="outdated"
    fi
  fi

  PY_STATUS="missing"; PY_VER=""; PY_PATH=""
  if command -v python3 >/dev/null 2>&1; then
    PY_PATH="$(command -v python3)"
    PY_VER="$(extract_semver "$(python3 --version 2>&1)")"
  elif command -v python >/dev/null 2>&1; then
    PY_PATH="$(command -v python)"
    PY_VER="$(extract_semver "$(python --version 2>&1)")"
  fi
  if [ -n "$PY_VER" ]; then
    if version_ge "$PY_VER" 3 10; then
      PY_STATUS="ok"
    else
      PY_STATUS="outdated"
    fi
  fi

  FF_STATUS="missing"; FF_VER=""; FF_PATH=""
  if command -v ffmpeg >/dev/null 2>&1; then
    FF_PATH="$(command -v ffmpeg)"
    FF_VER="$(extract_semver "$(ffmpeg -version 2>/dev/null | head -n 1)")"
    [ -z "$FF_VER" ] && FF_VER="detected"
    FF_STATUS="ok"
  fi

  TOKTX_STATUS="optional-missing"; TOKTX_VER=""; TOKTX_PATH=""; TOKTX_SOURCE=""
  if probe_optional_native_cli "toktx" "--version" "toktx"; then
    TOKTX_STATUS="ok"; TOKTX_VER="$OPT_VER"; TOKTX_PATH="$OPT_PATH"; TOKTX_SOURCE="$OPT_SOURCE"
  fi

  ASTC_STATUS="optional-missing"; ASTC_VER=""; ASTC_PATH=""; ASTC_SOURCE=""
  if probe_optional_native_cli "astcenc" "-version" "astcenc-avx2" "astcenc-sse4.1" "astcenc-sse2" "astcenc-neon" "astcenc"; then
    ASTC_STATUS="ok"; ASTC_VER="$OPT_VER"; ASTC_PATH="$OPT_PATH"; ASTC_SOURCE="$OPT_SOURCE"
  fi

  MISSING_IDS=()
  [ "$GIT_STATUS" != "ok" ] && MISSING_IDS+=("git")
  [ "$NODE_STATUS" != "ok" ] && MISSING_IDS+=("node")
  [ "$PY_STATUS" != "ok" ] && MISSING_IDS+=("python")
  [ "$FF_STATUS" != "ok" ] && MISSING_IDS+=("ffmpeg")
}

install_cmd_for() {
  local tool="$1"
  case "$PKG_MGR:$tool" in
    brew:git) echo "brew install git" ;;
    brew:node) echo "brew install node@20" ;;
    brew:python) echo "brew install python@3.12" ;;
    brew:ffmpeg) echo "brew install ffmpeg" ;;
    apt-get:git) echo "sudo apt-get update && sudo apt-get install -y git" ;;
    apt-get:node) echo "sudo apt-get update && sudo apt-get install -y nodejs npm" ;;
    apt-get:python) echo "sudo apt-get update && sudo apt-get install -y python3 python3-pip" ;;
    apt-get:ffmpeg) echo "sudo apt-get update && sudo apt-get install -y ffmpeg" ;;
    dnf:git) echo "sudo dnf install -y git" ;;
    dnf:node) echo "sudo dnf install -y nodejs npm" ;;
    dnf:python) echo "sudo dnf install -y python3 python3-pip" ;;
    dnf:ffmpeg) echo "sudo dnf install -y ffmpeg" ;;
    *) echo "Please install $tool manually" ;;
  esac
}

probe_all

if [ "$MODE" = "install" ] && [ "${#MISSING_IDS[@]}" -gt 0 ]; then
  if [ "$DRY_RUN" -eq 0 ] && [ "$PKG_MGR" != "none" ]; then
    for t in "${MISSING_IDS[@]}"; do
      cmd="$(install_cmd_for "$t")"
      eval "$cmd" >/dev/null 2>&1 || true
    done
    probe_all
  fi
fi

ALL_OK="false"
if [ "${#MISSING_IDS[@]}" -eq 0 ]; then ALL_OK="true"; fi
DRY_BOOL="false"
if [ "$DRY_RUN" -eq 1 ]; then DRY_BOOL="true"; fi

if [ "$JSON_OUT" -eq 1 ]; then
  PLAN_JSON=""
  for t in "${MISSING_IDS[@]}"; do
    c="$(install_cmd_for "$t")"
    [ -n "$PLAN_JSON" ] && PLAN_JSON="$PLAN_JSON,"
    PLAN_JSON="$PLAN_JSON{\"id\":\"$t\",\"command\":\"$(json_escape "$c")\"}"
  done
  MISSING_JSON=""
  for t in "${MISSING_IDS[@]}"; do
    [ -n "$MISSING_JSON" ] && MISSING_JSON="$MISSING_JSON,"
    MISSING_JSON="$MISSING_JSON\"$t\""
  done
  cat <<EOF
{
  "ok": $ALL_OK,
  "platform": "$PLATFORM",
  "packageManager": "$PKG_MGR",
  "mode": "$MODE",
  "dryRun": $DRY_BOOL,
  "missingCount": ${#MISSING_IDS[@]},
  "missingTools": [$MISSING_JSON],
  "tools": [
    {"id":"git","name":"Git","required":true,"status":"$GIT_STATUS","version":"$(json_escape "$GIT_VER")","path":"$(json_escape "$GIT_PATH")"},
    {"id":"node","name":"Node.js","required":true,"status":"$NODE_STATUS","version":"$(json_escape "$NODE_VER")","minVersion":"20.0+","path":"$(json_escape "$NODE_PATH")"},
    {"id":"python","name":"Python","required":true,"status":"$PY_STATUS","version":"$(json_escape "$PY_VER")","minVersion":"3.10+","path":"$(json_escape "$PY_PATH")"},
    {"id":"ffmpeg","name":"FFmpeg","required":true,"status":"$FF_STATUS","version":"$(json_escape "$FF_VER")","path":"$(json_escape "$FF_PATH")"},
    {"id":"tortoisegit","name":"TortoiseGit","required":false,"status":"skipped","note":"skipped (Windows-only GUI; use your preferred Git CLI/GUI)"},
    {"id":"toktx","name":"KTX-Software (toktx)","required":false,"status":"$TOKTX_STATUS","version":"$(json_escape "$TOKTX_VER")","path":"$(json_escape "$TOKTX_PATH")","source":"$(json_escape "$TOKTX_SOURCE")"},
    {"id":"astcenc","name":"ARM ASTC Encoder (astcenc)","required":false,"status":"$ASTC_STATUS","version":"$(json_escape "$ASTC_VER")","path":"$(json_escape "$ASTC_PATH")","source":"$(json_escape "$ASTC_SOURCE")"}
  ],
  "installPlan": [$PLAN_JSON]
}
EOF
else
  echo "=== FT Studio Step 0 环境体检报告 ($PLATFORM / pkg=$PKG_MGR / mode=$MODE / dryRun=$DRY_BOOL) ==="
  echo "  [$GIT_STATUS] Git ${GIT_VER:-missing}"
  echo "  [$NODE_STATUS] Node.js ${NODE_VER:-missing} (need >= 20)"
  echo "  [$PY_STATUS] Python ${PY_VER:-missing} (need >= 3.10)"
  echo "  [$FF_STATUS] FFmpeg ${FF_VER:-missing}"
  echo "  [skipped] TortoiseGit — skipped (Windows-only GUI; use your preferred Git CLI/GUI)"
  echo "  [$TOKTX_STATUS] toktx ${TOKTX_VER:-optional} (source=${TOKTX_SOURCE:-none}; run setup-native-cli-tools.mjs --install)"
  echo "  [$ASTC_STATUS] astcenc ${ASTC_VER:-optional} (source=${ASTC_SOURCE:-none}; run setup-native-cli-tools.mjs --install)"
  if [ "${#MISSING_IDS[@]}" -gt 0 ]; then
    echo ""
    echo "待补齐安装计划："
    for t in "${MISSING_IDS[@]}"; do
      echo "  - $t: $(install_cmd_for "$t")"
    done
  fi
fi

exit 0
