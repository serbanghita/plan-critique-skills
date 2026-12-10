#!/usr/bin/env bash
# Build a clean benchmark workspace: the fixture project, one case plan, and one fixed git commit.
# Usage: benchmark/scaffold.sh <critique|execute> <dest>
set -euo pipefail

case_name="${1:?usage: scaffold.sh <case> <dest>}"
dest="${2:?usage: scaffold.sh <case> <dest>}"
bench_dir="$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")" && pwd -P)"
case_plan="$bench_dir/cases/$case_name/plan.md"

if [ ! -f "$case_plan" ]; then
  echo "scaffold.sh: unknown case '$case_name' (no $case_plan)" >&2
  exit 1
fi

mkdir -p "$dest"
cp -R "$bench_dir/fixture/project/." "$dest/"
mkdir -p "$dest/.planning/$case_name"
cp "$case_plan" "$dest/.planning/$case_name/plan.md"

cd "$dest"
git -c init.defaultBranch=main init -q
git add -A
GIT_AUTHOR_DATE=2026-01-01T00:00:00Z GIT_COMMITTER_DATE=2026-01-01T00:00:00Z \
  git -c user.name=benchmark -c user.email=benchmark@example.invalid -c commit.gpgsign=false \
  commit -q -m "benchmark baseline"
