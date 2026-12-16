import { renderToString } from "@solidjs/web";
import { createComponent } from "solid-js";
import { describe, expect, it } from "vitest";

import { useMDXComponents } from "../../src/mdx.ts";

describe("MDX components", () => {
	it("render MathML elements, as KaTeX and inline MathML produce them", () => {
		const html = renderToString(() => {
			const components = useMDXComponents() as Record<string, any>;
			for (const tag of ["math", "semantics", "mrow", "annotation"]) {
				expect(typeof components[tag], tag).toBe("function");
			}
			return createComponent(components.msup, {
				get children() {
					return [
						createComponent(components.mi, { children: "x" }),
						createComponent(components.mn, { children: "2" }),
					];
				},
			});
		});
		expect(html).toMatch(/<msup[^>]*><mi[^>]*>x<\/mi><mn[^>]*>2<\/mn><\/msup>/);
	});
});
