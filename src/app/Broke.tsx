import { Component, type ReactNode } from 'react'
import { Sorry } from './Island.tsx'

/** a page that breaks says so and can be loaded again. before there was only the sea, and nobody knew what to do */
export class Broke extends Component<{ at: string; children: ReactNode }, { broke: string | null }> {
  state = { broke: null as string | null }
  static getDerivedStateFromError() { return { broke: '' } }
  componentDidCatch(e: Error) {
    this.setState({ broke: this.props.at })
    reportError(e)
  }
  componentDidUpdate() { if (this.state.broke && this.state.broke !== this.props.at) this.setState({ broke: null }) }
  render() { return this.state.broke === null ? this.props.children : <Sorry say="Something on this page broke." again={() => location.reload()} /> }
}
