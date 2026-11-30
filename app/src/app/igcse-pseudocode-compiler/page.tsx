import type { Metadata } from 'next';
import Link from 'next/link';
import IndexLinks from '@/shared/layout/IndexLinks';
import CodeBlock from '@/shared/ui/CodeBlock';
import { SHARE_IMAGE, SITE_URL } from '@/shared/lib/seo';

const PATH = '/igcse-pseudocode-compiler';
const TITLE = 'IGCSE Pseudocode Compiler';
const DESCRIPTION =
  'IGCSE pseudocode compiler for Cambridge 0478 and 0984, and the same language in O Level 2210. Write, run and trace it in the browser. Nothing to install.';

export const metadata: Metadata = {
  title: { absolute: TITLE },
  description: DESCRIPTION,
  keywords: [
    'igcse pseudocode compiler',
    'igcse pseudocode compiler online',
    'cambridge igcse pseudocode compiler',
    '0478 pseudocode compiler',
    '0984 pseudocode',
    '2210 pseudocode compiler',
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

const SAMPLE = `DECLARE Name : STRING
DECLARE Count : INTEGER
OUTPUT "Enter your name"
INPUT Name
FOR Count <- 1 TO 3
    OUTPUT Name
NEXT Count`;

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
      '@type': 'WebApplication',
      name: TITLE,
      url: `${SITE_URL}${PATH}`,
      applicationCategory: 'EducationalApplication',
      operatingSystem: 'Any',
      offers: { '@type': 'Offer', price: '0', priceCurrency: 'USD' },
      description: DESCRIPTION,
    },
  ],
};

export default function IgcsePseudocodeCompilerPage() {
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
          <p className="mono-label text-primary mb-3">0478 · 0984 · 2210</p>
          <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-light-text">{TITLE}</h1>
          <p className="text-sm text-dark-text mt-2 leading-relaxed max-w-2xl">
            An IGCSE pseudocode compiler runs the pseudocode in Cambridge IGCSE Computer Science
            (0478 and 0984) and the same statements in O Level (2210). This one does that in the
            browser. OUTPUT prints straight away. INPUT waits for you to type. A mistake is marked
            on the line, in plain language.
          </p>

          <div className="mt-6 flex flex-wrap gap-3">
            <Link href="/" className={ctaPrimary}>
              Open the compiler
            </Link>
            <Link href="/practice" className={ctaSecondary}>
              Check an answer
            </Link>
          </div>

          <h2 className="text-lg font-semibold text-light-text mt-10 mb-2">What it runs</h2>
          <p className="text-sm text-dark-text leading-relaxed">
            DECLARE, CONSTANT, INTEGER, REAL, STRING, BOOLEAN and CHAR. IF, CASE, FOR, WHILE and
            REPEAT. One-dimensional and two-dimensional arrays. Procedures and functions. Text
            files with OPENFILE, READFILE and WRITEFILE. Assignment uses{' '}
            <code className="font-mono text-primary">&lt;-</code>. Integer division is DIV, and
            the remainder is MOD.
          </p>

          <h2 className="text-lg font-semibold text-light-text mt-8 mb-2">Try a short program</h2>
          <p className="text-sm text-dark-text leading-relaxed">
            The counter is set with <code className="font-mono text-primary">&lt;-</code>, and the
            loop closes with NEXT and the same name. Open it in the compiler to change the name
            and run it again.
          </p>
          <CodeBlock code={SAMPLE} />

          <h2 className="text-lg font-semibold text-light-text mt-8 mb-2">IGCSE and A Level together</h2>
          <p className="text-sm text-dark-text leading-relaxed">
            A Level 9618 adds records, pointers, BYREF, random-access files and classes. Those
            statements run in the same compiler. The{' '}
            <Link href="/cambridge-pseudocode" className="text-primary hover:text-primary-hover">
              Cambridge pseudocode
            </Link>{' '}
            page is the short name for the whole language. Write it in the{' '}
            <Link href="/editor" className="text-primary hover:text-primary-hover">
              pseudocode editor
            </Link>
            , then read the{' '}
            <Link href="/docs" className="text-primary hover:text-primary-hover">
              syntax guide
            </Link>{' '}
            or start the{' '}
            <Link href="/tutorial" className="text-primary hover:text-primary-hover">
              O Level tutorial
            </Link>
            .
          </p>

          <IndexLinks current={PATH} />
        </div>
      </div>
    </div>
  );
}
