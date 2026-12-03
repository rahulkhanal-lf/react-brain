---
description: Scaffold a new feature module (all clean-architecture layers + tests) for this React or Next.js project
argument-hint: <feature-name> [short description of the entity and its operations]
---

Create the feature `$ARGUMENTS` in this project.

Use the **feature-scaffolder** agent for the work, passing it the full request above. If the request doesn't say what the entity looks like or which operations it needs (list, detail, create, update, delete, realtime), first ask me for:

1. the entity's fields and their types
2. the operations and the backend endpoints for them
3. any business rules (who may do what)

When the agent finishes, run the **architecture-reviewer** agent on the new feature folder, then report back:

- the files created per layer
- the review findings and whether they were fixed
- the verification results (typecheck, lint, tests, architecture check)
- anything I still need to provide (env vars, endpoints, contract confirmations)
