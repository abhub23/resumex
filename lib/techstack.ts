export type Technology = {
  name: string;
  aliases: string[];
  caseSensitiveAliases?: string[];
};

export type TechnologyTextMatch = {
  technology: Technology;
  start: number;
  end: number;
};

export const TECH_STACK: Technology[] = [
  { name: "JavaScript", aliases: ["JavaScript", "JS", "ECMAScript"] },
  { name: "TypeScript", aliases: ["TypeScript", "TS"] },
  { name: "React", aliases: ["React", "React.js", "ReactJS"] },
  { name: "React Native", aliases: ["React Native", "RN"] },
  { name: "Next.js", aliases: ["Next.js", "NextJS"] },
  { name: "Node.js", aliases: ["Node.js", "NodeJS"] },
  { name: "Express", aliases: ["Express", "Express.js"] },
  { name: "NestJS", aliases: ["NestJS", "Nest.js"] },
  { name: "Svelte", aliases: ["Svelte", "SvelteKit"] },
  { name: "HTML", aliases: ["HTML", "HTML5"] },
  { name: "CSS", aliases: ["CSS", "CSS3"] },
  { name: "Tailwind CSS", aliases: ["Tailwind CSS", "Tailwind"] },
  { name: "Bootstrap", aliases: ["Bootstrap"] },
  { name: "Sass", aliases: ["Sass", "SCSS"] },
  { name: "Redux", aliases: ["Redux", "Redux Toolkit"] },
  { name: "Vite", aliases: ["Vite"] },
  { name: "Webpack", aliases: ["Webpack"] },
  { name: "Python", aliases: ["Python"] },
  { name: "FastAPI", aliases: ["FastAPI"] },
  { name: "Go", aliases: ["Golang"], caseSensitiveAliases: ["Go"] },
  { name: "SQL", aliases: ["SQL"] },
  { name: "PostgreSQL", aliases: ["PostgreSQL", "Postgres"] },
  { name: "MySQL", aliases: ["MySQL"] },
  { name: "SQLite", aliases: ["SQLite"] },
  { name: "MongoDB", aliases: ["MongoDB", "Mongo"] },
  { name: "Redis", aliases: ["Redis"] },
  { name: "Elasticsearch", aliases: ["Elasticsearch", "Elastic Search"] },
  { name: "DynamoDB", aliases: ["DynamoDB"] },
  { name: "Firebase", aliases: ["Firebase"] },
  { name: "Supabase", aliases: ["Supabase"] },
  { name: "GraphQL", aliases: ["GraphQL"] },
  { name: "REST", aliases: ["REST", "REST API", "RESTful"] },
  { name: "gRPC", aliases: ["gRPC"] },
  { name: "AWS", aliases: ["AWS", "Amazon Web Services"] },
  { name: "Google Cloud", aliases: ["Google Cloud", "GCP"] },
  { name: "Docker", aliases: ["Docker"] },
  { name: "Kubernetes", aliases: ["Kubernetes", "K8s"] },
  { name: "Terraform", aliases: ["Terraform"] },
  { name: "Git", aliases: ["Git"] },
  { name: "GitHub Actions", aliases: ["GitHub Actions"] },
  { name: "Jenkins", aliases: ["Jenkins"] },
  { name: "CI/CD", aliases: ["CI/CD", "CI CD"] },
  { name: "Linux", aliases: ["Linux"] },
  { name: "Bash", aliases: ["Bash", "Shell scripting"] },
  { name: "PowerShell", aliases: ["PowerShell"] },
];

function escapeRegExp(value: string) {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

export function findTechnologyMatches(
  text: string,
  technologies: readonly Technology[],
): TechnologyTextMatch[] {
  const aliases = new Map<
    string,
    Array<{ technology: Technology; alias: string; caseSensitive: boolean }>
  >();

  for (const technology of technologies) {
    for (const alias of technology.aliases) {
      const key = alias.toLowerCase();
      const candidates = aliases.get(key) ?? [];
      candidates.push({ technology, alias, caseSensitive: false });
      aliases.set(key, candidates);
    }

    for (const alias of technology.caseSensitiveAliases ?? []) {
      const key = alias.toLowerCase();
      const candidates = aliases.get(key) ?? [];
      candidates.push({ technology, alias, caseSensitive: true });
      aliases.set(key, candidates);
    }
  }

  if (aliases.size === 0) return [];

  const alternatives = Array.from(aliases.keys())
    .sort((left, right) => right.length - left.length)
    .map(escapeRegExp)
    .join("|");
  const matcher = new RegExp(
    `(^|[^A-Za-z0-9_+#.])(${alternatives})(?=$|[^A-Za-z0-9_+#])`,
    "gi",
  );
  const matches: TechnologyTextMatch[] = [];
  let match = matcher.exec(text);

  while (match) {
    const matchedAlias = match[2];
    const candidates = aliases.get(matchedAlias.toLowerCase()) ?? [];
    const candidate = candidates.find(
      (item) => !item.caseSensitive || item.alias === matchedAlias,
    );

    if (candidate) {
      const start = match.index + match[1].length;
      matches.push({
        technology: candidate.technology,
        start,
        end: start + matchedAlias.length,
      });
    }

    match = matcher.exec(text);
  }

  return matches;
}

export function findTechnologiesInText(text: string): Technology[] {
  const found = new Map<string, Technology>();

  for (const match of findTechnologyMatches(text, TECH_STACK)) {
    found.set(match.technology.name, match.technology);
  }

  return Array.from(found.values());
}
