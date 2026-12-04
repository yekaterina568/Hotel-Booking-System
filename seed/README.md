# Demo data

`rooms.csv` is a reference copy of the four demo rooms. On application startup, Liquibase inserts these rooms from `backend/src/main/resources/db/changelog/changes/003-seed-demo-rooms.sql` and creates the initial Grand Almaty hotel in `004-add-hotels-and-reviews.sql`. The CSV is not imported separately.
