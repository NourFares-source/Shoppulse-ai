@echo off
pushd mcp-server
npx tsx src/index.ts %*
popd