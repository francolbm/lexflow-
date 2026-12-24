import { Scale, FileCheck2, Server } from 'lucide-react'
import { PROOF_ITEMS } from '@/lib/landing-copy'

const ICONS = [Scale, FileCheck2, Server] as const

export default function ProofBand() {
  return (
    <section
      className="py-10 px-4 sm:px-6 lg:px-8 border-y"
      style={{ backgroundColor: '#0d1f38', borderColor: 'rgba(212,175,55,0.18)' }}
    >
      <div className="max-w-6xl mx-auto grid grid-cols-1 md:grid-cols-3 gap-8 md:gap-4">
        {PROOF_ITEMS.map((item, i) => {
          const Icon = ICONS[i] ?? Scale
          return (
            <div
              key={item.title}
              className="flex flex-col items-center text-center px-4 md:px-6 md:border-r md:last:border-r-0"
              style={{ borderColor: 'rgba(255,255,255,0.08)' }}
            >
              <Icon className="h-7 w-7 mb-3" style={{ color: '#d4af37' }} />
              <p className="font-bold text-base mb-1" style={{ color: '#f4ecd8' }}>{item.title}</p>
              <p className="text-sm text-gray-400 leading-relaxed">{item.detail}</p>
            </div>
          )
        })}
      </div>
    </section>
  )
}
