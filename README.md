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
   ```

   Set `DATABASE_URL` to your PostgreSQL connection string. `SESSION_SECRET` signs login sessions. `APP_BASE_URL` is optional in local development; set it to the deployed site URL when hosting the app so shared folder links use the correct domain. Keep `.env` private and do not commit it.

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

The Blueprint uses Render’s free web service and free PostgreSQL plan for a low-cost project deployment. Render’s free PostgreSQL databases expire 30 days after creation; upgrade the database or choose a longer-term PostgreSQL provider if you need to keep its data. The free web service also has an ephemeral filesystem, so locally uploaded files can disappear after a restart or deploy. This project will move uploads to Supabase Storage in the next step.

If you already have a production PostgreSQL database you want to keep, edit the Blueprint to use that database connection instead of creating `omnibox-db`. Never commit its connection string; set it as the Render service’s `DATABASE_URL` environment variable.

## Current file storage

Uploaded files are currently saved in the local `uploads/` directory. The database stores each file’s metadata and storage key. This is suitable for local development, but local files may not persist on hosting platforms that use ephemeral filesystems. Configure persistent storage or move uploads to a cloud storage service before relying on deployed uploads.

## Project structure

```text
controllers/   Express request handlers
lib/           Shared Prisma Client setup
models/        Prisma query functions
prisma/        Prisma schema and migrations
public/        Static assets and compiled Tailwind CSS
routes/        Express routes
src/           Tailwind CSS input
uploads/       Locally stored uploaded files
views/         EJS templates
```
