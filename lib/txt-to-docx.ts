import {
  AlignmentType, BorderStyle, Document, Footer, Header, ImageRun, PageNumber, Packer, Paragraph, TextRun,
} from 'docx'
import { formatAddressLine, formatOwnerLine, type OfficeBranding } from '@/lib/office-branding'

// Converte o texto de uma peça jurídica (TXT da IA) em DOCX legível no Word.
// Opcionalmente embute branding do escritório (logo + cabeçalho + rodapé).
// Fonte Times New Roman 12pt — padrão pra peças forenses.

export async function txtToDocxBuffer(text: string, branding?: OfficeBranding | null): Promise<Buffer> {
  const lines = text.replace(/\r\n/g, '\n').split('\n')

  const paragraphs = lines.map((line) => new Paragraph({
    children: [new TextRun({ text: line, font: 'Times New Roman', size: 24 })],
    spacing: { after: 120 },
  }))

  const color = sanitizeHex(branding?.primaryColorHex) ?? '0a192f'

  const header = branding ? buildHeader(branding, color) : undefined
  const footer = branding ? buildFooter(branding, color) : undefined

  const doc = new Document({
    styles: {
      default: { document: { run: { font: 'Times New Roman', size: 24 } } },
    },
    sections: [{
      headers: header ? { default: header } : undefined,
      footers: footer ? { default: footer } : undefined,
      children: paragraphs,
    }],
  })

  return await Packer.toBuffer(doc)
}

// Troca a extensão de .txt / outras por .docx, mantendo o nome base.
export function toDocxFileName(originalName: string): string {
  const withoutExt = originalName.replace(/\.[^./\\]+$/, '')
  const base = withoutExt || 'peca'
  return `${base}.docx`
}

// Mapeia o mime type da logo para o type esperado pelo ImageRun do docx.
// WebP não é suportado nativamente; cai em png como fallback (o DOCX ainda abre).
function imageTypeForDocx(mime: string): 'png' | 'jpg' | 'gif' | 'bmp' {
  if (mime === 'image/jpeg' || mime === 'image/jpg') return 'jpg'
  if (mime === 'image/gif') return 'gif'
  if (mime === 'image/bmp') return 'bmp'
  return 'png'
}

// Validação do hex pra cor da linha divisória — evita injeção acidental de string estranha.
export function sanitizeHex(input: string | null | undefined): string | null {
  if (!input) return null
  const cleaned = input.trim().replace(/^#/, '')
  if (!/^[0-9a-fA-F]{6}$/.test(cleaned)) return null
  return cleaned.toLowerCase()
}

function buildHeader(b: OfficeBranding, color: string): Header {
  const children: Paragraph[] = []

  if (b.logo) {
    const imgType = imageTypeForDocx(b.logo.mime)
    children.push(new Paragraph({
      alignment: AlignmentType.CENTER,
      children: [new ImageRun({
        type: imgType,
        data: b.logo.buffer,
        transformation: { width: 90, height: 90 },
      })],
      spacing: { after: 80 },
    }))
  }

  children.push(new Paragraph({
    alignment: AlignmentType.CENTER,
    children: [new TextRun({ text: b.displayName, bold: true, size: 26, font: 'Times New Roman' })],
    spacing: { after: 60 },
    border: {
      bottom: { color, size: 8, style: BorderStyle.SINGLE, space: 4 },
    },
  }))

  return new Header({ children })
}

function buildFooter(b: OfficeBranding, color: string): Footer {
  const addressLine = formatAddressLine(b.endereco)
  const ownerLine = formatOwnerLine(b.owner)
  const contactLine = [b.phone, b.endereco?.cnpj ? `CNPJ ${b.endereco.cnpj}` : null].filter(Boolean).join(' · ')

  const children: Paragraph[] = []

  if (ownerLine) {
    children.push(new Paragraph({
      alignment: AlignmentType.CENTER,
      children: [new TextRun({ text: ownerLine, size: 18, font: 'Times New Roman' })],
      border: { top: { color, size: 6, style: BorderStyle.SINGLE, space: 4 } },
      spacing: { after: 40 },
    }))
  }

  if (addressLine) {
    children.push(new Paragraph({
      alignment: AlignmentType.CENTER,
      children: [new TextRun({ text: addressLine, size: 16, color: '555555', font: 'Times New Roman' })],
      spacing: { after: 40 },
    }))
  }

  if (contactLine) {
    children.push(new Paragraph({
      alignment: AlignmentType.CENTER,
      children: [new TextRun({ text: contactLine, size: 16, color: '555555', font: 'Times New Roman' })],
      spacing: { after: 40 },
    }))
  }

  children.push(new Paragraph({
    alignment: AlignmentType.CENTER,
    children: [
      new TextRun({ text: 'Página ', size: 16, color: '888888', font: 'Times New Roman' }),
      new TextRun({ children: [PageNumber.CURRENT], size: 16, color: '888888', font: 'Times New Roman' }),
      new TextRun({ text: ' de ', size: 16, color: '888888', font: 'Times New Roman' }),
      new TextRun({ children: [PageNumber.TOTAL_PAGES], size: 16, color: '888888', font: 'Times New Roman' }),
    ],
  }))

  return new Footer({ children })
}
