/** Reserved: `cascivo tokens import` is not implemented, so it must not look like it succeeded. */
export async function tokensImport(_args: string[]): Promise<void> {
  console.error('cascivo tokens import: not implemented yet. Nothing was changed.')
  process.exitCode = 1
}
