import { describe, it, expect } from 'vitest'
import { canTransitionLifecycle, canTransitionEpistemic } from '@/lib/state-machine'

describe('lifecycle state machine', () => {
  it('allows RAW → DRAFT', () => {
    expect(canTransitionLifecycle('RAW', 'DRAFT')).toBe(true)
  })
  it('allows RAW → REJECTED', () => {
    expect(canTransitionLifecycle('RAW', 'REJECTED')).toBe(true)
  })
  it('allows DRAFT → REVIEWED', () => {
    expect(canTransitionLifecycle('DRAFT', 'REVIEWED')).toBe(true)
  })
  it('allows DRAFT → REJECTED', () => {
    expect(canTransitionLifecycle('DRAFT', 'REJECTED')).toBe(true)
  })
  it('allows REVIEWED → CANONICAL', () => {
    expect(canTransitionLifecycle('REVIEWED', 'CANONICAL')).toBe(true)
  })
  it('allows CANONICAL → ARCHIVED', () => {
    expect(canTransitionLifecycle('CANONICAL', 'ARCHIVED')).toBe(true)
  })
  it('disallows REJECTED → DRAFT (terminal)', () => {
    expect(canTransitionLifecycle('REJECTED', 'DRAFT')).toBe(false)
  })
  it('disallows ARCHIVED → any state (terminal)', () => {
    expect(canTransitionLifecycle('ARCHIVED', 'CANONICAL')).toBe(false)
    expect(canTransitionLifecycle('ARCHIVED', 'DRAFT')).toBe(false)
  })
  it('disallows CANONICAL → DRAFT (no demotion)', () => {
    expect(canTransitionLifecycle('CANONICAL', 'DRAFT')).toBe(false)
  })
  it('disallows RAW → CANONICAL (skipping steps)', () => {
    expect(canTransitionLifecycle('RAW', 'CANONICAL')).toBe(false)
  })
  it('disallows REVIEWED → REJECTED (reviewed is already past triage)', () => {
    expect(canTransitionLifecycle('REVIEWED', 'REJECTED')).toBe(false)
  })
})

describe('epistemic state machine', () => {
  it('allows ACTIVE → CONTESTED', () => {
    expect(canTransitionEpistemic('ACTIVE', 'CONTESTED')).toBe(true)
  })
  it('allows ACTIVE → SUPERSEDED', () => {
    expect(canTransitionEpistemic('ACTIVE', 'SUPERSEDED')).toBe(true)
  })
  it('allows ACTIVE → RETRACTED', () => {
    expect(canTransitionEpistemic('ACTIVE', 'RETRACTED')).toBe(true)
  })
  it('allows CONTESTED → ACTIVE', () => {
    expect(canTransitionEpistemic('CONTESTED', 'ACTIVE')).toBe(true)
  })
  it('allows CONTESTED → SUPERSEDED', () => {
    expect(canTransitionEpistemic('CONTESTED', 'SUPERSEDED')).toBe(true)
  })
  it('disallows SUPERSEDED → ACTIVE (terminal)', () => {
    expect(canTransitionEpistemic('SUPERSEDED', 'ACTIVE')).toBe(false)
  })
  it('disallows SUPERSEDED → CONTESTED (terminal)', () => {
    expect(canTransitionEpistemic('SUPERSEDED', 'CONTESTED')).toBe(false)
  })
  it('disallows RETRACTED → ACTIVE (terminal)', () => {
    expect(canTransitionEpistemic('RETRACTED', 'ACTIVE')).toBe(false)
  })
  it('disallows RETRACTED → SUPERSEDED (terminal)', () => {
    expect(canTransitionEpistemic('RETRACTED', 'SUPERSEDED')).toBe(false)
  })
  it('disallows CONTESTED → RETRACTED', () => {
    expect(canTransitionEpistemic('CONTESTED', 'RETRACTED')).toBe(false)
  })
})
