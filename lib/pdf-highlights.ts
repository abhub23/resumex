import type { PDFPageProxy } from "pdfjs-dist";
import { findTechnologyMatches, type Technology } from "./techstack";

type Matrix = [number, number, number, number, number, number];

export type HighlightRect = {
  transform: string;
  width: number;
  height: number;
};

type PdfJs = typeof import("pdfjs-dist");

type TextState = {
  ctm: Matrix;
  fontName: string;
  fontSize: number;
  fontDirection: number;
  fontMatrix: Matrix;
  vertical: boolean;
  charSpacing: number;
  wordSpacing: number;
  hScale: number;
  leading: number;
  textRise: number;
  textMatrix: Matrix | null;
  x: number;
  y: number;
  lineX: number;
  lineY: number;
};

type GlyphBox = {
  charStart: number;
  charEnd: number;
  x0: number;
  x1: number;
  baselineY: number;
  fontSize: number;
};

type TextRun = {
  text: string;
  glyphs: GlyphBox[];
  trm: Matrix;
  ascent: number;
  descent: number;
  fontName: string;
  fontSize: number;
  angle: number;
  emPx: number;
  baselineViewportY: number;
  lastEnd: [number, number];
};

type Glyph = {
  unicode?: string;
  width: number;
  isSpace?: boolean;
};

type FontStyle = {
  ascent?: number;
  descent?: number;
};

const IDENTITY: Matrix = [1, 0, 0, 1, 0, 0];
const DEFAULT_FONT_MATRIX: Matrix = [0.001, 0, 0, 0.001, 0, 0];
const SPACE_GAP_RATIO = 0.15;
const LINE_JUMP_RATIO = 0.6;

function multiply(a: Matrix, b: Matrix): Matrix {
  return [
    a[0] * b[0] + a[2] * b[1],
    a[1] * b[0] + a[3] * b[1],
    a[0] * b[2] + a[2] * b[3],
    a[1] * b[2] + a[3] * b[3],
    a[0] * b[4] + a[2] * b[5] + a[4],
    a[1] * b[4] + a[3] * b[5] + a[5],
  ];
}

function apply(m: Matrix, x: number, y: number): [number, number] {
  return [m[0] * x + m[2] * y + m[4], m[1] * x + m[3] * y + m[5]];
}

function createState(): TextState {
  return {
    ctm: [...IDENTITY],
    fontName: "",
    fontSize: 0,
    fontDirection: 1,
    fontMatrix: [...DEFAULT_FONT_MATRIX],
    vertical: false,
    charSpacing: 0,
    wordSpacing: 0,
    hScale: 1,
    leading: 0,
    textRise: 0,
    textMatrix: null,
    x: 0,
    y: 0,
    lineX: 0,
    lineY: 0,
  };
}

function cloneState(state: TextState): TextState {
  return {
    ...state,
    ctm: [...state.ctm],
    fontMatrix: [...state.fontMatrix],
    textMatrix: state.textMatrix ? [...state.textMatrix] : null,
  };
}

function readFontInfo(page: PDFPageProxy, fontName: string) {
  try {
    const commonObjs = page.commonObjs as unknown as {
      has: (name: string) => boolean;
      get: (name: string) => { fontMatrix?: number[]; vertical?: boolean };
    };
    if (!commonObjs.has(fontName)) {
      return { fontMatrix: DEFAULT_FONT_MATRIX, vertical: false };
    }
    const font = commonObjs.get(fontName);
    return {
      fontMatrix: (font?.fontMatrix as Matrix | undefined) ?? DEFAULT_FONT_MATRIX,
      vertical: Boolean(font?.vertical),
    };
  } catch {
    return { fontMatrix: DEFAULT_FONT_MATRIX, vertical: false };
  }
}

export async function computePageHighlights(
  page: PDFPageProxy,
  pdfjs: PdfJs,
  viewport: { transform: number[] },
  technologies: readonly Technology[],
): Promise<HighlightRect[]> {
  if (technologies.length === 0) return [];

  const [operatorList, textContent] = await Promise.all([
    page.getOperatorList(),
    page.getTextContent(),
  ]);
  const styles = textContent.styles as unknown as Record<string, FontStyle>;
  const OPS = pdfjs.OPS;
  const viewportMatrix = viewport.transform as Matrix;

  let state = createState();
  const stack: TextState[] = [];
  const runs: TextRun[] = [];
  let run: TextRun | null = null;

  const appendSpace = (target: TextRun) => {
    if (target.text.length > 0 && !target.text.endsWith(" ")) {
      target.text += " ";
    }
  };

  for (let index = 0; index < operatorList.fnArray.length; index += 1) {
    const fn = operatorList.fnArray[index];
    const args = operatorList.argsArray[index] as unknown[];

    if (fn === OPS.save) {
      stack.push(cloneState(state));
    } else if (fn === OPS.restore) {
      const restored = stack.pop();
      if (restored) state = restored;
    } else if (fn === OPS.transform) {
      state.ctm = multiply(state.ctm, args as Matrix);
    } else if (fn === OPS.paintFormXObjectBegin) {
      stack.push(cloneState(state));
      const matrix = args[0] as Matrix | null;
      if (matrix) state.ctm = multiply(state.ctm, matrix);
    } else if (fn === OPS.paintFormXObjectEnd) {
      const restored = stack.pop();
      if (restored) state = restored;
    } else if (fn === OPS.beginText) {
      state.textMatrix = null;
      state.x = state.lineX = 0;
      state.y = state.lineY = 0;
    } else if (fn === OPS.setFont) {
      const fontName = args[0] as string;
      const size = args[1] as number;
      const fontInfo = readFontInfo(page, fontName);
      state.fontName = fontName;
      state.fontSize = Math.abs(size);
      state.fontDirection = size < 0 ? -1 : 1;
      state.fontMatrix = fontInfo.fontMatrix;
      state.vertical = fontInfo.vertical;
    } else if (fn === OPS.setCharSpacing) {
      state.charSpacing = args[0] as number;
    } else if (fn === OPS.setWordSpacing) {
      state.wordSpacing = args[0] as number;
    } else if (fn === OPS.setHScale) {
      state.hScale = (args[0] as number) / 100;
    } else if (fn === OPS.setLeading) {
      state.leading = -(args[0] as number);
    } else if (fn === OPS.setTextRise) {
      state.textRise = args[0] as number;
    } else if (fn === OPS.moveText) {
      state.lineX += args[0] as number;
      state.lineY += args[1] as number;
      state.x = state.lineX;
      state.y = state.lineY;
    } else if (fn === OPS.setLeadingMoveText) {
      state.leading = args[1] as number;
      state.lineX += args[0] as number;
      state.lineY += args[1] as number;
      state.x = state.lineX;
      state.y = state.lineY;
    } else if (fn === OPS.setTextMatrix) {
      state.textMatrix = args as Matrix;
      state.x = state.lineX = 0;
      state.y = state.lineY = 0;
    } else if (fn === OPS.nextLine) {
      state.lineY += state.leading;
      state.x = state.lineX;
      state.y = state.lineY;
    } else if (fn === OPS.showText) {
      if (state.vertical || state.fontSize === 0) continue;
      const glyphs = args[0] as Array<number | Glyph>;
      const style = styles[state.fontName];
      const ascent = style?.ascent ?? 0.75;
      const descent = style?.descent ?? -0.2;
      const trm = multiply(viewportMatrix, multiply(state.ctm, state.textMatrix ?? IDENTITY));
      const u: [number, number] = [trm[0], trm[1]];
      const v: [number, number] = [trm[2], trm[3]];
      const uLen = Math.hypot(u[0], u[1]) || 1;
      const vLen = Math.hypot(v[0], v[1]) || 1;
      const uHat: [number, number] = [u[0] / uLen, u[1] / uLen];
      const emPx = state.fontSize * vLen;
      const angle = Math.atan2(u[1], u[0]);
      const hScaleSigned = state.hScale * state.fontDirection;
      const widthAdvanceScale = state.fontSize * state.fontMatrix[0];
      let xAccum = 0;

      for (const glyph of glyphs) {
        if (typeof glyph === "number") {
          xAccum -= (glyph * state.fontSize) / 1000;
          continue;
        }

        const spacing = (glyph.isSpace ? state.wordSpacing : 0) + state.charSpacing;
        const charWidth = glyph.width * widthAdvanceScale + spacing * state.fontDirection;
        const posX = state.x + xAccum * hScaleSigned;
        const advance = charWidth * hScaleSigned;
        const baselineY = state.y + state.textRise;
        const origin = apply(trm, posX, baselineY);
        const endPoint: [number, number] = [
          origin[0] + advance * uLen * uHat[0],
          origin[1] + advance * uLen * uHat[1],
        ];
        const unicode = glyph.unicode ?? "";
        const isWhitespace = Boolean(glyph.isSpace) || /^\s+$/.test(unicode);

        let target: TextRun | null = run;
        const gap = target
          ? (origin[0] - target.lastEnd[0]) * uHat[0] + (origin[1] - target.lastEnd[1]) * uHat[1]
          : 0;
        const shouldSplit =
          !target ||
          target.fontName !== state.fontName ||
          Math.abs(angle - target.angle) > 0.02 ||
          Math.abs(origin[1] - target.baselineViewportY) > LINE_JUMP_RATIO * emPx ||
          gap < -0.5 * emPx;

        if (shouldSplit) {
          target = {
            text: "",
            glyphs: [],
            trm,
            ascent,
            descent,
            fontName: state.fontName,
            fontSize: state.fontSize,
            angle,
            emPx,
            baselineViewportY: origin[1],
            lastEnd: endPoint,
          };
          runs.push(target);
          run = target;
        } else if (target && gap > SPACE_GAP_RATIO * emPx) {
          appendSpace(target);
        }

        if (target) {
          if (unicode && !isWhitespace) {
            const charStart = target.text.length;
            target.text += unicode;
            target.glyphs.push({
              charStart,
              charEnd: target.text.length,
              x0: posX,
              x1: posX + advance,
              baselineY,
              fontSize: state.fontSize,
            });
          } else if (isWhitespace) {
            appendSpace(target);
          }
          target.lastEnd = endPoint;
        }

        xAccum += charWidth;
      }

      state.x += xAccum * hScaleSigned;
    }
  }

  const rects: HighlightRect[] = [];
  for (const textRun of runs) {
    if (!textRun.text) continue;
    const matches = findTechnologyMatches(textRun.text, technologies);
    for (const match of matches) {
      const boxes = textRun.glyphs.filter(
        (box) => box.charStart < match.end && box.charEnd > match.start,
      );
      if (boxes.length === 0) continue;
      const first = boxes[0];
      const last = boxes[boxes.length - 1];
      const width = last.x1 - first.x0;
      if (width <= 0) continue;
      const height = (textRun.ascent - textRun.descent) * first.fontSize;
      const topLeft = apply(
        textRun.trm,
        first.x0,
        first.baselineY + textRun.ascent * first.fontSize,
      );
      const u = textRun.trm;
      rects.push({
        transform: `matrix(${u[0]}, ${u[1]}, ${-u[2]}, ${-u[3]}, ${topLeft[0]}, ${topLeft[1]})`,
        width,
        height,
      });
    }
  }
  return rects;
}
