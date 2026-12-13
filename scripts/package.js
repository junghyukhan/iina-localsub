const fs = require("node:fs");
const path = require("node:path");
const { execFileSync } = require("node:child_process");

const root = path.resolve(__dirname, "..");
const dist = path.join(root, "dist");
const info = require(path.join(root, "Info.json"));
const archive = path.join(dist, `iina-localsub-${info.version}.iinaplgz`);
fs.mkdirSync(dist, { recursive: true });
fs.rmSync(archive, { force: true });
const files = ["LICENSE", "Info.json", "src", "preferences"];
execFileSync("/usr/bin/zip", ["-qr", archive, ...files, "-x", "*/.DS_Store"], { cwd: root });
console.log(archive);
