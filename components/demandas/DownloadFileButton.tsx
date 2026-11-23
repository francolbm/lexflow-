import { Download } from 'lucide-react'
import { buttonVariants } from '@/components/ui/button'

// Link para /api/demandas/arquivo/[id]: o servidor confere o acesso e redireciona para um link assinado de 60 s.
export function DownloadFileButton({ fileId }: { fileId: string }) {
  return (
    <a
      href={`/api/demandas/arquivo/${fileId}`} data-download-file={fileId}
      className={buttonVariants({ variant: 'ghost', size: 'sm', className: 'ml-auto gap-1 text-xs text-gray-400 hover:text-white' })}
    >
      <Download className="h-3.5 w-3.5" />Baixar
    </a>
  )
}
