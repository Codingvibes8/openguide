import type { ComponentChildren } from "preact";

/**
 * Tiny safe Markdown renderer: paragraphs, line breaks, **bold**, and `code`.
 * Everything is rendered as text nodes through Preact — never innerHTML.
 */
function Inline({ text }: { text: string }) {
  const parts = text.split(/(\*\*[^*]+\*\*|`[^`]+`)/g);
  return (
    <>
      {parts.map((part) => {
        if (part.startsWith("**") && part.endsWith("**") && part.length > 4) {
          return <strong>{part.slice(2, -2)}</strong>;
        }
        if (part.startsWith("`") && part.endsWith("`") && part.length > 2) {
          return <code>{part.slice(1, -1)}</code>;
        }
        return part;
      })}
    </>
  );
}

export function Markdown({ text, inline = false }: { text: string; inline?: boolean }): ComponentChildren {
  const trimmed = (text ?? "").trim();
  if (!trimmed) return null;
  if (inline) {
    const lines = trimmed.split(/\n+/);
    return (
      <>
        {lines.map((line, index) => (
          <>
            {index > 0 ? <br /> : null}
            <Inline text={line} />
          </>
        ))}
      </>
    );
  }
  const blocks = trimmed.split(/\n{2,}/);
  return (
    <>
      {blocks.map((block) => (
        <p>
          {block.split("\n").map((line, index) => (
            <>
              {index > 0 ? <br /> : null}
              <Inline text={line} />
            </>
          ))}
        </p>
      ))}
    </>
  );
}
