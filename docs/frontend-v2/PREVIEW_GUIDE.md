# Compare Frontend V1 and V2

| Version | Frontend | Backend | Database |
| --- | --- | --- | --- |
| V1, tag `bis-final-v1` | [127.0.0.1:3000](http://127.0.0.1:3000/) | 127.0.0.1:8080/api | Existing synthetic demonstration through PostgreSQL port 55426 |
| V2, branch `codex/frontend-v2` | [127.0.0.1:3001](http://127.0.0.1:3001/) | 127.0.0.1:8081/api | A separate PostgreSQL 17 container on port 55427 and volume `hotel-booking-frontend-v2-data` |

Both applications can stay open. Sign in separately on each origin. V2 accepts both `http://127.0.0.1:3001` and `http://localhost:3001`. The browser reads `window.HOTEL_API_BASE_URL` before loading `auth.js`. The included `runtime-config.js` uses port 8081 when the web app is served on port 3001. For another setup, provide the browser global before the runtime config and set the frontend origin list on the backend.

## Start V2

Install JDK 26, Docker with the `postgres:17` and `nginx:alpine` images, and Python 3. Run these from the V2 worktree in the first terminal. The command creates its isolated containers, generates private demonstration credentials, builds the API, and keeps the API in the foreground.

```sh
export HOTEL_V2_STATE_DIR=/tmp/hotel-booking-frontend-v2
./docs/frontend-v2/preview.sh start
```

After API startup, run the seed in a second terminal.

```sh
export HOTEL_V2_STATE_DIR=/tmp/hotel-booking-frontend-v2
./docs/frontend-v2/preview.sh seed
. "$(./docs/frontend-v2/preview.sh env)"
```

Open the V2 link above. The seed adds River Park Hotel and rooms, publishes two sample reviews, and creates two synthetic stays. Use the credentials from the private local file in the table.

| Role | Login | Password variable |
| --- | --- | --- |
| Guest | `v2-demo-guest` | `HOTEL_DEMO_GUEST_PASSWORD` |
| Receptionist | `v2-demo-reception` | `HOTEL_RECEPTIONIST_PASSWORD` |
| Housekeeping | `v2-demo-housekeeping` | `HOTEL_HOUSEKEEPING_PASSWORD` |
| Administrator | `v2-demo-admin` | `HOTEL_AUTH_PASSWORD` |

Keep the state directory with its credentials to reuse the V2 database volume. The same directory and containers can be used again after stopping the preview. The demo serves a static snapshot of the V2 worktree from Nginx. After editing frontend files, publish an updated snapshot with `./docs/frontend-v2/preview.sh refresh-web`. This reloads only V2’s web server and leaves both databases in place.

## Return to V1

Open [the existing V1 web app](http://127.0.0.1:3000/) at any time. To reconstruct the tagged source in another directory, create a detached worktree and follow the V1 guide using the original V1 synthetic environment.

```sh
git worktree add --detach ../Hotel-Booking-System-bis-v1 bis-final-v1
```

The V1 tag points to `d1594d77fac4afe43e0af05b7ee0d173dd3a081d`. [V1 walkthrough and startup commands](../final/DEMO_GUIDE.md)

To stop only V2, run the command below from the V2 worktree. It stops the tagged V2 containers and the V2 API process and retains the private credentials and PostgreSQL volume.

```sh
export HOTEL_V2_STATE_DIR=/tmp/hotel-booking-frontend-v2
./docs/frontend-v2/preview.sh stop
```

## Compare a workflow

1. In V1, sign in and open the availability form in the guest account. In V2, start on the public home page, select dates, and open a hotel from the catalogue.
2. Select the same room and dates. V2 shows an itemized estimate and keeps your selection while you sign in or register.
3. Confirm the booking and open its full-page details. Enter the receptionist workspace to see the reservation on the calendar.
4. Compare the staff navigation, payments summary, and housekeeping filters at the same window size.

The screenshot runs used the same seed and dates in both versions. For the comparison captures only, the V1 browser context used its pinned V1 API on port 8082 with read-only requests to the fresh isolated synthetic fixture. The usual V1 web link continued to use its original API on 8080.
