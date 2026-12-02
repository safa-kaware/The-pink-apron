# The Pink Apron

**A social cookbook where you can paste any recipe link and get clean, scalable ingredients and steps. It is also filled with new AI-generated recipes every hour.**

[Live demo](https://the-pink-apron.vercel.app/) 

![React](https://img.shields.io/badge/React-Vite-61DAFB?logo=react&logoColor=white)
![Node](https://img.shields.io/badge/Node.js-Express-339933?logo=nodedotjs&logoColor=white)
![Supabase](https://img.shields.io/badge/Supabase-Postgres-3ECF8E?logo=supabase&logoColor=white)
![Tailwind](https://img.shields.io/badge/Tailwind-CSS%20v4-06B6D4?logo=tailwindcss&logoColor=white)
![Vercel](https://img.shields.io/badge/Deployed%20on-Vercel-000000?logo=vercel&logoColor=white)

<!-- Add 3 or 4 screenshots to docs/screenshots and uncomment: -->
<!--
![Home page](docs/screenshots/home.png)
![Recipe page](docs/screenshots/recipe.png)
![Add recipe](docs/screenshots/add-recipe.png)
-->

---

## What it does

Recipes online are buried in long stories and ads. The Pink Apron lets you paste a link and get just the recipe, laid out clearly, and then share it in a small community.

### For cooks
- **Paste a recipe URL** and the app extracts the title, every ingredient with its quantity, grouped by component (for example *For the marinade*, *For the coleslaw*), and the full step-by-step method.
- **YouTube links** are read through the video description and captions where available.
- **Paste text** from anywhere (a message, a screenshot's text, a notebook) and it is turned into a structured recipe.
- **AI Chef:** describe what you feel like eating and get a complete recipe, saved to your account automatically.
- **Serving scaler:** change the number of servings and every ingredient quantity recalculates.
- **Grocery list:** add single ingredients or a whole recipe, tick items off, and add your own items.
- **Print** a recipe or **copy a share link** to it.

### For the community
- **Discover** (AI-curated recipes) and **Community** (recipes from users) feeds, with search by title, ingredient or tag, and category filters.
- Sign up, publish **public or private** recipes, upload your own photo, edit and delete.
- **Like, rate (1 to 5), comment, favorite**, and **import** someone else's recipe into your own collection.

### Runs itself
- A **scheduled job adds a new AI recipe about every hour**, with a generated photo, so the home page stays fresh without anyone doing anything.

---

## How it works

```mermaid
flowchart LR
    U[Browser] -->|/api/*| V[Vercel: React site]
    V -->|rewrite| B[Vercel: Express API]
    B --> DB[(Supabase Postgres)]
    B --> ST[(Supabase Storage<br/>recipe photos)]
    B --> G[Groq<br/>recipe text AI]
    B --> CF[Cloudflare Workers AI<br/>FLUX.1 schnell images]
    GH[GitHub Actions<br/>every hour] -->|GET /api/cron/kitchen| B
```

### Importing a recipe from a link
1. The backend downloads the page. It first looks for the **structured recipe data** (JSON-LD) that most recipe sites embed, then for the **recipe card** text, then for the readable page text starting at the ingredient list.
2. The text goes to an AI model with strict rules: list **every** ingredient with its quantity, group them by component, keep every step with its times and temperatures, and never invent anything.
3. If the steps come back thin, a **second AI pass** searches the full page for the instructions section.
4. If the page can't be read at all, it retries through a public "reader" service. The user always has **Paste text** as a final fallback.

### The hourly AI kitchen
Every hour GitHub Actions calls a protected endpoint. The backend then:
1. picks the category with the **fewest** recipes (to keep the feed balanced),
2. asks the AI for **one new dish** that isn't already on the site,
3. generates the full recipe and a **photo** from the dish name and main ingredients,
4. stores everything in Supabase. A guard makes sure at most one recipe is added per interval.

### Photos
Generated with **FLUX.1 schnell on Cloudflare Workers AI**, using a prompt built from the dish and its main ingredients. If generation fails, it falls back to a matching photo from TheMealDB or Wikipedia, and finally to a pink placeholder. All images are stored in Supabase Storage.

---

## Tech stack

| Layer | Technology |
|---|---|
| Frontend | React (Vite), Tailwind CSS v4, lucide-react, sonner |
| Backend | Node.js, Express 5, `pg`, `jsonwebtoken`, `bcryptjs`, `multer`, `cheerio` |
| Database | Supabase (PostgreSQL) |
| File storage | Supabase Storage |
| Recipe AI | Groq API (`openai/gpt-oss-120b`) |
| Image AI | Cloudflare Workers AI (FLUX.1 schnell) |
| Scheduling | GitHub Actions |
| Hosting | Vercel (frontend and backend as two projects) |

---

## Database

```mermaid
erDiagram
    users ||--o{ recipes : writes
    users ||--o{ likes : gives
    users ||--o{ favorites : saves
    users ||--o{ ratings : gives
    users ||--o{ comments : posts
    recipes ||--o{ likes : receives
    recipes ||--o{ favorites : receives
    recipes ||--o{ ratings : receives
    recipes ||--o{ comments : has
```

Ingredients, steps and tags are stored as `jsonb` columns on `recipes`. Deleting a user or recipe removes the rows that depend on it. Row Level Security is enabled on every table so that Supabase's public API can't read them, and only the backend connects with the database credentials.

<details>
<summary>Full SQL schema (run in the Supabase SQL Editor)</summary>

```sql
create table if not exists users (
  id bigint generated always as identity primary key,
  name text not null,
  email text not null unique,
  password_hash text not null,
  created_at timestamptz not null default now()
);

create table if not exists recipes (
  id bigint generated always as identity primary key,
  user_id bigint not null references users(id) on delete cascade,
  title text not null,
  description text not null default '',
  category text not null default 'Other',
  servings integer not null default 4,
  prep_time integer not null default 0,
  cook_time integer not null default 0,
  ingredients jsonb not null,
  steps jsonb not null,
  tags jsonb not null default '[]',
  image_url text not null default '',
  source_url text not null default '',
  is_public boolean not null default true,
  is_ai boolean not null default false,
  created_at timestamptz not null default now()
);
create index if not exists recipes_user_idx on recipes(user_id);
create index if not exists recipes_public_created_idx on recipes(is_public, created_at desc);

create table if not exists likes (
  user_id bigint not null references users(id) on delete cascade,
  recipe_id bigint not null references recipes(id) on delete cascade,
  primary key (user_id, recipe_id)
);

create table if not exists favorites (
  user_id bigint not null references users(id) on delete cascade,
  recipe_id bigint not null references recipes(id) on delete cascade,
  primary key (user_id, recipe_id)
);

create table if not exists ratings (
  user_id bigint not null references users(id) on delete cascade,
  recipe_id bigint not null references recipes(id) on delete cascade,
  value smallint not null check (value between 1 and 5),
  primary key (user_id, recipe_id)
);

create table if not exists comments (
  id bigint generated always as identity primary key,
  recipe_id bigint not null references recipes(id) on delete cascade,
  user_id bigint not null references users(id) on delete cascade,
  text text not null,
  created_at timestamptz not null default now()
);
create index if not exists comments_recipe_idx on comments(recipe_id);

alter table users enable row level security;
alter table recipes enable row level security;
alter table likes enable row level security;
alter table favorites enable row level security;
alter table ratings enable row level security;
alter table comments enable row level security;
```
</details>

---

## API overview

| Method | Endpoint | Purpose |
|---|---|---|
| POST | `/api/auth/register`, `/api/auth/login` | Create an account / sign in (returns a JWT) |
| GET | `/api/auth/me` | Current user |
| GET | `/api/recipes?scope=discover\|community\|mine\|favorites&q=&category=&limit=&offset=` | List and search recipes (paginated) |
| GET | `/api/recipes/:id` | One recipe |
| POST / PUT / DELETE | `/api/recipes`, `/api/recipes/:id` | Create, edit, delete (owner only) |
| POST | `/api/recipes/:id/like`, `/favorite`, `/rate` | Like or favorite (toggle), rate 1 to 5 |
| GET / POST | `/api/recipes/:id/comments` | Read / add comments |
| POST | `/api/recipes/:id/import` | Copy a recipe into your own collection |
| POST | `/api/recipes/upload` | Upload a photo (max 4 MB) |
| POST | `/api/ai/import-url` | Extract a recipe from a link |
| POST | `/api/ai/parse-text` | Extract a recipe from pasted text |
| POST | `/api/ai/generate` | AI Chef (saved privately to your account) |
| GET | `/api/cron/kitchen` | Adds a scheduled AI recipe (requires `CRON_SECRET`) |
| GET | `/api/health` | Health check |

The AI endpoints require a signed-in user, so strangers can't spend the AI quota.

---

## Run it locally

**You need:** Node.js 20 or newer, and free accounts at [Supabase](https://supabase.com), [Groq](https://console.groq.com) and [Cloudflare](https://cloudflare.com).

**1. Clone and install**
```bash
git clone https://github.com/safa-kaware/The-pink-apron
cd pink-apron
cd server && npm install
cd ../client && npm install
```

**2. Supabase**
- Create a project, then run the SQL schema above in the **SQL Editor**.
- Create a **public** Storage bucket named `recipe-images`.
- Copy the **Transaction pooler** connection string (**Connect** button), the project URL, and a **secret** API key (**Settings, then API Keys**).

**3. Environment variables:** copy `server/.env.example` to `server/.env` and fill it in:

| Variable | What it is |
|---|---|
| `JWT_SECRET` | Long random string used to sign login tokens |
| `DATABASE_URL` | Supabase **Transaction pooler** connection string |
| `SUPABASE_URL` | Your Supabase project URL |
| `SUPABASE_SERVICE_KEY` | Supabase **secret** key (backend only, never expose it) |
| `SUPABASE_BUCKET` | `recipe-images` |
| `GROQ_API_KEY`, `GROQ_MODEL` | Recipe AI key and model (`openai/gpt-oss-120b`) |
| `CLOUDFLARE_ACCOUNT_ID`, `CLOUDFLARE_API_TOKEN` | Image generation (token needs Workers AI access) |
| `CRON_SECRET` | Password protecting `/api/cron/kitchen` |
| `CLIENT_URL` | Frontend address (`http://localhost:5173` locally) |
| `AUTO_RECIPES`, `AUTO_RECIPE_EVERY_MIN`, `KITCHEN_MAX` | Auto-recipe settings (`on`, `60`, `300`) |

Generate a secret with:
```bash
node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"
```

**4. Start**
```bash
# terminal 1
cd server && npm run dev        # http://localhost:4000

# terminal 2
cd client && npm run dev        # http://localhost:5173
```

**5. Fill the home page with AI recipes**
```bash
cd server && npm run seed -- 12
```

---

## Deployment

The project is deployed as **two Vercel projects** from this one repository, plus a GitHub Actions workflow.

1. **Backend:** import the repo into Vercel with **Root Directory** `server`, and add every variable from the table above to the project's environment variables. Express is detected automatically.
2. **Frontend:** put the backend address in `client/vercel.json`:
   ```json
   {
     "rewrites": [
       { "source": "/api/:path*", "destination": "https://server-eight-olive-87.vercel.app/api/:path*" }
     ]
   }
   ```
   Import the same repo again with **Root Directory** `client` (Vite).
3. **Hourly recipes:** in the GitHub repo, add two Actions secrets, `BACKEND_URL` and `CRON_SECRET`. The workflow in `.github/workflows/kitchen.yml` then calls the backend every hour.

---

## Project structure

```
pink-apron/
├── .github/workflows/kitchen.yml   # hourly AI recipe job
├── client/                         # React (Vite) frontend
│   ├── vercel.json                 # forwards /api to the backend
│   └── src/
│       ├── App.jsx                 # views, search, filters, pagination
│       ├── api.js                  # API client
│       ├── AuthContext.jsx
│       ├── useGroceryList.js
│       ├── utils.js                # quantity formatting and scaling
│       └── components/             # Navbar, Landing, RecipeCard, RecipeDetail,
│                                   # RecipeForm, GroceryList, AuthModal, RecipeImage
└── server/                         # Express API
    └── src/
        ├── index.js                # app and cron endpoint
        ├── db.js                   # Postgres connection
        ├── auth.js                 # JWT middleware
        ├── ai.js                   # Groq client and recipe normalization
        ├── images.js               # image generation and fallbacks
        ├── storage.js              # Supabase Storage uploads
        ├── kitchen.js              # automatic recipe generation
        ├── seed.js, reimage.js     # maintenance scripts
        └── routes/                 # auth.js, recipes.js, ai.js
```

---

## Known limitations

Being upfront about what this project is and isn't:

- **AI recipes are not tested by a cook.** Generated and extracted recipes can contain mistakes (quantities, times, temperatures). Treat them as a starting point.
- **URL import isn't universal.** Some sites block automated readers or load recipes with scripts, and YouTube is the least reliable source. **Paste text** always works as a fallback.
- **Generated images can be imperfect.** The prompt uses the dish and its main ingredients, but an AI image can still miss, especially for regional dishes.
- **Free-tier limits apply** (Groq, Cloudflare, Supabase, Vercel). If a daily allowance runs out, the hourly job fails for that run and tries again later.
- **Scheduled jobs are approximate.** GitHub may start them several minutes late.
- **Basic accounts:** email and password only, with no email verification, password reset, or rate limiting yet.
- **No automated tests yet.** It has been tested by hand.
- Cooking time does not scale with servings, because it doesn't scale linearly in real cooking. Only quantities do.

## Roadmap

- Follow other cooks and a "Following" feed
- Automated tests and rate limiting
- Password reset and email verification
- Installable mobile app (PWA, then React Native)
- Vision check that a generated photo really matches the dish

---

## Credits

- Recipe text: [Groq](https://groq.com) · Images: [Cloudflare Workers AI](https://developers.cloudflare.com/workers-ai/) (FLUX.1 schnell by Black Forest Labs)
- Fallback photos: [TheMealDB](https://www.themealdb.com) and [Wikipedia](https://www.wikipedia.org)
- Database and storage: [Supabase](https://supabase.com) · Hosting: [Vercel](https://vercel.com)
- Icons: [Lucide](https://lucide.dev) · Fonts: Playfair Display and Inter (Google Fonts)

---

Built by **Safa**. A portfolio project made to practice full-stack development, working with AI APIs, and shipping something real.