/** OpenSubtitles file names often arrive without an extension. */
export function withSubtitleExtension(name: string): string {
  return /\.(srt|ass|ssa|sub|vtt)$/i.test(name) ? name : `${name}.srt`;
}
