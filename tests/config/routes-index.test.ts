import { mkdir, mkdtemp, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";

import { describe, expect, it } from "vitest";

import {
	getRoutesIndex,
	isDefaultLocaleRoute,
} from "../../src/config/routes-index.ts";

import { fixtureSiteRoot } from "../helpers/fixtures.ts";

describe("getRoutesIndex", () => {
	it("indexes relative and absolute custom route directories", async () => {
		const root = await mkdtemp(join(tmpdir(), "solidbase-routes-custom-"));
		const dir = join(root, "pages");
		await mkdir(dir);
		await writeFile(join(dir, "index.md"), "Home");
		await writeFile(join(dir, "guide.mdx"), "Guide");

		for (const routesDir of ["pages", dir]) {
			const routes = await getRoutesIndex(root, routesDir);
			expect(routes.map((route) => route.routePath)).toEqual(["/guide", "/"]);
		}
	});

	it("drops route group and ordering segments like the router does", async () => {
		const root = await mkdtemp(join(tmpdir(), "solidbase-routes-groups-"));
		const dir = join(root, "src/routes");
		await mkdir(join(dir, "(marketing)/pricing"), { recursive: true });
		await mkdir(join(dir, "(2)guide"), { recursive: true });
		await writeFile(join(dir, "(marketing)/about.md"), "About");
		await writeFile(join(dir, "(marketing)/pricing/index.md"), "Pricing");
		await writeFile(join(dir, "(2)guide/(1)intro.md"), "Intro");

		const routes = await getRoutesIndex(root);
		expect(routes.map((route) => route.routePath).sort()).toEqual([
			"/about",
			"/guide/intro",
			"/pricing",
		]);
	});

	it("returns no routes when the routes directory is missing", async () => {
		const root = await mkdtemp(join(tmpdir(), "solidbase-routes-missing-"));
		expect(await getRoutesIndex(root)).toEqual([]);
		expect(await getRoutesIndex(root, "pages")).toEqual([]);
	});

	it("preserves errors other than a missing directory", async () => {
		const root = await mkdtemp(join(tmpdir(), "solidbase-routes-error-"));
		await writeFile(join(root, "pages"), "Not a directory");
		await expect(getRoutesIndex(root, "pages")).rejects.toMatchObject({
			code: "ENOTDIR",
		});
	});

	it("indexes markdown routes with normalized paths and frontmatter", async () => {
		const routes = await getRoutesIndex(fixtureSiteRoot);

		expect(
			routes.map(({ routePath, markdownPath, frontmatter }) => ({
				routePath,
				markdownPath,
				title: frontmatter.title,
			})),
		).toEqual([
			{
				routePath: "/excluded",
				markdownPath: "/excluded.md",
				title: "Hidden Doc",
			},
			{
				routePath: "/guide/getting-started",
				markdownPath: "/guide/getting-started.md",
				title: "Getting Started",
			},
			{
				routePath: "/",
				markdownPath: "/index.md",
				title: "Home",
			},
			{
				routePath: "/plain",
				markdownPath: "/plain.md",
				title: undefined,
			},
		]);
	});

	it("skips not-found route files", async () => {
		const root = await mkdtemp(join(tmpdir(), "solidbase-routes-404-"));
		await mkdir(join(root, "src", "routes", "fr"), { recursive: true });

		await writeFile(
			join(root, "src", "routes", "index.mdx"),
			["---", "title: Home", "---", "", "Welcome home."].join("\n"),
		);
		await writeFile(
			join(root, "src", "routes", "[...404].mdx"),
			["---", "title: Not Found", "---", "", "Missing page."].join("\n"),
		);
		await writeFile(
			join(root, "src", "routes", "fr", "[...404].mdx"),
			["---", "title: Introuvable", "---", "", "Page manquante."].join("\n"),
		);

		const routes = await getRoutesIndex(root);

		expect(routes.map((route) => route.routePath)).toEqual(["/"]);
	});

	it("strips numeric ordering prefixes from route paths", async () => {
		const root = await mkdtemp(join(tmpdir(), "solidbase-routes-ordering-"));
		await mkdir(join(root, "src", "routes", "guide", "features"), {
			recursive: true,
		});

		await writeFile(
			join(root, "src", "routes", "guide", "(0)quickstart.mdx"),
			["---", "title: Quick Start", "---", "", "Start here."].join("\n"),
		);
		await writeFile(
			join(root, "src", "routes", "guide", "features", "(3)llms.mdx"),
			["---", "title: LLMs.txt", "---", "", "AI docs."].join("\n"),
		);

		const routes = await getRoutesIndex(root);

		expect(routes.map((route) => route.routePath)).toEqual([
			"/guide/quickstart",
			"/guide/features/llms",
		]);
		expect(routes.map((route) => route.markdownPath)).toEqual([
			"/guide/quickstart.md",
			"/guide/features/llms.md",
		]);
	});
});

describe("isDefaultLocaleRoute", () => {
	it("treats non-root locale prefixes as non-default routes", () => {
		const config = {
			locales: {
				root: { label: "English" },
				fr: { label: "Francais" },
				docs: { label: "Docs", link: "/documentation/" },
			},
		} as any;

		expect(isDefaultLocaleRoute("/", config)).toBe(true);
		expect(isDefaultLocaleRoute("/guide/getting-started", config)).toBe(true);
		expect(isDefaultLocaleRoute("/fr", config)).toBe(false);
		expect(isDefaultLocaleRoute("/fr/guide/getting-started", config)).toBe(
			false,
		);
		expect(isDefaultLocaleRoute("/documentation", config)).toBe(false);
		expect(isDefaultLocaleRoute("/documentation/api", config)).toBe(false);
	});

	it("uses routes.locale when route config is present", () => {
		const config = {
			lang: "en-US",
			routes: {
				path: "/{project}/{version}/{locale}",
				project: {
					default: "solid",
					values: {
						solid: { path: "" },
						router: { path: "router" },
					},
				},
				version: {
					default: "latest",
					values: {
						latest: { path: "" },
						v1: { path: "v1" },
					},
				},
				locale: {
					default: "en",
					values: {
						en: { path: "", lang: "en-US" },
						fr: { path: "fr", lang: "fr-FR" },
					},
				},
			},
		} as any;

		expect(isDefaultLocaleRoute("/router/guide", config)).toBe(true);
		expect(isDefaultLocaleRoute("/router/fr/guide", config)).toBe(false);
		expect(isDefaultLocaleRoute("/v1/api", config)).toBe(true);
		expect(isDefaultLocaleRoute("/v1/fr/api", config)).toBe(false);
	});
});
