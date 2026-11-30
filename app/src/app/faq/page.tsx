import type { Metadata } from 'next';
import Link from '@/shared/ui/HoverPrefetchLink';
import IndexLinks from '@/shared/layout/IndexLinks';
import { faqByGroup, faqItems } from '@/modules/content/faq';
import { SHARE_IMAGE, SITE_NAME, SITE_URL } from '@/shared/lib/seo';

export const metadata: Metadata = {
  title: {
    absolute: 'Pseudocode Compiler FAQ | IGCSE 0478, O Level 2210 & A Level 9618',
  },
  description:
    'FAQ for the free online Cambridge IGCSE, O Level 2210 and A Level pseudocode compiler: Paper 2 tutorial, how to DECLARE a constant, what DIV and ROUND do, not equal to (<>), and which plan to use.',
  alternates: {
    canonical: '/faq',
  },
  openGraph: {
    title: 'Pseudocode Compiler FAQ | IGCSE 0478, O Level 2210 & A Level 9618',
    description:
      'How this free Cambridge compiler works for 0478 / 2210 Paper 2: tutorial, DECLARE, exams, plans, and school use.',
    url: `${SITE_URL}/faq`,
    type: 'website',
    images: [SHARE_IMAGE],
  },
};

const grouped = faqByGroup();

const jsonLd = {
  '@context': 'https://schema.org',
  '@type': 'FAQPage',
  name: `FAQ — ${SITE_NAME}`,
  url: `${SITE_URL}/faq`,
  mainEntity: faqItems.map((item) => ({
    '@type': 'Question',
    name: item.question,
    acceptedAnswer: {
      '@type': 'Answer',
      text: item.paragraphs.join(' '),
    },
  })),
};

function Inline({ text }: { text: string }) {
  const parts = text.split(/(`[^`]+`)/g);
  return (
    <>
      {parts.map((part, index) =>
        part.startsWith('`') && part.endsWith('`') && part.length > 2 ? (
          <code
            key={index}
            className="bg-code-bg border border-border px-1 py-0.5 rounded font-mono text-primary text-[0.9em]"
          >
            {part.slice(1, -1)}
          </code>
        ) : (
          <span key={index}>{part}</span>
        ),
      )}
    </>
  );
}

export default function FaqPage() {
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
          <p className="mono-label text-primary mb-3">Index</p>
          <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-light-text">
            Pseudocode compiler FAQ
          </h1>
          <p className="text-sm text-dark-text mt-2 leading-relaxed">
            Free Cambridge IGCSE (0478/0984), O Level (2210) and AS &amp; A Level (9618) online
            pseudocode compiler. How to DECLARE a constant, what DIV and ROUND do, not equal to (
            <code className="font-mono text-primary">&lt;&gt;</code>), and which plan to use. See the{' '}
            <Link href="/tutorial" className="text-primary hover:text-primary-hover">
              Cambridge O Level pseudocode tutorial
            </Link>
            ,{' '}
            <Link href="/compare" className="text-primary hover:text-primary-hover">
              why this compiler
            </Link>
            . Open the{' '}
            <Link href="/editor" className="text-primary hover:text-primary-hover">
              pseudocode editor
            </Link>{' '}
            online, the{' '}
            <Link href="/igcse-pseudocode-compiler" className="text-primary hover:text-primary-hover">
              IGCSE pseudocode compiler
            </Link>
            , the{' '}
            <Link href="/" className="text-primary hover:text-primary-hover">
              compiler
            </Link>
            , the{' '}
            <Link href="/docs" className="text-primary hover:text-primary-hover">
              Cambridge pseudocode guide
            </Link>
            , the{' '}
            <Link href="/guide/9618" className="text-primary hover:text-primary-hover">
              9618 pseudocode guide
            </Link>
            , or the{' '}
            <Link href="/practice" className="text-primary hover:text-primary-hover">
              pseudocode practice checker
            </Link>
            .
          </p>

          <nav aria-label="FAQ sections" className="mt-6 flex flex-wrap gap-2">
            {grouped.map((group) => (
              <a
                key={group.id}
                href={`#${group.id}`}
                className="text-[11px] px-2 py-1 rounded border border-border text-dark-text hover:text-primary hover:border-primary/40 transition-colors"
              >
                {group.label}
              </a>
            ))}
          </nav>

          <div className="mt-8 space-y-10">
            {grouped.map((group) => (
              <section key={group.id} id={group.id} className="scroll-mt-4 space-y-5">
                <h2 className="text-lg font-semibold text-light-text border-b border-border pb-2">
                  {group.label}
                </h2>
                {group.items.map((item) => (
                  <article key={item.id} id={item.id} className="scroll-mt-4 space-y-2">
                    <h3 className="text-sm font-semibold text-light-text">{item.question}</h3>
                    {item.paragraphs.map((paragraph) => (
                      <p key={paragraph} className="text-sm text-dark-text leading-relaxed">
                        <Inline text={paragraph} />
                      </p>
                    ))}
                  </article>
                ))}
              </section>
            ))}
          </div>

          <IndexLinks current="/faq" />
        </div>
      </div>
    </div>
  );
}
