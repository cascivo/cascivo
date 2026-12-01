/**
 * Type-level drift check, run by `tsc` only: index.ts must not import this file (it would
 * count against the bundle budget). Each implemented export must have exactly the signature
 * frozen in api.ts: `Equal` is two-directional, so an option api.ts declares but the
 * implementation drops (or the reverse) fails here. W2 appends its exports here.
 */
import type * as api from './api.ts'
import * as impl from './index.ts'

type Equal<A, B> =
  (<T>() => T extends A ? 1 : 2) extends <T>() => T extends B ? 1 : 2 ? true : false
declare function assertEqual<_T extends true>(): void

assertEqual<Equal<typeof impl.signal, typeof api.signal>>()
assertEqual<Equal<typeof impl.computed, typeof api.computed>>()
assertEqual<Equal<typeof impl.batch, typeof api.batch>>()
assertEqual<Equal<typeof impl.untrack, typeof api.untrack>>()
assertEqual<Equal<typeof impl.onMount, typeof api.onMount>>()
assertEqual<Equal<typeof impl.onCleanup, typeof api.onCleanup>>()
assertEqual<Equal<typeof impl.render, typeof api.render>>()
assertEqual<Equal<typeof impl.shared, typeof api.shared>>()
assertEqual<Equal<typeof impl.Show, typeof api.Show>>()
assertEqual<Equal<typeof impl.For, typeof api.For>>()
assertEqual<Equal<typeof impl.Switch, typeof api.Switch>>()
assertEqual<Equal<typeof impl.Match, typeof api.Match>>()
assertEqual<Equal<typeof impl.ErrorBoundary, typeof api.ErrorBoundary>>()
assertEqual<Equal<typeof impl.route, typeof api.route>>()
assertEqual<Equal<typeof impl.createRouter, typeof api.createRouter>>()
assertEqual<Equal<typeof impl.Router, typeof api.Router>>()
assertEqual<Equal<typeof impl.Outlet, typeof api.Outlet>>()
assertEqual<Equal<typeof impl.Link, typeof api.Link>>()
assertEqual<Equal<typeof impl.navigate, typeof api.navigate>>()
assertEqual<Equal<typeof impl.location, typeof api.location>>()
assertEqual<Equal<typeof impl.endpoint, typeof api.endpoint>>()
assertEqual<Equal<typeof impl.query, typeof api.query>>()
assertEqual<Equal<typeof impl.mutation, typeof api.mutation>>()
assertEqual<Equal<typeof impl.resource, typeof api.resource>>()
