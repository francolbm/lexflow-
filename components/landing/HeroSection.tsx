'use client'

import Link from 'next/link'
import Image from 'next/image'
import { ArrowRight } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Badge } from '@/components/ui/badge'
import { HERO_COPY } from '@/lib/landing-copy'

export default function HeroSection() {
  return (
    <section className="py-20 px-4 sm:px-6 lg:px-8" style={{ backgroundColor: '#0a192f' }}>
      <div className="max-w-4xl mx-auto text-center">
        <div className="flex flex-col items-center gap-0 mb-8">
          <Image src="/logo-eagle.png" alt="" width={220} height={220} priority />
          <Image
            src="/logo-wordmark.png"
            alt="PennaJus"
            width={200}
            height={50}
            priority
            style={{
              filter:
                'drop-shadow(0 0 10px rgba(212,175,55,0.55)) drop-shadow(0 0 28px rgba(212,175,55,0.35)) drop-shadow(0 0 60px rgba(212,175,55,0.2))',
            }}
          />
        </div>
        <Badge
          className="mb-6 text-sm px-4 py-1.5"
          style={{ backgroundColor: '#d4af3720', color: '#d4af37', border: '1px solid #d4af3740', letterSpacing: '1.5px' }}
        >
          {HERO_COPY.badge}
        </Badge>
        <h1 className="text-4xl sm:text-5xl lg:text-6xl font-bold text-white mb-6 leading-tight">
          {HERO_COPY.headline.map((token, i) => (
            <span key={i} style={token.tone === 'gold' ? { color: '#d4af37' } : undefined}>
              {token.text}
            </span>
          ))}
        </h1>
        <p className="text-lg text-gray-400 mb-10 max-w-2xl mx-auto leading-relaxed">
          {HERO_COPY.subcopy}
        </p>
        <div className="flex flex-col sm:flex-row gap-4 justify-center">
          <Link href="/cadastro">
            <Button size="lg" className="gold-btn text-base px-8 py-6 font-semibold w-full sm:w-auto">
              {HERO_COPY.ctaPrimary}
              <ArrowRight className="ml-2 h-5 w-5" />
            </Button>
          </Link>
          <a href="#como-funciona">
            <Button
              size="lg"
              variant="outline"
              className="border-white/20 text-white hover:bg-white/10 bg-transparent text-base px-8 py-6 w-full sm:w-auto"
            >
              {HERO_COPY.ctaSecondary}
            </Button>
          </a>
        </div>
        <p className="text-gray-500 text-sm mt-6">{HERO_COPY.microcopy}</p>
      </div>
    </section>
  )
}
