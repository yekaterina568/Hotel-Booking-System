# Hotel Booking System frontend

The English and Russian workspaces use the Spring Boot API and PostgreSQL. Start the backend, then serve this directory with a local HTTP server.

```sh
python3 -m http.server 3000 --bind 127.0.0.1 --directory frontend
```

Open [Hotel Booking System](http://127.0.0.1:3000/). A successful sign-in opens the workspace assigned to the authenticated account or resumes the guest's selected stay.

| Workspace | Page |
|---|---|
| Public hotel website | `index.html`, `hotels.html`, `hotel.html` |
| Sign-in and guest sign-up | `sign-in.html` |
| Checkout and guest account | `checkout.html`, `guest.html` |
| Administrator Front Desk | `front-desk.html` |
| Receptionist reservations and calendar | `reception.html` |
| Room cleaning status | `housekeeping.html` |
| Hotels, rooms, reports and review moderation | `admin.html` |
| Staff payment records and booking balances | `payments.html` |
| Published hotel reviews | `reviews.html` |

For the V2 comparison server on port 3001 and its isolated synthetic database, use the [preview guide](../docs/frontend-v2/PREVIEW_GUIDE.md).
