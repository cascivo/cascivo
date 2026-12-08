export { createMachine, useMachine } from './machine.ts'
export { transition } from './fsm.ts'
export {
  signal,
  computed,
  effect,
  batch,
  useSignal,
  useComputed,
  useSignalEffect,
  useSignals,
} from './signals.ts'
export type { Signal, ReadonlySignal } from './signals.ts'
export { cn, composeRefs, focusElement, mergeProps } from './utils.ts'
export { devWarn, isDev } from './dev.ts'
export type {
  Machine,
  MachineConfig,
  StateConfig,
  AgentActionMeta,
  AgentMeta,
  ComponentMeta,
  ContractTier,
  Anatomy,
  AnatomyPart,
  AnatomyDataValues,
  PropMeta,
  TypeFieldMeta,
  TypeDefMeta,
  AccessibilityMeta,
  WcagLevel,
  ExampleMeta,
  ComponentIntent,
  IntentAntiPattern,
  IntentRelated,
  IntentFlexibility,
  IntentContent,
  IntentRelationship,
} from './types.ts'
export const VERSION = '0.0.0'
export { ErrorBoundary } from './error-boundary.tsx'
export type { ErrorBoundaryProps } from './error-boundary.tsx'
export { SuspenseBoundary } from './suspense-boundary.tsx'
export type { SuspenseBoundaryProps } from './suspense-boundary.tsx'
export { Portal } from './portal.tsx'
export type { PortalProps } from './portal.tsx'
export { VisuallyHidden } from './visually-hidden.tsx'
export type { VisuallyHiddenProps } from './visually-hidden.tsx'
export { FocusScope } from './focus-scope.tsx'
export type { FocusScopeProps } from './focus-scope.tsx'
export { Slot } from './slot.tsx'
export type { SlotProps } from './slot.tsx'
export { setLinkComponent, getLinkComponent } from './link.ts'
export type { LinkComponent, LinkComponentProps } from './link.ts'
export { useControllableSignal } from './controllable.ts'
export { useSignalState } from './signal-state.ts'
export type { UseControllableSignalOptions } from './controllable.ts'
export { useEffectPropSignal } from './effect-prop.ts'
export { useMediaQuery } from './media-query.ts'
export { useScrollLock } from './scroll-lock.ts'
export { useId } from './use-id.ts'
export { useClipboard } from './clipboard.ts'
export type { UseClipboardOptions, UseClipboardReturn } from './clipboard.ts'
export { useDisclosure } from './disclosure.ts'
export type { UseDisclosureOptions, UseDisclosureReturn } from './disclosure.ts'
export { useInfiniteScroll } from './infinite-scroll.ts'
export type { UseInfiniteScrollOptions, UseInfiniteScrollReturn } from './infinite-scroll.ts'
export { useDraggable } from './draggable.ts'
export type {
  DragOffset,
  DragVelocity,
  UseDraggableOptions,
  UseDraggableReturn,
} from './draggable.ts'
export { useResizeObserver } from './resize-observer.ts'
export type {
  ElementSize,
  UseResizeObserverOptions,
  UseResizeObserverReturn,
} from './resize-observer.ts'
export { useMutationObserver } from './mutation-observer.ts'
export type { UseMutationObserverReturn } from './mutation-observer.ts'
export { useIntersectionObserver } from './intersection-observer.ts'
export type {
  UseIntersectionObserverOptions,
  UseIntersectionObserverReturn,
} from './intersection-observer.ts'
export { DismissableLayer } from './dismissable-layer.tsx'
export type { DismissableLayerProps } from './dismissable-layer.tsx'
export { useTypeahead } from './typeahead.ts'
export type { UseTypeaheadOptions, UseTypeaheadReturn } from './typeahead.ts'
export { useRovingFocus } from './roving-focus.ts'
export type {
  UseRovingFocusOptions,
  UseRovingFocusReturn,
  RovingItemProps,
  RovingOrientation,
} from './roving-focus.ts'
export { Presence } from './presence.tsx'
export type { PresenceProps } from './presence.tsx'
export { createStreamBuffer, useStreamBuffer } from './stream-buffer.ts'
// Screen-reader announcements through one shared live region (the AI announcement contract).
export { announce } from './announce.ts'
export type { AnnounceOptions, AnnouncePoliteness } from './announce.ts'
export type { StreamBuffer, StreamBufferOptions } from './stream-buffer.ts'
export { createScope, useScope } from './scope.ts'
export type { SignalScope } from './scope.ts'
export { useAnchorPosition, computePosition } from './anchor.tsx'
export type {
  UseAnchorPositionOptions,
  UseAnchorPositionReturn,
  AnchorPlacement,
  AnchorSide,
  AnchorAlign,
} from './anchor.tsx'
export type { SpaceStep } from './space.ts'
// The catalog's one status vocabulary (Tone) and one progress vocabulary (Progress),
// plus the alias normalizers every component that models either uses.
export { normalizeTone, normalizeProgress, sentimentOf } from './tone.ts'
export type { Tone, ToneAlias, ToneInput, Progress, ProgressAlias, ProgressInput } from './tone.ts'

// Persisted signals — localStorage/IndexedDB-backed, SSR-safe. They live here rather than
// in `@cascivo/storage` because the theme runtime below needs them and `@cascivo/storage`
// depends on this package; the other direction would be a cycle. `@cascivo/storage`
// re-exports these unchanged, so its public API is untouched.
export { persistedSignal } from './persisted-signal.ts'
export type { PersistedSignal, PersistedSignalOptions } from './persisted-signal.ts'
export { localStorageDriver, memoryDriver } from './drivers.ts'
export type { StorageDriver } from './drivers.ts'

// Theme runtime — SSR-safe, persisted, no-FOUC.
//
// In `@cascivo/core` and not `@cascivo/react` because `@cascivo/react` is the PREBUILT
// DISTRIBUTION OF EVERY COMPONENT. A copy-paste-path (Path A) adopter installs this package
// and not that one, so shipping the documented theming API only from there told them to
// install 197 components to get a theme signal. One reported build checked all 114 core
// exports, concluded theming was unavailable, and hand-wrote the provider, the persistence,
// the preload script and the `data-theme`/`color-scheme` wiring — all of it a
// re-implementation of documented library behaviour, on the path `cascivo init` configures.
//
// `@cascivo/react` re-exports these under the same names, so Path B sees no change.
export {
  ThemeProvider,
  useTheme,
  themeSignal,
  setTheme,
  applyTheme,
  themePreloadScript,
} from './theme.tsx'
export type { ThemeProviderProps } from './theme.tsx'
