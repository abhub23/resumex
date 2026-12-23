"use client";

import { useMemo, type ReactNode } from "react";
import { CloseIcon, CodeIcon } from "./icons";

const TOKEN_PATTERN = /(\\[a-zA-Z@]+\*?|\\.)|([{}])|(\$[^$]*\$)/g;

function findCommentStart(line: string): number {
  for (let index = 0; index < line.length; index += 1) {
    if (line[index] !== "%") continue;
    let backslashes = 0;
    for (let cursor = index - 1; cursor >= 0 && line[cursor] === "\\"; cursor -= 1) {
      backslashes += 1;
    }
    if (backslashes % 2 === 0) return index;
  }
  return -1;
}

function highlightCode(code: string): ReactNode[] {
  const nodes: ReactNode[] = [];
  let lastIndex = 0;
  let key = 0;
  let match: RegExpExecArray | null;

  TOKEN_PATTERN.lastIndex = 0;
  while ((match = TOKEN_PATTERN.exec(code)) !== null) {
    if (match.index > lastIndex) nodes.push(code.slice(lastIndex, match.index));
    const [token, command, brace, math] = match;

    if (command) {
      nodes.push(
        <span key={key} className="text-[#efbd7e]">
          {token}
        </span>,
      );
    } else if (brace) {
      nodes.push(
        <span key={key} className="text-[#cf947c]">
          {token}
        </span>,
      );
    } else if (math) {
      nodes.push(
        <span key={key} className="text-[#a9c8a2]">
          {token}
        </span>,
      );
    } else {
      nodes.push(token);
    }
    key += 1;
    lastIndex = match.index + token.length;
  }

  if (lastIndex < code.length) nodes.push(code.slice(lastIndex));
  return nodes;
}

function highlightLine(line: string): ReactNode {
  const commentStart = findCommentStart(line);
  const code = commentStart === -1 ? line : line.slice(0, commentStart);
  const comment = commentStart === -1 ? "" : line.slice(commentStart);

  if (line.length === 0) return "\u00A0";

  return (
    <>
      {highlightCode(code)}
      {comment && <span className="text-[#81786b] italic">{comment}</span>}
    </>
  );
}

type SourcePanelProps = {
  source: string;
  fileName: string;
  onClose: () => void;
};

export function SourcePanel({ source, fileName, onClose }: SourcePanelProps) {
  const lines = useMemo(() => source.split(/\r\n|\r|\n/), [source]);

  return (
    <aside
      aria-label="LaTeX source"
      className="fixed inset-0 z-50 flex h-full w-full flex-col bg-[#211e19] text-[#e9e1d4] lg:static lg:z-auto lg:w-[380px] lg:shrink-0 lg:border-r lg:border-black/50 xl:w-[420px]"
    >
      <div className="flex h-12 shrink-0 items-center justify-between border-b border-white/10 px-3.5">
        <div className="flex items-center gap-2">
          <CodeIcon className="h-4 w-4 text-[#b9ae9d]" />
          <span className="text-[11px] font-semibold uppercase tracking-[0.17em] text-[#c8bdac]">
            Source
          </span>
          <span className="ml-1 rounded-full bg-white/[0.07] px-2 py-0.5 font-mono text-[10px] text-[#9b9080]">
            {lines.length} {lines.length === 1 ? "line" : "lines"}
          </span>
        </div>
        <button
          type="button"
          onClick={onClose}
          aria-label="Close source panel"
          title="Close source"
          className="flex h-8 w-8 items-center justify-center rounded-full text-[#b9ae9d] transition hover:bg-white/10 hover:text-white focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#efbd7e]"
        >
          <CloseIcon className="h-4 w-4" />
        </button>
      </div>

      <div className="source-scroll min-h-0 flex-1 overflow-auto overscroll-contain py-3">
        <div className="min-w-max font-mono text-[12px] leading-[1.75]">
          {lines.map((line, index) => (
            <div key={index} className="flex hover:bg-white/[0.035]">
              <span className="w-12 shrink-0 select-none pr-3 text-right text-[#5d554a]">
                {index + 1}
              </span>
              <span className="whitespace-pre pr-8 text-[#dcd2c2]">{highlightLine(line)}</span>
            </div>
          ))}
        </div>
      </div>

      <div className="flex shrink-0 items-center justify-between border-t border-white/10 px-4 py-2.5 text-[11px] text-[#8f8576]">
        <span className="truncate">{fileName}</span>
        <span className="shrink-0 pl-3">Read-only</span>
      </div>
    </aside>
  );
}
