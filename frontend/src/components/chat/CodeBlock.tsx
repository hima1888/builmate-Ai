import { Check, Copy } from "lucide-react";
import { isValidElement, useRef, useState, type ComponentProps } from "react";

/** Replaces Markdown <pre> with a framed block showing the language and a copy button. */
export function CodeBlock({ children, ...rest }: ComponentProps<"pre">) {
  const ref = useRef<HTMLPreElement>(null);
  const [copied, setCopied] = useState(false);

  let lang = "code";
  if (isValidElement<{ className?: string }>(children)) {
    const m = /language-([\w-]+)/.exec(children.props.className ?? "");
    if (m) lang = m[1];
  }

  return (
    <div className="overflow-hidden rounded-xl border border-code-border bg-code-bg text-[#e6e9ef]">
      <div className="flex items-center justify-between border-b border-code-border bg-code-bar px-4 py-1.5 text-xs text-[#8a93a8]">
        <span className="font-mono">{lang}</span>
        <button
          onClick={async () => {
            await navigator.clipboard.writeText(ref.current?.innerText ?? "");
            setCopied(true);
            setTimeout(() => setCopied(false), 1500);
          }}
          className="flex items-center gap-1.5 rounded px-1.5 py-0.5 transition hover:text-white"
        >
          {copied ? <Check className="size-3.5" /> : <Copy className="size-3.5" />}
          {copied ? "Copied" : "Copy"}
        </button>
      </div>
      <pre ref={ref} {...rest} className="overflow-x-auto p-4 font-mono text-[13px] leading-6">
        {children}
      </pre>
    </div>
  );
}
