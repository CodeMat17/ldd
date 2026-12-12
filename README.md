This is a [Next.js](https://nextjs.org) project bootstrapped with [`create-next-app`](https://nextjs.org/docs/app/api-reference/cli/create-next-app).

## Getting Started

First, run the development server:

```bash
npm run dev
# or
yarn dev
# or
pnpm dev
# or
bun dev
```

Open [http://localhost:3000](http://localhost:3000) with your browser to see the result.

You can start editing the page by modifying `app/page.tsx`. The page auto-updates as you edit the file.

This project uses [`next/font`](https://nextjs.org/docs/app/building-your-application/optimizing/fonts) to automatically optimize and load [Geist](https://vercel.com/font), a new font family for Vercel.

## Learn More

To learn more about Next.js, take a look at the following resources:

- [Next.js Documentation](https://nextjs.org/docs) - learn about Next.js features and API.
- [Learn Next.js](https://nextjs.org/learn) - an interactive Next.js tutorial.

You can check out [the Next.js GitHub repository](https://github.com/vercel/next.js) - your feedback and contributions are welcome!

## Deploy on Vercel

The easiest way to deploy your Next.js app is to use the [Vercel Platform](https://vercel.com/new?utm_medium=default-template&filter=next.js&utm_source=create-next-app&utm_campaign=create-next-app-readme) from the creators of Next.js.

Check out our [Next.js deployment documentation](https://nextjs.org/docs/app/building-your-application/deploying) for more details.

## Deploying to Cloudflare Workers

The app runs on Cloudflare Workers through [OpenNext](https://opennext.js.org/cloudflare). The config is in `wrangler.jsonc` and `open-next.config.ts`.

### From GitHub (Workers Builds)

1. In the Cloudflare dashboard, go to **Workers & Pages → Create → Import a repository** and pick this repo.
2. Name the Worker **`ldd`**, the same as `name` in `wrangler.jsonc`.
3. Build settings:
   - Build command: `yarn opennextjs-cloudflare build`
   - Deploy command: `yarn opennextjs-cloudflare deploy`
   - Root directory: `/`
4. Under **Build variables**, add `NEXT_PUBLIC_CONVEX_URL`, set to the production Convex URL. It is inlined at build time, so the build fails without it.

Cloudflare detects Yarn 1 from `yarn.lock`.

### From your machine

```bash
yarn preview   # build and run in the local Workers runtime
yarn deploy    # build and deploy (runs `wrangler login` the first time)
```

### Convex

- Deploy the backend to production with `npx convex deploy`. Use that deployment's URL for `NEXT_PUBLIC_CONVEX_URL`.
- Copy any environment variables from the dev deployment to production. `npx convex env list` shows them.
- Create the first account on production with `npx convex run users:createSystemAdmin '{"name":"Full Name","username":"jdoe"}' --prod`. System administrators are created only from the CLI; `users:grantSystemAdmin` and `users:revokeSystemAdmin` (both take `{"username":"..."}`) promote or demote an existing account.

> Cache Components (`cacheComponents`) is turned off: OpenNext on Cloudflare does not support it yet, and pages hang in the Worker when it is on.
