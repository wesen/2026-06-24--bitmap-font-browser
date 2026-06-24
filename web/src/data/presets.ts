// Sample texts to feel a font in realistic text-OS screens. Extend freely.
export interface TextPreset {
  id: string;
  label: string;
  text: string;
}

// A full printable-ASCII map (0x20..0x7E) laid out 16 per row.
const ASCII_MAP = (() => {
  let s = "";
  for (let cp = 0x20; cp <= 0x7e; cp++) {
    s += String.fromCharCode(cp);
    if ((cp - 0x20 + 1) % 16 === 0) s += "\n";
  }
  return s;
})();

export const PRESETS: TextPreset[] = [
  {
    id: "pangram",
    label: "Pangram",
    text: "The quick brown fox jumps over 13 lazy dogs.\nSphinx of black quartz, judge my vow.",
  },
  { id: "ascii", label: "ASCII map", text: ASCII_MAP },
  {
    id: "boot",
    label: "Boot log",
    text: "PICO-OS 0.1\n[ ok ] mount /\n[ ok ] init tty0\n[ ok ] net up\nlogin: _",
  },
  {
    id: "menu",
    label: "Menu UI",
    text: "+- MAIN ----+\n| Files     |\n| Terminal  |\n| Settings  |\n| About     |\n+-----------+",
  },
  {
    id: "code",
    label: "Code",
    text: "fn sum(a: &[i32]) -> i32 {\n  let mut s = 0;\n  for x in a { s += *x; }\n  s\n}",
  },
];
