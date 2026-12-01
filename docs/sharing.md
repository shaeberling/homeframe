# Sharing a house

A second dashboard, for people outside the house: the weather, the
temperatures with their history and the batteries of one house, with nothing
about the people in it. It runs apart from your own dashboard, typically on
Google Cloud Run, where it costs nothing while nobody is looking.

## What it shows, and what it doesn't

The shared dashboard is the same page, from the same server, started in
*shared* mode (`shared:` in its config, or `--shared`). Whatever else the
config says, that mode leaves out:

- **people and places**: no `people`, no `places`;
- **doors, motion and shades**: no `activity`;
- **the calendar and to-do lists** (the frame's), and the frame itself;
- **batteries of devices that tell when people come and go**: those of a
  motion, occupancy, presence, door, window or garage door sensor, and of a
  phone (a device with a `device_tracker`). A battery sensor whose device
  Home Assistant doesn't name is left out too.

It serves the page, `/api/dashboard`, `/api/history`, `/api/key` (see
below) and `/healthz`, and answers every other route with a 404. Errors
don't say where Home Assistant is (the server's log does).

What remains is up to the config, as usual: `panels`, `batteries`, the
weather, and `lights` or `power` if you add them. Lights and power show
whether someone is home too, so think twice before you do.

It also works differently: nothing runs in the background. A request asks
Home Assistant for news if the last answer is older than
`server.poll_interval`, and every viewer in the meantime gets the same
answer. Pages poll at that interval; there are no push updates, which a
shared dashboard without doors and motion doesn't need.

## Who can see it

With `shared.key` set, the link carries the key after a `#`:

```
https://homeframe-abc123-uc.a.run.app/#key=<the key>
```

Browsers never send what follows the `#` to a server, so the key ends up in
no request log; Cloud Run, for one, logs the address of every request. The
page hands the key to the server once, gets a cookie for it, and drops it
from the address bar. Without the key or the cookie, the page only says how
to get in: its files are as public as this repository, the house's data
isn't.

Anyone you send the link to can pass it on, so treat it like a password. To
shut everybody out, change the key; open pages then empty themselves.

Generate one with:

```sh
python3 -c "import secrets; print(secrets.token_urlsafe(24))"
```

## The token

Home Assistant has no read-only tokens: whoever holds one can switch things,
not only read them. Give the shared dashboard its own:

1. In Home Assistant, **Settings → People → Users → Add user**, for example
   *Dashboard viewer*. Leave *Administrator* off, and *Can only log in from
   the local network* off as well.
2. Log in as that user (a private browser window), open its profile →
   **Security → Long-lived access tokens → Create token**.

The token is only ever in Secret Manager and the running service; homeframe
never writes to Home Assistant. To revoke it, delete the token, or the user.

## The config

A config file of its own, outside the repository — say
`~/homeframe-shared.yaml` — or next to the main one as
`server/config-<name>.yaml`, which git ignores as well:

```yaml
server:
  poll_interval: 30          # how fresh the values are, at most

language: en                 # or de

instances:
  - id: home
    name: Home
    url: https://home.example.com      # must be reachable from the internet
    token: "THE VIEWER'S TOKEN"
    batteries: all

panels:
  - title: Temperatures
    sensors:
      - sensor.living_room_temperature
      - entity: sensor.basement_temperature
        humidity: sensor.basement_humidity

shared:
  key: "THE_KEY"
```

Try it locally first:

```sh
cd server
.venv/bin/python -m homeframe --config ~/homeframe-shared.yaml --port 8092
open "http://localhost:8092/#key=THE_KEY"
```

To see shared mode without a Home Assistant: `--demo --shared`.

## Deploying to Cloud Run

Once, with the [gcloud CLI](https://cloud.google.com/sdk/docs/install)
logged in (`gcloud auth login`) and a project with billing set. A billing
account pays for only a few projects at first (five); if linking a new one
fails with *Cloud billing quota exceeded*, use a project that already has
billing (everything below is named `homeframe…` and keeps to itself), or
ask Google for more.

```sh
gcloud config set project YOUR_PROJECT
gcloud config set run/region us-central1
gcloud services enable run.googleapis.com cloudbuild.googleapis.com \
    artifactregistry.googleapis.com secretmanager.googleapis.com

# The config, token and key included, as a secret.
gcloud secrets create homeframe-config --data-file="$HOME/homeframe-shared.yaml"

# A service account that may read that secret and nothing else.
gcloud iam service-accounts create homeframe-shared
PROJECT=$(gcloud config get project)
gcloud secrets add-iam-policy-binding homeframe-config \
    --member="serviceAccount:homeframe-shared@$PROJECT.iam.gserviceaccount.com" \
    --role=roles/secretmanager.secretAccessor
```

Then, from the repository root, to deploy and after every change:

```sh
gcloud run deploy homeframe --source server \
    --service-account="homeframe-shared@$(gcloud config get project).iam.gserviceaccount.com" \
    --set-secrets=/secrets/config.yaml=homeframe-config:latest \
    --allow-unauthenticated \
    --max-instances=1 --cpu-boost
```

- `--source server` builds `server/Dockerfile` in Cloud Build. Only the code
  is uploaded: `server/.gcloudignore` keeps out every `.yaml`, so a config is
  never part of the image.
- `--set-secrets` mounts the config where the image looks for it.
- `--allow-unauthenticated` lets browsers reach the service at all; the key
  is what keeps strangers out.
- `--max-instances=1` gives every viewer the same cache, so Home Assistant
  is asked at most once per `poll_interval`, however many are looking.
- `--cpu-boost` shortens the first request after a quiet spell, which starts
  the server and asks Home Assistant before it answers (a few seconds).

On Cloud Run, `/healthz` never reaches the server: Google's front end keeps
some paths ending in `z` for itself and answers them with its own 404.
Nothing there needs it; Cloud Run checks that the server listens on its
port instead.

The deploy prints the service's URL; the link to share is that URL with
`/#key=…`, or a domain of your own (below).

To change the config, add a version of the secret and deploy again, so a
new revision reads it:

```sh
gcloud secrets versions add homeframe-config --data-file="$HOME/homeframe-shared.yaml"
gcloud run deploy homeframe --source server ...   # as above
```

Logs, including why Home Assistant isn't answering:

```sh
gcloud run services logs read homeframe --limit 50
```

## A domain of your own

Cloud Run maps a domain of your own only in some regions, and only as a
preview; Google's load balancer, the supported way, costs about $18 a month.
With the domain on Cloudflare, a Worker does it for free:
`server/deploy/cloudflare/worker.js` passes every request for, say,
`dash.example.com` on to the service's `run.app` address.

```sh
cd server/deploy/cloudflare
cp wrangler.example.toml wrangler.toml   # your domain and the service's address; git-ignored
npx wrangler login
npx wrangler deploy
```

Cloudflare creates the domain's DNS record and certificate, and the link
becomes `https://dash.example.com/#key=…`; the `run.app` one keeps working.
The Worker turns plain http into https, so the key never travels
unencrypted, and keeps nothing in Cloudflare's cache. Cloudflare's free plan
allows 100,000 requests a day; a page open around the clock makes about
3,000 with a `poll_interval` of 30 seconds.

## What it costs

Cloud Run bills by request (the default): only while a request is being
answered, rounded up to 100 ms, and nothing while the service is idle. A
page left open around the clock makes a request every `poll_interval`, which
stays well inside the monthly free tier; so do several. Cloud Build and
Artifact Registry add cents for the image. A
[budget alert](https://cloud.google.com/billing/docs/how-to/budgets) on the
project is still a good idea.
