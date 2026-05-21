// #genai - Single-question display with options and image.
import { diagramImageUrl, getOptionDisplayText, usesNumberedOptions } from "@/lib/questionDisplay";
import { renderToString } from "katex";
import type { OptionLabel, QuestionRecord } from "@/lib/types";

type QuestionViewProps = {
  question: QuestionRecord;
  subjectLabel: string;
  selected?: OptionLabel;
  onSelect: (option: OptionLabel) => void;
  onReport?: () => void;
};

function renderWithKatex(raw: string) {
  const hasMathDelimiter = /\$\$?/.test(raw);
  const hasLatexSignals = /\\frac|\\sqrt|\\left|\\right|\^\{?|_\{?/.test(raw);
  const normalizedRaw = !hasMathDelimiter && hasLatexSignals ? `$${raw}$` : raw;
  const tokens = normalizedRaw.split(/(\$\$[\s\S]+?\$\$|\$[^$\n]+\$)/g).filter(Boolean);
  return tokens.map((token, index) => {
    const isDisplay = token.startsWith("$$") && token.endsWith("$$");
    const isInline = token.startsWith("$") && token.endsWith("$");
    if (!isDisplay && !isInline) {
      return (
        <span key={`${token}-${index}`} className="whitespace-pre-wrap">
          {token}
        </span>
      );
    }

    const math = token.slice(isDisplay ? 2 : 1, isDisplay ? -2 : -1).trim();
    try {
      const html = renderToString(math, { throwOnError: false, displayMode: isDisplay });
      return <span key={`${math}-${index}`} dangerouslySetInnerHTML={{ __html: html }} />;
    } catch {
      return <span key={`${math}-${index}`}>{token}</span>;
    }
  });
}

function DiagramImage({ src, alt }: { src: string; alt: string }) {
  const url = diagramImageUrl(src) ?? src;
  return (
    <div className="relative mb-4 min-h-[180px] w-full overflow-hidden rounded border bg-slate-50">
      {/* #genai - native img avoids Next/Image remotePatterns issues with Supabase */}
      <img src={url} alt={alt} className="h-auto max-h-[480px] w-full object-contain" />
    </div>
  );
}

export function QuestionView(props: QuestionViewProps) {
  const { question, selected, onSelect, subjectLabel, onReport } = props;
  const numberedOptions = usesNumberedOptions(question);
  const mainImage = question.question_image_url;
  const optionsImage =
    question.options_image_url &&
    question.options_image_url !== question.question_image_url
      ? question.options_image_url
      : null;

  return (
    <section className="rounded border bg-white p-4">
      <div className="mb-2 text-sm text-slate-500">
        Q{question.question_number} • {subjectLabel}
      </div>
      <p className="mb-4 leading-7">{renderWithKatex(question.question_text)}</p>
      {mainImage ? (
        <DiagramImage src={mainImage} alt={`Question ${question.question_number} diagram`} />
      ) : null}
      {optionsImage ? (
        <DiagramImage src={optionsImage} alt={`Question ${question.question_number} options diagram`} />
      ) : null}
      {numberedOptions ? (
        <p className="mb-2 text-xs text-slate-500">
          Options refer to the numbered structures in the diagram above (A = 1, B = 2, C = 3, D = 4).
        </p>
      ) : null}
      <div className="space-y-2">
        {question.options.map((option, index) => {
          const displayText = getOptionDisplayText(option, index, numberedOptions);
          return (
            <label
              key={option.label}
              className={`flex cursor-pointer items-start gap-2 rounded border p-2 ${selected === option.label ? "border-indigo-600 bg-indigo-50" : "border-slate-200"}`}
            >
              <input
                type="radio"
                name={`q-${question.question_number}`}
                checked={selected === option.label}
                onChange={() => onSelect(option.label)}
              />
              <span>
                <strong>{option.label})</strong>{" "}
                {numberedOptions ? displayText : renderWithKatex(displayText)}
              </span>
            </label>
          );
        })}
      </div>
      {question.needs_review ? (
        <button
          type="button"
          onClick={onReport}
          className="mt-3 text-sm text-amber-700 underline"
        >
          Report formatting issue for this question
        </button>
      ) : null}
    </section>
  );
}
