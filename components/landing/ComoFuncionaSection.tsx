import { COMO_FUNCIONA_STEPS } from '@/lib/landing-copy'

export default function ComoFuncionaSection() {
  return (
    <section id="como-funciona" className="py-16 sm:py-20 px-4 sm:px-6 lg:px-8" style={{ backgroundColor: '#0a192f' }}>
      <div className="max-w-7xl mx-auto">
        <div className="text-center mb-14">
          <h2 className="text-2xl sm:text-3xl font-bold text-white mb-4">
            Como o <span style={{ color: '#d4af37' }}>Pennajus</span> produz uma peça
          </h2>
          <p className="text-gray-400 max-w-xl mx-auto text-sm sm:text-base">
            Quatro etapas, do briefing à minuta aprovada.
          </p>
        </div>
        <div className="grid grid-cols-1 md:grid-cols-4 gap-6">
          {COMO_FUNCIONA_STEPS.map((step, i) => (
            <div
              key={step.title}
              className="relative rounded-lg p-6"
              style={{ backgroundColor: '#112240', border: '1px solid rgba(255,255,255,0.08)' }}
            >
              <div className="text-4xl sm:text-5xl font-bold mb-3 leading-none" style={{ color: '#d4af37' }}>
                {String(i + 1).padStart(2, '0')}
              </div>
              <h3 className="text-lg font-semibold mb-2" style={{ color: '#f4ecd8' }}>{step.title}</h3>
              <p className="text-sm text-gray-400 leading-relaxed">{step.body}</p>
            </div>
          ))}
        </div>
      </div>
    </section>
  )
}
