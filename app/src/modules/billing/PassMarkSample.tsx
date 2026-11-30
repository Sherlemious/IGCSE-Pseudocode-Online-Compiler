/**
 * A marked 15-mark result, shown before anyone presses Grade. The pass is
 * sold as this, not as a library line.
 */
export default function PassMarkSample({ where }: { where: 'pricing' | 'question' | 'parent' }) {
  return (
    <div className="rounded-xl border border-primary/30 bg-primary/5 p-3 text-xs">
      <div className="flex items-baseline justify-between gap-3">
        <p className="font-semibold text-light-text">A marked 15-mark answer</p>
        <p className="font-mono text-sm font-bold text-light-text">11/15</p>
      </div>
      <ul className="mt-2 space-y-1.5 text-dark-text">
        <li>
          <span className="text-success">Awarded.</span> The data the question asks for is declared.
        </li>
        <li>
          <span className="text-success">Awarded.</span> Each value is read inside a loop.
        </li>
        <li>
          <span className="text-error">Missed.</span> A value outside the range is rejected and asked again.
        </li>
      </ul>
      <p className="mt-2 text-[11px] leading-relaxed text-dark-text">
        {where === 'question'
          ? 'This is the result on your own answer: the points you got, and the ones still worth marks. The first 3 markings are free. The pass keeps them on every 15-mark question.'
          : 'The pass includes this on every 15-mark question. The first 3 markings are free, then the pass.'}
      </p>
    </div>
  );
}
