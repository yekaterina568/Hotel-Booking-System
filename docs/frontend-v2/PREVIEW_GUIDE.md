# Compare Frontend V1 and V2

| Version | Frontend | Backend | Database |
| --- | --- | --- | --- |
| V1, tag `bis-final-v1` | [127.0.0.1:3000](http://127.0.0.1:3000/) | 127.0.0.1:8080/api | Existing synthetic demonstration through PostgreSQL port 55426 |
| V2, branch `codex/frontend-v2` | [127.0.0.1:3001](http://127.0.0.1:3001/) | 127.0.0.1:8081/api | A separate PostgreSQL 17 container on port 55427 and volume `hotel-booking-frontend-v2-data` |

Both applications can stay open. Sign in separately on each origin. V2 accepts both `http://127.0.0.1:3001` and `http://localhost:3001`. The browser reads `window.HOTEL_API_BASE_URL` before loading `auth.js`. The included `runtime-config.js` uses port 8081 when the web app is served on port 3001. For another setup, provide the browser global before the runtime config and set the frontend origin list on the backend.

## Keep the launch environments separate

Use a dedicated terminal for each version. Load only the environment file for the version you are launching. Sourcing the V2 preview environment in your current shell exports `SERVER_PORT=8081`, `SERVER_ADDRESS`, the V2 PostgreSQL port and credentials, staff credentials, and `HOTEL_FRONTEND_ORIGINS` for subsequent commands. Changing directories keeps those exports. Even a subshell inherits them if its parent is already using the V2 environment.

If you previously sourced the V2 file in your working shell, switch to a fresh terminal session before running V1 or the ordinary Compose setup. Use the V1 demo environment or the ordinary project's own `.env` there. When you need V2 settings for a command from a clean shell, source them inside a subshell so its exports expire when it exits. [Ordinary launch](../../README.md#run-locally) · [V1 launch](../final/DEMO_GUIDE.md#start-the-application) · [V2 test commands](TEST_REPORT.md#reproduce)

## Start V2

Install JDK 26, Docker with the `postgres:17` and `nginx:alpine` images, and Python 3. Run these from the V2 worktree in the first terminal. The command creates its isolated containers, generates private demonstration credentials, builds the API, and keeps the API in the foreground.

```sh
HOTEL_V2_STATE_DIR=/tmp/hotel-booking-frontend-v2 ./docs/frontend-v2/preview.sh start
```

After API startup, run the seed in a second terminal. The launcher loads the V2 environment for `start` and `seed`. The `env` command prints the path to the private credentials file for browser sign-in.

```sh
HOTEL_V2_STATE_DIR=/tmp/hotel-booking-frontend-v2 ./docs/frontend-v2/preview.sh seed
HOTEL_V2_STATE_DIR=/tmp/hotel-booking-frontend-v2 ./docs/frontend-v2/preview.sh env
```

Open the V2 link above. The seed adds River Park Hotel and rooms, publishes two sample reviews, and creates two synthetic stays. Use the credentials from the private local file in the table.

| Role | Login | Password variable |
| --- | --- | --- |
| Guest | `v2-demo-guest` | `HOTEL_DEMO_GUEST_PASSWORD` |
| Receptionist | `v2-demo-reception` | `HOTEL_RECEPTIONIST_PASSWORD` |
| Housekeeping | `v2-demo-housekeeping` | `HOTEL_HOUSEKEEPING_PASSWORD` |
| Administrator | `v2-demo-admin` | `HOTEL_AUTH_PASSWORD` |

Keep the state directory with its credentials to reuse the V2 database volume. The same directory and containers can be used again after stopping the preview. The demo serves a static snapshot of the V2 worktree from Nginx. After editing frontend files, publish an updated snapshot with `HOTEL_V2_STATE_DIR=/tmp/hotel-booking-frontend-v2 ./docs/frontend-v2/preview.sh refresh-web`. This reloads only V2’s web server and leaves both databases in place.

## Switch to V1 or the ordinary launch

Open [the existing V1 web app](http://127.0.0.1:3000/) at any time. Browser-only switching leaves both stacks running. To reconstruct the tagged source in another directory, create a detached worktree and follow the V1 guide from a fresh terminal using the original V1 synthetic environment.

```sh
git worktree add --detach ../Hotel-Booking-System-bis-v1 bis-final-v1
```

The V1 tag points to `d1594d77fac4afe43e0af05b7ee0d173dd3a081d`. [V1 walkthrough and startup commands](../final/DEMO_GUIDE.md)

For the ordinary Compose launch, first check that ports 3000 and 8080 and the PostgreSQL port in its own `.env` are available. The running V1 preview already uses 3000 and 8080. Then run the [ordinary startup commands](../../README.md#run-locally) from a fresh terminal in the intended worktree.

To stop only V2, run the command below from the V2 worktree. It stops the tagged V2 containers and the V2 API process and retains the private credentials and PostgreSQL volume.

```sh
HOTEL_V2_STATE_DIR=/tmp/hotel-booking-frontend-v2 ./docs/frontend-v2/preview.sh stop
```

## V2 demo walkthrough

Allow **2 minutes 30 seconds**. Seed V2 first. Start with a signed-out guest browser session on port 3001. Open the receptionist, administrator, and housekeeping workspaces in separate browser sessions ahead of time using the accounts above.

| Time | What to show |
| --- | --- |
| 0:00–0:25 | On the public homepage, search for River Park Hotel (BIS Demo) with future dates. Open the hotel from the results. |
| 0:25–0:45 | Pick a free room with **Choose room**. Show the room, dates, and estimated total. |
| 0:45–1:10 | Select **Continue to guest details**, then **Sign in** as `v2-demo-guest`. Point out the same room and dates after sign-in. |
| 1:10–1:35 | Select **Continue to review** and **Confirm booking**. Show the booking ID and confirmed total. |
| 1:35–1:55 | Open **View booking details** in the guest account and show the same booking and payment summary. |
| 1:55–2:15 | In the receptionist session, open **Reservations**, search by the numeric booking ID, and open the matching reservation. |
| 2:15–2:30 | Open **Hotels** in Administration and show River Park Hotel. In Housekeeping, filter **Room cleaning** to the same hotel and show the readiness counts. |

The previously recorded 2:08 backup video shows **V1**. The sequence above is the live V2 walkthrough. [V1 recording](../final/DEMO_GUIDE.md#backup-video-script)

## Compare a workflow

1. In V1, sign in and open the availability form in the guest account. In V2, start on the public home page, select dates, and open a hotel from the catalogue.
2. Select the same room and dates. V2 shows an itemized estimate and keeps your selection while you sign in or register.
3. Confirm the booking and open its full-page details. Enter the receptionist workspace to see the reservation on the calendar.
4. Compare the staff navigation, payments summary, and housekeeping filters at the same window size.

The screenshot runs used the same seed and dates in both versions. For the comparison captures only, the V1 browser context used its pinned V1 API on port 8082 with read-only requests to the fresh isolated synthetic fixture. The usual V1 web link continued to use its original API on 8080.
