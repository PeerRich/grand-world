# Grand World

**The most open world game in 2027.** An open-source, photorealistic open world the size of the planet, modeled street by street by the people who play it.

![A dark coupé on a wet city street at dusk, captured in the browser prototype](public/images/og.jpg)


## Run it

```sh
git clone https://github.com/PeerRich/grand-world.git
cd grand-world
bun install
bun run dev
```

Open <http://localhost:3000/play> and drive. `W A S D` to drive, `Space` for the handbrake, `F` to get out, `T` for a taxi, `N` to skip three hours.

## What exists today

- A playable browser prototype: endless procedural city, traffic, day and night, wet-road reflections, taxi fast travel, and a survey map that fills in as you explore.
- The website, in English, Chinese, Hindi, Spanish and Arabic.
- The rules for contributing, written for people and coding agents.

Real-world sectors, desktop builds and Grand World Online are not built yet. The territory numbers on the map are sample data and are labeled that way.

## Contribute

Start with [`AGENTS.md`](AGENTS.md). Then read the one closest to your work:

- [`world/AGENTS.md`](world/AGENTS.md): territories, sectors, factions, taxi stops
- [`textures/AGENTS.md`](textures/AGENTS.md): from a photo to a PBR material
- [`council/AGENTS.md`](council/AGENTS.md): how pull requests are scored

Anyone can contribute. Every change has to score 90 or higher with all five critics of the Adversarial Council.

## Free and paid

Single player is free on Windows, Mac, Linux and in the browser, with the full source code. Grand World Online will be paid and need an account. Players earn credits by building the world or lending compute.

**Credits are not a cryptocurrency, and there will never be one.**

## Where things are

| Path | What |
| --- | --- |
| `lib/game` | The prototype: city generator, shaders, geometry, engine |
| `app`, `components` | The website |
| `lib/i18n` | All site text, in five languages |
| `world/territories.json` | Map data. `bun run map` turns it into map cells |
| `lib/economy.ts` | Credit rates |
| `app/api` | Waitlist and foundation sign-ups, stored in Upstash Redis |

The sign-up forms need `UPSTASH_REDIS_REST_URL` and `UPSTASH_REDIS_REST_TOKEN`. Without them the site runs normally and the forms say that sign-ups are unavailable.

## Fund an area

`/fund` lets a visitor draw a polygon on OpenStreetMap, see a pessimistic budget for generating that ground, and donate through Stripe Checkout. Real-world sector generation is not running yet: a paid claim is stored and drawn on the map.

Set these environment variables from the Stripe Dashboard (use a restricted key with Checkout Session write and webhook read, never commit the values):

| Variable | Purpose |
| --- | --- |
| `STRIPE_SECRET_KEY` | Server key for creating Checkout Sessions |
| `STRIPE_WEBHOOK_SECRET` | Signing secret for `POST /api/stripe/webhook` |
| `NEXT_PUBLIC_SITE_URL` | Public origin used in success and cancel URLs, for example `https://grandworld.example` |
| `UPSTASH_REDIS_REST_URL` / `UPSTASH_REDIS_REST_TOKEN` | Durable claim storage. Without them, claims stay in memory for local preview only |

Point a Stripe webhook at `/api/stripe/webhook` and subscribe to `checkout.session.completed` and `checkout.session.async_payment_succeeded`. For local testing, `stripe listen --forward-to localhost:3000/api/stripe/webhook` prints a `whsec_` secret.

The server always recomputes geodesic area and the minimum donation. The success page does not record the claim.

## License

[MIT](LICENSE). Coastlines on the map come from [Natural Earth](https://www.naturalearthdata.com), public domain. Interface components are adapted from [coss ui](https://coss.com/ui). See [third-party notices](THIRD_PARTY_NOTICES.md).

Grand World is an original work and is not affiliated with any other game or publisher.
