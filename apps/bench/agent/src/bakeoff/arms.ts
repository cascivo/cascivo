/**
 * The P0 bake-off's arms and tasks (docs/proposals/rich-client/p0/PREREGISTRATION.md).
 * Kept apart from `../arms.ts`: that file's `ArmId` drives the published eval's exhaustive
 * switches and schema, and the bake-off must not change it.
 */
export const BAKEOFF_ARMS = ['react-tanstack', 'livo-no-generate', 'livo'] as const
export type BakeoffArmId = (typeof BAKEOFF_ARMS)[number]

/** The language check: the same backend task, two server languages. Not part of the gate. */
export const LANGUAGE_ARMS = ['lang-rust', 'lang-ts'] as const
export type LanguageArmId = (typeof LANGUAGE_ARMS)[number]

export const PRACTICE_TASKS = ['master-detail', 'optimistic-edit', 'multi-step-form'] as const
export const LANGUAGE_TASK = 'backend-notes-api'

/** The arm a treatment is compared with in the gate. */
export const BASELINE_ARM: BakeoffArmId = 'react-tanstack'
