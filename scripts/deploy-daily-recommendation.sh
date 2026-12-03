#!/bin/sh
set -eu

project_ref=wvvtyaxsedpqiscogrwk
supabase_cli() { npx --yes supabase@3.4.0 "$@"; }

# Publish the generator before asking installed clients to refresh their lists.
supabase_cli functions deploy daily-recommendation --project-ref "$project_ref" --use-api --yes
supabase_cli db query --remote="$project_ref" --yes \
  'update public.recommendation_cache_policy set revision = revision + 1 where id = 1 returning revision;'
