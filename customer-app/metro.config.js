const path = require("node:path");
const { getDefaultConfig } = require("expo/metro-config");

// Package the same Café 1 prints and crop coordinates as the website.
const config = getDefaultConfig(__dirname);
config.watchFolders = [...(config.watchFolders ?? []), path.resolve(__dirname, "../src")];
// Shared assets resolve React Native from the customer app installation.
config.resolver.nodeModulesPaths = [
  path.join(__dirname, "node_modules"),
  ...(config.resolver.nodeModulesPaths ?? []),
];
module.exports = config;
