import Link from 'next/link'
import { ArrowRight } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { APRENDIZADO_COPY } from '@/lib/landing-copy'

export default function AprendizadoSection() {
  return (
    <section
      id="aprendizado"
      className="py-16 sm:py-20 px-4 sm:px-6 lg:px-8"
      style={{ backgroundColor: '#0a192f' }}
    >
      <div className="max-w-3xl mx-auto text-center">
        <h2 className="text-2xl sm:text-3xl font-bold mb-6" style={{ color: '#f4ecd8' }}>
          {APRENDIZADO_COPY.title}
        </h2>
        <p className="text-base sm:text-lg text-gray-300 leading-relaxed mb-8">
          {APRENDIZADO_COPY.paragraph}
        </p>
        <ul className="text-left inline-block space-y-3 mb-10">
          {APRENDIZADO_COPY.bullets.map((bullet) => (
            <li key={bullet} className="flex items-start gap-3">
              <ArrowRight className="h-5 w-5 mt-0.5 shrink-0" style={{ color: '#d4af37' }} />
              <span className="text-gray-300 text-sm sm:text-base">{bullet}</span>
            </li>
          ))}
        </ul>
        <div>
          <Link href="/cadastro">
            <Button size="lg" className="gold-btn text-base px-8 py-6 font-semibold">
              {APRENDIZADO_COPY.ctaLabel}
              <ArrowRight className="ml-2 h-5 w-5" />
            </Button>
          </Link>
        </div>
      </div>
    </section>
  )
}
