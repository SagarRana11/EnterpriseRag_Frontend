import { readdirSync, readFileSync } from "node:fs";
import { dirname, join, normalize } from "node:path";
import { describe, expect, it } from "vitest";

// Guards .project/design-system.md: later screens use the same tokens and parts.
// A failure names the file and the rule. Fix the screen, or change the guide and tokens on purpose.

const files = ["app", "components", "lib"].flatMap((dir) =>
  readdirSync(dir, { recursive: true, encoding: "utf8" }).map((f) => join(dir, f)),
);
const read = (f: string) => readFileSync(f, "utf8");
const code = files.filter((f) => /\.tsx?$/.test(f) && !/\.test\.tsx?$/.test(f));
const screens = code.filter((f) => f.endsWith(".tsx"));

// Only stylesheets some component imports.
const styles = [
  ...new Set(
    code.flatMap((f) =>
      [...read(f).matchAll(/from "([^"]+\.module\.css)"/g)].map(([, path]) =>
        path.startsWith("@/") ? normalize(path.slice(2)) : join(dirname(f), path),
      ),
    ),
  ),
];
const bare = (css: string) => css.replace(/\/\*[\s\S]*?\*\//g, "");

const globals = bare(read("app/globals.css"));
const block = (selector: string) => {
  const start = globals.indexOf(`${selector} {`);
  return Object.fromEntries(
    [...globals.slice(start, globals.indexOf("}", start)).matchAll(/(--[\w-]+):\s*([^;]+);/g)].map(
      ([, name, value]) => [name, value.trim()],
    ),
  );
};
const light = block(":root");
const dark = { ...light, ...block(':root[data-theme="dark"]') };

const offenders = (list: string[], bad: (text: string) => string[]) =>
  list.flatMap((f) => bad(read(f)).map((hit) => `${f}: ${hit}`));

describe("design system", () => {
  it("finds the stylesheets it guards", () => {
    expect(styles.length).toBeGreaterThan(10);
  });

  it("component styles take every colour from a token", () => {
    expect(
      offenders(styles, (css) => bare(css).match(/#[0-9a-f]{3,8}\b|\b(?:rgb|hsl)a?\(/gi) ?? []),
    ).toEqual([]);
  });

  it("uses only tokens that exist", () => {
    const known = new Set([...Object.keys(light), "--font-sans"]);
    expect(
      offenders(styles, (css) => {
        const text = bare(css);
        const local = new Set([...text.matchAll(/(--[\w-]+)\s*:/g)].map(([, name]) => name));
        // --w and --lanes are set inline by the component.
        return [...text.matchAll(/var\((--[\w-]+)/g)]
          .map(([, name]) => name)
          .filter((name) => !known.has(name) && !local.has(name) && name !== "--w");
      }),
    ).toEqual([]);
  });

  it("uses dialogs from components/ui, never browser pop-ups", () => {
    expect(
      offenders(code, (text) => text.match(/\bwindow\.(?:prompt|confirm|alert)\b/g) ?? []),
    ).toEqual([]);
  });

  it("uses icons from components/ui, never emoji", () => {
    expect(offenders(screens, (text) => text.match(/\p{Emoji_Presentation}/gu) ?? [])).toEqual([]);
  });

  const luminance = (hex: string) => {
    const [r, g, b] = [1, 3, 5]
      .map((i) => parseInt(hex.slice(i, i + 2), 16) / 255)
      .map((c) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4));
    return 0.2126 * r + 0.7152 * g + 0.0722 * b;
  };
  const contrast = (a: string, b: string) => {
    const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x);
    return (hi + 0.05) / (lo + 0.05);
  };
  const pairs = [
    ...["--text", "--text-2", "--text-3", "--pine"].flatMap((t) =>
      ["--surface", "--canvas", "--sunken"].map((s) => [t, s]),
    ),
    ["--pine", "--pine-soft"],
    ["--on-pine", "--pine"],
    ["--on-danger", "--danger"],
    ["--ok", "--ok-soft"],
    ["--warn", "--warn-soft"],
    ["--bad", "--bad-soft"],
  ];
  it.each([
    ["light", light],
    ["dark", dark],
  ])("text is readable in the %s theme (WCAG AA, 4.5:1)", (_name, theme) => {
    expect(
      pairs
        .map(([text, ground]) => ({
          pair: `${text} on ${ground}`,
          ratio: contrast(theme[text], theme[ground]),
        }))
        .filter(({ ratio }) => !(ratio >= 4.5)),
    ).toEqual([]);
  });
});
