import { readFile } from "node:fs/promises";
import Link from "next/link";
import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";

/** PRIVACY.md or TERMS.md as a page, so the app and the repository always say the same thing. Read while building. */
export async function LegalDoc({ file }: { file: "PRIVACY.md" | "TERMS.md" }) {
  const text = await readFile(`docs/${file}`, "utf8");
  return (
    <main className="mx-auto max-w-2xl px-5 py-6">
      <Link href="/" className="inline-flex min-h-11 items-center text-sm text-accent hover:underline">Back to Atlas</Link>
      <article className="prose mt-2">
        <ReactMarkdown remarkPlugins={[remarkGfm]} components={{ table: (p) => <div className="overflow-x-auto"><table>{p.children}</table></div> }}>{text}</ReactMarkdown>
      </article>
    </main>
  );
}
