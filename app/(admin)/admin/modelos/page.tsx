import { redirect } from 'next/navigation'
import { createClient, createServiceClient } from '@/lib/supabase/server'
import { canAccessAdminPanel, isLegalTrainer, LEGAL_AREAS, type LegalArea } from '@/lib/types'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Badge } from '@/components/ui/badge'
import { TrainerUploadForm } from '@/components/trainer/TrainerUploadForm'
import { FileText } from 'lucide-react'

export default async function AdminModelosPage() {
  const supabase = createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) redirect('/login')

  const { data: profile } = await supabase
    .from('profiles')
    .select('*')
    .eq('id', user.id)
    .single()

  if (!profile || !canAccessAdminPanel(profile.role)) {
    redirect('/dashboard')
  }

  const canUpload = isLegalTrainer(profile.role)

  const service = createServiceClient()
  const { data: models } = await service
    .from('training_models')
    .select('id, area_of_law, original_filename, file_size, mime_type, notes, created_at, uploaded_by')
    .order('created_at', { ascending: false })

  const rawModels = (models ?? []) as Array<{
    id: string
    area_of_law: LegalArea
    original_filename: string
    file_size: number
    mime_type: string
    notes: string | null
    created_at: string
    uploaded_by: string
  }>

  // uploaded_by referencia auth.users, não profiles — o join inline do supabase-js não cobre esse caso.
  // Busco os nomes numa segunda query.
  const uploaderIds = Array.from(new Set(rawModels.map((m) => m.uploaded_by)))
  const { data: uploaderProfiles } = uploaderIds.length
    ? await service.from('profiles').select('id, full_name').in('id', uploaderIds)
    : { data: [] as Array<{ id: string; full_name: string | null }> }
  const nameOf = new Map((uploaderProfiles ?? []).map((p) => [p.id, p.full_name ?? '—']))

  const list = rawModels.map((m) => ({ ...m, uploader_name: nameOf.get(m.uploaded_by) ?? '—' }))

  const areaLabel = Object.fromEntries(LEGAL_AREAS.map((a) => [a.slug, a.label])) as Record<LegalArea, string>
  const formatBytes = (n: number) => n < 1024 * 1024 ? `${(n / 1024).toFixed(0)} KB` : `${(n / 1024 / 1024).toFixed(1)} MB`
  const formatDate = (s: string) => new Date(s).toLocaleDateString('pt-BR', { day: '2-digit', month: 'short', year: 'numeric' })

  return (
    <div className="px-4 sm:px-6 lg:px-8 py-8 max-w-5xl mx-auto" style={{ minHeight: '100vh', backgroundColor: '#060f1e' }}>
      <div className="mb-6">
        <h1 className="text-white text-2xl font-bold">Modelos autorais</h1>
        <p className="text-gray-400 text-sm mt-1">
          Peças autorais do Jurista Treinador, por área do direito. Usadas no treinamento da IA do PennaJus.
        </p>
      </div>

      {canUpload && (
        <div className="mb-8">
          <TrainerUploadForm />
        </div>
      )}

      <Card className="border-0" style={{ backgroundColor: '#0d1f38' }}>
        <CardHeader>
          <CardTitle className="text-white text-base">
            Biblioteca ({list.length} {list.length === 1 ? 'modelo' : 'modelos'})
          </CardTitle>
        </CardHeader>
        <CardContent>
          {list.length === 0 ? (
            <p className="text-gray-400 text-sm">Nenhum modelo enviado ainda.</p>
          ) : (
            <div className="space-y-3">
              {list.map((m) => (
                <div key={m.id} className="rounded-lg px-4 py-3" style={{ backgroundColor: '#060f1e' }}>
                  <div className="flex items-start justify-between gap-4">
                    <div className="flex items-start gap-3 min-w-0 flex-1">
                      <FileText className="h-5 w-5 text-gray-500 flex-shrink-0 mt-0.5" />
                      <div className="min-w-0 flex-1">
                        <div className="text-white text-sm font-medium truncate">{m.original_filename}</div>
                        <div className="flex flex-wrap items-center gap-2 mt-1 text-xs text-gray-500">
                          <Badge variant="outline" className="border-white/10 text-gray-300">
                            {areaLabel[m.area_of_law] ?? m.area_of_law}
                          </Badge>
                          <span>{formatBytes(m.file_size)}</span>
                          <span>·</span>
                          <span>{formatDate(m.created_at)}</span>
                          <span>·</span>
                          <span>{m.uploader_name}</span>
                        </div>
                        {m.notes && <p className="text-gray-400 text-sm mt-2">{m.notes}</p>}
                      </div>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  )
}
