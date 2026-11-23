#!/usr/bin/env node
/**
 * Link DSH's bundled `@deepseek-ai/schemastery` into this package's
 * `node_modules`, so a local `link:` install (and the Node test harness)
 * can resolve the Host half's single dependency.
 *
 * Why this is needed: `package.json` declares `@deepseek-ai/schemastery` so
 * the published npm package installs it normally. A development install is
 * a filesystem link, and pnpm does not install a linked package's
 * dependencies. DSH already ships that exact package; linking to it keeps
 * the checkout small and offline-friendly.
 *
 * Usage: node scripts/dev-link.mjs
 */
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { execFileSync } from "node:child_process";
import { fileURLToPath } from "node:url";

const PACKAGE = "@deepseek-ai/schemastery";
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const target = path.join(root, "node_modules", "@deepseek-ai", "schemastery");

function isPackageDir(dir) {
	try {
		const manifest = JSON.parse(fs.readFileSync(path.join(dir, "package.json"), "utf8"));
		return manifest.name === PACKAGE;
	} catch {
		return false;
	}
}

function isLink(file) {
	try {
		return fs.lstatSync(file).isSymbolicLink();
	} catch {
		return false;
	}
}

function safeExec(command, args) {
	try {
		return execFileSync(command, args, { encoding: "utf8", stdio: ["ignore", "pipe", "ignore"] }).trim();
	} catch {
		return null;
	}
}

function candidates() {
	const found = [];

	// The running DSH exposes its own package directory. It is
	// `<node_modules>/@deepseek-ai/dsh`, so the sibling is the schemastery copy.
	if (process.env.DSH_INSTALL_DIR) {
		found.push(path.join(path.dirname(path.resolve(process.env.DSH_INSTALL_DIR)), "schemastery"));
	}

	// Resolve the `dsh` shim, then climb out of its bin directory looking for
	// `@deepseek-ai/schemastery` next to the package that owns it.
	const which =
		process.platform === "win32"
			? safeExec("where", ["dsh"])
			: safeExec("sh", ["-c", "command -v dsh"]);
	const shim = which?.split(/\r?\n/)[0]?.trim();
	if (shim) {
		try {
			let directory = path.dirname(fs.realpathSync(shim));
			for (let depth = 0; depth < 6; depth += 1) {
				found.push(path.join(directory, PACKAGE), path.join(directory, "schemastery"));
				directory = path.dirname(directory);
			}
		} catch {
			/* the shim disappeared between lookup and realpath; try the rest */
		}
	}

	// `npx dsh` keeps each install under a content-addressed cache directory.
	const npxRoot = path.join(os.homedir(), ".npm", "_npx");
	try {
		for (const entry of fs.readdirSync(npxRoot)) {
			found.push(path.join(npxRoot, entry, "node_modules", "@deepseek-ai", "schemastery"));
		}
	} catch {
		/* no npx cache on this machine */
	}

	// A globally installed DSH (or one installed with `npm i -g`).
	const globalRoot = safeExec("npm", ["root", "-g"]);
	if (globalRoot) found.push(path.join(globalRoot, PACKAGE));

	return found;
}

if (isPackageDir(target)) {
	console.log(`✔ ${PACKAGE} 已可用：${fs.realpathSync(target)}`);
	process.exit(0);
}

if (isLink(target)) {
	console.error(
		`✖ ${target} 是指向别处的链接。\n` +
			"  先删掉它（它只是本地开发链接，不在 git 里），再重跑本脚本。",
	);
	process.exit(2);
}

if (fs.existsSync(target)) {
	console.error(
		`✖ ${target} 已存在，但不是 ${PACKAGE}。\n` +
			"  先删掉它（它只是本地依赖目录，不在 git 里），再重跑本脚本。",
	);
	process.exit(2);
}

const source = candidates().find((candidate) => isPackageDir(candidate));
if (!source) {
	console.error(
		`✖ 找不到 ${PACKAGE}。\n` +
			"  请先确认 dsh 可用（dsh --version），或在 DSH 的终端里运行本脚本\n" +
			"  （DSH 会设置 DSH_INSTALL_DIR）。",
	);
	process.exit(2);
}

fs.mkdirSync(path.dirname(target), { recursive: true });
fs.symlinkSync(source, target, process.platform === "win32" ? "junction" : "dir");
console.log(`✔ ${PACKAGE} -> ${source}`);
console.log("  现在可以在本目录运行测试，或把本目录以 link 方式装进 profile。");
