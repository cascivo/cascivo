/** Options for {@link see}. */
export interface SeeOptions {
  /** Viewport width in CSS pixels. */
  width?: number
}

/** A screenshot of a page, reduced to text an agent can read. */
export interface SeeResult {
  /** The URL that was captured. */
  url: string
  /** Viewport width the capture used, in CSS pixels. */
  width: number
  /** The digest: what the screenshot shows, as text. */
  digest: string
}

/**
 * Capture a page and reduce the screenshot to a text digest.
 *
 * @param _url - The page to capture.
 * @param _options - Viewport settings.
 */
export async function see(_url: string, _options: SeeOptions = {}): Promise<SeeResult> {
  throw new Error('@cascivo/design: see() is not implemented')
}
