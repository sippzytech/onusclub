import { Fraunces, Plus_Jakarta_Sans } from "next/font/google";

// The marketing site's type, for the screens built in its style (signed-out
// pages and setup). Loaded here rather than in the root layout so the rest of
// the dashboard does not download it.

export const jakarta = Plus_Jakarta_Sans({
  subsets: ["latin"],
  weight: ["400", "500", "600", "700", "800"],
  display: "swap",
});

/** Italic only, for the gold accent word in headings. */
export const frauncesItalic = Fraunces({
  subsets: ["latin"],
  style: ["italic"],
  display: "swap",
});
