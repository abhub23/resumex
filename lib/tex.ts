export type Engine = "pdflatex" | "xelatex" | "lualatex";

export const ENGINES: ReadonlyArray<{ value: Engine; label: string }> = [
  { value: "pdflatex", label: "pdfLaTeX" },
  { value: "xelatex", label: "XeLaTeX" },
  { value: "lualatex", label: "LuaLaTeX" },
];

export const MAX_SOURCE_BYTES = 300 * 1024;

export function isEngine(value: unknown): value is Engine {
  return value === "pdflatex" || value === "xelatex" || value === "lualatex";
}

export function engineLabel(engine: Engine): string {
  return ENGINES.find((item) => item.value === engine)?.label ?? engine;
}

export function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(bytes < 10 * 1024 ? 1 : 0)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

/** Removes TeX comments (`%` that is not escaped) so engine detection only reads live markup. */
function stripComments(source: string): string {
  return source.replace(/(^|[^\\])%.*$/gm, "$1");
}

/**
 * Picks a sensible default engine for a document. pdfLaTeX is the fastest and
 * handles most resumes; fontspec and friends require XeLaTeX or LuaLaTeX.
 */
export function detectEngine(source: string): Engine {
  const body = stripComments(source);

  if (
    /\\directlua\b/.test(body) ||
    /\\usepackage(?:\[[^\]]*\])?\{[^}]*\bluacode\b[^}]*\}/.test(body) ||
    /\\documentclass(?:\[[^\]]*\])?\{luatexja/.test(body)
  ) {
    return "lualatex";
  }

  if (
    /\\(?:setmainfont|setsansfont|setmonofont|setmathfont|newfontfamily|newfontface)\b/.test(body) ||
    /\\usepackage(?:\[[^\]]*\])?\{[^}]*\b(?:fontspec|unicode-math|polyglossia|xeCJK|mathspec)\b[^}]*\}/.test(body) ||
    /\\documentclass(?:\[[^\]]*\])?\{ctex/.test(body) ||
    /\\setCJKmainfont\b/.test(body)
  ) {
    return "xelatex";
  }

  return "pdflatex";
}

export function validateTexFile(name: string, size: number): string | null {
  if (!name.toLowerCase().endsWith(".tex")) {
    return "That doesn't look like a .tex file. Choose a file whose name ends in .tex.";
  }
  if (size === 0) {
    return "That file is empty. Choose a .tex file with some content in it.";
  }
  if (size > MAX_SOURCE_BYTES) {
    return `That file is ${formatBytes(size)}. Please choose a .tex file under 300 KB.`;
  }
  return null;
}

export function pdfNameFor(texName: string): string {
  return texName.replace(/\.tex$/i, "") + ".pdf";
}

export function countLines(source: string): number {
  if (!source) return 0;
  return source.split(/\r\n|\r|\n/).length;
}
