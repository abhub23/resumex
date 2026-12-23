export type LoadedDoc = {
  name: string;
  source: string;
  size: number;
};

export type CompilePhase = "compiling" | "ready" | "error";

export type CompileError = {
  error: string;
  hint?: string;
  log?: string;
  kind: "compile" | "network" | "input";
};
