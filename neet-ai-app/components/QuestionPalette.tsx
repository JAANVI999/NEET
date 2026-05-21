// #genai - Question palette with state colors.
type PaletteProps = {
  total: number;
  current: number;
  answered: Set<number>;
  marked: Set<number>;
  visited: Set<number>;
  onSelect: (index: number) => void;
};

function cellClass(params: {
  number: number;
  current: number;
  answered: Set<number>;
  marked: Set<number>;
  visited: Set<number>;
}) {
  const { number, current, answered, marked, visited } = params;
  const isCurrent = current === number;
  const hasAnswer = answered.has(number);
  const isMarked = marked.has(number);
  const isVisited = visited.has(number);
  const base = "h-9 w-9 rounded text-xs font-semibold";

  if (isCurrent) return `${base} ring-2 ring-indigo-600 bg-indigo-200`;
  if (hasAnswer && isMarked) return `${base} bg-violet-200`;
  if (isMarked) return `${base} bg-amber-200`;
  if (hasAnswer) return `${base} bg-emerald-200`;
  if (isVisited) return `${base} bg-slate-200`;
  return `${base} bg-white border border-slate-300`;
}

export function QuestionPalette(props: PaletteProps) {
  const { total, current, answered, marked, visited, onSelect } = props;
  return (
    <aside className="w-full rounded border bg-white p-3 lg:w-[260px]">
      <h3 className="mb-2 font-semibold">Question Palette</h3>
      <div className="grid grid-cols-6 gap-2">
        {Array.from({ length: total }, (_, idx) => idx + 1).map((number) => (
          <button
            key={number}
            type="button"
            className={cellClass({ number, current, answered, marked, visited })}
            onClick={() => onSelect(number - 1)}
          >
            {number}
          </button>
        ))}
      </div>
    </aside>
  );
}
