export const SAMPLE_FILE_NAME = "maya-chen-resume.tex";

export const SAMPLE_TEX = String.raw`\documentclass[10pt,letterpaper]{article}

\usepackage[letterpaper,left=0.62in,right=0.62in,top=0.55in,bottom=0.55in]{geometry}
\usepackage[T1]{fontenc}
\usepackage{lmodern}
\usepackage{xcolor}
\usepackage{enumitem}
\usepackage{titlesec}
\usepackage[hidelinks]{hyperref}

\definecolor{accent}{HTML}{B4472C}
\definecolor{ink}{HTML}{1F1B16}
\definecolor{muted}{HTML}{5E574D}

\pagestyle{empty}
\color{ink}
\setlength{\parindent}{0pt}
\setlength{\parskip}{0pt}

\titleformat{\section}
  {\color{accent}\large\bfseries\scshape}{}{0em}{}
  [\vspace{-0.65em}{\color{accent}\rule{\linewidth}{0.6pt}}]
\titlespacing*{\section}{0pt}{11pt}{7pt}

\setlist[itemize]{
  leftmargin=1.15em,
  itemsep=1.5pt,
  topsep=2pt,
  parsep=0pt,
  label=\textcolor{accent}{\raisebox{0.15ex}{\scriptsize$\bullet$}}
}

\newcommand{\entry}[4]{%
  \textbf{#1} \hfill \textcolor{muted}{\small #2}\\[1pt]
  \textit{\textcolor{muted}{#3}} \hfill \textit{\textcolor{muted}{\small #4}}\par\vspace{2pt}
}

\begin{document}

{\fontsize{25}{28}\selectfont\bfseries Maya Chen}\hfill
\raisebox{0.3ex}{\small
\begin{tabular}{r@{}l}
  \href{mailto:maya.chen@example.com}{maya.chen@example.com} & \;$\cdot$\; +1 (415) 555-0138 \\[2pt]
  \href{https://maya-chen.example.com}{maya-chen.example.com} & \;$\cdot$\; \href{https://github.com/mayachen}{github.com/mayachen} \\
\end{tabular}}
\vspace{8pt}

{\color{accent}\rule{\linewidth}{1.2pt}}
\vspace{5pt}

{\small\textit{Product-minded software engineer with six years of experience building thoughtful web platforms. Passionate about developer tools, fast interfaces, and the quiet details that make software a joy to use.}}

\section{Experience}

\entry{Senior Software Engineer}{2023 -- Present}{Northstar Labs}{San Francisco, CA}
\begin{itemize}
  \item Led the rebuild of the customer analytics dashboard, cutting initial load time by \textbf{58\%} for 40k weekly users.
  \item Designed a shared component system adopted by \textbf{five product teams}, reducing UI defects by a third.
  \item Mentored four engineers and introduced weekly design reviews for front-end architecture.
\end{itemize}

\entry{Software Engineer}{2020 -- 2023}{Fieldnote}{Remote}
\begin{itemize}
  \item Built collaborative document tooling in TypeScript and React, shipping real-time presence to 12k teams.
  \item Replaced a legacy search pipeline with an indexed worker service, dropping p95 queries from \textbf{900ms to 120ms}.
\end{itemize}

\section{Selected Projects}

\entry{Inkwell}{2024}{Open-source Markdown typesetter}{1.8k stars}
\begin{itemize}
  \item A small publishing engine that turns plain text into clean, print-ready PDFs using a custom layout engine.
\end{itemize}

\section{Education}

\entry{B.S. Computer Science}{2016 -- 2020}{University of California, Berkeley}{Berkeley, CA}
\begin{itemize}
  \item Graduated with honors. Coursework in compilers, human-computer interaction, and numerical methods.
\end{itemize}

\section{Skills}

\textbf{Languages:} TypeScript, Go, Python, SQL, \LaTeX \hfill
\textbf{Tools:} React, Node.js, PostgreSQL, Redis, Figma, AWS

\end{document}
`;
