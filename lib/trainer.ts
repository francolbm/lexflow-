// Constantes e tipos do Jurista Treinador (Task #24).

export const TRAINING_MODELS_BUCKET = 'training-models'

// Veredito dado pelo Jurista Treinador a uma versão de peça.
export type TrainingVerdict = 'approved' | 'rejected' | 'needs_adjustment'

export const TRAINING_VERDICTS: TrainingVerdict[] = ['approved', 'rejected', 'needs_adjustment']

export const TRAINING_VERDICT_LABELS: Record<TrainingVerdict, string> = {
  approved: 'Aprovado',
  rejected: 'Rejeitado',
  needs_adjustment: 'Precisa Ajuste',
}

// Mimes aceitos nos modelos autorais.
export const TRAINING_MODEL_MIMES = [
  'application/pdf',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
] as const
export type TrainingModelMime = typeof TRAINING_MODEL_MIMES[number]

export const TRAINING_MODEL_EXT: Record<TrainingModelMime, 'pdf' | 'docx'> = {
  'application/pdf': 'pdf',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document': 'docx',
}

export const TRAINING_MODEL_MAX_BYTES = 10 * 1024 * 1024 // 10 MB

export function trainingModelPath(modelId: string, ext: 'pdf' | 'docx'): string {
  return `${modelId}.${ext}`
}

// Detecta o tipo real do arquivo pelos primeiros bytes.
// PDF: "%PDF-" (25 50 44 46 2D).
// DOCX: ZIP container (PK\x03\x04).
export function detectTrainingModelMime(bytes: Uint8Array): TrainingModelMime | null {
  if (bytes.length >= 5 && bytes[0] === 0x25 && bytes[1] === 0x50 && bytes[2] === 0x44 && bytes[3] === 0x46 && bytes[4] === 0x2d) {
    return 'application/pdf'
  }
  if (bytes.length >= 4 && bytes[0] === 0x50 && bytes[1] === 0x4b && bytes[2] === 0x03 && bytes[3] === 0x04) {
    return 'application/vnd.openxmlformats-officedocument.wordprocessingml.document'
  }
  return null
}
