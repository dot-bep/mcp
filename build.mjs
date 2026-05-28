import * as esbuild from 'esbuild'

await esbuild.build({
  entryPoints: ['src/index.ts'],
  bundle:   true,
  platform: 'node',
  format:   'esm',
  minify:   true,
  banner: {
    js: [
      '#!/usr/bin/env node',
      "import{createRequire}from'node:module';const require=createRequire(import.meta.url);",
    ].join('\n'),
  },
  outfile: 'dist/index.js',
})
