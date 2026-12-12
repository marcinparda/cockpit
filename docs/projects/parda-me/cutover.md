# parda.me cutover runbook

Moving `parda.me` from Vercel (Astro repo `marcinparda/parda.me`) to the `parda-me` container on the Pi. The agent built and deployed the container; these steps are the owner's.

## Before

1. Merge the PR. Deploy App builds `ghcr.io/marcinparda/cockpit-parda-me` and `deploy-apps.sh` starts the `parda-me` container on port 4200.
2. On the Pi, check it answers:

   ```bash
   curl -sI http://localhost:4200/ | head -3          # 301, Location: /about
   curl -s http://localhost:4200/blog.xml | head -c 200
   curl -s -o /dev/null -w '%{http_code}\n' http://localhost:4200/nope   # 404
   ```

## Switch

3. Cloudflare Zero Trust → Networks → Tunnels → the Pi's tunnel → Public Hostname: add (or point) `parda.me` → `http://localhost:4200`. If you serve `www.parda.me`, point it there too or redirect it to `parda.me`.
4. DNS: make `parda.me` a proxied CNAME to the tunnel (Cloudflare creates it with the hostname). Remove the old Vercel `A`/`CNAME` records for `parda.me`.
5. Check from outside: `https://parda.me/` redirects to `/about`, a post such as `https://parda.me/blog/dal/` loads, `https://parda.me/blog.xml` lists items whose links open, and `https://parda.me/cv.pdf` downloads (the CV App sends anonymous visitors there).

## After

6. Vercel: remove the `parda.me` domain from the project, then delete or pause the project.
7. GitHub: archive `marcinparda/parda.me` (Settings → Archive this repository). New posts go to `cockpit-app/apps/parda-me/content/posts/`.
8. `blog-writer` plugin skill: point it at `cockpit-app/apps/parda-me/content/posts/` (frontmatter `title`, `pubDate`, `tags`, optional `description` and `draft`; images in `content/posts/images/`, linked as `./images/<file>`).

## Rollback

Point the tunnel hostname back at Vercel's records (step 4 in reverse) and re-add the domain in Vercel. The Pi container can keep running.
