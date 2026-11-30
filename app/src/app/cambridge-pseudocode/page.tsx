import type { Metadata } from 'next';
import Link from 'next/link';
import IndexLinks from '@/shared/layout/IndexLinks';
import CodeBlock from '@/shared/ui/CodeBlock';
import { guideHref } from '@/modules/content/guidePages';
import { SHARE_IMAGE, SITE_URL } from '@/shared/lib/seo';

const PATH = '/cambridge-pseudocode';
const TITLE = 'Cambridge Pseudocode';
const DESCRIPTION =
  'Cambridge pseudocode for IGCSE 0478, O Level 2210 and A Level 9618. The words the syllabuses use, a program you can run, and the free compiler.';

export const metadata: Metadata = {
  title: { absolute: TITLE },
  description: DESCRIPTION,
  keywords: [
    'cambridge pseudocode',
    'cambridge pseudocode compiler',
    'cambridge pseudocode ide',
    'cambridge international pseudocode',
    'cambridge pseudocode guide',
  ],
  alternates: { canonical: PATH },
  openGraph: {
    title: TITLE,
    description: DESCRIPTION,
    url: `${SITE_URL}${PATH}`,
    type: 'website',
    images: [SHARE_IMAGE],
  },
};

const ctaPrimary =
  'inline-flex items-center justify-center rounded-lg bg-primary px-4 py-2.5 text-sm font-semibold text-white hover:bg-primary-hover transition-colors';
const ctaSecondary =
  'inline-flex items-center justify-center rounded-lg border border-border px-4 py-2.5 text-sm font-semibold text-light-text hover:border-primary/40 hover:text-primary transition-colors';

const SAMPLE = `DECLARE Score : INTEGER
OUTPUT "Enter the score"
INPUT Score
IF Score >= 50 THEN
    OUTPUT "Pass"
ELSE
    OUTPUT "Fail"
ENDIF`;

const jsonLd = {
  '@context': 'https://schema.org',
  '@graph': [
    {
      '@type': 'BreadcrumbList',
      itemListElement: [
        { '@type': 'ListItem', position: 1, name: 'Home', item: SITE_URL },
        { '@type': 'ListItem', position: 2, name: TITLE, item: `${SITE_URL}${PATH}` },
      ],
    },
    {
      '@type': 'WebPage',
      name: TITLE,
      url: `${SITE_URL}${PATH}`,
      description: DESCRIPTION,
      inLanguage: 'en',
    },
  ],
};

export default function CambridgePseudocodePage() {
  return (
    <div className="flex-1 min-h-0 overflow-y-auto bg-background bg-dot-grid scrollbar-pretty">
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }} />
      <div
        className="pointer-events-none absolute inset-0"
        style={{
          background:
            'radial-gradient(ellipse 70% 45% at 50% -10%, rgba(var(--color-primary-rgb), 0.12) 0%, transparent 70%)',
        }}
      />

      <div className="relative mx-auto w-full max-w-4xl px-4 py-8 sm:px-6 sm:py-12">
        <div className="rounded-2xl border border-border bg-surface/80 backdrop-blur-sm p-6 sm:p-8 shadow-intense">
          <p className="mono-label text-primary mb-3">0478 · 0984 · 2210 · 9618</p>
          <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-light-text">{TITLE}</h1>
          <p className="text-sm text-dark-text mt-2 leading-relaxed max-w-2xl">
            Cambridge pseudocode is the language in the Computer Science syllabuses for IGCSE
            (0478 and 0984), O Level (2210) and AS &amp; A Level (9618). Keywords are written in
            capitals. A value is assigned with <code className="font-mono text-primary">&lt;-</code>,
            and not-equal is <code className="font-mono text-primary">&lt;&gt;</code>. This site
            runs that language. It is not the official Cambridge guide.
          </p>

          <div className="mt-6 flex flex-wrap gap-3">
            <Link href="/" className={ctaPrimary}>
              Run it in the compiler
            </Link>
            <Link href="/docs" className={ctaSecondary}>
              Open the syntax guide
            </Link>
          </div>

          <h2 className="text-lg font-semibold text-light-text mt-10 mb-2">A program in the language</h2>
          <p className="text-sm text-dark-text leading-relaxed">
            DECLARE names the variable and its type before it is used. INPUT stops and waits.
            OUTPUT prints. IF needs THEN, and the block closes with ENDIF on its own line.
          </p>
          <CodeBlock code={SAMPLE} />

          <h2 className="text-lg font-semibold text-light-text mt-8 mb-2">One language, two courses</h2>
          <p className="text-sm text-dark-text leading-relaxed">
            IGCSE and O Level use DECLARE, constants, arrays, procedures, functions, and text
            files. A Level 9618 adds records, dates, BYREF, random-access files and classes. The{' '}
            <Link href="/igcse-pseudocode-compiler" className="text-primary hover:text-primary-hover">
              IGCSE pseudocode compiler
            </Link>{' '}
            runs the IGCSE subset. The{' '}
            <Link href={guideHref('9618')} className="text-primary hover:text-primary-hover">
              9618 pseudocode guide
            </Link>{' '}
            covers what A Level adds. Both run in the same{' '}
            <Link href="/editor" className="text-primary hover:text-primary-hover">
              pseudocode editor
            </Link>
            .
          </p>

          <h2 className="text-lg font-semibold text-light-text mt-8 mb-2">Where to read the syntax</h2>
          <p className="text-sm text-dark-text leading-relaxed">
            The{' '}
            <Link href="/docs" className="text-primary hover:text-primary-hover">
              Cambridge pseudocode guide
            </Link>{' '}
            lists DECLARE, DIV, ROUND, constants and the rest of the statements. New to Paper 2,
            start with the{' '}
            <Link href="/tutorial" className="text-primary hover:text-primary-hover">
              O Level tutorial
            </Link>
            , then the{' '}
            <Link href="/learn" className="text-primary hover:text-primary-hover">
              Paper 2 Path
            </Link>
            . To check an answer against tests, use{' '}
            <Link href="/practice" className="text-primary hover:text-primary-hover">
              practice
            </Link>
            .
          </p>

          <IndexLinks current={PATH} />
        </div>
      </div>
    </div>
  );
}
