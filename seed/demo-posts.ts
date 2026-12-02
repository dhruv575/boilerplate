// Demo content for Starter — a simple place to write.
// All authors and posts are fictional sample data.

export interface DemoAuthor {
  id: string;
  name: string;
  handle: string;
  bio: string | null;
}

export interface DemoPost {
  author: string; // handle
  title: string;
  subtitle: string;
  body: string; // Markdown
  daysAgo: number;
  status?: "draft" | "scheduled";
}

export const DEMO_AUTHORS: DemoAuthor[] = [
  { id: "u_demo", name: "Demo User", handle: "demo", bio: "Trying things out. Everything here is sample data." },
  {
    id: "u_maya",
    name: "Maya Okafor",
    handle: "maya",
    bio: "Home cook, reluctant gardener, collector of chipped bowls. Writing about food that fits into a Tuesday.",
  },
  {
    id: "u_theo",
    name: "Theo Lindqvist",
    handle: "theo",
    bio: "I walk cities slowly and write about what I notice. Maps, trains, benches, and the occasional bakery.",
  },
  { id: "u_priya", name: "Priya Raman", handle: "priya", bio: "Plain-language notes on money for people who would rather be doing something else." },
  {
    id: "u_jonah",
    name: "Jonah Whitfield",
    handle: "jonah",
    bio: "Software engineer. Mostly backend, sometimes frontend, always reviewing someone's pull request.",
  },
  { id: "u_elena", name: "Elena Marchetti", handle: "elena", bio: null },
  { id: "u_samuel", name: "Samuel Adeyemi", handle: "samuel", bio: "Former physics teacher. I still can't stop explaining things, so now I do it here." },
];

export const DEMO_POSTS: DemoPost[] = [
  // ---------------------------------------------------------------- demo
  {
    author: "demo",
    title: "Hello, Starter",
    subtitle: "A quick tour of how writing works here, from your first paragraph to your first published post.",
    daysAgo: 0.2,
    body: `Welcome! This is a sample post, written to show you around. Everything you see on this page was typed as plain text using **Markdown**, a tiny formatting language that stays out of your way while you write.

If you have never used Markdown before, don't worry. You can learn the useful parts in about five minutes, and you can always come back to this post as a cheat sheet.

## Why Markdown?

Most writing tools hide formatting behind buttons. That works fine until you want to move quickly, or paste your draft somewhere else, or simply see exactly what you wrote. Markdown keeps everything visible. A few symbols do all the work:

- Wrap words in two asterisks for **bold**.
- Wrap words in one asterisk for *italic*.
- Wrap words in backticks for \`inline code\`.
- Put square brackets around text and a link in parentheses for [a link](https://example.com/markdown-guide).

That is genuinely most of it.

## Headings and structure

Start a line with \`##\` to make a section heading, and \`###\` for a smaller one beneath it. The title of your post lives in its own field above the editor, so you don't need to repeat it in the body.

### Lists

Numbered lists are as simple as typing numbers:

1. Write a messy first draft.
2. Walk away for a bit.
3. Come back and cut the parts you don't miss.

### Quotes

Start a line with a greater-than sign to quote someone:

> The first draft is just you telling yourself the story.

### Code

If you write about software, you can fence off a block of code with three backticks and, optionally, the name of the language:

\`\`\`js
function greet(name) {
  return \`Hello, \${name}!\`;
}
\`\`\`

---

## Drafts, scheduling and publishing

Every post starts as a **draft**. Drafts are private; nobody else can see them until you decide they're ready. When you are happy with a piece, you can publish it right away or schedule it for later. Scheduled posts go live on their own, so you can write on Sunday and publish on Wednesday morning without thinking about it again.

A few habits that tend to help:

- Give every post a short, honest subtitle. It shows up in lists and previews and helps readers decide whether to click.
- Preview before you publish. It's the easiest way to catch a stray asterisk.
- Don't wait for perfect. You can always edit a post after it's live.

## Following other writers

The posts around this one were written by a handful of sample authors. Browse them, follow the ones you like, and see how their posts show up in your feed. None of them are real people, but the recipes might still be worth trying.

## What next?

Click **New post**, type a sentence, and see how it feels. You can delete this sample content whenever you like. Happy writing.`,
  },
  {
    author: "demo",
    title: "Notes for a post I haven't finished",
    subtitle: "A half-written draft, kept here to show what unpublished work looks like.",
    daysAgo: 1.5,
    status: "draft",
    body: `This is a **draft**. Only its author can see it, which makes it a good place to think out loud before anything is ready for other people.

I keep meaning to write about the small rituals that make a working day go well. Not productivity tricks exactly, more the quiet stuff that happens before and after the real work. Here is where the outline stands so far.

## Rough outline

1. The first ten minutes: coffee, window, no screens.
2. Writing down the one thing that would make today feel worthwhile.
3. Lunch away from the desk, even when it's inconvenient.
4. The end-of-day note: what I did, what's next, what's bugging me.

I'm not sure yet whether this is one post or four. Possibly it's one post with four short sections and a conclusion that admits I only manage all of this about half the time.

## Things I want to mention

- The *end-of-day note* is the habit that's stuck the longest. It takes three minutes and saves me twenty the next morning.
- The no-screens rule fails roughly every other day, and I think that's fine.
- A friend suggested I try a paper notebook instead of a notes app. I bought one. It is currently under a stack of mail.

> Rituals aren't rules. They're just a way of telling yourself the day has a shape.

I like that line, but I'm not sure it belongs in this post. Maybe it's the ending. Maybe it's the beginning. Maybe it's a different post altogether.

## Open questions

- Is this interesting to anyone besides me?
- Should I include the notes app template I use, or does that make it too much of a how-to?
- How do I write about routines without sounding like I've figured anything out, because I haven't?

If I do include the template, it's tiny. Something like this, pasted at the bottom of each day's note:

- **Done:** the three things that actually got finished
- **Next:** the first thing to do tomorrow, written as a verb
- **Bugging me:** anything that's taking up space in my head

There's a version of this post that's mostly about that last line. Writing down what's bugging me before I close the laptop is the single most useful thing I've started doing this year, and it costs nothing.

## Things to cut

The paragraph about my old commute. It was charming in my head and boring on the page. Also the bit comparing a morning routine to warming up before a run. Everybody makes that comparison and I don't have anything new to add to it.

## Before publishing

- Find a better title. "Notes for a post I haven't finished" is honest, but it's not exactly inviting.
- Trim it to something a person could read with their coffee.
- Read it out loud once, which always reveals the sentences that are trying too hard.
- Decide whether to schedule it for a Monday, when people are thinking about routines, or just publish it whenever it's done.

For now, it stays a draft. That's what drafts are for.`,
  },

  // ---------------------------------------------------------------- maya
  {
    author: "maya",
    title: "The weeknight lentil soup I've made forty times",
    subtitle: "Cheap, forgiving, and better on day two. A recipe that has quietly earned a permanent spot in my week.",
    daysAgo: 2.3,
    body: `There is a pot of lentil soup on my stove most Sundays from October to March. I didn't plan for this to become a tradition. It just kept being the right answer to the question *what can I make with what's already here?*

This isn't a fancy recipe. It's the kind of thing you make with one hand while the other hand is looking for a lost sock. But after forty-odd rounds, I've learned which details matter and which ones don't.

## What you need

- 1 large onion, diced
- 2 carrots, diced
- 2 celery stalks, diced (optional, honestly)
- 3 cloves garlic
- 1 tablespoon tomato paste
- 1 teaspoon ground cumin
- 1 cup red or brown lentils, rinsed
- 6 cups stock or water
- A big handful of greens: spinach, kale, chard, whatever is wilting
- 1 lemon
- Salt, pepper, olive oil

## How I make it

1. Warm a generous glug of olive oil in a heavy pot. Add the onion, carrot and celery with a pinch of salt and cook slowly, about ten minutes, until soft and sweet.
2. Add the garlic, tomato paste and cumin. Stir for a minute until the paste darkens a shade and everything smells toasty.
3. Add the lentils and stock. Bring to a boil, then lower to a simmer for 20 to 25 minutes.
4. Stir in the greens and let them wilt.
5. Turn off the heat, squeeze in half the lemon, taste, and adjust.

## The parts that actually matter

### Don't rush the onions

The single biggest difference between a flat soup and a good one is the first ten minutes. If you crank the heat and brown the onions quickly, you get bitterness. If you let them soften gently, you get a sweetness that carries the whole pot.

### Acid at the end

Lentils are earthy and a little heavy. A squeeze of lemon right before serving wakes everything up. I've forgotten it a few times and the soup always tastes like something is missing, though I can never name what until I remember.

### Red vs. brown lentils

**Red lentils** dissolve into a creamy, almost porridge-like soup. **Brown lentils** keep their shape and make something closer to a stew. Both are good. I lean red when I'm tired and want comfort; brown when I want something to chew.

> A soup that tastes better the next day is a soup that is looking out for you.

My grandmother said something close to that, though she was talking about stew and was probably also talking about something else.

## Variations I keep coming back to

- Stir in a spoonful of harissa or chili paste with the tomato.
- Swap the cumin for smoked paprika and add a diced potato.
- Finish with a spoonful of yogurt and a scatter of chopped herbs.
- Use coconut milk for part of the liquid and add a little curry powder.

It freezes beautifully, which is how a big Sunday pot becomes three weekday lunches. If you only take one thing from this post, let it be the lemon.`,
  },
  {
    author: "maya",
    title: "What my tomato plants taught me about patience",
    subtitle: "A summer of watering, worrying and waiting, and the slightly embarrassing harvest at the end of it.",
    daysAgo: 9.8,
    body: `I started this year with six tomato seedlings, a sunny balcony, and a level of confidence that nobody with my gardening record should have.

My previous attempts had ended in the usual ways: overwatering, underwatering, and once, memorably, a squirrel who ate one bite out of every single ripe fruit. This year, I decided, would be different. I would *read things*. I would *be patient*.

I was half right.

## The early weeks

Seedlings are deceptive. They look fragile but grow fast, and every morning there's something new to notice. I checked them obsessively. I moved them a few inches toward the light, then a few inches back. I watered when the soil looked dry, and sometimes when it didn't, just to feel useful.

The best advice I got came from a neighbor two floors down who has been growing tomatoes on her balcony for longer than I've been alive:

> Stick your finger in the soil up to the second knuckle. If it's dry there, water. If not, go make a cup of tea and leave them alone.

That advice has saved more of my plants than any book.

## Things that went wrong

- **Blossom end rot** on the first few fruit. Little black patches on the bottom, caused by uneven watering. I'd been doing the dramatic soak-then-forget routine.
- **Leggy stems** because I'd started them too early indoors and they stretched toward the window.
- **One plant that never fruited at all.** It grew enormous and leafy and produced exactly zero tomatoes. I've chosen to see it as decorative.

## Things that went right

Mid-July, something shifted. The watering had settled into a routine, the plants were staked properly, and the flowers started setting fruit. Green marbles became green golf balls. Then, very slowly, nothing happened for about three weeks.

That's the part that tests you. The fruit is right there, fully sized, and it just sits. I learned that ripening is mostly about warmth, not sunlight, and that there's really nothing you can do except wait.

## The harvest

By the end of August I'd picked:

1. Around thirty cherry tomatoes, most eaten standing up on the balcony
2. Eleven medium slicing tomatoes
3. One enormous, lumpy heirloom that I photographed from four angles before eating it with salt and olive oil

It's not a lot. You could buy all of it at the market for less than I spent on soil. But that's never really been the point.

## What I'm taking into next year

- Start seeds later. Mid-spring, not late winter.
- Water consistently, not heroically.
- Put a little net over the ripening fruit, just in case the squirrel remembers me.
- Accept that some plants are just going to be leafy.

There's a particular kind of patience that gardening asks for. It isn't passive. You're still showing up every day, checking, adjusting, paying attention. But at some point you have to accept that the plant is doing the work and you are mostly just keeping it company.

I'm trying to get better at that, on the balcony and elsewhere.`,
  },
  {
    author: "maya",
    title: "In defense of the sheet-pan dinner",
    subtitle: "One pan, one oven, very few dishes. Why the most unglamorous cooking method deserves more respect.",
    daysAgo: 21.4,
    body: `Every food trend eventually swings back around to the sheet pan, and every time it does, someone writes an essay about how it's lazy cooking. I'd like to offer the counterargument, from someone who has roasted a lot of vegetables on a lot of Wednesdays.

## The case for it

A sheet-pan dinner is a meal where everything goes onto one rimmed baking tray and into a hot oven. That's it. The appeal is obvious: one pan to wash, minimal attention, and the oven does the browning for you.

But I think the real case is subtler. Roasting at high heat is one of the best things you can do to most vegetables. It concentrates their sweetness, crisps their edges, and turns things like broccoli and cauliflower from dutiful into genuinely craveable. The sheet pan just makes that technique easy enough to do on a weeknight.

## The rules I follow

1. **Hot oven.** At least 220°C / 425°F. Lower than that and things steam instead of roast.
2. **Don't crowd the pan.** Give everything some space. If it doesn't fit in a single layer, use two pans.
3. **Cut to cooking time, not to size.** Dense things like potatoes go smaller; quick things like peppers stay bigger.
4. **Oil generously.** Not swimming, but every piece should glisten.
5. **Stagger if you need to.** Put the potatoes in first, add the quick-cooking things fifteen minutes later.

## A few combinations that work

### Chicken thighs, potatoes and lemon

Bone-in thighs, skin side up, nestled among halved baby potatoes and thick lemon slices. Season everything with salt, pepper and dried oregano. About 40 minutes. The lemon slices caramelize and become something you'll fight over.

### Chickpeas, cauliflower and red onion

A drained can of chickpeas, a head of cauliflower in florets, a red onion in wedges, tossed with cumin and smoked paprika. Serve over rice with a spoon of yogurt. Entirely vegetarian, entirely satisfying.

### Sausages, peppers and grapes

This sounds odd. Trust me. Grapes blister in the oven and become jammy and sweet, which is perfect next to salty sausages and soft peppers. Finish with a splash of balsamic.

## The bit nobody talks about

The *sauce* is what turns a sheet-pan dinner from fine into good. Roasted things are crisp and savory but can feel dry on their own. A quick sauce fixes that:

- Yogurt with grated garlic, lemon and salt
- Tahini thinned with lemon and water
- A spoonful of pesto loosened with olive oil
- Mustard, honey and a little vinegar whisked together

> A good sauce is the difference between dinner and a plate of roasted things.

So yes, it's simple. Simple isn't the same as lazy. Some of the best meals I've made this year came off a single scorched baking tray that I then had to soak overnight. Which, I suppose, is the one real downside. Line it with parchment.`,
  },
  {
    author: "maya",
    title: "How I finally started composting in a small apartment",
    subtitle: "No yard, no garden, no excuses left. A practical look at what worked and what smelled.",
    daysAgo: 44.7,
    body: `For years I told myself composting was for people with backyards. Then I looked in my kitchen bin one evening, counted the onion skins and coffee grounds and carrot peels, and felt a small, specific guilt.

So I started. It's been about eight months. Here's what I've learned, including the mistakes.

## Option one: the freezer bag

The simplest approach, and the one I'd recommend to anyone starting out. Keep a bag or container in the freezer and toss scraps into it. When it's full, drop it off at a community compost point. Many cities have them at farmers markets or community gardens; mine is a ten-minute walk away and open on Saturdays.

**Pros:** no smell, no bugs, no learning curve.
**Cons:** you need a drop-off point, and freezer space.

I did this for three months and it worked perfectly. It also made me realize how much of my trash was food.

## Option two: a worm bin

This is where I got more ambitious. A worm bin is exactly what it sounds like: a container with bedding (shredded paper, coconut coir) and a colony of red wiggler worms who eat your scraps and turn them into rich, dark compost.

I was nervous. I am not, by nature, a worm person. But a properly managed bin really doesn't smell, and the worms keep entirely to themselves.

### What they like

- Fruit and vegetable scraps, chopped small
- Coffee grounds and tea leaves
- Crushed eggshells
- Shredded paper and cardboard

### What they don't

- Citrus and onions in large amounts
- Meat, dairy, oily food
- Anything salty or heavily seasoned

### What I got wrong

1. **Overfeeding.** In the first month I gave them far more than they could eat. The extra food started to rot, and *that* smelled.
2. **Too wet.** Vegetable scraps are mostly water. I had to add a lot more dry bedding than I expected.
3. **Checking too often.** Worms prefer the dark. Every time I opened the lid to say hello, I was disturbing them.

> The worms are not your pets. They are your coworkers. Give them space to do their jobs.

My friend said this, laughing, but she was right.

## What I do with the compost

After about four months, the bottom tray was full of what gardeners call *black gold*. I mixed some into my balcony pots, gave some to my neighbor for her tomatoes, and kept a bag for spring.

## Is it worth it?

For me, yes. The actual effort is small: a few minutes a week, mostly chopping scraps before they go in. The effect on my trash is big. I take out the garbage about half as often as I used to.

If you're curious, start with the freezer bag. If you find yourself wanting more, there's a whole [beginner's guide to worm bins](https://example.com/guides/worm-bins) worth reading before you buy anything. And if you ever find yourself in a conversation about worms at a dinner party, well, you'll have plenty to say.`,
  },

  // ---------------------------------------------------------------- theo
  {
    author: "theo",
    title: "Walking a city without a map",
    subtitle: "What happens when you put the phone away and let the streets decide where you're going for an afternoon.",
    daysAgo: 4.6,
    body: `Last month I spent a long weekend in a city I'd never visited, and on the second afternoon I did something I hadn't done in years: I put my phone in my bag, zipped the bag, and just walked.

No map. No list of sights. No little blue dot telling me where I was.

## The first twenty minutes are uncomfortable

I want to be honest about this part, because I think it's why most people never try. The first stretch felt *wrong*. Every corner was a decision and every decision felt like it might be the wrong one. I kept reaching for my bag out of habit.

Then, somewhere around the third or fourth turn, the discomfort faded. I stopped thinking about where I was going and started noticing where I was.

## What I noticed

- A narrow lane lined entirely with bicycle repair shops, three in a row, each with a different hand-painted sign.
- A school letting out, and the river of small coats and backpacks that poured onto the pavement.
- A tiny park, barely bigger than a living room, with two benches and an old man feeding pigeons with tremendous dignity.
- The way the light changed as the streets narrowed and widened.

None of these would have shown up on a list of things to see. All of them are what I remember most from the trip.

## A few rules I made up as I went

1. **Turn toward whatever looks interesting.** A smell, a sound, a tree, a shape at the end of the street.
2. **Avoid main roads when you can.** The side streets are where people live.
3. **Stop when you're tired.** Sit on a bench. Buy a coffee. Being still is part of the walk.
4. **Don't worry about getting lost.** In most cities, you can always ask, or find a train, or eventually hit the water.

## Getting lost, properly

Around the two-hour mark I genuinely had no idea where I was. This is the moment that's supposed to be scary. Instead it felt oddly freeing. I asked a woman at a bus stop which way the river was. She pointed, then gave me directions to a bakery I *had* to try on the way. I tried it. She was right.

> You can't stumble on anything if you always know exactly where you're going.

## Why this works

I think there's something about navigating by your own attention, rather than by a screen, that makes a place stick. When the phone is guiding you, the city becomes a route between points. When you're guiding yourself, it becomes a place.

## Try it at home

You don't need to be traveling to do this. Pick a neighborhood in your own city you've never really explored. Take the bus there, get off, and start walking. Give yourself one afternoon with no destination.

You'll come home tired and slightly sunburned, with a handful of small observations that won't seem important to anyone else. That's sort of the whole point.`,
  },
  {
    author: "theo",
    title: "The overnight train is back, and I'm thrilled",
    subtitle: "On sleeper cabins, slow arrivals, and why spending a night on rails beats a morning in an airport.",
    daysAgo: 17.1,
    body: `I took my first sleeper train when I was nineteen, a creaky overnight service with fold-down bunks, a sink that dispensed water in a thin, reluctant trickle, and a conductor who knocked on every door at six in the morning with tea nobody had ordered.

I loved it. I've been chasing that feeling ever since.

## Why overnight trains are having a moment

Over the past few years, night trains have been quietly coming back on routes that hadn't seen one in decades. Some of it is about travelers wanting to fly less. Some of it is about people rediscovering that travel can be part of the trip rather than an obstacle to it.

Whatever the reason, I'm here for it.

## What it's actually like

You board in the evening, usually around dinner time. You find your cabin, which ranges from *surprisingly lovely* to *a broom closet with ambitions*. You stash your bag, then probably wander to the dining car or just sit by the window and watch the city lights thin out into darkness.

At some point you climb into a narrow bunk, rocked by the train's rhythm, and fall asleep somewhere in the middle of the country. You wake up in a different city.

### The good

- **You arrive in the city center.** No airport transfer, no security queue.
- **You save a night of accommodation.** The train *is* the hotel.
- **It's calm.** There's no rush, no gate changes, no boarding groups.
- **The views.** Waking up to mountains or a misty coastline is hard to beat.

### The less good

- **Sleep quality varies.** Some people sleep beautifully. Some people lie awake listening to the couplings.
- **Space is tight.** Don't bring a large suitcase.
- **Delays happen.** A late night train is a late morning arrival.

## How to make the most of it

1. Book a private compartment if you can afford it. It's worth it.
2. Pack a small overnight bag: toothbrush, earplugs, an eye mask, a book.
3. Bring snacks, even if there's a dining car.
4. Wear something comfortable enough to sleep in but respectable enough to walk to the bathroom in.
5. Set an alarm. Arrivals at dawn are common.

> A plane gets you somewhere. A night train takes you there.

I'm not going to pretend that's an original thought. Some version of it is printed on every railway poster ever made. But it's true.

## The moment I love most

There's a point, usually around eleven at night, when the train is moving steadily, the corridor lights have dimmed, and everyone has retreated to their compartments. You can hear the faint rhythm of the wheels and the occasional chime of a level crossing as you pass.

That's when it feels like you're in a small, temporary world that exists only for one night. Then morning comes, and the conductor knocks, and you step out somewhere new.

If you've never tried it, look up the [routes near you](https://example.com/night-trains). You might be surprised what's out there.`,
  },
  {
    author: "theo",
    title: "Benches: an appreciation",
    subtitle: "The humblest piece of city infrastructure, and how it quietly decides who gets to stay.",
    daysAgo: 38.9,
    body: `I've started photographing benches. I'm aware of how that sounds.

It began innocently: I was walking across town on a hot afternoon and realized I'd passed nearly two miles of pavement without a single place to sit. When I finally found one, it had armrests spaced so you couldn't lie down, and it faced a parking garage.

That got me thinking about benches. Then it got me looking at them. Now I can't stop.

## What a bench does

On the surface, a bench is just a place to rest. But a good bench does more:

- It lets older people and people with disabilities **walk further**, because they know they can stop.
- It gives parents somewhere to sit while children play.
- It turns a pavement into a place where you might **stay** rather than just pass through.
- It makes people-watching possible, which is one of the great free pleasures of city life.

A street without benches is a street that's telling you to keep moving.

## Good benches and bad benches

After a few months of very unscientific research, I've developed opinions.

### A good bench

1. **Has a back.** Backless benches are fine for a minute. For anything longer, you want support.
2. **Faces something.** A view, a fountain, a busy street, a tree. Not a wall.
3. **Gets shade at some point in the day.** Ideally from a tree.
4. **Is near other benches.** Clusters create social space.

### A bad bench

- Is made of metal that burns in summer and freezes in winter.
- Is placed in the middle of a windy plaza with nothing around it.
- Has been designed, primarily, to be uncomfortable.

> You can tell how a city feels about its people by how it lets them sit down.

I read a version of this in an old book on urban design, and I've never been able to unsee it.

## My favorite bench

It's in a small square near the station, under a plane tree that must be a century old. The bench is wooden, slightly worn into the shape of everyone who's ever sat there. It faces a café and a newspaper stand, and in the mornings there's a steady parade of commuters, dog walkers and pigeons with places to be.

I've eaten lunch there probably fifty times. I've written several of these posts there, on my phone, between sips of terrible coffee. It's nothing special to look at, and it's my favorite place in the city.

## A small request

Next time you're out walking, notice the benches. Notice where they are and where they aren't. Notice who's sitting on them. If your neighborhood is missing one, there's often a way to [request one from your city](https://example.com/request-a-bench).

It's a small thing. But small things are most of what a city is made of.`,
  },

  // ---------------------------------------------------------------- priya
  {
    author: "priya",
    title: "The boring money system that finally worked for me",
    subtitle: "Three accounts, one automatic transfer, and zero spreadsheets. Personal finance for people who hate personal finance.",
    daysAgo: 3.2,
    body: `I have started and abandoned at least six budgeting systems. Envelope budgeting. Zero-based budgeting. A color-coded spreadsheet with conditional formatting I was very proud of for about nine days.

What finally stuck was the most boring setup imaginable. It's not clever, and that's exactly why it works.

## The setup

I have three accounts:

1. **Bills.** Rent, utilities, insurance, phone, subscriptions. Everything that's the same, or nearly the same, every month.
2. **Spending.** Groceries, eating out, transport, the occasional impulse purchase I'll later pretend I don't regret.
3. **Savings.** An account at a different bank, deliberately a little annoying to get to.

On payday, money is automatically split between the three. I don't do anything. It just happens.

## Why it works

### It removes decisions

Every financial decision is a chance to make a bad one. By automating the split, most of my money is already where it should be before I even see it.

### The spending account is the budget

Whatever's in the spending account is what I can spend. When it's low, I spend less. That's the whole system. No categories, no tracking every coffee, no guilt about the coffee.

### Savings happen first

This is the big one. Most people save whatever's *left over* at the end of the month, which is usually nothing. Moving savings out on payday flips that around. You learn to live on what's left instead.

> Pay yourself first isn't a slogan. It's just a sequence.

## How I figured out the numbers

I looked at three months of bank statements and added up the bills. That number, plus a small cushion, goes to the bills account. Then I picked a savings amount that felt *slightly* uncomfortable, not painful. Everything else goes to spending.

A rough starting point that a lot of people use:

- About **50%** for needs (bills)
- About **30%** for wants (spending)
- About **20%** for savings

Mine doesn't match that exactly, and yours probably won't either. It's a starting point, not a rule.

## What I'd tell my past self

- Start with a tiny savings amount if that's all you can do. The habit matters more than the number.
- Put savings somewhere you won't see it every day.
- Review the split every six months, or when your income changes.
- Don't beat yourself up for a bad month. Just let the system reset on the next payday.

## The honest part

This doesn't fix everything. If your income doesn't cover your costs, no system will magically change that. But if your problem is that money seems to evaporate and you're never sure where it went, separating it into buckets might be the simplest fix there is.

It's boring. It's been working for two years. I recommend boring.`,
  },
  {
    author: "priya",
    title: "What is an emergency fund, really?",
    subtitle: "A plain-language explainer on the most recommended and least exciting idea in personal finance.",
    daysAgo: 15.5,
    body: `If you've read anything about personal finance, you've encountered the phrase *emergency fund*. It's usually the first step in every guide, mentioned briefly before moving on to more interesting topics.

I think it deserves more than a sentence. So here's the whole idea, explained the way I wish someone had explained it to me.

## The short version

An emergency fund is money set aside for things you didn't plan for. Not vacations. Not a new laptop because the old one is slow. Genuine surprises:

- Losing your job
- A medical bill
- An urgent car or home repair
- Needing to travel suddenly for family reasons

It's **insurance you pay for yourself**.

## How much?

The common advice is **three to six months of essential expenses**. Note the word *essential*. That's rent, food, utilities, transport, insurance, minimum debt payments. Not your full current spending.

That number can feel huge. So here's how I'd think about it in stages:

1. **First milestone:** enough to cover one unexpected bill. For many people, that's a few hundred.
2. **Second milestone:** one month of essential expenses.
3. **Third milestone:** three months.
4. **Stretch goal:** six months, or more if your income is irregular.

Each step makes you meaningfully safer than the one before. You don't need to get to six months before it starts helping.

## Where to keep it

An emergency fund has three jobs:

- **Be safe.** It shouldn't go down in value when the market dips.
- **Be accessible.** You should be able to get it within a day or two.
- **Be slightly out of reach.** Not so easy that you dip into it for takeout.

A separate savings account, ideally one that earns some interest, checks all three boxes. Investing your emergency fund in stocks is tempting, but the moment you need it is often the moment the market is down.

## The psychological part

I underestimated this. Having even one month of expenses in the bank changed how I felt about money in a way I didn't expect.

> The real return on an emergency fund isn't interest. It's sleep.

When my car needed a repair last year, it was annoying instead of terrifying. I paid for it, felt grumpy for a day, and then started refilling the fund. That's the whole purpose: turning crises into inconveniences.

## Common questions

### Should I pay off debt first?

It depends on the debt. A lot of people build a small starter fund first, then focus on high-interest debt, then come back to the fund. Otherwise every surprise goes straight onto a credit card.

### What counts as an emergency?

If you're asking, it's probably not one. A useful test: *Is it unexpected, necessary, and urgent?* All three.

### What if I use it?

That's what it's for. Use it, then rebuild it. No guilt.

If you'd like a slightly deeper dive, there's a [good primer on savings goals](https://example.com/savings-basics) that covers this alongside other short-term goals.`,
  },
  {
    author: "priya",
    title: "Subscriptions are a slow leak",
    subtitle: "I audited every recurring charge I pay for. The total was not what I expected, and the fix took an afternoon.",
    daysAgo: 33.0,
    body: `It started with a charge I didn't recognize. A small one, the kind you'd normally scroll past. I looked it up and realized it was for an app I'd used exactly twice, eleven months ago.

That sent me down a rabbit hole. I spent an afternoon finding every recurring charge I was paying for. The final count was **fourteen**.

## Why subscriptions sneak up on you

Subscriptions are designed to be easy to start and easy to forget. A few reasons they add up:

- **They're small.** Each one feels insignificant on its own.
- **They're automatic.** You never have to make the decision again.
- **Free trials convert.** You meant to cancel. You forgot.
- **Prices creep.** A small increase every year or two adds up.

Individually, none of them felt like a problem. Together, they cost me more each month than my phone bill.

## How I did the audit

This doesn't need any special tool. Here's what I did:

1. Downloaded three months of statements for every card and account.
2. Searched for anything that appeared more than once at a similar amount.
3. Checked the app store subscription list on my phone, which caught two I'd missed.
4. Searched my email for words like *renewal*, *receipt* and *subscription*.
5. Wrote everything in a simple list: name, monthly cost, last time I used it.

The "last time I used it" column was the most revealing part.

## The keep, cut, or rotate test

For each subscription, I asked one question: *If this were cancelled today, would I sign up again?*

### Keep

The ones I use weekly and would genuinely miss. For me that was music, cloud storage for photos, and one news site.

### Cut

The ones I'd forgotten about or rarely used. A fitness app. A second streaming service. A meditation app I'd opened four times. A premium tier of something where the free tier was fine.

### Rotate

This was the idea that helped most. Instead of having three streaming services at once, I now keep **one at a time** and switch every couple of months. I watch what I want, cancel, and move to the next.

> Most subscriptions aren't bad. They're just unexamined.

## The results

I cut **eight** of the fourteen. I'm not going to share the exact figure because it's slightly embarrassing, but it's enough to cover a decent dinner out every month.

## Making it stick

- I put a recurring reminder in my calendar every six months to repeat the audit.
- When I start a free trial, I set a reminder for two days before it ends.
- I use one card for all subscriptions, so they're easy to find.

It took a single afternoon. If you've never done it, I'd gently suggest you try this weekend. Worst case, you confirm you're using everything you pay for. Best case, you find a few things to cancel.`,
  },

  // ---------------------------------------------------------------- jonah
  {
    author: "jonah",
    title: "Write the boring test first",
    subtitle: "Before you test the clever edge case, test that the obvious thing works. A small habit that has saved me many times.",
    daysAgo: 1.1,
    body: `When I sit down to write tests for a new feature, there's a strong pull toward the interesting cases. The weird input. The race condition. The off-by-one at the boundary.

Those tests matter. But I've learned to write a different one first: **the boring test**.

## What's a boring test?

It's the test that checks the most obvious, happy-path behavior of the thing you just built. Given normal input, does it produce normal output?

Here's an example. Suppose we've written a tiny function that formats a reading time for a blog post:

\`\`\`ts
export function readingTime(words: number): string {
  const minutes = Math.max(1, Math.round(words / 220));
  return \`\${minutes} min read\`;
}
\`\`\`

The boring test looks like this:

\`\`\`ts
import { expect, test } from "bun:test";
import { readingTime } from "./reading-time";

test("formats a typical post", () => {
  expect(readingTime(1100)).toBe("5 min read");
});
\`\`\`

That's it. No cleverness. Just: *does the main thing work?*

## Why start there?

### It catches the embarrassing bugs

You'd be surprised how often the obvious case is broken. A typo in a template string. A wrong import. An argument passed in the wrong order. The boring test catches all of these immediately.

### It documents intent

Someone reading your test file later wants to know what this code is *for*. The boring test tells them in one line. Edge-case tests are much harder to learn from without that context.

### It anchors refactoring

When you change the implementation, the boring test is the one that tells you that you haven't broken the core behavior. Edge cases tend to get rewritten alongside the code; the boring test usually survives.

## Then do the interesting ones

Once the boring test passes, move on to the cases that keep you up at night:

1. Zero words. Should that be "1 min read" or something else?
2. Negative numbers. Should this throw?
3. Very large inputs. Does the output still make sense?
4. Non-integers. What does \`readingTime(330.5)\` return?

Each of these is a *decision*, not just a check. Writing the test forces you to make it explicitly.

> A test suite is a list of decisions you've made, written down so you can't forget them.

## The meta-lesson

Most of my worst production bugs weren't exotic. They were boring. Something simple, untested, that everyone assumed worked because it *obviously* worked.

So now I write the obvious test first, even when it feels pointless. Especially when it feels pointless. It takes thirty seconds, and roughly once a quarter it saves me from shipping something silly.`,
  },
  {
    author: "jonah",
    title: "Small pull requests, kind reviews",
    subtitle: "What I've learned from a few thousand code reviews about keeping changes small and feedback humane.",
    daysAgo: 12.6,
    body: `I've reviewed a lot of code. I've also had a lot of my code reviewed, sometimes gracefully and sometimes in a way that made me want to close my laptop and take up woodworking.

Over time I've collected a short list of habits that make the whole process better for everyone. Most of them come down to two ideas: **keep changes small**, and **be kind**.

## Keep pull requests small

A large pull request is hard to review well. Reviewers skim, miss things, and approve out of fatigue. A small one gets real attention.

### What counts as small?

There's no magic number, but here's a rough guide I use:

- Under 200 lines changed: easy to review in one sitting.
- 200 to 400: fine, but needs focus.
- Over 400: consider splitting it.

### How to split work

1. **Separate refactors from features.** If you need to rename something before adding a feature, do the rename in its own PR.
2. **Land the plumbing first.** A new database column or API route can go in before the UI that uses it.
3. **Use feature flags.** Ship incomplete work behind a flag so it can merge without being visible.

It sometimes feels slower to split work up. In practice, small PRs merge faster, because they don't sit in review for days.

## Write a good description

A pull request description should answer three questions:

- **What** does this change?
- **Why** is it needed?
- **How** can a reviewer check it?

That last one is underrated. A line like *"run \`bun test reading-time\` and load the post page"* saves the reviewer real time.

## Be kind in reviews

The code is not the person. But it's easy to forget that the person can read your comments.

### Ask, don't tell

Compare these two comments:

> This is wrong, use a map.

> Would a map work here? I think it might simplify the lookup.

Same suggestion. Very different feeling. The second one also leaves room for the author to explain something you didn't know.

### Label your comments

I've started prefixing comments so the author knows how much each one matters:

- **nit:** tiny, optional, feel free to ignore
- **question:** I'm genuinely asking, not hinting
- **suggestion:** I think this would be better, but I'm not blocking on it
- **blocking:** this needs to change before merge

It removes a lot of anxiety. The author doesn't have to guess which comments are serious.

### Praise what's good

If something is clever, clear or well-tested, say so. It costs nothing, and it reinforces the habits you want to see more of.

---

None of this is new. You'll find similar advice in plenty of [engineering handbooks](https://example.com/handbook/code-review). But it's easy to forget when you're tired, on a deadline, and looking at your twentieth PR of the week. I keep this list pinned for exactly those days.`,
  },
  {
    author: "jonah",
    title: "Logging that helps at 3 a.m.",
    subtitle: "A few rules for writing log lines your future, very tired self will actually thank you for.",
    daysAgo: 26.8,
    body: `I've been on call for a long time. Long enough to have strong feelings about log messages.

When something breaks in the middle of the night, logs are usually your first, and sometimes only, window into what happened. Good logs make an incident short and boring. Bad logs turn it into an archaeological dig.

Here's what I've learned about writing the good kind.

## Rule 1: Log events, not vibes

A log line should describe *something that happened*. Compare:

\`\`\`text
Processing...
Done!
Something went wrong
\`\`\`

with:

\`\`\`text
post.publish started post_id=p_8812 author_id=u_maya
post.publish completed post_id=p_8812 duration_ms=143
post.publish failed post_id=p_8812 error="slug already exists"
\`\`\`

The second set tells you *what*, *which one*, and *how it went*. You can search for it, filter it, and count it.

## Rule 2: Include identifiers

The single most useful thing in a log line is an ID that connects it to something real: a user, a request, an order, a post. Without IDs, you can see that *something* failed but not *what*.

At minimum, I try to include:

- A **request ID** that follows the request through every service
- The **primary entity** being acted on
- The **user** or account, where appropriate and safe

## Rule 3: Structured over pretty

Plain-text logs are nice to read but hard to query. Structured logs, usually key-value pairs or JSON, are easy for machines and still readable for humans:

\`\`\`ts
logger.info("post.publish.completed", {
  postId: post.id,
  authorId: post.authorId,
  durationMs: Date.now() - startedAt,
});
\`\`\`

Most logging tools can parse this and let you filter on \`postId\` directly.

## Rule 4: Choose levels deliberately

1. **error**: something failed and someone may need to act.
2. **warn**: something odd happened, but we recovered.
3. **info**: a meaningful business event occurred.
4. **debug**: details useful while developing, usually off in production.

If everything is an error, nothing is.

## Rule 5: Never log secrets

Passwords, tokens, full card numbers, session cookies. It's easy to accidentally log an entire request object that contains one of these. Be explicit about what you log, and **redact** by default.

> The worst time to discover your logs contain passwords is during a security review.

## Rule 6: Log the *why* of failures

When something fails, include enough context to understand the cause without reproducing it. The error message, the input that caused it (minus secrets), and what the code was trying to do.

## A final test

Before merging a change, I sometimes ask: *if this breaks tonight, could I figure out why from the logs alone?* If the answer is no, I add a line or two.

It's a small investment. And at 3 a.m., with one eye open and a cold cup of tea, you'll be very glad you made it.`,
  },
  {
    author: "jonah",
    title: "The case for boring technology, revisited",
    subtitle: "Why I keep choosing the well-worn tool over the shiny one, and the few times I've been wrong.",
    daysAgo: 52.3,
    body: `There's an old and much-shared idea in software engineering that teams should **choose boring technology**. The gist: every team has a limited budget for novelty, so spend it carefully, and default to well-understood tools for everything else.

I first read about it years ago and nodded along. Since then I've had the chance to test it in practice, many times. Here's where I've landed.

## What "boring" means

Boring doesn't mean bad. It means:

- **Well-understood failure modes.** When it breaks, someone has already written about how to fix it.
- **Mature tooling.** Debuggers, monitoring, libraries, and documentation exist and are solid.
- **Hiring is easy.** New teammates probably already know it.
- **Few surprises.** It behaves the way you expect.

A relational database is boring. A plain HTTP server is boring. A cron job is boring. These are compliments.

## Where it's served me well

### The database

On one project we debated using a newer, specialized data store. We picked a standard relational database instead. Two years later, the requirements had changed three times, and each time the relational model absorbed the change with a migration and a few queries. A more specialized tool would have been great for the original requirements and painful for every revision.

### The job queue

We once needed background jobs. The exciting option was a distributed streaming platform. The boring option was a table in the database with a \`status\` column and a worker that polled it. We went boring. It handled our load comfortably for years.

## Where I've been wrong

I don't want to pretend this rule is perfect. A few times, being stubbornly boring cost us:

1. **We held onto an old frontend approach too long.** The ecosystem moved on, and eventually hiring and maintenance got harder, not easier.
2. **We avoided a managed service** out of habit, and spent months maintaining something we could have rented.
3. **We dismissed a new language feature** that would have made a whole class of bugs impossible.

> Boring is a default, not a religion.

## How I decide now

When someone proposes something new, I ask a short list of questions:

- What problem does this solve that our current tools can't?
- Who on the team understands it deeply?
- What happens when it breaks in production?
- What's the cost of reversing this decision in a year?

If the answers are strong, I'm happy to spend some of our novelty budget. If they're vague, we go boring.

---

The deeper point, I think, is that technology choices are mostly about *people*. The best tool is the one your team can operate confidently at 3 a.m. Sometimes that's the new thing. Usually it's not. If you want the longer version of this argument, there's a [thoughtful essay on innovation tokens](https://example.com/essays/innovation-tokens) that started it all for me.`,
  },

  // ---------------------------------------------------------------- elena
  {
    author: "elena",
    title: "On rereading books I loved at twenty",
    subtitle: "Some held up beautifully. Some did not. And one turned out to be a completely different book than I remembered.",
    daysAgo: 6.4,
    body: `This year I set myself a small project: reread five novels I loved in my early twenties. I didn't choose them for any particular reason except that I remembered loving them, and I was curious whether I still would.

The results were more interesting than I expected.

## Why reread at all?

There's a pressure, if you're a reader, to always be moving forward. New releases. Ever-growing to-read lists. Rereading can feel like a waste of limited time.

But a book is a conversation between the text and the reader, and the reader changes. Rereading is less about the book and more about finding out who you've become.

> We don't reread a book. We read it for the first time again, as a different person.

## What happened

### The one that held up

The first book I reread was a long, sprawling family saga I'd devoured on a summer holiday. I was nervous. Long books loved in youth are risky.

It was *better*. At twenty I'd read it for the plot, rushing to find out what happened. This time I noticed the structure, the way small images recurred across decades, the patience of it. I read it slowly, which I'm not sure I'd ever done with anything at twenty.

### The one that didn't

The second was a novel about a brilliant, misunderstood young man who spends three hundred pages being brilliant and misunderstood. At twenty, I found him heroic.

Now I found him exhausting. I kept wanting someone to tell him to call his mother. I finished it, but mostly out of loyalty to my younger self.

### The one I'd remembered wrong

The third was the strangest experience. I'd remembered it as a sad book, a story about loss. On rereading, it was actually quite funny. The sadness was there, but it was a small part, and the rest was warm, observant, full of jokes I'd apparently missed entirely.

I think at twenty I was looking for sadness, so that's what I found.

## A few things I learned

1. **Memory edits.** What you remember about a book is often what you needed from it at the time.
2. **Pace changes everything.** Reading slowly reveals a different book.
3. **It's fine to outgrow things.** Loving something once doesn't oblige you to love it forever.
4. **Some books grow with you.** Those are the ones to keep.

## Should you try it?

Yes. Pick one book you loved at least ten years ago. Don't reread anything about it first. Just open it and see.

You might find an old friend. You might find a stranger. Either way, you'll learn something, and probably not about the book.`,
  },
  {
    author: "elena",
    title: "How I read more by trying less",
    subtitle: "I stopped setting reading goals, stopped finishing books I disliked, and somehow read more than ever.",
    daysAgo: 19.9,
    body: `For a few years I set an annual reading goal. A number of books, tracked in an app, with a little progress bar that turned green when I was *ahead of schedule*.

I hit the goal every year. I also, slowly, started to dislike reading.

This year I stopped. No goal, no tracking, no progress bar. And I've read more, and enjoyed it far more, than in any recent year. Here's what changed.

## The problem with counting

Goals change your choices. When you're counting books, you start optimizing for the count:

- You pick shorter books over longer ones.
- You finish books you aren't enjoying, because abandoning one feels like a waste.
- You rush. You skim. You count pages left.

None of those things make reading better. They make it a chore.

## What I do now

### 1. I quit books freely

If I'm fifty pages in and not enjoying it, I stop. Not forever, necessarily; sometimes a book just isn't right for the moment. But I don't push through anymore.

This single change did more for my reading than anything else. When every book is one you *want* to be reading, you read more of them.

### 2. I always have the next book ready

The gap between books is where reading habits die. I keep a small pile, three or four books, that I'm genuinely excited about. When I finish one, the next is right there.

### 3. I read at the edges of the day

I don't try to find an hour. I read for ten minutes with my morning coffee, twenty minutes on the bus, fifteen in bed. It adds up to more than you'd think.

### 4. I let myself reread

Comfort rereads used to feel like cheating. Now I treat them as a gift. Sometimes you want something new and challenging; sometimes you want an old friend.

### 5. I keep a tiny notebook

Not a tracker. Just a few lines when I finish something: what it was, one thing I want to remember. It's surprisingly lovely to flip back through.

> Reading isn't a race. Nobody is waiting at the finish line with a medal.

## What I read this year

I'm not going to give a number, partly on principle and partly because I genuinely don't know. But I read:

- Two long novels I'd been putting off for years, because they were *long*
- A handful of short story collections, slowly, one story at a time
- More poetry than ever before, usually a poem or two before bed
- Several books I abandoned, which I don't regret

## If you're in a reading slump

Try removing rules rather than adding them. Put the tracker away. Give yourself permission to quit. Pick up something you're actually curious about, even if it's *not the kind of thing you usually read*.

Reading got easier for me when I stopped trying to be a reader and just started reading again.`,
  },
  {
    author: "elena",
    title: "A small case for reading poetry badly",
    subtitle: "You don't need to understand a poem to enjoy it. Notes from someone who was always a little afraid of poetry.",
    daysAgo: 47.2,
    body: `For most of my life I avoided poetry. Not out of dislike, exactly. More out of a vague fear that I was *doing it wrong*.

Poetry, as I'd encountered it at school, was a puzzle with a correct answer. You read a poem, and then a teacher explained what it really meant, and you nodded and wrote it down. I always felt like I'd failed some test.

A couple of years ago, a friend gave me a slim collection and said, *"Just read one a night. Don't try to understand them."* That advice changed everything.

## What "reading badly" means

It means:

- Reading a poem once, quickly, and moving on.
- Reading it out loud, even if you stumble.
- Liking a single line and ignoring the rest.
- Not knowing what it means, and not minding.

It means treating a poem the way you'd treat a song you heard in a café. You don't need to analyze it. You just notice whether something in it catches you.

## What happened

The first week, most of the poems passed by without leaving much behind. That was fine.

The second week, one line stopped me. I won't quote it here, but it was about a kitchen window in the early morning, and it described a kind of light I'd seen a thousand times without ever having words for it. I read it four times. Then I went to bed.

After a month, I noticed I was reading more slowly. Not because I was trying to decode anything, but because I wanted to stay inside the sounds of the words.

> A poem doesn't need you to understand it. It needs you to show up.

## Some things that helped

1. **Read in the morning or right before sleep.** Poems seem to land better when your mind is a bit quiet.
2. **Read aloud.** Poetry is meant for the ear. Your voice will find rhythms your eye misses.
3. **Skip freely.** If a poem doesn't land, turn the page. There's no quiz.
4. **Keep a list of lines.** Not whole poems. Just lines you liked. Mine is now four pages long.
5. **Try different poets.** If one voice doesn't speak to you, another will.

## Where to start

I'm wary of giving recommendations, because the whole point is that you'll find your own. But a good anthology is a lovely place to start: lots of voices, short pieces, no commitment. Many libraries have a shelf of them, and there are [free online collections](https://example.com/poetry/anthology) organized by theme.

---

I still don't fully understand most of the poems I read. I've made my peace with that. Somewhere along the way, *understanding* stopped being the point.

What I get instead is harder to describe. A small pause in the day. A line that stays with me on a walk. The feeling of seeing something ordinary, a window or a coat or a cup, a little more clearly than before.

That seems like enough.`,
  },

  // ---------------------------------------------------------------- samuel
  {
    author: "samuel",
    title: "Why is the sky blue? (And why sunsets aren't)",
    subtitle: "A friendly explainer on light, air molecules and the reason the evening sky turns orange.",
    daysAgo: 5.7,
    body: `It's a question every child asks, and most adults answer with a vague wave of the hand. I taught physics for twelve years, and this was always one of my favorite lessons, because the real answer is both simple and genuinely beautiful.

Let's go through it.

## Sunlight is every color at once

Sunlight looks white, but it's actually a mixture of all the colors of the rainbow. You can see this when light passes through a prism, or through raindrops, and spreads out into its components.

Each color corresponds to a different **wavelength** of light:

- Red light has a long wavelength (around 700 nanometers).
- Blue and violet light have short wavelengths (around 400 to 450 nanometers).

Keep that in mind. It's the whole secret.

## Air scatters light

Our atmosphere is mostly nitrogen and oxygen molecules. These molecules are *much* smaller than the wavelength of visible light. When light hits them, some of it gets bounced off in random directions. This is called **scattering**.

The key fact is that small particles scatter short wavelengths much more strongly than long ones. This effect is called *Rayleigh scattering*, and it's very sensitive to wavelength. Blue light gets scattered roughly five or six times more than red.

## So why blue?

When you look at any part of the sky away from the sun, you're seeing sunlight that has been scattered toward you by air molecules. Because blue scatters most, the light reaching your eyes from the sky is dominated by blue.

### Wait, why not violet?

Good question. Violet has an even shorter wavelength, so it scatters even more. There are a few reasons the sky still looks blue:

1. Sunlight contains less violet than blue to begin with.
2. Some violet is absorbed high in the atmosphere.
3. Our eyes are much less sensitive to violet.

Put together, *blue* wins.

## And sunsets?

At sunset, the sun is low on the horizon. Its light has to travel through much more atmosphere to reach you than at midday.

Along that long path, most of the blue light gets scattered away, out of your line of sight. What's left, arriving directly from the sun, is mostly the longer wavelengths: **orange and red**.

> The same physics that makes the sky blue at noon makes it orange at dusk. Only the path length changes.

Dust, smoke and humidity can make sunsets even more vivid, because they add more particles to the air along that path.

## A tiny experiment

You can see this at home. Fill a clear glass with water and stir in a few drops of milk. Shine a flashlight through it from the side in a dark room.

- Look at the glass from the side: the water has a faint *bluish* tint.
- Look through the glass directly at the flashlight: the light looks *yellow-orange*.

That's a sunset in a glass. The milk particles play the role of the atmosphere.

---

I still think about this every time I see a sunset. It's one of those rare pieces of physics where knowing how it works makes the thing itself more wonderful, not less.`,
  },
  {
    author: "samuel",
    title: "The surprising math of compound interest",
    subtitle: "A former teacher's attempt to explain exponential growth with a jar of coins and a little bit of code.",
    daysAgo: 58.6,
    body: `There's a famous line often attributed to various clever people: *compound interest is the eighth wonder of the world*. Whether anyone famous actually said it is debatable. Whether it's true is not.

As a physics teacher, I spent a lot of time on exponential growth, mostly through radioactive decay and population models. But the clearest example I ever found for students was money in a jar.

## Simple vs. compound

Imagine you put 100 coins in a jar, and every year someone adds 10% of the *original* amount. That's **simple interest**. After ten years, you have 100 + (10 × 10) = 200 coins.

Now imagine instead that every year someone adds 10% of *whatever is in the jar right now*. That's **compound interest**. The growth itself starts to grow.

After ten years, you have about **259** coins. After thirty years, the difference is enormous:

- Simple: 400 coins
- Compound: about 1,745 coins

Same rate. Wildly different results.

## The formula

The math looks like this:

\`\`\`text
final = principal × (1 + rate) ^ years
\`\`\`

The *exponent* is what makes it powerful. Each year, you multiply by the same factor, and repeated multiplication climbs faster than anyone's intuition expects.

## A small simulation

If you'd like to play with it yourself, here's a short script you can run in any JavaScript console:

\`\`\`js
function grow(principal, rate, years) {
  let amount = principal;
  for (let year = 1; year <= years; year++) {
    amount = amount * (1 + rate);
    console.log(\`Year \${year}: \${amount.toFixed(2)}\`);
  }
  return amount;
}

grow(100, 0.07, 30);
\`\`\`

Try changing the rate from \`0.07\` to \`0.05\` or \`0.09\`. Small differences in rate become huge differences over decades.

## The rule of 72

Here's a handy mental shortcut. To estimate how long it takes for money to **double**, divide 72 by the interest rate (as a percentage).

1. At 6%, money doubles in about 12 years.
2. At 8%, about 9 years.
3. At 12%, about 6 years.

It's not exact, but it's remarkably close for typical rates, and it's easy to do in your head.

## It works both ways

Compounding is wonderful when it's working *for* you, in savings or investments. It's painful when it's working *against* you, in debt.

> The same curve that builds wealth slowly can bury you in debt quickly.

A credit card balance at a high interest rate compounds just as relentlessly as a savings account, only in the wrong direction.

## The real lesson: time

The most important variable in that formula isn't the rate. It's **years**. Starting early, even with small amounts, often beats starting late with larger ones, because the exponent has more time to work.

I used to tell my students this, and they'd nod politely the way teenagers do. A few have written to me since, as adults, to say they finally understood what I meant. That's one of the better feelings a teacher gets.

If you want to go deeper, there's a lovely [interactive explainer on exponential growth](https://example.com/explainers/exponential-growth) that lets you drag sliders and watch the curves change.`,
  },
  {
    author: "samuel",
    title: "What actually happens during a solar eclipse",
    subtitle: "A coming-soon explainer on shadows, orbits and why totality is worth traveling for.",
    daysAgo: -1,
    status: "scheduled",
    body: `I've seen exactly one total solar eclipse in my life. It lasted just over two minutes, and I still think about it most weeks.

If you've never seen one, or you've only seen a *partial* eclipse, I'd like to explain what's going on up there and why the total kind is so different.

## The basic geometry

A solar eclipse happens when the Moon passes directly between the Earth and the Sun, casting its shadow onto the Earth's surface.

Here's the remarkable coincidence that makes total eclipses possible:

- The Sun is about **400 times wider** than the Moon.
- The Sun is also about **400 times farther away**.

So from Earth, they appear almost exactly the same size in the sky. When they line up perfectly, the Moon can just cover the Sun's bright disk.

## Two kinds of shadow

The Moon casts two shadows:

### The umbra

This is the dark, central shadow. Only within the umbra is the Sun completely blocked. It's small, usually just a hundred or so kilometers wide on the ground, and it races across the Earth's surface at more than 1,500 km/h. This narrow track is called the **path of totality**.

### The penumbra

This is the much larger, partial shadow. People in the penumbra see a *partial* eclipse: the Moon takes a bite out of the Sun, but never covers it fully.

## Why don't we get one every month?

The Moon orbits the Earth about once a month, so you might expect an eclipse every new moon. But the Moon's orbit is tilted by about 5 degrees relative to Earth's orbit around the Sun. Most months, the Moon's shadow passes above or below the Earth entirely.

Eclipses only happen when a new moon occurs near one of the two points where those orbits cross.

## What totality is like

This is the part that's hard to describe. A partial eclipse, even at 99%, is interesting but not dramatic. The remaining sliver of Sun is still extraordinarily bright.

Totality is entirely different:

1. The light dims in a strange, metallic way over the last few minutes.
2. The temperature drops noticeably.
3. Birds go quiet, or start their evening calls.
4. Then, suddenly, the Sun is gone, and the **corona**, the Sun's faint outer atmosphere, appears as a pale, wispy crown around a black disk.
5. You can see stars and planets in the middle of the day.

> People cheer, cry, or simply stand very still. I did all three.

## Safety, briefly

Never look directly at the Sun during the partial phases without proper eclipse glasses or a certified solar filter. Ordinary sunglasses are *not* enough. Only during the brief moment of totality is it safe to look with the naked eye, and you must put protection back on as soon as the Sun reappears.

---

If an eclipse path passes within a reasonable distance of you in the coming years, I'd urge you to go. Check an [eclipse map](https://example.com/eclipses/upcoming) and start planning early. Hotels fill up fast. It's two minutes you won't forget.`,
  },
];
