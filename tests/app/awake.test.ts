import { afterEach, expect, it, vi } from 'vitest'

afterEach(() => { vi.useRealTimers(); vi.unstubAllGlobals() })

/** a window with nobody in front of it */
function page() {
  const hears: Record<string, (e: object) => void> = {}, on = (what: string, f: (e: object) => void) => { hears[what] = f }, off = (what: string) => { delete hears[what] }
  const doc = { visibilityState: 'visible', addEventListener: on, removeEventListener: off }
  vi.stubGlobal('addEventListener', on)
  vi.stubGlobal('removeEventListener', off)
  vi.stubGlobal('document', doc)
  return { hears, doc }
}

it('a page that nobody touches never asks, no matter how long it lies open', async () => {
  vi.useFakeTimers()
  const { hears } = page(), { everyNow } = await import('../../src/app/awake.ts'), ask = vi.fn(), end = everyNow(ask, 20_000)
  vi.advanceTimersByTime(24 * 3_600_000)
  expect(ask).not.toHaveBeenCalled()
  // he's back, and what he sees is a day old
  hears.pointermove({ buttons: 0 })
  hears.pointermove({ buttons: 0 })
  hears.keydown({})
  expect(ask).toHaveBeenCalledTimes(1)
  end()
  expect(Object.keys(hears)).toEqual([])
})

it('asks once when the window comes to the front, and not while somebody drags something', async () => {
  vi.useFakeTimers()
  const { hears, doc } = page(), { everyNow } = await import('../../src/app/awake.ts'), ask = vi.fn(), end = everyNow(ask, 20_000)
  doc.visibilityState = 'hidden'
  hears.visibilitychange({})
  vi.advanceTimersByTime(3_600_000)
  expect(ask).not.toHaveBeenCalled()
  doc.visibilityState = 'visible'
  hears.visibilitychange({})
  hears.pointermove({ buttons: 0 })
  expect(ask).toHaveBeenCalledTimes(1)
  vi.advanceTimersByTime(60_000)
  hears.pointermove({ buttons: 1 })
  expect(ask).toHaveBeenCalledTimes(1)
  hears.pointerup({ buttons: 0 })
  expect(ask).toHaveBeenCalledTimes(2)
  end()
})
