import { Component, type ReactNode } from "react";

// The rest of the extension must remain usable on devices without WebGL 2.
export class AvatarBoundary extends Component<{ fallback: ReactNode; children: ReactNode }> {
  state = { failed: false };
  static getDerivedStateFromError() {
    return { failed: true };
  }
  render() {
    return this.state.failed ? this.props.fallback : this.props.children;
  }
}
