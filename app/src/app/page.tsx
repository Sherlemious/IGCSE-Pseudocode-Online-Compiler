import Link from '@/shared/ui/HoverPrefetchLink';
import CompilerPage from '@/modules/compiler/CompilerPage';

const FEATURE_LINKS = [
  { label: 'pseudocode editor', href: '/editor' },
  { label: 'Pseudocode editor online', href: '/editor' },
  { label: 'Cambridge Pseudocode', href: '/cambridge-pseudocode' },
  { label: 'IGCSE Pseudocode Compiler', href: '/igcse-pseudocode-compiler' },
  { label: '9618 pseudocode guide', href: '/guide/9618' },
  { label: 'Cambridge O Level Pseudocode Tutorial', href: '/tutorial' },
  { label: 'Paper 2 Path', href: '/learn' },
  { label: 'Pseudocode practice checker', href: '/practice' },
  { label: 'Flowchart maker', href: '/flowchart' },
  { label: 'Cambridge Pseudocode Guide', href: '/docs' },
  { label: 'What DIV does in pseudocode', href: '/guide/div-in-pseudocode' },
  { label: 'Timed Exams', href: '/exam' },
  { label: 'Why this compiler', href: '/compare' },
  { label: 'Progress Analytics', href: '/analytics' },
  { label: 'FAQ', href: '/faq' },
  { label: 'Cambridge Pseudocode Examples', href: '/examples' },
] as const;

const FEATURE_TAGS = [
  'Interactive INPUT',
  'Trace Tables',
  'Classes & OOP',
  'Dyslexia Friendly',
  'Autograded Paper 2 practice',
  'Draw and run flowcharts',
  'No install',
] as const;

export default function Home() {
  return (
    <>
      {/*
       * Crawlable H1 + body copy, visually hidden so the editor stays full-height.
       */}
      <section aria-label="About this compiler" className="sr-only">
        <div className="flex items-center gap-2 min-w-0">
          <h1 className="text-xs font-semibold text-light-text whitespace-nowrap">
            Pseudocode Compiler Online for IGCSE and A Level
          </h1>
          <span>
            <Link href="/igcse-pseudocode-compiler">IGCSE pseudocode compiler</Link> online. Free{' '}
            <Link href="/editor">pseudocode editor</Link> and runner for Cambridge IGCSE Computer Science,
            Cambridge O Level Computer Science, and Cambridge International AS &amp; A Level Computer
            Science (9618). Supports 0478, 0984, 2210 and 9618 pseudocode, including a native ANTLR
            interpreter, interactive INPUT, trace tables, records, pointers, classes, object-oriented
            programming, dyslexia-friendly editor settings, analytics, timed practice exams, and
            Cambridge past-paper questions with hidden test cases. Built as a Paper 2
            practice tool with automatic grading: write <Link href="/cambridge-pseudocode">Cambridge pseudocode</Link>, run it,
            dry-run with a trace table, then submit against hidden tests. Start with the
            Cambridge O Level 2210 pseudocode tutorial if you are new to Paper 2, then continue on the
            interactive path.
          </span>
        </div>

        <nav aria-label="Site features" className="hidden sm:flex items-center gap-1.5 flex-wrap">
          {FEATURE_LINKS.map(({ label, href }) => (
            <Link
              key={label}
              href={href}
              className="text-[10px] px-1.5 py-0.5 rounded border border-primary/30 text-primary/70 hover:border-primary/60 hover:text-primary transition-colors whitespace-nowrap"
            >
              {label}
            </Link>
          ))}
          {FEATURE_TAGS.map((tag) => (
            <span
              key={tag}
              className="text-[10px] px-1.5 py-0.5 rounded border border-border text-dark-text/50 whitespace-nowrap"
            >
              {tag}
            </span>
          ))}
          <a href="/llms.txt" className="sr-only">
            LLM index of docs, examples and practice questions
          </a>
          <a href="/compare">Best IGCSE pseudocode compiler for Paper 2 practice</a>
        </nav>
      </section>

      <CompilerPage />
    </>
  );
}
