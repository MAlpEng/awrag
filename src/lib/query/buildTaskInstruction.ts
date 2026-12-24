import type { InstructionType } from '@/lib/rag/query-understand';

export function buildTaskInstruction(instructions: InstructionType[]): string {
  if (!instructions || instructions.length === 0) return '';

  if (instructions.includes('summarize') && instructions.includes('compare')) {
    return 'Summarize each of the provided documents individually, then provide a brief comparative overview highlighting similarities and differences.';
  }
  if (instructions.includes('summarize')) {
    return 'Summarize ALL of the provided documents. Cover the key findings, themes, and conclusions from each document.';
  }
  if (instructions.includes('compare')) {
    return 'Compare the provided documents. Identify similarities, differences, and contrasting findings in a structured way.';
  }
  if (instructions.includes('build_plan')) {
    return 'Build a structured plan or roadmap based on the content of the provided documents.';
  }
  if (instructions.includes('extract_facts')) {
    return 'Extract and list the key facts, figures, and data points from the provided documents.';
  }
  if (instructions.includes('critique')) {
    return 'Critically assess the provided documents. Identify strengths, weaknesses, and any gaps or contradictions.';
  }
  if (instructions.includes('explain')) {
    return 'Explain the content of the provided documents clearly and in plain language.';
  }
  if (instructions.includes('find_evidence')) {
    return 'Find and list all evidence, examples, and supporting data points from the provided documents relevant to the user\'s question.';
  }
  if (instructions.includes('translate')) {
    return 'Translate the content of the provided documents as requested.';
  }
  if (instructions.includes('generate_questions')) {
    return 'Generate relevant questions based on the content of the provided documents.';
  }
  if (instructions.includes('identify_key_points')) {
    return 'Identify and list the key points from the provided documents.';
  }

  // Default: no special instruction, LLM answers freely from context
  return '';
}