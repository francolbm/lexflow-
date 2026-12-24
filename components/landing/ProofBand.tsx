import { Scale, FileCheck2, Server } from 'lucide-react'
import { PROOF_ITEMS } from '@/lib/landing-copy'

const ICONS = [Scale, FileCheck2, Server] as const

export default function ProofBand() {
  return (
    <section className="py-8 sm:py-10 px-4 sm:px-6 lg:px-8" style={{ backgroundColor: '#0d1f38' }}>
      <div className="max-w-6xl mx-auto grid grid-cols-1 md:grid-cols-3 gap-6 md:gap-4 md:divide-x md:divide-white/10">
        {PROOF_ITEMS.map((item, i) => {
          const Icon = ICONS[i] ?? Scale
          return (
            <div key={item.title} className="flex flex-col items-center text-center px-4 md:px-6">
              <Icon className="h-6 w-6 mb-2" style={{ color: '#d4af37' }} />
              <p className="text-sm font-semibold mb-1" style={{ color: '#f4ecd8' }}>{item.title}</p>
              <p className="text-xs text-gray-400 leading-relaxed">{item.detail}</p>
            </div>
          )
        })}
      </div>
    </section>
  )
}
