import { describe, it, expect } from 'vitest'
import { computeCountdown } from './countdown'

describe('computeCountdown', () => {
  it('conta exatamente 1 dia quando now = target menos 24h', () => {
    const now = new Date('2027-01-19T09:00:00-03:00')
    const target = new Date('2027-01-20T09:00:00-03:00')
    expect(computeCountdown(now, target)).toEqual({
      days: 1, hours: 0, minutes: 0, seconds: 0, finished: false,
    })
  })

  it('marca finished quando now = target', () => {
    const t = new Date('2027-01-20T09:00:00-03:00')
    expect(computeCountdown(t, t)).toEqual({
      days: 0, hours: 0, minutes: 0, seconds: 0, finished: true,
    })
  })

  it('marca finished quando now > target', () => {
    const now = new Date('2027-01-21T00:00:00-03:00')
    const target = new Date('2027-01-20T09:00:00-03:00')
    expect(computeCountdown(now, target).finished).toBe(true)
  })

  it('decompõe dias/horas/minutos/segundos corretamente', () => {
    const target = new Date('2027-01-20T09:00:00-03:00')
    const now = new Date(target.getTime() - (25 * 3600 + 30 * 60 + 45) * 1000)
    expect(computeCountdown(now, target)).toEqual({
      days: 1, hours: 1, minutes: 30, seconds: 45, finished: false,
    })
  })
})
