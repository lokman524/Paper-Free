const path = require("path");
const { getDefaultConfig } = require("expo/metro-config");
const { withNativeWind } = require("nativewind/metro");

const projectRoot = __dirname;
const workspaceRoot = path.resolve(projectRoot, "../..");

const config = getDefaultConfig(projectRoot);

// Support the pnpm/npm workspace layout used by this repository.
config.watchFolders = [workspaceRoot];
config.resolver.nodeModulesPaths = [
  path.resolve(projectRoot, "node_modules"),
  path.resolve(workspaceRoot, "node_modules"),
];
config.resolver.disableHierarchicalLookup = false;

// The workspace root is watched so Expo can resolve hoisted packages. Exclude
// other apps' build/cache folders so Metro does not try to watch temporary
// files such as apps/admin/.vite/deps_temp_*.
config.resolver.blockList = [
  /apps[\\/]admin[\\/]\.vite[\\/].*/,
  /apps[\\/]admin[\\/]dist[\\/].*/,
  /apps[\\/]api[\\/]dist[\\/].*/,
];

module.exports = withNativeWind(config, { input: "./app/globals.css" });
