# Aegis public front-door source recovery

The current `aegis-public` Cloudflare Worker serves the public Aegis website. It is not connected to a private security runtime. The latest Worker Builds trigger invoked Wrangler from the repository root, which lacked a deployable Worker configuration or static output. The active public version remained in service.

The two source modules in `public-front-door/` are version-bound bytes recovered from the active serving deployment. GitHub did not previously contain a deployable front-door configuration. The nested configuration intentionally does not manage any Cloudflare domains or routes, and does not touch the independent private Worker.

- GitHub source baseline: `6bad824dc258d3c97792b2ea1c315ddaa454b95f`.
- Serving deployment: `df65507e-a884-47cb-84b1-f5e8db0127e8`, sole active version `f2013464-30b0-4461-b1c7-897b26a8ebc9`.
- The tests pin both recovered module digests and preserve the public routes, assets, workspace readiness limits, and HTTP method boundaries.
- Run the tests using `node --test scripts/test-public-front-door.mjs`. Verify packaging with Wrangler's credential-free dry-run mode using `public-front-door/wrangler.json`.

This is a source review candidate only. After exact source review, separately authorize a build-only trigger check for the nested config. Before any future deployment, validate provider identity, route ownership, staging and rollback. Do not change the existing runtime or trigger solely because a source snapshot is available. No private runtime, security actions or credentials are introduced.
