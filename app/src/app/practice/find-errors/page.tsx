import type { Metadata } from 'next';
import Link from 'next/link';
import { ChevronLeft } from 'lucide-react';
import FindErrors from '@/modules/practice/findErrors/FindErrors';
import { SHARE_IMAGE, SITE_URL } from '@/shared/lib/seo';

const TITLE = 'Find the Errors in Pseudocode | IGCSE Paper 2 Practice';
const DESCRIPTION =
  'Short pseudocode programs with mistakes in them. Find each error, write the corrected line and check it, like the error question in Cambridge IGCSE Computer Science Paper 2.';

export const metadata: Metadata = {
  title: { absolute: TITLE },
  description: DESCRIPTION,
  alternates: { canonical: '/practice/find-errors' },
  openGraph: {
    title: TITLE,
    description: DESCRIPTION,
    url: `${SITE_URL}/practice/find-errors`,
    type: 'website',
    images: [SHARE_IMAGE],
  },
};

export default function FindErrorsPage() {
  return (
    <div className="min-h-0 flex-1 overflow-y-auto bg-background text-light-text scrollbar-pretty">
      <div className="mx-auto w-full max-w-3xl px-4 pb-16 pt-8 sm:px-6">
        <Link
          href="/practice"
          className="mb-4 inline-flex items-center gap-1 text-xs text-dark-text transition-colors hover:text-light-text"
        >
          <ChevronLeft size={12} aria-hidden="true" />
          Practice
        </Link>
        <h1 className="display-serif text-[1.75rem] font-semibold leading-tight">Find the errors</h1>
        <p className="mb-6 mt-2 max-w-prose text-sm leading-relaxed text-dark-text">
          Paper 2 can give you a program with mistakes in it and ask for the corrected lines. Read what each program
          should do, then compare it with what it says.
        </p>
        <FindErrors />
      </div>
    </div>
  );
}
