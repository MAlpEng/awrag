/* Nur fuer die Optik-Abnahme: rendert das echte SidePanel mit Testdaten.
   Wird ausschliesslich mit EXTENSION_PREVIEW=1 gebaut und landet nie im
   ausgelieferten Paket (siehe webpack.config.js). */
import React from 'react';
import browser from 'webextension-polyfill';
import { createRoot } from 'react-dom/client';
import { SidePanel } from '../sidepanel';

const document1 = {
  document_id: 'doc-1',
  document_name: 'Effects of laser peening on the fatigue life of maraging steel',
  filename: 'laser-peening-maraging.pdf',
  matching_chunks: [
    {
      chunk_index: 0,
      content:
        'Laser peening raises the compressive residual stress in the surface layer of maraging steel by up to 320 MPa. The treated specimens show a fatigue life three times that of the untreated reference series under identical loading.',
    },
    {
      chunk_index: 1,
      content:
        'Residual stress depth profiles were measured by X-ray diffraction after each peening pass; the affected depth reached 1.2 mm at a power density of 6 GW/cm².',
    },
  ],
  document_summary:
    'The paper quantifies the effect of laser peening on maraging steel: compressive residual stresses up to 320 MPa in the surface layer and a fatigue life improved by a factor of three.',
  file_size: 2_400_000,
  created_at: '2026-11-04T10:12:00Z',
  project_id: 'proj-1',
  summary_similarity: 0.82,
  metadata: {
    normalized: {
      title: 'Effects of laser peening on the fatigue life of maraging steel',
      authors: ['K. Yamamoto', 'L. Ferreira'],
      year: 2021,
      journal: 'Surface Engineering',
      doi: '10.1016/j.surfcoat.2021.127341',
      tags: ['laser peening', 'maraging steel', 'fatigue'],
    },
  },
};

const document2 = {
  document_id: 'doc-2',
  document_name: 'Residual stress relaxation during thermal ageing',
  filename: 'stress-relaxation.pdf',
  matching_chunks: [
    {
      chunk_index: 0,
      content:
        'Thermal ageing between 180 °C and 240 °C relaxes roughly 40 % of the peening-induced residual stress within the first two hours.',
    },
  ],
  document_summary:
    'Thermal ageing relaxes about 40 % of the peening-induced residual stress in the first two hours.',
  file_size: 980_000,
  created_at: '2026-10-02T08:30:00Z',
  project_id: 'proj-1',
  summary_similarity: 0.71,
  metadata: { normalized: { title: 'Residual stress relaxation during thermal ageing', authors: ['M. Kovács'], year: 2019 } },
};

const document3 = {
  document_id: 'doc-3',
  document_name: 'Surface integrity of shot peened components',
  filename: 'surface-integrity.pdf',
  matching_chunks: [
    { chunk_index: 0, content: 'Shot peening reaches a comparable compressive layer but at a fraction of the treatment depth.' },
  ],
  file_size: 1_500_000,
  created_at: '2026-09-18T12:00:00Z',
  project_id: 'proj-2',
  summary_similarity: 0.64,
  metadata: { normalized: { title: 'Surface integrity of shot peened components', authors: ['A. Rahman'], year: 2020 } },
};

const answer = `Laser peening raises the compressive residual stress in the surface layer of maraging steel by up to **320 MPa** and triples fatigue life [1]. The affected depth reaches 1.2 mm at a power density of 6 GW/cm² [1-2].

Thermal ageing above 180 °C relaxes about 40 % of that stress within two hours [2], so the sequence of peening and ageing matters.

- Peening before ageing: stress partly lost
- Ageing before peening: full effect retained`;

const results = {
  success: true,
  data: {
    query: 'laser peening maraging steel',
    results: [document1, document2, document3],
    result_count: 3,
    total_unique_documents: 3,
  },
};

const emptySession = {
  version: 2,
  expandedDocs: [],
  selectedChunks: [],
  expandedChunks: [],
  expandedSummaries: [],
  manualQuery: '',
  docsOnly: true,
  aiAnswer: '',
  projectSelectorExpanded: true,
  results: null,
};

const fullSession = {
  version: 2,
  expandedDocs: ['doc-1'],
  selectedChunks: [
    ['doc-1', [0, 1]],
    ['doc-2', [0]],
  ],
  expandedChunks: [],
  expandedSummaries: [],
  manualQuery: 'laser peening maraging steel',
  docsOnly: true,
  aiAnswer: answer,
  projectSelectorExpanded: true,
  results,
};

const params = new URLSearchParams(window.location.search);
const theme = params.get('theme') === 'dark' ? 'dark' : 'light';
const rawState = params.get('state') || 'answer';
const scenario = rawState.startsWith('manual') ? rawState.replace('manual-', '') || 'empty' : rawState;
const manualMode = rawState.startsWith('manual');

const session = scenario === 'empty' ? emptySession : scenario === 'results' ? { ...fullSession, aiAnswer: '' } : fullSession;

void (async () => {
  if (scenario === 'empty') {
    // Kein gespeicherter Sitzungszustand: sonst restauriert der Hook die
    // Ergebnisse des vorherigen Tab-Laufs (gleiches storage.local).
    await browser.storage.local.remove('awrag_sidepanel_session');
  } else {
    await browser.storage.local.set({ awrag_sidepanel_session: session });
  }
  await browser.storage.local.set({ 'awrag-theme': theme });
  await browser.storage.local.set({ awrag_query_source_mode: { mode: manualMode ? 'manual_input' : 'ai_assistant' } });

  const container = document.getElementById('root');
  if (!container) return;

  createRoot(container).render(
    <div style={{ width: 500, height: '100vh', margin: '0 auto' }}>
      <SidePanel
        results={scenario === 'empty' ? null : (results as never)}
        isSupportedPlatform
        onInsert={() => {}}
        onClose={() => {}}
        onStartSearch={() => {}}
        onClear={() => {}}
      />
    </div>,
  );
})();
