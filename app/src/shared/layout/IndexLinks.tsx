import Link from '@/shared/ui/HoverPrefetchLink';

const LINKS = [
  { href: '/editor', label: 'Pseudocode editor' },
  { href: '/cambridge-pseudocode', label: 'Cambridge Pseudocode' },
  { href: '/igcse-pseudocode-compiler', label: 'IGCSE Pseudocode Compiler' },
  { href: '/tutorial', label: 'O Level tutorial' },
  { href: '/blog', label: 'Blog' },
  { href: '/learn', label: 'Paper 2 Path' },
  { href: '/compare', label: 'Why this compiler' },
  { href: '/faq', label: 'FAQ' },
  { href: '/examples', label: 'Examples' },
  { href: '/docs', label: 'Pseudocode guide' },
  { href: '/guide/9618', label: '9618 pseudocode guide' },
  { href: '/pricing', label: 'Pricing' },
  { href: '/privacy', label: 'Privacy' },
  { href: '/terms', label: 'Terms' },
  { href: '/refund', label: 'Refunds' },
] as const;

export default function IndexLinks({ current }: { current?: string }) {
  return (
    <nav
      aria-label="Index pages"
      className="mt-8 pt-5 border-t border-border text-[11px] text-dark-text/50 flex flex-wrap items-center gap-x-2 gap-y-1"
    >
      {LINKS.map((link, index) => (
        <span key={link.href} className="inline-flex items-center gap-x-2">
          {index > 0 && <span aria-hidden="true">·</span>}
          {current === link.href ? (
            <span className="text-dark-text/70">{link.label}</span>
          ) : (
            <Link href={link.href} className="hover:text-primary transition-colors">
              {link.label}
            </Link>
          )}
        </span>
      ))}
    </nav>
  );
}
