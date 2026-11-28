# OmniBox

OmniBox is a file organizer built with Express, EJS, Tailwind CSS, and Prisma. Users can create an account, upload files, organize them into folders, and create time-limited public links to share folders.

## Requirements

- Node.js 22.6 or newer
- npm
- PostgreSQL

## Setup

1. Clone the project and move into its directory.
2. Install dependencies:

   ```sh
   npm install
   ```

3. Create a `.env` file in the project root:

   ```env
   DATABASE_URL="postgresql://USER:PASSWORD@HOST:PORT/DATABASE?schema=public"
   SESSION_SECRET="use-a-long-random-secret-here"
   APP_BASE_URL="http://localhost:3000"
   SUPABASE_URL="https://your-project.supabase.co"
   SUPABASE_SECRET_KEY="your-server-side-secret-key"
   SUPABASE_STORAGE_BUCKET="omnibox-files"
   ```

   You can start from `.env.example`. Set `DATABASE_URL` to your PostgreSQL connection string. `SESSION_SECRET` signs login sessions. `APP_BASE_URL` is optional in local development; set it to the deployed site URL when hosting the app so shared folder links use the correct domain. Set up the Supabase values as described below. Keep `.env` private and do not commit it.

4. Generate the Prisma Client and apply database migrations:

   ```sh
   npx prisma generate --config prisma7.config.ts
   npx prisma migrate dev --config prisma7.config.ts
   ```

   This applies the migrations already in `prisma/migrations`. Use `npx prisma migrate dev --name descriptive_name --config prisma7.config.ts` when you later change the schema and need to create a new migration.

## Run the app

Start the app with automatic server restarts when JavaScript files change:

```sh
npm run dev
```

Or start it once without automatic restarts:

```sh
npm start
```

Open [http://localhost:3000](http://localhost:3000).

## Tailwind CSS

Tailwind reads `src/input.css` and writes the compiled stylesheet to `public/css/styles.css`.

During development, run the watcher in a separate terminal while the app is running:

```sh
npm run watch:css
```

To build the stylesheet once (for example, before deployment):

```sh
npm run build:css
```

## Prisma Studio

With `DATABASE_URL` configured, open Prisma Studio to browse and edit database records:

```sh
npx prisma studio --config prisma7.config.ts
```

Stop the Studio process with `Ctrl+C`.

## Deploy to Render

The repository includes a `render.yaml` Blueprint for an Express web service and a PostgreSQL database.

1. Push the project to a GitHub repository.
2. In Render, choose **New + → Blueprint** and connect that repository.
3. Review the `omnibox` web service and `omnibox-db` database, then create the Blueprint.
4. Render builds the Prisma Client and Tailwind CSS, applies the checked-in migrations, and starts the app. It generates `SESSION_SECRET` and connects the app to the Blueprint database.
5. Open the service’s `onrender.com` URL after the deploy succeeds.

The Blueprint uses Render’s free web service and free PostgreSQL plan for a low-cost project deployment. Render’s free PostgreSQL databases expire 30 days after creation; upgrade the database or choose a longer-term PostgreSQL provider if you need to keep its data. The free web service has an ephemeral filesystem, so this app stores uploads in Supabase Storage instead.

If you already have a production PostgreSQL database you want to keep, edit the Blueprint to use that database connection instead of creating `omnibox-db`. Never commit its connection string; set it as the Render service’s `DATABASE_URL` environment variable.

## Supabase file storage

Uploaded files are stored in a **private Supabase Storage bucket**. The database stores file metadata, the object path (`storageKey`), and the private object URL (`fileUrl`). The server creates short-lived signed download URLs after checking the owner or an active folder share.

### Configure Supabase Storage

1. Create or open a Supabase project.
2. In **Storage**, create a private bucket named `omnibox-files` (or choose another name and set `SUPABASE_STORAGE_BUCKET` to it).
3. Set the bucket’s maximum file size to at least 20 MB to match the Multer upload limit.
4. Copy the project URL and a server-side secret key from the Supabase project settings. Set them as `SUPABASE_URL` and `SUPABASE_SECRET_KEY` in local `.env` and in Render’s web service environment variables. The legacy service-role key can also be supplied as `SUPABASE_SERVICE_ROLE_KEY`.
5. Never expose the Supabase secret/service-role key in a browser or commit it to GitHub. The app uses it only from the Express server.

The bucket is private, so files are not publicly downloadable from their stored `fileUrl`. The app grants temporary access through signed URLs when an authorized owner or share-link visitor requests a download.

Existing database file rows created before the Supabase change have no `fileUrl` and refer to local uploads that may no longer exist on Render. Those old uploads cannot be downloaded; new uploads go to Supabase.

## Project structure

```text
controllers/   Express request handlers
lib/           Shared Prisma Client setup
               Supabase Storage integration
models/        Prisma query functions
prisma/        Prisma schema and migrations
public/        Static assets and compiled Tailwind CSS
routes/        Express routes
src/           Tailwind CSS input
views/         EJS templates
```
