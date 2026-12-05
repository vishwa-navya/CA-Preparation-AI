import React, {
  forwardRef,
  useImperativeHandle,
  useMemo,
  useRef,
  useState,
} from 'react';
import { ClipboardPaste, Code2, Maximize2, Minimize2, X } from 'lucide-react';

export interface CodePasteEditorHandle {
  getValue: () => string;
  getLanguage: () => string;
}

interface CodePasteEditorProps {
  initialValue: string;
  initialLanguage: string;
  onValueChange: (value: string) => void;
  onClose: () => void;
  onRequestSend: () => void;
}

const LANGUAGES = [
  ['auto', 'Auto'],
  ['javascript', 'JavaScript'],
  ['typescript', 'TypeScript'],
  ['python', 'Python'],
  ['json', 'JSON'],
  ['html', 'HTML'],
  ['css', 'CSS'],
  ['sql', 'SQL'],
  ['java', 'Java'],
  ['cpp', 'C/C++'],
  ['bash', 'Bash'],
] as const;

const countLines = (value: string): number => value.split('\n').length;

const CodePasteEditor = forwardRef<CodePasteEditorHandle, CodePasteEditorProps>(function CodePasteEditor(
  { initialValue, initialLanguage, onValueChange, onClose, onRequestSend },
  ref,
) {
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const lineNumberRef = useRef<HTMLTextAreaElement>(null);
  const [lineCount, setLineCount] = useState(() => countLines(initialValue));
  const [language, setLanguage] = useState(initialLanguage || 'auto');
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [pasteError, setPasteError] = useState<string | null>(null);

  const lineNumbers = useMemo(
    () => Array.from({ length: Math.max(1, lineCount) }, (_, index) => String(index + 1)).join('\n'),
    [lineCount],
  );

  useImperativeHandle(ref, () => ({
    getValue: () => textareaRef.current?.value ?? initialValue,
    getLanguage: () => language,
  }), [initialValue, language]);

  const syncValue = (value: string) => {
    const nextLineCount = countLines(value);
    setLineCount((current) => current === nextLineCount ? current : nextLineCount);
    onValueChange(value);
    setPasteError(null);
  };

  const insertText = (value: string) => {
    const textarea = textareaRef.current;
    if (!textarea) return;

    const start = textarea.selectionStart;
    const end = textarea.selectionEnd;
    textarea.setRangeText(value, start, end, 'end');
    syncValue(textarea.value);
    textarea.focus();
  };

  const handlePasteFromClipboard = async () => {
    try {
      if (!navigator.clipboard?.readText) throw new Error('Clipboard unavailable');
      const clipboardText = await navigator.clipboard.readText();
      insertText(clipboardText);
    } catch {
      setPasteError('Clipboard access was blocked. Use Ctrl+V or your device paste option.');
    }
  };

  const handleKeyDown = (event: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if ((event.ctrlKey || event.metaKey) && event.key === 'Enter') {
      event.preventDefault();
      onRequestSend();
      return;
    }

    if (event.key === 'Tab') {
      event.preventDefault();
      insertText('\t');
      return;
    }

    if (event.key === 'Enter' && !event.shiftKey) {
      const textarea = textareaRef.current;
      if (!textarea) return;

      const beforeCursor = textarea.value.slice(0, textarea.selectionStart);
      const currentLine = beforeCursor.slice(beforeCursor.lastIndexOf('\n') + 1);
      const indentation = currentLine.match(/^\s*/)?.[0] ?? '';
      const extraIndent = /[{[(]\s*$/.test(currentLine) ? '\t' : '';
      event.preventDefault();
      insertText(`\n${indentation}${extraIndent}`);
    }
  };

  return (
    <div
      className={`relative overflow-hidden rounded-2xl border border-slate-700 bg-[#151719] text-slate-100 shadow-xl ${
        isFullscreen ? 'fixed inset-3 z-[70] sm:inset-6' : 'w-full'
      }`}
    >
      <div className="flex flex-wrap items-center gap-2 border-b border-white/10 px-3 py-2 text-sm">
        <Code2 className="h-5 w-5 text-sky-300" />
        <span className="font-semibold tracking-[0.18em] text-slate-200">CODE</span>
        <select
          value={language}
          onChange={(event) => setLanguage(event.target.value)}
          className="rounded-md border border-white/10 bg-white/10 px-2 py-1 text-xs text-slate-200 outline-none focus:border-sky-400"
          aria-label="Code language"
        >
          {LANGUAGES.map(([value, label]) => (
            <option key={value} value={value} className="bg-slate-900 text-slate-100">
              {label}
            </option>
          ))}
        </select>
        <div className="ml-auto flex items-center gap-2">
          <button
            type="button"
            onClick={handlePasteFromClipboard}
            className="flex items-center gap-1.5 rounded-lg bg-white/10 px-3 py-1.5 font-medium text-slate-100 transition hover:bg-white/20 active:scale-95"
            title="Paste from clipboard"
          >
            <ClipboardPaste className="h-4 w-4" />
            Paste
          </button>
          <button
            type="button"
            onClick={() => setIsFullscreen((current) => !current)}
            className="rounded-lg p-1.5 text-slate-300 transition hover:bg-white/10 hover:text-white"
            title={isFullscreen ? 'Exit fullscreen' : 'Expand code editor'}
            aria-label={isFullscreen ? 'Exit fullscreen' : 'Expand code editor'}
          >
            {isFullscreen ? <Minimize2 className="h-5 w-5" /> : <Maximize2 className="h-5 w-5" />}
          </button>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1.5 text-slate-300 transition hover:bg-white/10 hover:text-white"
            title="Return to message input"
            aria-label="Return to message input"
          >
            <X className="h-5 w-5" />
          </button>
        </div>
      </div>

      <div className={`flex min-h-[180px] ${isFullscreen ? 'h-[calc(100%-52px)]' : 'h-[min(36vh,320px)]'}`}>
        <textarea
          ref={lineNumberRef}
          value={lineNumbers}
          readOnly
          aria-hidden="true"
          tabIndex={-1}
          className="w-10 shrink-0 resize-none overflow-hidden border-r border-white/10 bg-[#101112] px-2 py-3 text-right font-mono text-xs leading-6 text-slate-500 outline-none"
        />
        <textarea
          ref={textareaRef}
          defaultValue={initialValue}
          onInput={(event) => syncValue(event.currentTarget.value)}
          onKeyDown={handleKeyDown}
          onScroll={(event) => {
            if (lineNumberRef.current) lineNumberRef.current.scrollTop = event.currentTarget.scrollTop;
          }}
          spellCheck={false}
          autoCorrect="off"
          autoCapitalize="off"
          wrap="off"
          className="min-w-0 flex-1 resize-none overflow-auto bg-[#151719] px-3 py-3 font-mono text-sm leading-6 text-slate-100 outline-none placeholder:text-slate-600"
          placeholder="Paste or type code here..."
          aria-label="Code editor"
          autoFocus
        />
      </div>
      <div className="flex min-h-7 items-center justify-between border-t border-white/10 px-3 py-1 text-[11px] text-slate-500">
        <span>{lineCount.toLocaleString()} {lineCount === 1 ? 'line' : 'lines'}</span>
        <span>{pasteError ?? 'Ctrl/Cmd + Enter to send'}</span>
      </div>
    </div>
  );
});

export default CodePasteEditor;
