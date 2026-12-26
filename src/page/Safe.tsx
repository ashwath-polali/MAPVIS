import { Component, type ReactNode } from 'react'

/** when a step breaks the page, that step comes back and everything else stays. only when that doesn't help the page says sorry */
export class Safe extends Component<{ back: () => void; children: ReactNode }, { broke: Error | null; gone: boolean }> {
  state = { broke: null as Error | null, gone: false }
  private when: number[] = []
  static getDerivedStateFromError(broke: Error) { return { broke } }
  componentDidCatch(broke: Error) {
    reportError(broke)
    const now = performance.now()
    this.when = [...this.when.filter((t) => now - t < 8000), now]
    if (this.when.length > 2) return this.setState({ gone: true })
    this.props.back()
    this.setState({ broke: null })
  }
  render() {
    if (this.state.gone) throw this.state.broke
    return this.state.broke ? null : this.props.children
  }
}
