export function arenaPalette() {
  const css = getComputedStyle(document.documentElement);
  const canvas = document.createElement("canvas");
  canvas.width = 1;
  canvas.height = 1;
  const context = canvas.getContext("2d");
  function read(name: string) {
    if (!context) return 0;
    context.fillStyle = css.getPropertyValue(name).trim();
    context.fillRect(0, 0, 1, 1);
    const pixel = context.getImageData(0, 0, 1, 1).data;
    return ((pixel[0] ?? 0) << 16) | ((pixel[1] ?? 0) << 8) | (pixel[2] ?? 0);
  }
  return {
    cyan: read("--primary"),
    mint: read("--mint"),
    violet: read("--violet"),
    gold: read("--gold"),
    red: read("--destructive"),
    grid: read("--border"),
    armor: read("--secondary"),
    star: read("--muted-foreground"),
  };
}
