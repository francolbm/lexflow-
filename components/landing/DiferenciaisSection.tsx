import { Scale, UserCheck, FileText, ShieldCheck } from 'lucide-react'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { DIFERENCIAIS_CARDS } from '@/lib/landing-copy'

const ICONS = [Scale, UserCheck, FileText, ShieldCheck] as const

export default function DiferenciaisSection() {
  return (
    <section
      id="diferenciais"
      className="py-20 px-4 sm:px-6 lg:px-8"
      style={{ backgroundColor: '#0d1f38' }}
    >
      <div className="max-w-7xl mx-auto">
        <div className="text-center mb-14">
          <h2 className="text-3xl font-bold text-white mb-4">
            Por que o <span style={{ color: '#d4af37' }}>Pennajus</span> é diferente
          </h2>
          <p className="text-gray-400 max-w-xl mx-auto">
            Quatro diferenciais que não cabem num prompt de ChatGPT.
          </p>
        </div>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-8">
          {DIFERENCIAIS_CARDS.map((card, i) => {
            const Icon = ICONS[i] ?? Scale
            return (
              <Card key={card.title} className="border-0" style={{ backgroundColor: '#112240' }}>
                <CardHeader>
                  <div
                    className="w-14 h-14 rounded-full flex items-center justify-center mb-4"
                    style={{ backgroundColor: '#d4af3720' }}
                  >
                    <Icon className="h-7 w-7" style={{ color: '#d4af37' }} />
                  </div>
                  <CardTitle className="text-white text-xl">{card.title}</CardTitle>
                </CardHeader>
                <CardContent>
                  <p className="text-gray-400 leading-relaxed">{card.body}</p>
                </CardContent>
              </Card>
            )
          })}
        </div>
      </div>
    </section>
  )
}
