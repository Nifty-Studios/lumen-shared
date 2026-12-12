// "What's new": a card shown once after an update, explaining it. It goes away when dismissed,
// or by itself two weeks after it first appeared. A fresh install never shows it.
// Add an entry here for every release that ships (newest first).

import { count, eq } from "drizzle-orm";
import { meta, ops } from "../schema/client";
import type { LumenDb } from "./driver";

export interface ReleaseNote {
  version: string;
  /** For one app only, when a release says different things on each (both when left out). */
  platform?: Platform;
  title: string;
  items: { title: string; body: string }[];
}

/** Which app asks: the computer (and the web) or the phone. */
export type Platform = "desktop" | "phone";

export const RELEASE_NOTES: ReleaseNote[] = [
  {
    version: "3.0.2",
    platform: "phone",
    title: "Lumen 3.0.2: tidier documents",
    items: [
      { title: "Documents that look like documents", body: "Documents now fit your phone the way Word and WPS do: the text is a comfortable size, headings keep to Word's proportions instead of filling the screen, and the words stay black on white (or white on dark glass) whatever your theme." },
      { title: "Page breaks that work", body: "On the whole page, everything after a page break starts at the top of the next page, just like in Word, and spelling marks sit right under their words." },
      { title: "A simpler ribbon", body: "Each tab shows the buttons you use every day, and More holds the rest." },
      { title: "A little show while books open", body: "Opening a book now plays a small scene in your theme, an open book turning its pages with steam, leaves, embers or neon around it, instead of a blank screen. And the animation while a file is converted no longer jumps when it starts." },
    ],
  },
  {
    version: "3.0.0",
    platform: "desktop",
    title: "Lumen 3: Reading and Documents",
    items: [
      { title: "A Reading section", body: "Reading has its own place on the rail now: your library of books, PDFs and papers, with what you were reading and how far you got. Open something and it fills the page over your theme, with the knight, the desk and the city all still there. Turn pages with the arrow keys or the wheel, jump through the contents and go full screen. The settings button in the corner stays while you read: change the look, the text size, line spacing and typeface, side-by-side pages or scrolling, even the theme and light or dark, without leaving the page. Lumen remembers the page you stopped on." },
      { title: "A Documents section", body: "Documents works like a word processor, and the document gets the whole window: a ribbon with Home, Insert, Layout, References, Review and View, a ruler you can drag the margins on, a navigation pane of your headings, zoom, page count and word count. Start from a template (a letter, a report, an essay, a résumé, a memo, meeting minutes) or a blank page, and write on white paper or straight on your theme." },
      { title: "Open a file your way", body: "Open a PDF, Word file or ePub from Home and Lumen asks what you'd like to do: read it, edit it in Documents, or keep a PDF's pages to mark up. For reading it asks how it should look: in Lumen, where the white page goes and the words become Lumen's own text at a size you can read, or as the original. Converting a long PDF takes a moment, and a little animation keeps you company." },
      { title: "Open with Lumen", body: "Lumen is now in Windows' \"Open with\" list for PDF, Word and ePub files. Open one from File Explorer and Lumen asks the same questions. Your usual PDF app stays the default unless you choose Lumen." },
      { title: "Lumen for reading, and for documents", body: "\"What do you need Lumen for?\" now offers Documents and Reading next to Tasks, Notes and Writing. Change it any time in Settings." },
      { title: "Notifications with Lumen closed", body: "Closing Lumen now leaves it running in the tray, by the clock, so shares and friend requests still pop up as Windows notifications, and it starts quietly with Windows. Both can be turned off in Settings > Notifications, which can also send you a test." },
      { title: "Shuffle", body: "Settings > Appearance > Theme has a new choice: Shuffle. Every little while (10 to 15 minutes, or as often as you like) the window changes to a different theme in a different weather: Medieval in the snow, the Forest in fog, the city in a storm. Pick which themes and weathers go into the mix; each pairing comes round once before any repeats, the time of day stays your own, and Next skips to another." },
      { title: "A study wall for the Workstation", body: "The Workstation's sidebar is now the wall of a cosy study: wallpaper, a hanging pothos, a round mirror that shows the sky, a print that changes with the seasons, and the desk along the bottom with the cat asleep on the books and the dog asleep underneath. Sunlight from the window slides down the wall through the day, fairy lights glow along the rail after dark (tap them to switch the lights), and an umbrella leans on the desk when it rains." },
      { title: "Read together", body: "Open a book and tap Together to invite friends to read it with you. Everyone sees how far the others are, as faces along the progress bar, and while they read it in the channel they see your theme and weather, Shuffle included. Anyone can keep their own theme instead, or suggest everyone uses theirs, which the person who started it approves. Friends can invite their friends too." },
      { title: "A place for friends", body: "Friends has its own place on the rail: invites to read, the books you're reading together with everyone's progress, your friends and requests, and a counter of the books you've read with friends and finished with them, with your reading buddy." },
      { title: "Empty the trash", body: "The trash can be emptied now, or a single page deleted for good. It asks first, and they're gone from every device." },
      { title: "A clearer Forest", body: "In the Forest theme the page is now a window onto the hills behind it, as in Medieval and Cyberpunk." },
      { title: "Folded stays folded", body: "Pages you fold in the sidebar stay folded the next time you open Lumen." },
    ],
  },
  {
    version: "3.0.0",
    platform: "phone",
    title: "Lumen 3: reading on your phone",
    items: [
      { title: "A new Home", body: "Home now has a tile for every part of Lumen: Notes, Tasks, Calendar, Writing, Documents, Reading and Friends, each with a glimpse of what's inside. The house button at the top of every screen brings you back." },
      { title: "Documents, like Word", body: "Documents open on a real page with a ribbon along the bottom: styles, fonts and sizes, bold, colours and highlights, alignment, lists, tables, pictures, page breaks and a table of contents. Layout sets the page size, margins and line spacing, and View switches between fitting the phone and the whole page with zoom. A PDF can be made editable too." },
      { title: "Read top to bottom", body: "The settings in the corner of a book now have Page turning: side to side, or scroll down." },
      { title: "Notes stay folded", body: "Notes has its own screen, and the groups and pages you fold stay folded after you leave Lumen." },
      { title: "Settings in groups", body: "Settings is sorted into groups like on the computer: your account, how Lumen looks, the sky, the calendar, spelling, connecting an AI assistant (Claude, ChatGPT and others), your notes and more." },
      { title: "Quicker", body: "Spelling is now checked by the same fast engine as on the computer, in the background, so typing never waits for it, and screens you can't see no longer work while you type." },
      { title: "Read over your theme", body: "Open a book, a PDF or a Word file and read it on your phone with your theme all around it. Swipe or tap the edges to turn pages and tap the middle for the controls. The settings button in the corner of the book changes the text size, spacing and typeface, Lumen's own text or white paper, and even the theme, without leaving the page. Lumen remembers your page." },
      { title: "The story keeps playing", body: "In Medieval and Cyberpunk the characters stay on the street below your book. Tap them and their stories play, as on the home screen: the dragon's flight, the stolen order box, the flying car. Tap the sparkles to slide the book away and look around, and tap the book to come back." },
      { title: "Shuffle", body: "Settings > Appearance > Theme has a new choice: Shuffle. Every little while the home screen changes to a different theme in a different weather. Pick which themes and weathers go into the mix and how often it changes; Next skips to another." },
      { title: "Read together", body: "Tap Together while reading to invite friends. Everyone sees how far the others are, and while they read the book in the channel they see the theme of the person who started it, Shuffle included. Keep your own theme, or suggest yours to the group." },
      { title: "A place for friends", body: "Friends now shows invites to read, the books you're reading together with everyone's progress, and a counter of the books you've read and finished with friends." },
      { title: "Empty the trash", body: "The trash can be emptied now, or a single page deleted for good, on every device." },
      { title: "Reading and Documents", body: "Home has a new card to open a PDF, Word or ePub file, with your recent reading. Reading keeps your library and what you were reading; Documents lists the documents you make here or on your computer." },
      { title: "Open with Lumen", body: "Lumen now shows up when you open a PDF, Word or ePub file from Files, your downloads or an email. It asks whether to read it or edit it, then how it should look." },
      { title: "Lumen for reading, and for documents", body: "\"What do you need Lumen for?\" now offers Documents and Reading next to Tasks, Notes and Writing. Change it any time in Settings." },
    ],
  },
  {
    version: "2.2.2",
    title: "Start a project your way",
    items: [
      { title: "Templates for new projects", body: "New project in Writing now offers a choice of starting points: a novel written chapter by chapter, in parts and scenes, or in three acts; a short story or a collection; a thesis, an essay, a non-fiction book or a memoir; a feature film, a TV episode or a short film; a blog or a newsletter. Each shows what it sets up before you start, with a note on what goes in each part." },
      { title: "Or start blank", body: "A blank project starts with an empty Draft, Research and Notes, so you can set it up your own way. Pick whether it's prose, academic, a script or posts, and add folders and documents as you go." },
    ],
  },
  {
    version: "2.2.0",
    platform: "phone",
    title: "Story themes on your phone",
    items: [
      { title: "Medieval and Cyberpunk", body: "Settings > Appearance > Theme now has the two story themes on the phone too, and they play live at the top of the home screen, as on the computer: the princess in her tower and the knight with his harp under the oak, or a noodle stall in a huge neon city, with everything moving and changing through the day." },
      { title: "Tap the characters", body: "Hearts and harp notes between the knight and the princess, and from the afternoon the dragon flies a loop over the sky. In the city, tap the courier while she eats and a thief snatches her order box: she chases him down the street, they scuffle in a cloud of dust and she carries it back. Tap her car and she climbs in, it lifts off in a puff of smoke, flies away over the city and lands at the kerb again." },
      { title: "A ballad through the day", body: "By the afternoon the knight is wounded and the dragon has grown; at golden hour the oak turns gold; at night only a long cloth hangs from her window while the plants burn; in the small hours the world turns grey. A heavy storm by day brings them down to dance in the mud, and on a snow day she builds a snowman while he stands guard." },
      { title: "A city that never sleeps", body: "By day the city is pastel stone and glass in the sun, with giant screens showing faces in glowing pixels. The signs come on at golden hour, rain falls in pixels, and in the small hours the stall shuts. Settings > Appearance also has a Midnight mood, to see the small hours any time." },
      { title: "Your account, your choice", body: "Settings > Account can now delete your account and everything it owns on the server, and you choose whether to keep the notes on this phone. You can also do it on the web." },
      { title: "Privacy and terms", body: "Settings > About has the privacy policy, the terms, the open-source software Lumen is made with, and where its code lives." },
    ],
  },
  {
    version: "2.2.0",
    platform: "desktop",
    title: "A snow day in the ballad",
    items: [
      { title: "Snow in the Medieval theme", body: "When it snows by day, the princess comes down from her tower and builds a snowman by the oak, while the knight stands guard with his sword, looking one way and then the other. The story goes on as before: his wounds stay, the dragon keeps its size, and she still cries as the day wears on." },
      { title: "Writing under your theme", body: "In the writing studio, the theme now reaches the document, the corkboard and the outline, and the inspector beside it is see-through, so the art shows behind it. Ctrl Alt I still hides it." },
      { title: "Your account, your choice", body: "Settings > Account can now delete your account and everything it owns on the server, and you choose whether to keep the notes on this device. You can also do it on the web." },
      { title: "Privacy and terms", body: "Settings > About has the privacy policy, the terms, the open-source software Lumen is made with, and where its code lives." },
      { title: "Read on paper or on your theme", body: "PDFs, Word files and books now have a Paper / Theme switch at the top. On the theme, the white page turns to glass and the text takes your theme's colors. Pages with photos or colorful diagrams don't recolor well, so Lumen marks them and keeps them on paper, unless you ask for that page on the theme." },
      { title: "Open ePub books", body: "Open an .epub from Notes and it becomes a book you can read and mark up in Lumen, with its chapters in order and its pictures kept. The original file stays with it." },
      { title: "Dancing in the storm", body: "In the Medieval theme, a heavy storm by day brings the princess down from her tower to dance in the mud with the knight, and the dragon joins in. Tap the couple and she twirls away from him and spins back into his arms. Tap the dragon and it still flies off breathing fire, then comes back to the dance. On snow days the snowman now goes up a ball at a time instead of coming down." },
      { title: "A new theme: Cyberpunk city", body: "The sidebar is a brick wall covered in graffiti, and the page itself looks out over a huge neon city: low streets by the water, towers of every shape, landmarks far off in the haze and giant screens with faces in glowing pixels, with a tower crowned by a ring of light standing over a noodle stall. By day the city is pastel stone and glass in the sun. The stall keeps a small cast through the day: the cook, a courier and her flying car, a robot cat and a delivery drone. The signs come on at golden hour, rain falls in pixels, and in the small hours the stall shuts. Tap the neon sign on the wall and the city's lights go out." },
      { title: "Stop, thief!", body: "While the courier is eating at the counter, tap her and a thief slips out of a doorway and snatches her order box. She chases him down the street, they scuffle in a cloud of dust, and she carries her box back to her noodles." },
      { title: "Take the car out", body: "Tap the courier's car, or her in the morning with her coffee, and she walks over, the door swings up and she climbs in. It lifts off in a puff of smoke, flies out over your page and away into the city behind your words, then comes back and lands at the kerb." },
    ],
  },
  {
    version: "2.1.0",
    title: "A new theme: Medieval",
    items: [
      { title: "A ballad in pixels", body: "Settings > Appearance > Theme now has Medieval: dark stone and gold, with pixel art that tells a story through the day. The princess's tower fills the sidebar, and below it, under a great oak, a knight plays his harp to her, a baby dragon at his feet." },
      { title: "The day goes on", body: "By the afternoon he is wounded but still playing and the dragon has grown. At golden hour the oak turns gold, his helm is half broken and the dragon lies full grown behind him. At night nobody is left, only a long cloth hanging from her window while the plants burn. In the small hours the world turns grey." },
      { title: "Alive all day", body: "Birds, butterflies, rabbits, his horse and his pavilion by day; fireflies, bats and an owl after dark. Rain and snow fall in pixels across the whole window, drifting with the wind." },
      { title: "A new Midnight mood", body: "Settings > Appearance has a Midnight mood, so you can see the small hours any time. Tap the characters too: hearts, notes and smoke, and from the afternoon the dragon flies a loop behind your writing." },
    ],
  },
  {
    version: "2.0.2",
    title: "Smooth with the theme moving",
    items: [
      { title: "Uses your graphics card", body: "On a computer with a dedicated graphics card, Lumen now draws on it instead of the built-in chip, so typing and moving between pages stay smooth with the whole theme moving." },
      { title: "Lighter theme animations", body: "The moving parts of a theme (lamps, plants, clocks, steam) now run on the graphics card and look just as before, and the sky no longer stutters once a minute as its colors shift." },
    ],
  },
  {
    version: "2.0.1",
    title: "Smoother typing",
    items: [
      { title: "Typing keeps up", body: "On the computer, letters appear as fast as you type, even with a theme like Workstation on. The sky and the theme hold still while you write and come back to life a moment after you stop." },
      { title: "Less work after each save", body: "Saving no longer redraws the sidebar and the page on the computer, or reloads the editor on the phone, so long pages stay quick." },
    ],
  },
  {
    version: "2.0.0",
    title: "Lumen 2.0: tasks, notes and a writing studio",
    items: [
      { title: "Lumen for what you need", body: "Tick Tasks, Notes, Writing, or all three, and Lumen shows just that. Change it any time in Settings > Lumen for…; turning something off only hides it." },
      { title: "A wider home", body: "On the computer, a rail of sections on the left, a side panel for each, and room to open two things side by side (Ctrl Shift \\). Home gathers today's tasks, events, writing goal and recent pages." },
      { title: "Tasks", body: "Type “call mum fri 5pm !2 #family” and Lumen reads the day, time, priority and tags. Today, Upcoming, your own lists, steps, repeats and reminders, and the to-dos inside your pages, all in one place." },
      { title: "A writing studio", body: "Start a novel, thesis, screenplay or blog from a template. Arrange it in the binder, see it as index cards or an outline, write one scene or the whole chapter at once, and keep synopses, labels, statuses and notes beside it." },
      { title: "Goals, snapshots and focus", body: "Set a word count and a deadline and Lumen works out each day's share and your streak. Take a snapshot before a rewrite, compare, and go back. Press F11 to write with nothing but the sky." },
      { title: "Compile to a real manuscript", body: "Turn the draft into Word, PDF or ePub: a standard submission manuscript, a 6×9 paperback, an eBook or a thesis. Screenplays go to Final Draft or Fountain, and footnotes and citations (APA, MLA or Chicago, from your sources or a BibTeX file) come along." },
      { title: "Open Word and PDF files", body: "Open a .docx and edit it like any page: tables, fonts and sizes, page setup with headers, footers and page numbers, find and replace, a table of contents, and printing. Open a PDF to highlight, add notes, fill forms, sign and rearrange pages, change its words in place, or turn it into an editable page." },
      { title: "Convert both ways", body: "Save any page as Word or PDF, turn a PDF into a Word file, or a Word file into a PDF, in one step. Your files sync with you, so they open on every device." },
    ],
  },
  {
    version: "1.5.0",
    title: "Themes take over the whole window",
    items: [
      { title: "A whole place, not three ornaments", body: "A theme now dresses everything: a shelf, a bough or the diner's sign across the top of the sidebar, a reading corner, a great old tree or a booth with a jukebox up the right side of the page, and the floor along the bottom." },
      { title: "Light and dark are shades of the theme", body: "With a theme on, light and dark no longer swap the look: they are the bright and the deep version of the theme's own colors, and every button, card, menu and dialog follows." },
      { title: "The weather comes inside", body: "The Workstation's window shows today's rain, snow or lightning (and the cat goes to watch). The Forest gets a frog under a leaf or a snowman. In the Sci-fi restaurant, rain is a meteor shower and the specials board changes with the sky." },
      { title: "Special days decorate the room", body: "Christmas, birthdays, Halloween, Valentine's, Easter and New Year bring a tree, a cake, pumpkins, balloons and bunting into every theme." },
      { title: "Things to poke", body: "Click the cat, the owl, the jukebox or the robot. The lamp, the lantern and the neon signs are real switches, the clocks tell the time, and the forest's leaves follow the season." },
    ],
  },
  {
    version: "1.4.1",
    title: "Themes, redrawn",
    items: [
      { title: "Richer drawings", body: "Every theme has been redrawn with light and shadow: grain in the desk, bark and moss on the log, chrome and glass in the diner, and things now sit on the ground instead of floating." },
      { title: "More to look at", body: "A framed print and a sticky note at the Workstation, a robin and berries in the Forest canopy, a checkerboard floor and proper neon signs in the Sci-fi restaurant, and hazy layers of city, mountains and towers behind them all." },
      { title: "Your pages come first", body: "The little scene at the bottom of the sidebar no longer covers page names, and steps aside when the window is short." },
    ],
  },
  {
    version: "1.4.0",
    title: "Themes, and a much quicker start",
    items: [
      { title: "Themes", body: "Give Lumen a little world of its own: a Workstation with string lights and a cat asleep on the books, a Forest with a fox by a mossy log, or a Sci-fi restaurant with a robot waiter. Pick one in Settings > Appearance." },
      { title: "They live with your sky", body: "Themes keep your real weather and time of day. Lamps, windows and neon come on at night, fireflies come out, snow settles on everything, and the umbrella appears when it rains." },
      { title: "Opens right away", body: "Lumen used to wait for the internet before showing your notes, which could take five seconds. Now it opens from what is on your device and catches up in the background." },
      { title: "Smoother typing on Windows", body: "Spellchecking moved out of the way, so opening a page no longer pauses while the dictionary loads." },
    ],
  },
  {
    version: "1.3.1",
    title: "An easier calendar",
    items: [
      { title: "A box of stickers", body: "All the stickers sit together in their own box now, with their names. Drag one onto a day, or tap it to put it on the day you've picked." },
      { title: "Jump to any month", body: "Tap the month's name to pick any month and year, or go straight back to today. On a computer, the arrow keys move the day, Page Up and Page Down the month, and T comes back to today." },
      { title: "Fixed", body: "Lumen 1.3.0 for Android closed as soon as it opened. On Windows, the What's new window is fully visible again." },
    ],
  },
  {
    version: "1.3.0",
    title: "A calendar, and a sky that celebrates",
    items: [
      { title: "Calendar", body: "Plan your days with stickers: drop one on a day, give it a time, and Lumen reminds you when it comes round. Events can repeat, and each one can have as many reminders as you like." },
      { title: "Special days", body: "New Year, Valentine's Day, Easter, Halloween and Christmas are already on the calendar, and so is your birthday once you tell Lumen when it is." },
      { title: "A sky for the occasion", body: "On a special day the sky joins in: fireworks, floating hearts, snow and fairy lights, confetti and balloons. Mark your own events to celebrate them too, or turn it off in Settings." },
      { title: "Notifications that reach you", body: "Shares, friend requests and reminders now show up in your phone's notification bar and as Windows notifications, even ones that arrived while Lumen was closed." },
      { title: "Fixed", body: "Closing this card now keeps it closed." },
    ],
  },
  {
    version: "1.2.0",
    title: "Friends, notifications and your own colors",
    items: [
      { title: "Notifications", body: "A bell now keeps everything shared with you and every friend request. Tap one to open it." },
      { title: "Friends", body: "Add people by email, then share with them in one tap." },
      { title: "Your accent color", body: "Pick the color Lumen uses for buttons and highlights in Settings > Appearance, or keep it following the sky." },
      { title: "Spellcheck and your dictionary", body: "Misspelled words get a red underline, in British or American English. Add the words you mean (names, places, made-up words) to your dictionary, with a meaning if you like, and find them all in Settings > Dictionary." },
      { title: "Sharing arrives sooner", body: "Pages and workspaces shared with you now show up as soon as you open Lumen." },
      { title: "A nicer page menu on Android", body: "The ••• menu on a page is a proper sheet now: every option fits, and tapping outside closes it." },
    ],
  },
];

const KEY = "whats_new";
const FRESH = "fresh-install";
const SHOW_FOR = 14 * 86_400_000;

const newer = (a: string, b: string) => {
  const pa = a.split(".").map(Number);
  const pb = b.split(".").map(Number);
  for (let i = 0; i < 3; i++) if ((pa[i] ?? 0) !== (pb[i] ?? 0)) return (pa[i] ?? 0) > (pb[i] ?? 0);
  return false;
};

export function createWhatsNew(db: LumenDb) {
  type Saved = { seen: string; shownAt?: number; showing?: string };
  const read = async (): Promise<Saved | undefined> => {
    const [row] = await db.select().from(meta).where(eq(meta.key, KEY));
    try {
      return row ? (JSON.parse(row.value) as Saved) : undefined;
    } catch {
      return undefined;
    }
  };
  const write = (v: Saved) =>
    db
      .insert(meta)
      .values({ key: KEY, value: JSON.stringify(v) })
      .onConflictDoUpdate({ target: meta.key, set: { value: JSON.stringify(v) } });

  return {
    /** The note to show for this app version, if it's an update the person hasn't seen yet. */
    async whatsNew(appVersion: string, platform: Platform = "desktop"): Promise<ReleaseNote | undefined> {
      const saved = await read();
      // A fresh install has nothing "new" (it was marked at first start, before any notes existed).
      if (saved?.seen === FRESH) {
        await write({ seen: appVersion });
        return undefined;
      }
      const seen = saved?.seen ?? "0.0.0";
      if (!newer(appVersion, seen)) return undefined;
      const notes = RELEASE_NOTES.filter((n) => !n.platform || n.platform === platform);
      const note = notes.find((n) => n.version === appVersion) ?? notes.find((n) => newer(n.version, seen) && !newer(n.version, appVersion));
      if (!note) return undefined;
      const now = Date.now();
      if (saved?.showing === appVersion && saved.shownAt && now - saved.shownAt > SHOW_FOR) {
        await write({ seen: appVersion });
        return undefined;
      }
      if (saved?.showing !== appVersion) await write({ seen, showing: appVersion, shownAt: now });
      return note;
    },
    /** At startup: a device with no history yet is a fresh install, not an update. */
    async markIfFresh() {
      if (await read()) return;
      const [row] = await db.select({ n: count() }).from(ops);
      if (!row?.n) await write({ seen: FRESH });
    },
    /** The card was closed: don't show it again for this version. */
    // Async on purpose: a Drizzle query only runs once awaited, and callers often don't
    // (`void lumen.dismissWhatsNew(v)`), which left the card coming back on every start.
    async dismissWhatsNew(appVersion: string) {
      await write({ seen: appVersion });
    },
  };
}
