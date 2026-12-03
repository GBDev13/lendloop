<p align="center">
  <img src="src/app/icon.svg" width="64" height="64" alt="" />
</p>

<h1 align="center">LendLoop</h1>

<p align="center">
  A tool library for your street. List what you own, lend it to a neighbor,
  get it back.
</p>

<p align="center">
  <a href="#run-it-locally">Run it locally</a> ·
  <a href="#architecture">Architecture</a> ·
  <a href="#access-control">Access control</a> ·
  <a href="#automation">Automation</a> ·
  <a href="#security-decisions-and-threat-model">Threat model</a>
</p>

<p align="center">
  <img src="docs/screenshots/landing.png" alt="LendLoop landing page: Borrow what you need. Lend what you don't." width="920" />
</p>

You list a tool, someone asks to borrow it for a few days, you approve or
decline, and you mark it returned when it comes back. Two n8n workflows handle
the emails: one for every change on a request, one that reminds borrowers
about overdue tools every morning.

## What it does

- **Public page with no personal data.** Visitors see tool names and
  categories. Descriptions, owners and dates appear after sign-in.
- **Borrowing by date range.** The calendar blocks days that are already
  booked, and approving one request declines the pending ones that overlap it.
- **Live updates.** Every list is a Convex subscription, so an approval shows
  up on the borrower's screen without a reload.
- **Roles enforced on the server.** Every Convex function checks who is
  calling. Admins see all loans, remove listings and mark Trusted Lenders.
- **Automation you can audit.** Each loan shows which notifications and
  reminders went out. Failed deliveries and failed workflow runs land in the
  admin page, with a retry button.

<table>
  <tr>
    <td width="58%">
      <picture>
        <source media="(prefers-color-scheme: dark)" srcset="docs/screenshots/tools-dark.png" />
        <img src="docs/screenshots/tools.png" alt="Tool list with category filter" />
      </picture>
    </td>
    <td width="42%">
      <img src="docs/screenshots/borrow-dialog.png" alt="Borrow dialog with a date range picked on the calendar" />
    </td>
  </tr>
  <tr>
    <td align="center"><sub>All tools, filtered by category. Follows your GitHub theme.</sub></td>
    <td align="center"><sub>Requesting a tool. Booked days are struck through.</sub></td>
  </tr>
  <tr>
    <td>
      <img src="docs/screenshots/admin-loans.png" alt="Admin table of every loan with its automation activity" />
    </td>
    <td>
      <img src="docs/screenshots/requests.png" alt="My requests: a pending request and a cancelled one" />
    </td>
  </tr>
  <tr>
    <td align="center"><sub>Admin: every loan and what the automations did for it.</sub></td>
    <td align="center"><sub>My requests, with the notification trail.</sub></td>
  </tr>
  <tr>
    <td>
      <img src="docs/screenshots/admin-automation.png" alt="Admin automation tab listing a failed delivery and a failed workflow run" />
    </td>
    <td>
      <img src="docs/screenshots/public-list.png" alt="Public list of available tools showing only name and category" />
    </td>
  </tr>
  <tr>
    <td align="center"><sub>Admin: a delivery that failed and a workflow run that failed.</sub></td>
    <td align="center"><sub>The public list: name and category, nothing else.</sub></td>
  </tr>
</table>

## Contents

- [Stack](#stack)
- [Run it locally](#run-it-locally)
- [Environment variables](#environment-variables)
- [Architecture](#architecture)
- [Access control](#access-control)
- [Automation](#automation)
- [Security decisions and threat model](#security-decisions-and-threat-model)
- [Data minimization](#data-minimization)
- [Tests](#tests)
- [Production note](#production-note)
- [Known limitations](#known-limitations)
- [Project layout](#project-layout)

## Stack

| Layer      | Choice                                                                    |
| ---------- | ------------------------------------------------------------------------- |
| Web        | Next.js 16 (App Router), React 19, TypeScript strict                      |
| Auth       | Clerk, connected to Convex through Clerk's Convex integration             |
| Backend    | Convex: database, queries, mutations, HTTP actions, scheduler, cron       |
| Automation | n8n 3 self-hosted in Docker, Mailpit as the local mail catcher            |
| Data layer | TanStack Query over the Convex subscription (`@convex-dev/react-query`)   |
| Forms      | TanStack Form                                                             |
| Tables     | TanStack Table v9                                                         |
| UI         | Tailwind CSS v4, shadcn/ui with a custom theme, Motion for animation      |
| Tests      | Vitest with `convex-test` (the functions run against an in-memory Convex) |

## Run it locally

You need Node 22 or newer, Docker, and a free [Clerk](https://clerk.com)
application.

Everything runs on your machine. Convex is used as a **local deployment**,
because the two integration directions talk over loopback: Convex posts to n8n
at `127.0.0.1:5678`, and n8n calls Convex at `host.docker.internal:3211`. See
[Using a cloud Convex deployment](#using-a-cloud-convex-deployment) for the
other option.

**1. Install**

```bash
npm install
cp .env.example .env.local
```

**2. Clerk**

1. Create an application in the [Clerk dashboard](https://dashboard.clerk.com).
2. Open <https://dashboard.clerk.com/apps/setup/convex> and activate the Convex
   integration. It adds the `aud: "convex"` claim Convex expects and shows the
   **Frontend API URL**.
3. Fill in `.env.local`: `NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY` and
   `CLERK_SECRET_KEY` from the API keys page, and `CLERK_JWT_ISSUER_DOMAIN`
   with the Frontend API URL.
4. Under **User & authentication**, turn on **First and last name** and make
   it required, so sign-up by email asks for a name. (Google sign-in already
   brings one.)
5. Under **Sessions > Customize session token**, add these claims and save:

   ```json
   {
     "name": "{{user.full_name}}",
     "given_name": "{{user.first_name}}",
     "email": "{{user.primary_email_address}}",
     "email_verified": "{{user.email_verified}}"
   }
   ```

   Clerk's session token carries no profile data by default. Convex reads the
   member's name and email from these signed claims, so the app never has to
   trust a name or an address sent by the browser. Without them the app still
   works, but everyone is called "Neighbor" and nobody receives email.

**3. Convex** (keep this terminal open)

```bash
npx convex dev --configure new --dev-deployment local
```

It writes `CONVEX_DEPLOYMENT`, `NEXT_PUBLIC_CONVEX_URL` and
`NEXT_PUBLIC_CONVEX_SITE_URL` to `.env.local`. The first push reports that
`CLERK_JWT_ISSUER_DOMAIN` is missing on the deployment; the next step sets it.
After the first run, `npm run dev:backend` is enough.

**4. n8n, Mailpit, secrets, workflows**

```bash
npm run setup:automation
```

[`scripts/setup-automation.sh`](scripts/setup-automation.sh) generates the
secrets that do not exist yet, starts the containers from
[`n8n/docker-compose.yml`](n8n/docker-compose.yml), uploads `.env.convex` to
the Convex deployment, creates the three n8n credentials, and imports and
publishes the three workflows. It is safe to run again.

On first visit n8n asks you to create its owner account at
<http://localhost:5678>. That account only protects the editor; the workflows
are already active.

**5. Web app**

```bash
npm run dev
```

Open <http://localhost:3000> and sign in.

**6. Make yourself an admin, and optionally add demo data**

Sign in once so your user exists, then:

```bash
npx convex run users:setRole '{"email":"you@example.com","role":"admin"}'
npx convex run seed:demo '{"overdueFor":"you@example.com"}'
```

`seed:demo` adds two lenders with eight tools. With `overdueFor` it also adds a
loan that is three days overdue for that account, so the reminder workflow has
something to do.

**7. See the automations work**

- Request a tool, approve it from another account: the emails show up in
  Mailpit at <http://localhost:8025>.
- Overdue reminders run at 09:00. To run them now, open the "LendLoop - Overdue
  reminders" workflow in n8n and execute it from the "Run manually" trigger.
- Each loan card in the app shows what the automations did for it.

### Using a cloud Convex deployment

With a cloud dev deployment, Convex cannot reach `127.0.0.1` and n8n has to
call the public Convex URL. Two values change:

- `N8N_WEBHOOK_URL` in `.env.convex`: a public URL of your n8n (n8n Cloud, or a
  tunnel to the local container).
- `convexSiteUrl` in the "Config" node of the overdue-reminders and
  error-handler workflows: `https://<deployment>.convex.site`.

## Environment variables

Secrets live in three places, one per runtime, and nowhere else. The templates
are [`.env.example`](.env.example),
[`.env.convex.example`](.env.convex.example) and
[`n8n/.env.example`](n8n/.env.example).

**`.env.local`**, read by Next.js

| Variable                            | Purpose                                                                           |
| ----------------------------------- | --------------------------------------------------------------------------------- |
| `CONVEX_DEPLOYMENT`                 | Written by `npx convex dev`                                                       |
| `NEXT_PUBLIC_CONVEX_URL`            | Convex API URL, written by `npx convex dev`                                       |
| `NEXT_PUBLIC_CONVEX_SITE_URL`       | Convex HTTP actions URL, written by `npx convex dev`                              |
| `NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY` | Clerk publishable key (public by design)                                          |
| `CLERK_SECRET_KEY`                  | Clerk secret key, server only                                                     |
| `CLERK_JWT_ISSUER_DOMAIN`           | Clerk Frontend API URL. Not read by Next.js; the setup script copies it to Convex |

**`.env.convex`**, uploaded to the Convex deployment and read by Convex functions

| Variable                  | Purpose                                                                            |
| ------------------------- | ---------------------------------------------------------------------------------- |
| `CLERK_JWT_ISSUER_DOMAIN` | The only token issuer Convex accepts                                               |
| `N8N_WEBHOOK_URL`         | Where Convex posts loan events                                                     |
| `N8N_WEBHOOK_SECRET`      | HMAC key. Convex signs webhook bodies with it; n8n holds it in a Crypto credential |
| `N8N_API_SECRET`          | Bearer token n8n presents to Convex; held in an n8n Header Auth credential         |

**`n8n/.env`**, read by the n8n container

| Variable             | Purpose                                          |
| -------------------- | ------------------------------------------------ |
| `N8N_VERSION`        | The n8n version the workflows were exported from |
| `N8N_ENCRYPTION_KEY` | Encrypts the credentials n8n stores on disk      |
| `GENERIC_TIMEZONE`   | Timezone of the daily reminder schedule          |

Workflows never read environment variables (`N8N_BLOCK_ENV_ACCESS_IN_NODE` is
on), so the only way a workflow reaches a secret is through a credential.

## Architecture

```mermaid
flowchart LR
  subgraph Browser
    UI[Next.js app]
  end
  Clerk[Clerk]
  subgraph Convex
    FN[Queries and mutations<br/>auth and roles checked here]
    DB[(Database)]
    OUT[Outbox: notificationEvents<br/>deliver action, retry, cron sweeper]
    HTTP[HTTP actions /n8n/*<br/>bearer token]
  end
  subgraph n8n
    W1[Request notifications<br/>webhook, HMAC check, dedupe]
    W2[Overdue reminders<br/>daily schedule]
    W3[Error handler]
  end
  Mail[SMTP<br/>Mailpit locally]

  UI -- session --> Clerk
  UI -- "Clerk JWT, live queries" --> FN
  FN --> DB
  FN -- same transaction --> OUT
  OUT -- "POST, signed body" --> W1
  W1 --> Mail
  W2 -- "GET overdue loans" --> HTTP
  W2 --> Mail
  W2 -- "POST reminder result, idempotency key" --> HTTP
  W3 -- "POST failure" --> HTTP
  HTTP --> DB
```

The browser talks to Convex directly over a WebSocket. Next.js serves the pages
and guards the signed-in routes ([`src/proxy.ts`](src/proxy.ts)), but it is not
in the data path and holds no authority: every rule is enforced in Convex.

### Data model

[`convex/schema.ts`](convex/schema.ts)

| Table                | What it holds                                                         |
| -------------------- | --------------------------------------------------------------------- |
| `users`              | Clerk identity, display name, email, role, Trusted Lender flag        |
| `tools`              | A listing: owner, name, category, condition, description, soft delete |
| `loans`              | A request and its life: tool, lender, borrower, date range, status    |
| `notificationEvents` | Outbox of webhooks to n8n with delivery status and attempts           |
| `reminders`          | One row per loan per day, keyed by `<loanId>:<date>`                  |
| `automationFailures` | Failed n8n runs, reported by the error workflow                       |

### Loan lifecycle

```mermaid
stateDiagram-v2
  [*] --> pending: borrower requests
  pending --> approved: lender approves
  pending --> declined: lender declines
  pending --> cancelled: borrower cancels
  approved --> returned: lender marks returned
```

Rules worth knowing ([`convex/loans.ts`](convex/loans.ts)):

- Several people can have a pending request for the same days. The conflict is
  resolved at approval: approving one declines the pending requests that
  overlap it, in the same transaction, so two approved loans never overlap.
- An approved loan that is past its end date keeps the tool unavailable until
  the lender marks it returned.
- Only the lender marks a tool as returned. They are the one who knows it is
  back.
- Removing a listing is a soft delete. Pending requests are declined; a loan
  that is already approved stays so the return can still be recorded.

## Access control

Roles are `user` and `admin`, stored on the user row in Convex. The client
never decides anything: it hides what you cannot do, and the server refuses it
regardless.

Every public function is built from one of five builders in
[`convex/lib/functions.ts`](convex/lib/functions.ts):

| Builder                       | Who can call it                              |
| ----------------------------- | -------------------------------------------- |
| `publicQuery`                 | Anyone. Used once, for the landing page list |
| `userQuery`, `userMutation`   | A signed-in user with a row in `users`       |
| `adminQuery`, `adminMutation` | A signed-in user whose role is `admin`       |

The check runs before the handler, so a handler cannot forget it. Ownership is
checked inside the handler with the helpers in
[`convex/lib/auth.ts`](convex/lib/auth.ts): `assertOwnsTool` for listings and
`loadLoanAs(ctx, user, loanId, "lender" | "borrower")` for loans. A loan you
are not part of answers `NOT_FOUND`, not `FORBIDDEN`, so ids cannot be probed.

| Action                           | User               | Admin     |
| -------------------------------- | ------------------ | --------- |
| List, edit a tool                | Own tools          | Own tools |
| Remove a listing                 | Own tools          | Any tool  |
| Request to borrow                | Other people's     | Same      |
| Approve, decline, mark returned  | Loans on own tools | Same      |
| Cancel a pending request         | Own requests       | Same      |
| See all loans and members        | No                 | Yes       |
| Mark a member as Trusted Lender  | No                 | Yes       |
| See and retry failed automations | No                 | Yes       |

Nobody becomes an admin through the app. The role is set with an internal
function that only someone with deploy access to the Convex project can run:

```bash
npx convex run users:setRole '{"email":"you@example.com","role":"admin"}'
```

The public landing page gets tool **name and category only**. That is enforced
by the `returns` validator of `tools.listPublic`
([`convex/tools.ts`](convex/tools.ts)): Convex rejects the response if the
handler ever returns another field.

## Automation

The exported workflows are in [`n8n/workflows`](n8n/workflows). They reference
credentials by id and name and contain no secret values.

### 1. Request notifications (Convex to n8n)

```mermaid
sequenceDiagram
  participant M as Convex mutation
  participant O as Outbox + deliver action
  participant N as n8n webhook
  participant S as SMTP
  M->>O: insert notificationEvents row (same transaction)
  O->>N: POST body + X-LendLoop-Signature
  N->>N: HMAC over raw bytes, constant-time compare, sentAt within 5 min
  N-->>O: 200 (or 401)
  O->>O: mark delivered, or schedule retry
  N->>N: drop if eventId was already processed
  N->>S: send email (3 tries)
```

- **Outbox.** A mutation that changes a loan inserts a `notificationEvents` row
  in the same transaction and schedules the `deliver` action
  ([`convex/notifications.ts`](convex/notifications.ts)). If the mutation rolls
  back there is no notification; if it commits the notification cannot be lost.
- **Signing.** The body is signed with HMAC-SHA256 and sent as
  `X-LendLoop-Signature: sha256=<hex>`. `sentAt` is inside the signed body.
- **Verification in n8n.** The webhook keeps the raw bytes, a Crypto node
  computes the HMAC with the credential, and a Code node compares with
  `crypto.timingSafeEqual` and rejects anything older than five minutes. A bad
  request gets `401` and nothing else happens.
- **Idempotency.** After the `200`, a Remove Duplicates node keyed on `eventId`
  drops a delivery that n8n has already processed, so a retry from Convex never
  sends a second email.
- **Retries.** Convex retries a failed delivery after 30 s, 2 min, 10 min and
  30 min, then marks it `failed`. A cron
  ([`convex/crons.ts`](convex/crons.ts)) picks up deliveries whose action died
  mid-flight. Failed deliveries are listed in the admin area with a retry
  button.

Events: `request.created` and `request.cancelled` go to the lender;
`request.approved`, `request.declined` and `loan.returned` go to the borrower.

### 2. Overdue reminders (n8n to Convex and back)

```mermaid
sequenceDiagram
  participant N as n8n (09:00 daily)
  participant C as Convex HTTP actions
  participant S as SMTP
  N->>C: GET /n8n/overdue-loans (bearer)
  C-->>N: loans not yet reminded today, each with an idempotency key
  loop each loan
    N->>S: send reminder
    N->>C: POST /n8n/reminders {idempotencyKey, status: sent | failed}
    C-->>N: recorded | duplicate | updated
  end
```

- **Auth.** n8n presents `Authorization: Bearer <N8N_API_SECRET>` from a Header
  Auth credential. Convex compares in constant time and answers `503` if the
  secret is not configured, never "open"
  ([`convex/http.ts`](convex/http.ts)).
- **Idempotent write-back.** The key is `<loanId>:<date>`. A second write with
  the same key answers `duplicate` and changes nothing; the only allowed change
  is `failed` to `sent`, answered as `updated`
  ([`convex/automation.ts`](convex/automation.ts)). The fetch also skips loans
  already reminded today, so running the workflow twice sends nothing twice.
- **Failures.** If the email fails, the workflow writes `failed` with the
  reason, then stops with an error so the run is marked failed in n8n.

### 3. Error handler

Both workflows name "LendLoop - Error handler" as their error workflow. It
posts the workflow name, node, message and execution id to
`POST /n8n/failures`, which is idempotent on the execution id. The admin area
lists those failures. HTTP and email nodes retry three times, five seconds
apart, before a run counts as failed.

### Automation activity

Each loan card shows what the automations did for it: which notifications were
delivered, are pending or failed, and which reminders went out. It is read from
`notificationEvents` and `reminders`, the same rows the integration uses.

## Security decisions and threat model

What is being protected: members' email addresses, the integrity of loans and
listings, the admin role, and the two integration secrets.

| Threat                                                  | Mitigation                                                                                                                                                    | Where                                                                 |
| ------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------- |
| Calling a Convex function directly, skipping the UI     | Every function authenticates and authorizes on the server through the builders; ownership is checked per document                                             | `convex/lib/functions.ts`, `convex/lib/auth.ts`                       |
| A user promoting themselves to admin                    | No public function writes `role`. New users are always created as `user`. Promotion is an internal function                                                   | `convex/users.ts`                                                     |
| Reading someone else's loans by guessing ids            | Loans are loaded through `loadLoanAs`; non-parties get `NOT_FOUND`                                                                                            | `convex/lib/auth.ts`                                                  |
| The public page leaking owner or description            | The `returns` validator limits the response to name and category                                                                                              | `convex/tools.ts`                                                     |
| Forged webhook to n8n (a fake "approved" email)         | HMAC-SHA256 over the raw body, constant-time compare, `401` otherwise                                                                                         | `convex/notifications.ts`, `n8n/workflows/request-notifications.json` |
| Replay of a captured webhook                            | `sentAt` is signed and must be under five minutes old; `eventId` is deduplicated                                                                              | same                                                                  |
| Anyone on the internet calling the `/n8n/*` endpoints   | Bearer secret, constant-time compare, fail closed when unset, 10 kB body limit, strict field checks                                                           | `convex/http.ts`                                                      |
| Double booking through two approvals at once            | The overlap check and the write are one serializable Convex transaction                                                                                       | `convex/loans.ts`                                                     |
| Duplicate emails from retries or a second scheduled run | `eventId` dedupe in n8n; `<loanId>:<date>` key in Convex                                                                                                      | `convex/automation.ts`                                                |
| Secrets in the repository or in exported workflows      | Secrets exist only in gitignored env files, the Convex environment and n8n credentials. Workflows hold credential ids. `.env*` is ignored except the examples | `.gitignore`, `n8n/workflows`                                         |
| A workflow reading the container's secrets              | `N8N_BLOCK_ENV_ACCESS_IN_NODE=true`; Code nodes may import only `crypto`                                                                                      | `n8n/docker-compose.yml`                                              |
| Reaching n8n from the network                           | Ports are bound to `127.0.0.1` in the local stack                                                                                                             | `n8n/docker-compose.yml`                                              |
| Stored XSS through tool names or descriptions           | React escapes all output and no HTML is rendered from user input. Emails are plain text. Input is trimmed and length-limited on the server                    | `convex/lib/validation.ts`                                            |
| Flooding listings or requests                           | Per-user caps (50 listings, 20 open requests); loans capped at 30 days and 180 days ahead                                                                     | `convex/lib/constants.ts`                                             |
| Trusting the client's clock                             | The client sends `today` only so labels match the user's day. The overdue list and the reminder key use the server clock                                      | `convex/http.ts`                                                      |

Decisions that were a trade-off:

- **The HMAC covers the body only**, with the timestamp inside it, instead of a
  separate signed timestamp header. One value to sign and nothing unsigned to
  trust: the age is believed only when the signature matches.
- **n8n to Convex uses a bearer secret, not an HMAC.** n8n's HTTP node attaches
  a credential as a header without any code. Signing each request would need a
  Code node that holds the secret, which is what the credential store is there
  to avoid. In production the call goes over TLS to a Convex-owned host.
- **n8n answers `200` right after verifying**, before sending the email. For
  Convex, "delivered" means "n8n accepted it". A failure after that point is
  n8n's to retry and to report through the error workflow. Holding the response
  until the email is sent would make Convex retry on slow SMTP and produce
  duplicates.
- **The user row is created on first sign-in** by a mutation, not by a Clerk
  webhook. One less public endpoint and one less secret; the cost is that a
  profile change in Clerk reaches Convex only at the next sign-in.

## Data minimization

What leaves Convex, and why:

| Destination               | Fields                                                                                | Why                                       |
| ------------------------- | ------------------------------------------------------------------------------------- | ----------------------------------------- |
| Public landing page       | Tool name, category                                                                   | Shows what is on offer, nothing personal  |
| Signed-in users           | Tool details, owner's display name and Trusted flag, booked date ranges without names | Enough to decide and to pick free days    |
| Parties of a loan         | The other party's display name                                                        | They need to know who to hand the tool to |
| n8n, request notification | Event id and type, loan id, tool name, dates, **recipient** name and email            | The address is needed to send the email   |
| n8n, overdue list         | Loan id, tool name, due date, days overdue, **borrower** name and email               | Same                                      |
| Admin                     | Member name, email, role, listing count; all loans with names                         | Moderation                                |

Not sent to n8n: anything about the other party, tool descriptions, Clerk ids,
roles. The emails do not name the other person. Email addresses are never shown
to other members. n8n keeps execution data, which contains the recipient
addresses, for seven days and then prunes it.

## Tests

```bash
npm test          # 50 tests, under a second
npm run typecheck
npm run lint
```

The tests run the real Convex functions against `convex-test`, including the
HTTP endpoints. They concentrate on what would hurt if it broke:

- [`convex/access.test.ts`](convex/access.test.ts): every protected function
  rejects a signed-out caller; admin functions reject a normal user; the public
  list exposes name and category only; listings and loans are closed to
  non-owners and non-parties.
- [`convex/loans.test.ts`](convex/loans.test.ts): the state machine, date
  validation on the server, overlap rules and auto-decline, late returns,
  listing removal.
- [`convex/automation.test.ts`](convex/automation.test.ts): bearer auth on the
  endpoints, the overdue list, idempotent reminder write-back
  (`recorded`, `duplicate`, `updated`), failure reports, and the outgoing
  webhook: nothing is sent before the mutation commits, the signature verifies
  against the body, retries end in a recorded `failed` state.
- [`convex/lib/lib.test.ts`](convex/lib/lib.test.ts): date math, HMAC checked
  against Node's implementation, constant-time compare.

There are no browser tests. The UI was checked by hand.

## Production note

What I would change before real people used this.

**Secrets and rotation.** Keep the secrets in the platform stores only (Convex
environment, n8n credentials, the web host's environment) and rotate on a
schedule and on any suspicion. Rotation without downtime needs two valid values
for a while: Convex would accept `N8N_API_SECRET` and `N8N_API_SECRET_NEXT`,
and the n8n verification would accept either signing key; switch the sender,
then drop the old value. Today a rotation is: generate, upload to Convex,
update the n8n credential, with a few seconds where retries cover the gap.

**Rate limiting.** The per-user caps stop bulk abuse but not bursts. Add the
Convex rate limiter component on `tools.create` and `loans.request` (per user)
and on the `/n8n/*` endpoints (global), and turn on Clerk's bot protection for
sign-up.

**Audit logging.** Add an append-only `auditLog` table written in the same
transaction as every admin action (listing removal, Trusted Lender changes,
delivery retries) and every loan transition: actor, action, target, time. Role
changes through `users:setRole` should be logged too. Ship Convex logs to a log
store with retention.

**Monitoring and alerting.** The error workflow already records every failed
run in Convex. In production it should also page someone: a Slack or email node
in the same workflow, an alert when `notificationEvents` has rows that are
`failed` or pending for more than a few minutes, and a check that the daily
reminder run happened at all (a heartbeat written by the workflow, alert when
it is stale). Add error tracking to the web app.

**n8n hardening.** Run it behind TLS with the editor reachable only through SSO
or a VPN, and expose only the `/webhook/` path publicly. Use Postgres instead
of SQLite, queue mode with separate workers, a pinned image version, task
runners for Code nodes, and keep env access blocked. Keep `N8N_ENCRYPTION_KEY`
in a secret manager: losing it loses every credential. Shorten or disable
saving successful execution data, since it contains recipient addresses.
Restrict the webhook by source IP if the Convex egress range allows it.

**Backups.** Schedule Convex backups (daily, with retention) and test a
restore. Back up the n8n database and encryption key separately. The workflows
are in git, so n8n can be rebuilt from this repository plus its credentials.

**Admin provisioning.** Running a CLI command is fine for one admin. For a
team, move the role into Clerk (organization roles or a custom claim in the
session token) so it is granted and revoked in one place with Clerk's own audit
trail, require MFA for admins, and have Convex read the claim from the verified
token instead of its own table.

**Email.** Replace Mailpit with a real provider (only the SMTP credential
changes), set up SPF, DKIM and DMARC, and add a notification preference before
sending reminders to real people.

**Account deletion.** Handle Clerk's `user.deleted` webhook to remove or
anonymize the user row, their listings and their name in past loans.

## Known limitations

- Dates are calendar days in UTC on the server. The request form accepts
  "today" with one day of slack so users west and east of UTC are not blocked,
  and "overdue" flips at UTC midnight, not the user's.
- The admin lists load the latest 200 rows without pagination, and the tools
  list is not paginated either. Fine for a neighborhood, not for a city.
- A user who never signs in again keeps the name and email they had at their
  last sign-in.
- Notifications are email only, and there is no per-user preference.
- If a loan event is accepted by n8n and the email then fails three times, the
  failure shows in the admin area as a failed workflow run, but the loan card
  still says the notification was delivered, because delivery is tracked up to
  n8n's `200`.
- The Remove Duplicates node keeps a bounded history of event ids. An event
  that fell out of it would also be far older than the five-minute window, so
  it is rejected by the age check first.
- No browser tests.

## Project layout

```
convex/            schema, functions, HTTP actions, cron, tests
  lib/             auth, function builders, validation, dates, crypto
docs/screenshots/  images used in this README
n8n/
  docker-compose.yml
  workflows/       exported workflow JSON
scripts/           setup-automation.sh, export-workflows.sh
src/
  app/             landing page, signed-in routes under (app)/
  components/      app shell, dialogs, cards, admin, ui/ (shadcn)
  proxy.ts         Clerk route protection
```

`npm run n8n:export` writes the three workflows from the running container
back into `n8n/workflows` after you edit them in the n8n UI.
