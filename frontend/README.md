# Hotel Booking System frontend

The English and Russian workspaces use the Spring Boot API and PostgreSQL. Start the backend, then serve this directory with a local HTTP server.

```sh
python3 -m http.server 3000 --bind 127.0.0.1 --directory frontend
```

Open [Hotel Booking System](http://127.0.0.1:3000/). A successful sign-in opens the workspace assigned to the authenticated account.

| Workspace | Page |
|---|---|
| Sign-in, guest sign-up and administrator Front Desk | `index.html` |
| Guest account and booking | `guest.html` |
| Receptionist reservations and calendar | `reception.html` |
| Room cleaning status | `housekeeping.html` |
| Hotels, rooms, reports and review moderation | `admin.html` |
| Staff payment records and booking balances | `payments.html` |
| Published hotel reviews | `reviews.html` |

Start a separate database and prepare synthetic guests, staff, and rooms with the [final demo guide](../docs/final/DEMO_GUIDE.md).
