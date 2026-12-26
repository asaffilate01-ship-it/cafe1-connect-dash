const path = require("node:path");
const { getDefaultConfig } = require("expo/metro-config");

// Package the same Café 1 prints and crop coordinates as the website.
const config = getDefaultConfig(__dirname);
config.watchFolders = [...(config.watchFolders ?? []), path.resolve(__dirname, "../src")];
module.exports = config;
