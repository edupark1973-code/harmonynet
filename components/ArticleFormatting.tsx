'use client';

import { RefObject } from 'react';

type Props = {
  content: string;
  setContent: (content: string) => void;
  textareaRef: RefObject<HTMLTextAreaElement | null>;
};

export default function ArticleFormatting({ content, setContent, textareaRef }: Props) {
  function format(open: string, close: string) {
    const textarea = textareaRef.current;
    if (!textarea) return;
    const start = textarea.selectionStart;
    const end = textarea.selectionEnd;
    if (start === end) {
      textarea.focus();
      return;
    }
    const selected = content.slice(start, end);
    const formatted = selected.split(/(\n\s*\n|\[사진\d+\])/g)
      .map((part) => !part.trim() || /^\[사진\d+\]$/.test(part) ? part : open + part + close)
      .join('');
    setContent(content.slice(0, start) + formatted + content.slice(end));
    requestAnimationFrame(() => {
      textarea.focus();
      textarea.setSelectionRange(start, start + formatted.length);
    });
  }

  return (
    <div className="mb-2">
      <div className="flex flex-wrap gap-2" aria-label="본문 글자 서식">
        <button type="button" onMouseDown={(event) => event.preventDefault()} onClick={() => format('[굵게]', '[/굵게]')} className="rounded border border-neutral-300 px-3 py-1.5 text-sm font-bold hover:bg-neutral-100">굵게</button>
        <button type="button" onMouseDown={(event) => event.preventDefault()} onClick={() => format('[큰글]', '[/큰글]')} className="rounded border border-neutral-300 px-3 py-1.5 text-sm font-semibold hover:bg-neutral-100">글자 크게</button>
      </div>
      <p className="mt-1 text-xs leading-5 text-neutral-500">본문에서 글자를 선택한 뒤 버튼을 누르세요. 표시되는 서식 표시는 기사에 적용됩니다.</p>
    </div>
  );
}
