# Cooking app (working name)

Milestone 1 (local only): recipe library grouped Cooked / Planned / Not cooked, cook log with per-person ratings,
Crouton importer (**format unverified**, awaiting a real export), sample data.

    npm install && npm run dev     # run
    npx vitest run                 # tests

Core logic lives in `src/core` (types, derived status, importer). Persistence is localStorage until hosting is decided.
People names are settings (`people` in the store), not hard-coded; sample data is generic.
