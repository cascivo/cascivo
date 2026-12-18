// Module-level store. Plain signals-core: the one copy @preact/signals-react (and so cascivo)
// tracks. Do NOT import '@preact/signals' in a tree that renders cascivo: it installs Preact
// option hooks whose per-component effect collides with signals-react's useSignals() inside every
// cascivo component ("Out-of-order effect"). Pinned by test/app.spec.tsx.
import { signal } from '@preact/signals-core'

export const count = signal(0)
export const modalOpen = signal(false)
