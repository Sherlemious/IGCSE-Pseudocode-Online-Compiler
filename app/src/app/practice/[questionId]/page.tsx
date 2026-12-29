import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import Link from 'next/link';
import { ChevronLeft, FileText, Workflow } from 'lucide-react';
import ReactMarkdown from 'react-markdown';
import remarkGfm from 'remark-gfm';
import { PREMIUM_GATING_ENABLED } from '@/modules/billing/featureFlags';
import { getPublicQuestion, getQuestionCatalog } from '@/shared/lib/catalogCache';
import PracticeQuestionPane from '@/modules/practice/PracticeQuestionPane';
import PassMarkSample from '@/modules/billing/PassMarkSample';
import { isMarkable } from '@/modules/practice/examMarking/markSchemes';
import ExamModeHide from '@/modules/practice/ExamModeHide';
import HintsPanel from '@/modules/practice/HintsPanel';
import SolutionPanel from '@/modules/practice/SolutionPanel';
import FlowchartDiagram from '@/modules/flowchart/FlowchartDiagram';
import { isTemplate, parseFlowchartDoc } from '@/modules/interpreter/converters/flowchartDoc';
import QuestionSolveCount from '@/modules/practice/QuestionSolveCount';
import { relatedQuestions } from '@/modules/practice/relatedQuestions';
import AssignToClassButton from '@/modules/classes/AssignToClass';
import {
  absoluteUrl,
  paperReference,
  SHARE_IMAGE,
  SHARE_IMAGE_WIDE,
  SITE_NAME,
  stripMarkdown,
  truncateDescription,
} from '@/shared/lib/seo';

export const revalidate = 86400;

export async function generateStaticParams() {
  try {
    const catalog = await getQuestionCatalog();
    return catalog.map((q) => ({ questionId: q.id }));
  } catch {
    return [];
  }
}

interface Props {
  params: Promise<{ questionId: string }>;
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { questionId } = await params;
  try {
    const q = await getPublicQuestion(questionId);

    if (!q) {
      return {
        title: 'Question',
        robots: {
          index: false,
          follow: false,
        },
      };
    }

    const ref = paperReference(q);
    const title = `${q.title} | Cambridge pseudocode practice${ref ? ` (${ref})` : ''}`;
    const description = truncateDescription(
      `${stripMarkdown(q.description)} Free Cambridge IGCSE / A Level pseudocode practice — run this past-paper question in the online compiler with autograding, hints and a model solution.`
    );
    const url = `/practice/${questionId}`;

    return {
      title: { absolute: title },
      description,
      alternates: {
        canonical: url,
      },
      keywords: [
        q.title,
        q.topic,
        q.difficulty,
        ref,
        ...q.tags,
        'Cambridge pseudocode practice question',
        'pseudocode past paper question',
        'trace table practice',
        'A Level pseudocode classes',
      ].filter(Boolean) as string[],
      openGraph: {
        type: 'article',
        title,
        description,
        url: absoluteUrl(url),
        siteName: SITE_NAME,
        images: [SHARE_IMAGE],
      },
      twitter: {
        card: 'summary_large_image',
        title,
        description,
        images: [SHARE_IMAGE_WIDE],
      },
    };
  } catch (error) {
    // Cached for a day: a database error must not publish a noindex page.
    if (process.env.NODE_ENV === 'production') throw error;
    return {
      title: 'Question',
      robots: {
        index: false,
        follow: false,
      },
    };
  }
}

export default async function QuestionPage({ params }: Props) {
  const { questionId } = await params;

  // A database error is not a missing question: let it throw, or the cached
  // page would be a 404 for a day. Only a question that doesn't exist is notFound().
  const question = await getPublicQuestion(questionId);
  if (!question) notFound();
  const related = relatedQuestions(await getQuestionCatalog(), question.id);

  const isLockedForCrawlers = question.isPremium && PREMIUM_GATING_ENABLED;
  const ref = paperReference(question);
  const questionJsonLd = {
    '@context': 'https://schema.org',
    '@type': 'LearningResource',
    name: question.title,
    description: truncateDescription(stripMarkdown(question.description), 280),
    url: absoluteUrl(`/practice/${question.id}`),
    inLanguage: 'en',
    isAccessibleForFree: !isLockedForCrawlers,
    learningResourceType: 'practice problem',
    educationalUse: ['practice', 'revision', 'exam preparation'],
    educationalLevel: question.tags.includes('AS & A Level') ? 'AS & A Level' : 'IGCSE/O Level',
    teaches: [
      question.topic,
      'Cambridge pseudocode',
      'trace tables',
      question.tags.includes('Classes') || question.tags.includes('OOP') ? 'classes and object-oriented programming' : null,
    ].filter(Boolean),
    about: [question.topic, ref, ...question.tags].filter(Boolean),
    isPartOf: {
      '@type': 'WebApplication',
      name: SITE_NAME,
      url: absoluteUrl('/'),
    },
  };

  const drawsFlowchart = question.answerFormat === 'FLOWCHART';
  const fillsIn = drawsFlowchart && isTemplate(parseFlowchartDoc(question.flowchart));
  // CODE questions can come with a diagram to turn into pseudocode.
  const diagram = !drawsFlowchart && question.flowchart ? question.flowchart : null;

  const anyPreloadedFiles = question.testCases.some((tc) => tc.initialFiles);
  const preloadedFileNames = anyPreloadedFiles
    ? Array.from(new Set(
        question.testCases.flatMap((tc) => {
          if (!tc.initialFiles) return [];
          try { return Object.keys(JSON.parse(tc.initialFiles) as Record<string, string>); } catch { return []; }
        })
      ))
    : [];

  return (
    <div className="flex-1 min-h-0 overflow-hidden bg-background text-light-text flex flex-col lg:flex-row">
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(questionJsonLd) }}
      />
      {/* Left: Question description */}
      <div className="lg:w-96 shrink-0 border-r border-border overflow-y-auto p-6 scrollbar-thin scrollbar-thumb-primary">
        <Link
          href="/practice"
          className="inline-flex items-center gap-1 text-xs text-dark-text hover:text-light-text transition-colors mb-4"
        >
          <ChevronLeft size={12} />
          Practice
        </Link>
        <h1 className="display-serif text-2xl leading-snug font-semibold text-light-text mb-2">{question.title}</h1>

        {/* Paper reference line — only shown when structured paper data exists */}
        {(question.year || question.session || question.variant || question.questionNumber || question.part) && (
          <div className="flex items-center gap-1.5 font-mono text-[10px] text-dark-text mb-3">
            {question.year && <span>{question.year}</span>}
            {question.session && <><span className="text-border">/</span><span>{question.session}</span></>}
            {question.variant && <><span className="text-border">·</span><span>Variant {question.variant}</span></>}
            {question.questionNumber && <><span className="text-border">·</span><span>Q{question.questionNumber}{question.part ? `(${question.part})` : ''}</span></>}
            {question.marks && <><span className="text-border">·</span><span className="text-warning">[{question.marks} marks]</span></>}
          </div>
        )}

        <div className="flex flex-wrap gap-2 mb-4 text-xs">
          <span className={`px-2 py-0.5 rounded border font-medium ${
            question.difficulty === 'EASY'
              ? 'bg-success/10 border-success/25 text-success'
              : question.difficulty === 'MEDIUM'
                ? 'bg-warning/10 border-warning/25 text-warning'
                : 'bg-error/10 border-error/25 text-error'
          }`}>
            {question.difficulty}
          </span>
          {question.topic && (
            <span className="bg-surface px-2 py-0.5 rounded border border-border text-dark-text">{question.topic}</span>
          )}
          {question.paper && !question.year && (
            <span className="bg-surface px-2 py-0.5 rounded border border-border text-dark-text font-mono">{question.paper}</span>
          )}
          {question.marks && !question.year && (
            <span className="bg-surface px-2 py-0.5 rounded border border-border text-dark-text">{question.marks} marks</span>
          )}
        </div>
        <QuestionSolveCount questionId={question.id} />
        {!drawsFlowchart && (
          <AssignToClassButton questionIds={[question.id]} surface="practice_question" variant="quiet" />
        )}
        {drawsFlowchart && (
          <div className="flex items-start gap-2 px-3 py-2 rounded-lg border border-primary/25 bg-primary/5 text-xs text-primary mb-4">
            <Workflow size={13} className="shrink-0 mt-0.5" />
            <div>
              <span className="font-semibold">{fillsIn ? 'Complete the flowchart' : 'Answer with a flowchart'}</span>
              {' — '}
              <span className="text-primary/80">
                {fillsIn
                  ? 'fill in the dashed boxes.'
                  : 'draw it with the Cambridge symbols.'}{' '}
                Checking turns it into pseudocode and runs the tests below.
              </span>
            </div>
          </div>
        )}
        {anyPreloadedFiles && (
          <div className="flex items-start gap-2 px-3 py-2 rounded-lg border border-info/25 bg-info/5 text-xs text-info mb-4">
            <FileText size={13} className="shrink-0 mt-0.5" />
            <div>
              <span className="font-semibold">File I/O question</span>
              {' — '}
              <span className="text-info/80">
                {preloadedFileNames.map((f, i) => (
                  <span key={f}>{i > 0 && ', '}<code className="font-mono bg-info/10 px-1 py-0.5 rounded">{f}</code></span>
                ))}
                {' '}{preloadedFileNames.length === 1 ? 'is' : 'are'} pre-loaded for you during grading.
              </span>
            </div>
          </div>
        )}

        <div className="text-sm text-light-text/85 leading-relaxed">
          <ReactMarkdown
            remarkPlugins={[remarkGfm]}
            components={{
              h1: ({ ...props }) => <h3 className="display-serif text-lg font-semibold text-light-text mt-5 mb-2" {...props} />,
              h2: ({ ...props }) => <h3 className="display-serif text-lg font-semibold text-light-text mt-5 mb-2" {...props} />,
              h3: ({ ...props }) => <h4 className="text-sm font-semibold text-light-text mt-4 mb-2" {...props} />,
              p: ({ ...props }) => <p className="mb-3" {...props} />,
              strong: ({ ...props }) => <strong className="text-light-text font-semibold" {...props} />,
              ul: ({ ...props }) => <ul className="list-disc pl-5 mb-3 space-y-1" {...props} />,
              ol: ({ ...props }) => <ol className="list-decimal pl-5 mb-3 space-y-1" {...props} />,
              li: ({ ...props }) => <li className="text-light-text/85" {...props} />,
              code: ({ className, children, ...props }) => {
                const content = String(children);
                const isInline = !className && !content.includes('\n');
                if (isInline) {
                  return (
                    <code
                      className="font-mono text-[0.82em] px-1 py-0.5 rounded bg-surface border border-border text-info"
                      {...props}
                    >
                      {children}
                    </code>
                  );
                }

                return (
                  <code className="font-mono text-xs text-light-text" {...props}>
                    {children}
                  </code>
                );
              },
              pre: ({ ...props }) => (
                <pre
                  className="mb-4 p-3 rounded bg-code-bg border border-border overflow-x-auto
                    scrollbar-thin scrollbar-thumb-primary scrollbar-track-background"
                  {...props}
                />
              ),
              table: ({ ...props }) => (
                <div className="mb-4 overflow-x-auto">
                  <table className="w-full border-collapse text-xs" {...props} />
                </div>
              ),
              thead: ({ ...props }) => <thead className="bg-surface text-light-text" {...props} />,
              tbody: ({ ...props }) => <tbody className="text-light-text/85" {...props} />,
              tr: ({ ...props }) => <tr className="border-b border-border" {...props} />,
              th: ({ ...props }) => <th className="text-left px-2 py-1.5 font-semibold" {...props} />,
              td: ({ ...props }) => <td className="px-2 py-1.5" {...props} />,
            }}
          >
            {question.description}
          </ReactMarkdown>
        </div>

        {isMarkable(question) && (
          <div className="mt-4">
            <PassMarkSample where="question" />
          </div>
        )}

        {diagram != null && <FlowchartDiagram doc={diagram} className="h-96 mt-2" ariaLabel={`${question.title} flowchart`} />}

        {/* Sample test cases (always visible — they're a teaser for locked questions) */}
        {question.testCases.length > 0 && (
          <div className="mt-6">
            <h2 className="display-serif text-base font-semibold text-light-text mb-2">Sample Test Cases</h2>
            <div className="space-y-3">
              {question.testCases.map((tc, i) => {
                let preloadedFiles: Record<string, string> | null = null;
                if (tc.initialFiles) {
                  try { preloadedFiles = JSON.parse(tc.initialFiles) as Record<string, string>; } catch { /* ignore */ }
                }
                return (
                  <div key={tc.id} className="bg-surface rounded border border-border p-3 text-xs font-mono">
                    <div className="text-dark-text mb-1.5 font-sans text-[11px]">
                      Test {i + 1}{tc.description ? `: ${tc.description}` : ''}
                    </div>
                    {preloadedFiles && Object.entries(preloadedFiles).map(([filename, content]) => (
                      <div key={filename} className="mb-2 rounded border border-info/25 bg-info/5 p-2">
                        <div className="flex items-center gap-1 text-info mb-1.5">
                          <FileText size={10} />
                          <span className="font-sans text-[10px] font-semibold">{filename}</span>
                        </div>
                        <pre className="whitespace-pre-wrap text-light-text/80 leading-relaxed">{content}</pre>
                      </div>
                    ))}
                    {tc.inputs.length > 0 && (
                      <div className="mb-1">
                        <span className="text-info">Inputs: </span>
                        {tc.inputs.join(', ')}
                      </div>
                    )}
                    <div>
                      <span className="text-success">Expected: </span>
                      <span className="whitespace-pre-wrap">{tc.expectedOutput}</span>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {/* Hints & Solution panels */}
        <ExamModeHide questionId={question.id}>
          <HintsPanel questionId={question.id} />
          <SolutionPanel questionId={question.id} showFlowchart={drawsFlowchart} />
        </ExamModeHide>

        {related.length > 0 && (
          <nav aria-label="More practice questions" className="mt-8 pt-4 border-t border-border">
            <h2 className="display-serif text-base font-semibold text-light-text mb-2">More practice questions</h2>
            <ul className="space-y-1.5 text-sm">
              {related.map((q) => (
                <li key={q.id}>
                  <Link href={`/practice/${q.id}`} className="text-primary hover:underline">
                    {q.title}
                  </Link>
                  <span className="text-xs text-dark-text">
                    {' · '}
                    {q.difficulty.toLowerCase()}
                    {q.topic ? ` · ${q.topic}` : ''}
                  </span>
                </li>
              ))}
            </ul>
          </nav>
        )}
      </div>

      <PracticeQuestionPane
        questionId={question.id}
        starterCode={question.starterCode ?? ''}
        difficulty={question.difficulty}
        isPremium={question.isPremium}
        gatingEnabled={PREMIUM_GATING_ENABLED}
        preloadedFileNames={preloadedFileNames.length > 0 ? preloadedFileNames : undefined}
        title={question.title}
        paperRef={ref}
        answerFormat={question.answerFormat}
        questionFlowchart={drawsFlowchart ? question.flowchart : null}
        examMarking={isMarkable(question)}
      />
    </div>
  );
}
