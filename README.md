# Voiceshelf

**Press play on any book.**

Voiceshelf turns a book into a full-cast audiobook. Every character gets their own voice, in the language you choose. Lost track of the story? Pause and ask. The answer never spoils what comes next.

**[Open Voiceshelf](https://tryvoiceshelf.vercel.app)**

![Voiceshelf home page: a shelf of colourful books with faces](docs/home.png)

## How it works

1. **Add your book.** Upload a PDF, EPUB, DOCX or TXT file.
2. **Meet the cast.** Voiceshelf finds who is speaking and gives each character a voice.
3. **Press play.** Listen in English, Hindi or Telugu, and follow the words on screen.
4. **Pause and ask.** Ask "Who is Mr Hale?" and get an answer based only on what you've heard so far.

## Powered by Sarvam

| Sarvam product | What it does |
|---|---|
| **Bulbul** | Gives every character a voice |
| **Sarvam 105B** | Finds the speakers, translates the story and answers questions |
| **Saaras** | Understands questions you ask out loud |
| **Document AI** | Reads scanned books |

## Install

You need [Git](https://git-scm.com) and [Bun](https://bun.sh).

```bash
git clone https://github.com/Shivraj-K09/Voiceshelf.git
cd Voiceshelf
bun install
bun dev
```

Then open [http://localhost:3000](http://localhost:3000).

The free sample plays without an API key, because its voices are already recorded in `public/audio`. To record them again with Bulbul, create a file named `.env.local`, add your [Sarvam key](https://indus.sarvam.ai), and run the script:

```bash
SARVAM_API_KEY=your-key
```

```bash
bun scripts/make-sample-voices.ts en
```

## Built with

- [Next.js](https://nextjs.org) and [React](https://react.dev)
- [TypeScript](https://www.typescriptlang.org)
- [Tailwind CSS](https://tailwindcss.com) and [shadcn/ui](https://ui.shadcn.com)
- [Motion](https://motion.dev) and [Zustand](https://zustand.docs.pmnd.rs)
- [Sarvam AI](https://www.sarvam.ai)

## Good to know

- Voiceshelf is in active development, so some features are still on the way.
- The voices are AI, not real people.
- Only add books you have the right to use.

---

Built for the [Sarvam Year-End Hackathon](https://www.sarvam.ai/year-end-hackathon) 2026.
