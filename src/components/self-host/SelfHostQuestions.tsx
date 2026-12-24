import type { ReactNode } from "react";

/* Fragen, die vor dem Start kommen. Jede Antwort ist durch
   docs/self-host/README.md (bzw. TROUBLESHOOTING.md beim letzten Eintrag)
   gedeckt — keine Zahl ohne Deckung. Die Bibliotheksgroesse steht deshalb
   bewusst ohne Zahl da. */

type Entry = {
  id: string;
  q: string;
  a: ReactNode;
};

const groups: { id: string; eyebrow: string; entries: Entry[] }[] = [
  {
    id: "hardware-and-keys",
    eyebrow: "Hardware and keys",
    entries: [
      {
        id: "qa-hardware",
        q: "Which hardware do I need?",
        a: (
          <>
            2 CPU cores, 8 GB of RAM and 25 GB of disk. Postgres, the app, the gateway and
            the local embedding model all run on that one machine.
          </>
        ),
      },
      {
        id: "qa-vps",
        q: "Does it run on a small VPS?",
        a: (
          <>
            Yes. The smallest machine we run it on ourselves is a two-core host with 8 GB:
            one host, one Postgres, named volumes.
          </>
        ),
      },
      {
        id: "qa-gpu",
        q: "Do I need a GPU?",
        a: (
          <>
            No. Embeddings run on the CPU with{" "}
            <code className="qa-code">paraphrase-multilingual-mpnet-base-v2</code>, 768
            dimensions, no external calls. A GPU path exists in the code, but it is not part
            of the compose file.
          </>
        ),
      },
      {
        id: "qa-api-key",
        q: "Do I need an API key from outside?",
        a: (
          <>
            Not to search. <code className="qa-code">EMBEDDING_PROVIDER=local</code> is the
            default and never calls out; <code className="qa-code">openai</code> and{" "}
            <code className="qa-code">nebius</code> are optional. A chat-model key is optional
            as well: without it retrieval still works, but query understanding and generated
            answers fall back to the plain retrieval path.
          </>
        ),
      },
      {
        id: "qa-what-to-bring",
        q: "What do I have to bring?",
        a: (
          <>
            Docker Engine 24+ with Compose v2 on a Linux x86_64 host. Postgres with{" "}
            <code className="qa-code">pgvector</code> comes with the stack. If other people
            should reach the instance, bring a domain plus a reverse proxy with TLS,
            everything binds <code className="qa-code">127.0.0.1</code>.
          </>
        ),
      },
    ],
  },
  {
    id: "data-and-limits",
    eyebrow: "Running it, and your limits",
    entries: [
      {
        id: "qa-documents",
        q: "What happens to my documents?",
        a: (
          <>
            Uploaded files stay on your storage volume, their chunks and vectors stay in your
            database. In the default setup the text never leaves the host; outbound calls go
            only to the model endpoint you configure yourself.
          </>
        ),
      },
      {
        id: "qa-library-size",
        q: "How large can the library get?",
        a: (
          <>
            We have no measured figure for library size and will not invent one. The 8 GB
            machine carries small to medium corpora. Beyond that the lever is more RAM and a
            bigger box, not a different architecture. The stack is single-host and stays
            single-host.
          </>
        ),
      },
      {
        id: "qa-first-build",
        q: "How long until it runs?",
        a: (
          <>
            Five to ten minutes for the first build on a normal connection: npm install, the
            Next.js build and the Python wheels. Migrations run in a one-shot container before
            the app starts, so there is no manual schema step.
          </>
        ),
      },
      {
        id: "qa-offline",
        q: "Can I run it without internet?",
        a: (
          <>
            On the default path, yes: embeddings are computed locally. External providers need
            network. The first build needs outbound HTTPS once, for base images, npm, PyPI and
            the model weights.
          </>
        ),
      },
      {
        id: "qa-problems",
        q: "What do I do when something breaks?",
        a: (
          <>
            Read{" "}
            <a
              className="qa-link"
              href="https://github.com/MAlpEng/awrag/blob/main/docs/self-host/TROUBLESHOOTING.md"
              target="_blank"
              rel="noopener noreferrer"
            >
              TROUBLESHOOTING.md
            </a>{" "}
            first. It covers the five failures that actually happen on a first start.
            Everything else goes into the public issue tracker, best effort, without a
            response time.
          </>
        ),
      },
    ],
  },
];

export function SelfHostQuestions() {
  return (
    <section id="questions" className="mb-12" aria-labelledby="questions-title">
      <h2 id="questions-title" className="t-section mb-2">
        Questions before you start
      </h2>
      <p className="t-lead mb-8 max-w-[62ch]">
        The things people ask before the first <code className="qa-code">docker compose up</code>.
        Every answer is taken from the self-hosting guide; where a measured number does not
        exist, the answer says so instead of guessing.
      </p>

      <div className="grid grid-cols-1 items-start gap-x-[var(--grid-gap)] gap-y-10 lg:grid-cols-2">
        {groups.map((group) => (
          <div key={group.id}>
            <div className="mb-4 flex items-baseline gap-3 border-b border-[var(--card-hair)] pb-3">
              <h3 className="t-label text-[var(--ink)]">{group.eyebrow}</h3>
            </div>
            <div className="space-y-[var(--grid-gap)]">
              {group.entries.map((entry) => (
                <details
                  key={entry.id}
                  id={entry.id}
                  className="qa-card qa-fold rounded-surface border border-[var(--card-edge)] bg-[var(--card)] [box-shadow:var(--inner),var(--shadow-s)]"
                >
                  <summary className="qa-summary">
                    <h4 className="qa-q">{entry.q}</h4>
                    <span className="qa-chev" aria-hidden="true" />
                  </summary>
                  <div className="qa-body">
                    <p className="qa-a">{entry.a}</p>
                  </div>
                </details>
              ))}
            </div>
          </div>
        ))}
      </div>

      <p className="qa-foot mt-8 max-w-[80ch]">
        Source for every answer:{" "}
        <a
          className="qa-link"
          href="https://github.com/MAlpEng/awrag/blob/main/docs/self-host/README.md"
          target="_blank"
          rel="noopener noreferrer"
        >
          docs/self-host/README.md
        </a>{" "}
        and{" "}
        <a
          className="qa-link"
          href="https://github.com/MAlpEng/awrag/blob/main/docs/self-host/TROUBLESHOOTING.md"
          target="_blank"
          rel="noopener noreferrer"
        >
          TROUBLESHOOTING.md
        </a>{" "}
        in the repository. If a line here and a line there disagree, the repository wins.
      </p>
    </section>
  );
}
