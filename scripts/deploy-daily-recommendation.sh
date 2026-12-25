#!/bin/sh
set -eu

project_ref=wvvtyaxsedpqiscogrwk
supabase_cli() { npx --yes supabase@3.4.0 "$@"; }

# Deploy only the retired endpoint. Never invalidate installed clients' caches.
cd "$(dirname "$0")/.."
supabase_cli functions deploy daily-recommendation --remote="$project_ref" --use-api --yes
