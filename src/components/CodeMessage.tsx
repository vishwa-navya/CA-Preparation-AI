import React, { useMemo, useState } from 'react';
import { Check, Clipboard, Code2 } from 'lucide-react';

interface CodeMessageProps {
  code: string;
  language?: string;
  status?: string;
}

const KEYWORDS = new Set([
  'as', 'async', 'await', 'class', 'const', 'def', 'else', 'export', 'from', 'function',
  'if', 'import', 'in', 'interface', 'let', 'new', 'null', 'return', 'SELECT', 'FROM',
  'WHERE', 'while', 'with', 'var', 'const', 'true', 'false', 'None', 'True', 'False',
]);

const languageNames: Record<string, string> = {
  auto: 'Code',
  javascript: 'JavaScript',
  typescript: 'TypeScript',
  python: 'Python',
  json: 'JSON',
  html: 'HTML',
  css: 'CSS',
  sql: 'SQL',
  java: 'Java',
  cpp: 'C/C++',
  bash: 'Bash',
};

const detectLanguage = (code: string, language?: string): string => {
  if (language && language !== 'auto') return language;
  if (/^\s*[<{[]/.test(code) && /["']\w+["']\s*:/.test(code)) return 'json';
  if (/\b(def|elif|self|print)\b/.test(code)) return 'python';
  if (/\b(const|let|function|console\.log)\b/.test(code)) return 'javascript';
  if (/<(!DOCTYPE|html|body|div|script)\b/i.test(code)) return 'html';
  if (/\b(SELECT|INSERT|UPDATE|CREATE TABLE)\b/i.test(code)) return 'sql';
  return 'auto';
};

const tokenClass = (token: string): string => {
  if (/^("|'|`)/.test(token)) return 'text-amber-300';
  if (/^\d/.test(token)) return 'text-cyan-300';
  if (KEYWORDS.has(token)) return 'text-sky-300';
  return 'text-slate-200';
};

const highlightedLine = (line: string, lineIndex: number): React.ReactNode => {
  const parts = line.split(/((?:"(?:\\.|[^"\\])*"|'(?:\\.|[^'\\])*'|`(?:\\.|[^`\\])*`)|\b\d+(?:\.\d+)?\b|\b[A-Za-z_$][\w$]*\b)/g);
  return parts.map((part, index) => {
    if (!part) return null;
    const isToken = /^("|'|`|\d|[A-Za-z_$])/.test(part);
    return isToken ? <span key={`${lineIndex}-${index}`} className={tokenClass(part)}>{part}</span> : part;
  });
};

const CodeMessage = ({ code, language, status }: CodeMessageProps) => {
  const [copied, setCopied] = useState(false);
  const resolvedLanguage = detectLanguage(code, language);
  const lineNumbers = useMemo(
    () => Array.from({ length: Math.max(1, code.split('\n').length) }, (_, index) => String(index + 1)).join('\n'),
    [code],
  );
  const canHighlight = code.length <= 160000;

  const handleCopy = async () => {
    try {
      if (navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(code);
      } else {
        const helper = document.createElement('textarea');
        helper.value = code;
        helper.style.position = 'fixed';
        helper.style.opacity = '0';
        document.body.appendChild(helper);
        helper.select();
        document.execCommand('copy');
        helper.remove();
      }
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1600);
    } catch {
      setCopied(false);
    }
  };

  if (status === 'uploading') {
    return <div className="rounded-xl bg-slate-900 p-4 text-sm text-slate-300">Loading code…</div>;
  }

  if (status === 'error') {
    return <div className="rounded-xl bg-slate-900 p-4 text-sm text-rose-300">This code message could not be loaded.</div>;
  }

  return (
    <div className="w-full overflow-hidden rounded-xl bg-[#17191b] text-slate-100 shadow-inner">
      <div className="flex items-center gap-2 border-b border-white/10 px-3 py-2 text-sm">
        <Code2 className="h-5 w-5 text-slate-100" />
        <span className="font-semibold">{languageNames[resolvedLanguage] ?? 'Code'}</span>
        <button
          type="button"
          onClick={handleCopy}
          className="ml-auto flex items-center gap-1.5 rounded-lg px-2 py-1 text-slate-200 transition hover:bg-white/10"
          title="Copy complete code"
        >
          {copied ? <Check className="h-4 w-4 text-emerald-300" /> : <Clipboard className="h-4 w-4" />}
          {copied ? 'Copied!' : 'Copy'}
        </button>
      </div>
      <div className="max-h-[300px] overflow-auto text-xs leading-6 sm:text-sm">
        <div className="flex min-w-max font-mono">
          <pre className="sticky left-0 z-10 shrink-0 border-r border-white/10 bg-[#111315] px-3 py-3 text-right text-slate-500" aria-hidden="true">{lineNumbers}</pre>
          {canHighlight ? (
            <pre className="m-0 px-3 py-3 text-slate-200">{code.split('\n').map((line, index) => (
              <span key={index} className="block">{line ? highlightedLine(line, index) : '\u00a0'}</span>
            ))}</pre>
          ) : (
            <pre className="m-0 px-3 py-3 text-slate-200">{code}</pre>
          )}
        </div>
      </div>
    </div>
  );
};

export default CodeMessage;
