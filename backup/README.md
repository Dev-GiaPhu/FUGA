# Original V16.2 Worker backup

The original V16.2 Worker is retained **losslessly** as a template plus the three original PNG banners.

To reconstruct the full single-file Worker (including its original Base64 banners), run from repository root:

```bash
node backup/restore_original.mjs
```

This command requires only Node.js; no npm install or Wrangler is needed. The restored `backup/worker_v16_2_original.js` is an archive, not the V17 deployment entrypoint.

Current deployment entrypoint: `src/index.js`. Do not deploy the archived Worker over V17.
