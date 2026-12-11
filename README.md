# ContentOS

**From scattered ideas to an organized content engine.**

ContentOS is an AI-powered content operating system (Concept / Pre-MVP) to help creators, small businesses, social media managers, and agencies manage the entire content lifecycle:

**IDEATE → PLAN → CREATE → REVIEW → SCHEDULE → PUBLISH → ANALYZE → REPURPOSE**

Instead of juggling ChatGPT, Canva, image generators, calendars, Notion, schedulers, and spreadsheets, ContentOS brings ideas, creation, planning, scheduling, and analysis into one connected workspace.

Long-term goal: not just generate content, but understand your **brand, audience, goals, history, and performance** to answer *what to create, why, how, when, and what to learn from it.*

## Problem

- Fragmentation across tools
- Lost ideas in notes / screenshots / DMs
- Repetitive brand prompting to AI tools
- Inconsistent branding / voice
- Hard to plan what to post and when
- Analytics don't turn into decisions

## Target Users

- **Creators:** influencers, personal brands, educators, artists, YouTubers, TikTokers – need ideas, speed, organization, repurposing
- **Small Businesses:** fashion, crochet, beauty, restaurants, startups – need promo, education, awareness, consistency, campaigns
- **Social Media Managers (secondary):** multi-brand calendars, approvals, collaboration
- **Agencies (secondary):** multi-client, roles, pipelines, reporting

## Core Modules

1. 🧠 **Content Brain** – Brand DNA, audience, goals, pillars, AI context
2. ✍️ **Content Studio** – captions, scripts, carousels, images
3. 🗓️ **Content Planner** – calendar, campaigns, deadlines
4. 🚀 **Publisher** – scheduling / publishing (future MVP phase)
5. 📊 **Content Intelligence** – analytics + recommendations (future)
6. ♻️ **Repurpose** – 1 idea → multi-format / multi-platform
7. 📁 **Content Library** – ideas, assets, drafts, published, brand materials

## MVP Features

- **User & Brand Onboarding / Brand DNA:** name, industry, products, audience, platforms, personality, tone, goals, pillars, visual style, colors, logo, assets. Voice, CTAs, do/don't phrases, guidelines. AI reuses this automatically.
- **Idea Engine:** e.g. "promote my new crochet phone pouch" → educational, promo, carousel, reel, story, BTS, testimonial, FAQ ideas based on goal/audience/platform/pillar/performance.
- **Brief Generator:** structured brief with hook + slide breakdown. e.g. "Why handmade costs more" → materials / time / craftsmanship / customization / CTA.
- **Content Studio:** captions, hashtags, carousel copy/structure, posts, video scripts, hooks, CTAs, image prompts.
- **Carousel Generator:** Idea → Storyboard → Copy → Visual Direction → Design. Editable table: Slide / Purpose / Copy / Visual.
- **AI Image Generation:** product image + scene / mood / composition / lighting / style / brand colors. e.g. crochet pouch in minimal studio, soft luxury hero.
- **Content Packaging (differentiator):** 1 input → Instagram (carousel+caption+hashtags+story) + TikTok (hook+script) + LinkedIn + Pinterest package.
- **Content Calendar:** Idea 🟣 / Draft 🟡 / In Progress 🔵 / Review 🟠 / Approved 🟢 / Scheduled 📅 / Published ✅ + campaigns, deadlines.
- **Google Calendar Integration:** sync photo shoots, design, review, publish alongside other commitments.
- **Content Inbox:** quick capture ("packaging post", "shipping FAQ", "trend") → auto-categorized to ideas/trends/tasks/FAQs/campaigns.
- **Content Library + Search:** idea, brief, caption, images, platform, status, dates, campaign, performance, repurposed versions. Natural-language search: "best educational posts", "unrepurposed pouch posts".
- **Campaign Builder:** e.g. 14-day launch: teaser → BTS → detail → problem/solution → reveal → education → testimonial → launch → reminder → CTA. Editable/reorderable.
- **Content Pipeline:** Idea → Brief → Writing → Design → Review → Approved → Scheduled → Published → Analyzed (Kanban).
- **Repurposing Engine:** Carousel → TikTok script, LinkedIn post, Story, Pin, email, short video, thread.
- **Brand Asset Library:** logos, product shots, fonts, colors, guidelines, testimonials, FAQs.
- **AI Accuracy Guardrail:** flags unsupported claims, e.g. "100% organic" → ⚠️ Verify before publishing.

Out of MVP scope for now: advanced analytics, CRM, complex permissions, email marketing, AI agents, video editing, all-platform publishing, ads, enterprise reporting.

Future: Performance Intelligence (pattern insights, not just numbers), Gap Detector (e.g. low BTS/community), Recommendations + "Why This Idea?" transparency, Email integration (FAQ mining), Collaboration/Approval roles (Owner/Designer/Copywriter/Manager/Client), Client Mode portal.

## MVP User Flow

1. Sign Up
2. Create Brand
3. Build Brand DNA
4. Add Content Goal (e.g. "Launch new product")
5. Generate Ideas
6. Select Idea
7. Generate Brief
8. Create Assets (carousel, caption, hashtags, image)
9. Add to Calendar
10. Connect Google Calendar
11. Schedule/Publish (future phase)
12. Analyze (future)
13. Generate Next Content (future loop)

Example: "launching new handbag" → 10-day campaign (teaser, BTS, detail, story, styling, reveal, problem/solution, testimonial, reminder, CTA) auto-added to workspace + calendar.

## Differentiation

Not "AI captions" or "image gen" alone, but:

1. Brand Memory
2. Connected Workflow
3. Content Intelligence from your own history
4. Campaign Thinking (not isolated posts)
5. Content Memory
6. One Idea → Multiple Assets
7. Actionable Recommendations

## Tech (proposed)

- Frontend: React / Next.js + TypeScript
- Backend: Node.js / Python (REST or GraphQL)
- DB: PostgreSQL
- Storage: cloud for images/video/assets
- AI Layer: LLM + image gen, brand context, transformation, recommendations
- Integrations: Google Calendar, Gmail/Outlook, Instagram/Facebook/TikTok/LinkedIn/Pinterest/YouTube, Canva

## Principles

- User remains in control – AI suggests, user approves
- AI must be contextual, not generic
- Organization over complexity
- Iterative creation – edit / regenerate / refine
- Integrations over replacement

## Docs

- `Documents/ContentOS.md` – full Product Requirements Document (43 sections)
- `PRD.md` – implementation plan (stack, phases)
- `design.html` – visual contract (colors, type, buttons, inputs)

## Status

**Phase 2 (Inbox + Idea → Brief) complete.** Capture notes in the Inbox (AI sorts them into ideas, trends, tasks, FAQs, campaigns) → generate ideas from a request with goal/platform/format/pillar/product → shortlist → AI brief with hook, slide/beat table and CTA, re-checked for risky claims on every save. Phase 1 delivered sign-up, the onboarding wizard and versioned Brand DNA. Next: Phase 3 – Content Studio + Carousel (`PRD.md` §5).

## Getting started

Requirements: Node 20+, pnpm 10 (`corepack enable`), and either Docker or a local PostgreSQL 16.

```bash
pnpm install
cp .env.example .env        # then set BETTER_AUTH_SECRET (openssl rand -hex 32)
docker compose up -d db     # or point DATABASE_URL at your own Postgres 16
pnpm db:migrate             # apply migrations
pnpm db:seed                # Ombra Fiore demo workspace
pnpm dev                    # web :3000 (proxies /api) + api :4000
```

Open http://localhost:3000 and sign in with **demo@contentos.local / ombrafiore-demo**, or create an account to run the onboarding wizard.

No Ollama yet? Set `AI_DRIVER=mock` in `.env` for instant, deterministic AI drafts. With Ollama: `ollama pull mistral:7b-instruct` (or `docker compose --profile ai up -d`) and keep `AI_DRIVER=ollama`.

Full stack in Docker (same files deploy to a VPS):

```bash
docker compose up -d --build                  # db + migrate + api + web
docker compose --profile dev up -d            # + mailhog (:8025) + minio (:9001)
docker compose --profile ai up -d             # + ollama (pulls mistral + nomic-embed-text)
DOMAIN=contentos.example.com docker compose --profile proxy up -d   # + Caddy, auto-HTTPS
```

Set `SEED_ON_START=true` for the first boot to load the demo workspace.

### Repository layout

```
apps/web          Next.js 14 (App Router) – UI, Tailwind tokens from design.html
apps/api          Express 5 REST API – BetterAuth at /api/auth/*, uploads, health, flags
packages/ai       Ollama client, JSON-mode + zod validation + retry, prompts, claim guardrail, mock driver
packages/config   zod-validated env + feature flags (publisher, analytics, imageGen, billing)
packages/db       Prisma schema (PRD §4), migrations, Ombra Fiore seed
packages/storage  Storage adapter: local (signed URLs) | minio | r2, presigned PUT/GET
infra/            Postgres init (pgvector)
```

### Scripts

| Command                         | What it does                                     |
| ------------------------------- | ------------------------------------------------ |
| `pnpm dev`                      | Run web + api with hot reload                    |
| `pnpm check`                    | Lint + typecheck + tests                         |
| `pnpm build`                    | Production builds (Next standalone, bundled API) |
| `pnpm db:migrate` / `db:deploy` | Create/apply migrations (dev / prod)             |
| `pnpm db:seed` / `db:reset`     | Seed demo data / drop, re-migrate and re-seed    |

### API

All routes need a session (BetterAuth cookie) and only see the caller's own brands.

| Route | Purpose |
|---|---|
| `GET/POST /api/brands` | List / create brands |
| `GET/PATCH/DELETE /api/brands/:id` | Brand profile (+ current DNA on GET) |
| `POST /api/brands/:id/dna/generate` | AI draft → `{aiJobId, resultJson, model, promptVersion, evalMs, guardrailWarnings}` (not saved) |
| `GET/POST /api/brands/:id/dna` | Current DNA / save edits as a **new version** |
| `GET /api/brands/:id/dna/versions[/:v]` | Version history / one version |
| `POST /api/brands/:id/dna/versions/:v/restore` | Copy an old version forward as the newest |

| `GET/POST /api/brands/:id/inbox` | List (`?view=active\|archived\|all&category=`) / capture a note |
| `POST /api/brands/:id/inbox/:item/categorize` | AI sorts the note (`inbox-categorize@1`) |
| `PATCH/DELETE /api/brands/:id/inbox/:item` | Change category/status/text, delete |
| `POST /api/brands/:id/inbox/:item/convert` | Turn a note into an idea (note is archived) |
| `GET/POST /api/brands/:id/ideas` | List (`?view=active\|new\|selected\|briefed\|discarded\|all`) / add manually |
| `POST /api/brands/:id/ideas/generate` | AI ideas (`ideas-generate@1`), saved as NEW |
| `GET/PATCH/DELETE /api/brands/:id/ideas/:idea` | Idea + its briefs / edit, shortlist, discard / delete |
| `POST /api/brands/:id/ideas/:idea/briefs/generate` | AI brief (`brief-generate@1`); each run adds a draft |
| `POST /api/brands/:id/ideas/:idea/briefs` | Blank brief to write yourself |
| `GET/PATCH/DELETE /api/brands/:id/briefs/:brief` | Read / edit (claims re-checked on save) / delete |

Every generation is logged in `ai_jobs` (model, prompt version, attempts, time, result or error).

### Feature flags

Modules outside the MVP core loop are routed but gated: `FEATURE_PUBLISHER`, `FEATURE_ANALYTICS`, `FEATURE_IMAGE_GEN`, `FEATURE_BILLING`. Disabled → `404`; enabled but not yet built → `501`. Current values: `GET /api/flags`.
