'use client'

import { useState } from 'react'
import { useRouter } from 'next/navigation'
import { Scale, Loader2 } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Label } from '@/components/ui/label'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'

export default function AceitarTermosForm() {
  const router = useRouter()
  const [accepted, setAccepted] = useState(false)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault()
    if (!accepted) {
      setError('Para continuar, marque que leu e concorda com os termos.')
      return
    }
    setLoading(true)
    setError('')
    const res = await fetch('/api/termos/aceitar', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ accepted: true }),
    })
    if (!res.ok) {
      const data = await res.json().catch(() => ({}))
      setError(data?.error || 'Não foi possível registrar o aceite. Tente novamente.')
      setLoading(false)
      return
    }
    router.replace('/dashboard')
    router.refresh()
  }

  return (
    <div className="min-h-screen flex items-center justify-center px-4" style={{ backgroundColor: '#0a192f' }}>
      <div className="w-full max-w-md">
        <div className="text-center mb-8">
          <span className="inline-flex items-center gap-2">
            <Scale className="h-8 w-8" style={{ color: '#d4af37' }} />
            <span className="text-2xl font-bold text-white tracking-wide">PennaJus</span>
          </span>
        </div>
        <Card className="bg-white/5 border-white/10">
          <CardHeader>
            <CardTitle className="text-white">Antes de começar</CardTitle>
            <CardDescription className="text-gray-400">
              Para usar a PennaJus, leia e aceite os Termos de Uso e a Política de Privacidade.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <form onSubmit={handleSubmit} className="space-y-4">
              <div className="flex items-start gap-3">
                <input
                  id="acceptedTerms"
                  type="checkbox"
                  checked={accepted}
                  onChange={(e) => setAccepted(e.target.checked)}
                  className="mt-1 h-4 w-4 rounded border-white/20 cursor-pointer"
                />
                <Label htmlFor="acceptedTerms" className="text-gray-400 text-sm leading-relaxed cursor-pointer">
                  Li e concordo com os{' '}
                  <a href="/termos" target="_blank" className="underline" style={{ color: '#d4af37' }}>Termos de Uso</a>
                  {' '}e a{' '}
                  <a href="/privacidade" target="_blank" className="underline" style={{ color: '#d4af37' }}>Política de Privacidade</a>.
                </Label>
              </div>
              {error && <p className="text-sm text-red-400">{error}</p>}
              <Button type="submit" disabled={loading} className="w-full gold-btn font-semibold py-5 text-base">
                {loading ? (<><Loader2 className="mr-2 h-4 w-4 animate-spin" />Registrando…</>) : 'Aceitar e continuar'}
              </Button>
            </form>
          </CardContent>
        </Card>
      </div>
    </div>
  )
}
