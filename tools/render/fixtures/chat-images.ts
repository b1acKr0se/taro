/** Chat Markdown with images of known sizes, for `chat-images` (the harness has no chat to read them from). */

function picture(width: number, height: number, fill: string): string {
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}"><rect width="100%" height="100%" fill="${fill}"/><text x="50%" y="50%" font-size="${Math.round(Math.min(width, height) / 6)}" text-anchor="middle" fill="white">${width} x ${height}</text></svg>`;
  return `data:image/svg+xml;base64,${btoa(svg)}`;
}

export const SOURCES: Record<string, string> = {
  mixed: [
    "A small one stays small, described:",
    `![Settings panel](${picture(200, 120, "#2f6f8f")})`,
    "A large one shrinks to fit, with the fallback name for alt text (no caption):",
    `![Image](${picture(1600, 900, "#7a3f8f")})`,
    "A tall one, with no alt text at all:",
    `![](${picture(300, 1200, "#8f5a2f")})`,
  ].join("\n\n"),
};
