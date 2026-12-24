# Eval-Vertrag (Golden Set + A/B-Lauf)

Stand: 17.12.2026. Dieser Ordner ist der verbindliche Vertrag, gegen den Golden Set,
Bootstrapping und Runner gebaut werden. Wer eine dieser drei Dateien ändert, ändert den Vertrag
und muss die anderen Karten informieren.

Quelle der Entscheidungen: `plans/retrieval-eval-golden-set.md` (Abschnitte 2, 2.1a, 2b, 3, 4).

---

## 1. Die Frage, die das Set beantwortet

> Bringt Änderung X an der Suche auf **unserem** Korpus mehr richtige Dokumente in die Top 8 als
> der Stand von heute?

Es beantwortet nicht, ob wir State of the Art sind. 50 Fragen belegen eine Richtung, keine
Signifikanz.

---

## 2. Zwei Korpora A und B

Der Schalter `CONTEXTUAL_CHUNKS` ist ein **Ingest**-Schalter, kein Query-Schalter: er wird beim
Anlegen des Chunks gelesen (`src/lib/services/upload-processor.ts:301`) und der Worker bettet
`context_prefix + "\n\n" + content` ein (`scripts/embedding-worker-shared.ts:43-44`). Zur Query-Zeit
gibt es nichts zu schalten. Ein A/B „gleiche Frage, Flag an/aus" ist deshalb nur mit zwei getrennten
Korpora möglich.

| Korpus | Projekte | `CONTEXTUAL_CHUNKS` | Rolle |
|---|---|---|---|
| **A** | `eval-a-<feld>` | aus (`false`) | der ausgelieferte Stand |
| **B** | `eval-b-<feld>` | an (`true`) | derselbe Korpus mit Kontext-Präfix im Embedding |

Fünf Felder, identische Projektnamen in A und B, nur das Präfix `eval-a-` / `eval-b-` unterscheidet
sie: MaterialScience, CFD, Energy Systems, AI & RAG Papers, PsychologyCognitiveUX. Die exakten
Slugs stehen in `config.json` unter `corpora.<A|B>.projects`.

Bedingungen, sonst ist der Vergleich wertlos:

1. **Identische Quelle.** Dieselben PDFs, dieselbe Extraktion, derselbe Chunker. Kontrolle: die
   Chunk-Zahl je Dokument muss in A und B paarweise gleich sein. Abweichende Dokumente werden aus
   dem Vergleich ausgeschlossen und benannt.
2. **Nur der Vektor unterscheidet sich.** Der gespeicherte `content` bleibt in beiden Korpora
   unverändert (Zusage des Codes, `upload-processor.ts:298-308`).
3. **Kein Label enthält eine `document_id`.** Siehe Abschnitt 3.

---

## 3. Labelschema

Eine Zeile pro Frage in `golden-v*.jsonl`, zehn Pflichtfelder, formal geprüft durch
`labels.schema.json`:

| Feld | Typ | Bedeutung |
|---|---|---|
| `id` | string `q-NNN` | stabile, eindeutige Frage-ID |
| `field` | string | Feld/Korpusbereich der Frage |
| `query` | string | die Frage wortgleich, inklusive Tippfehler und Anführungszeichen |
| `lang` | `de` \| `en` | Sprachzweig (Stemming) |
| `type` | `single_fact` \| `synthesis` \| `cross_project` \| `no_answer` | Fehlermodus, den die Frage trifft |
| `doc_keys` | string[] | normalisierter Titel + Feld je erwartetem Dokument; leer nur bei `no_answer: true` |
| `no_answer` | boolean | true = der Korpus beantwortet die Frage nicht |
| `source` | `prod_log` \| `corpus` \| `Task-Historie` | Herkunft der Frage |
| `note` | string | ein Satz Begründung, warum genau diese Dokumente |
| `holdout` | boolean | true = beim Entwickeln nicht ansehen |
| `resume_trap` | boolean, optional | true = Lebenslauf-Falle (nur Golden Set echter Korpus) |
| `refusal_guard` | boolean, optional | true = beantwortbar, Schweigen wäre ein Fehler |

**Labels referenzieren `doc_key`, nicht `document_id`.** Chunk- und Dokument-IDs veralten bei jedem
Re-Chunking, Neu-Upload und in jedem der beiden Korpora unterschiedlich; ein Titelschlüssel hält und
wird vom Runner je Korpus in die dortige `document_id` aufgelöst. Labels ohne Auflösung werden als
`invalid` markiert, nicht als Fehlschlag gezählt.

Labelregeln:

- `doc_keys` enthält nur Dokumente, die die Frage **wirklich** beantworten. „Thematisch verwandt"
  reicht nicht.
- Ein Dokument, das nur den Suchbegriff enthält, ist kein Treffer (die pymupdf-Referenzlisten sind
  genau dieser Köder).
- `no_answer: true` nur, wenn im gesamten Korpus nichts Passendes liegt, geprüft per Volltext über
  `document_summary` und `document_chunks.content`.
- Jede Zeile braucht `note`. Ohne Notiz ist das Label in drei Monaten wertlos.

Verteilung: 50 Fragen, davon 15 Holdout. Zehn Fragen deutsch, vier `no_answer`, mindestens eine
Frage je Feld.

---

## 4. Vier Zellen

| Zelle | Korpus | `RERANK_ENABLED` | Aussage |
|---|---|---|---|
| A0 | A | 0 | ausgelieferter Stand ohne Rerank |
| A1 | A | 1 | heutiger Produktivpfad |
| B0 | B | 0 | Kontext-Präfix ohne Rerank |
| B1 | B | 1 | Kontext-Präfix mit Rerank |

Der eigentliche Auftrag ist A gegen B. A0 gegen A1 beantwortet nebenbei, ob der Rerank überhaupt
etwas trägt. Jede Zelle läuft mit `repeats = 3`; der Reranker schwankt gemessen bis 0,1 zwischen
Läufen, berichtet wird der Median je Frage, die Streuung wird mitgeloggt.

Parameter, gepinnt in `config.json` unter `params`:

| Parameter | Wert | Herkunft |
|---|---|---|
| `limit` | 8 | die Extension fragt mit 8; `route.ts:39` default 10, hier bewusst 8 |
| `candidate_limit` | 30 | Kandidaten vor dem Rerank, `route.ts:693` deckelt bei 100 |
| `threshold` | 0.5 | Client-Schwelle, `route.ts:615-619` |
| `min_doc_score` | 0.01 | Auswahlfilter, `route.ts:868-892` |
| `rerank_min_score` | 0.05 | absolute Untergrenze (`RERANK_MIN_SCORE`) |
| `rerank_relative_min_ratio` | 0.25 | Anteil des Top-Scores (`RERANK_RELATIVE_MIN_RATIO`) |
| `repeats` | 3 | Modellrauschen |
| `summary_threshold` | 0.3 | Stage-2-Schwelle im Brain-Fehlerfall |

Zusätzlich fest im Suchpfad, aber nicht in `config.json`, weil es Code ist:
`CANDIDATE_CHUNKS_PER_DOCUMENT = 3` (`route.ts:20`).

Der Runner fährt seit v2 (`schema_version: 2`) denselben Pfad wie die Extension inklusive
Query-Understanding: Brain-Aufruf an `ragbox-query-understand`, alle `semantic_queries` plus HyDE
eingebettet, Stage 1 je Embedding, `keyword_query`/`keyword_terms` aus dem Brain an Stage 2,
Latenz je Stufe (`embed_ms`, `stage1_ms`, `stage2_ms`, `rerank_ms`, `total_ms`). `--brain on` ist
der Default; `--brain off` bildet den v1-Pfad (Vergleichslauf) nach. Jede Frage trägt ihren
Brain-Status im JSON (`brain.used`, `brain.error`), damit ein stiller Fallback nicht als normale
Messung durchgeht.

---

## 5. Drei Kennzahlen

Mehr nicht. Alles andere ist Diagnose.

| Kennzahl | Definition | Frage dahinter |
|---|---|---|
| `recall_at_8` | Mittel von `\|erwartet ∩ Top-8\| / \|erwartet\|` | Kommt das richtige Dokument überhaupt in den Kontext? |
| `mrr_at_8` | Mittel von `1/Rang` des ersten erwarteten Dokuments, 0 wenn keins in den Top 8 | Steht es vorne? |
| `no_answer_accuracy` | Anteil der `no_answer`-Fragen, die 0 Dokumente liefern | Schweigt das System, statt zu raten? |

Sekundär, nur zur Diagnose, kein Gate: Median-Rang, Anzahl Dokumente nach dem Auswahlfilter,
Verteilung der `rerank_score`.

---

## 6. Regeln, die den Wert erhalten

1. **Holdout: 15 von 50 Fragen** werden beim Entwickeln nicht angesehen. Sonst optimiert man auf den
   Test und wundert sich, warum der Nutzer nichts merkt.
2. **Freeze.** `golden-v1.jsonl` wird nach Abnahme nicht mehr editiert. Änderungen nur als
   `golden-v2.jsonl` mit Begründung hier; alte Ergebnisse bleiben für ihre Version gültig.
3. **Keine Retrieval-Änderung ohne Vorher/Nachher.** Jede Karte, die `route.ts`, die RPCs oder den
   Rerank anfasst, liefert zwei Zahlen mit.
4. **Gepaart auswerten.** Dieselben Fragen vorher und nachher: McNemar auf Treffer/kein-Treffer,
   plus Bootstrap-CI (10 000 Resamples) für die Differenz von Recall@8 und MRR@8.
5. **Differenz unter 10 Prozentpunkten heißt nicht unterscheidbar**, nicht „verbessert". Ein
   negatives Ergebnis (B schlechter) wird genauso berichtet.
6. **Fingerabdruck je Lauf.** `count(documents)`, `count(document_chunks)`, `max(created_at)`,
   Summe der Präfixe. Ein Vergleich gilt nur zwischen gleichen Korpora.
7. **Kein Golden Set aus dem Log allein.** Die Log-Queries sind zu wenige und zu einseitig; der Rest
   kommt aus dem Korpus, ehrlich als `source: "corpus"` markiert.

---

## 7. Antwort-Test (Antwort statt Treffer)

`run_eval.py` misst, ob das richtige **Dokument** gefunden wird. `run_answer_eval.py` misst die
**Antwort**: Kontext wörtlich wie `RAGBoxAPI.formatContext` aus dem echten `/api/v1/search`,
dann `POST /functions/v1/ragbox-extension-answer` wie die Extension, danach die Regeln aus
`answer-rubric.md` / `answer-checks.json`.

**Faithfulness ist hier im RAGAS-Sinn definiert**, nicht im DeepEval-Sinn: ein Claim gilt nur
dann als belegt, wenn er **aus dem gelieferten Kontext inferierbar** ist. „Widerspricht dem
Kontext nicht" reicht nicht, und Weltwissen ist keine Quelle. Die drei deterministischen Regeln
(Zahlenbindung, Belegpflicht, Zitatpflicht) sind citation accuracy und kommen ohne Modell aus;
`answer_relevancy` kommt vom gepinnten Judge (`judge-v1`, Modell und Temperatur stehen im
Ergebnis-JSON). Human-Kalibrierung ist offen: `--labels-out` schreibt den Bogen,
`--agreement` rechnet Übereinstimmung und κ, sobald Human-Werte eingetragen sind.

Ablauf: `--dump-search` (Suchen cachen) → Lauf (Antworten + Urteile) → `--recheck` /
`--rejudge` für Regel- und Judge-Korrekturen auf denselben Antworten. `--self-test` läuft ohne
Netz; eine saubere Fixture-Antwort muss durchgehen, eine mit erfundener Zahl muss genau diese
Zahl als Fehler zeigen.

---

## 8. Abgrenzung

Kein Code-Umbau unter `src/`, keine Migration, keine DB-Schreibzugriffe, kein Deploy. Der Runner
liest nur. Kein Cross-Encoder-Tuning, kein Modellwechsel: erst messen.

Dateien in diesem Ordner:

```
evals/
  README.md                  # dieser Vertrag
  config.json                # Korpora, Zellen, Parameter, Kennzahlen
  labels.schema.json         # JSON-Schema fuer golden-v*.jsonl
  golden-v1.jsonl            # 50 Fragen auf den Spiegel-Korpora A/B
  sources.json               # 96 Quellen des Spiegel-Korpus
  golden-real-v1.jsonl       # 30 Fragen auf dem echten Konto (inkl. 8 Lebenslauf-Fallen)
  golden-real-v1.README.md   # Verteilung, Fallen, zweiter Labeler, Grenzen
  real-corpus.json           # 188 Dokumente des echten Korpus ohne die 139 Lebenslaeufe
  golden-real-v1.agreement.json  # zweiter Label-Durchgang, 10 Fragen
  validate_golden.py         # Schema + Manifest, --corpus mirror|real, --self-test
  label_agreement.py         # Cohen's kappa des zweiten Durchgangs
  run_eval.py                # Runner (liest nur)
  run_answer_eval.py         # Antwort-Test ueber die Extension-Antwortfunktion, --self-test
  answer-rubric.md           # Pruefregeln in Prosa, Zielwerte
  answer-checks.json         # dieselben Regeln maschinenlesbar (answer-checks-v1)
  report-answer-v1.md        # Ergebnisse des Antwort-Tests, inkl. schlechteste Antworten
  results/answer-v1.json     # Antworten + Urteile + Latenzen je Frage
  results/answer-search-v1.json  # Such-Cache (Top-8 mit Chunk-Texten) fuer den Antwort-Test
  results/answer-human-labels.csv # Bogen fuer die Judge-Kalibrierung (Human-Werte offen)
  diff_eval.py               # Vergleich zweier Laeufe
```
